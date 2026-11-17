/**
 * Stripe webhook: unlocks and re-locks plans automatically.
 *
 *   checkout.session.completed      → the wallet in client_reference_id gets the paid plan
 *   customer.subscription.updated   → active/trialing restores the plan; canceled/unpaid/expired → Free
 *   customer.subscription.deleted   → Free
 *
 * The plan comes from the Payment Link's metadata (plan = pro | elite, copied by Stripe to the
 * checkout session) or from STRIPE_PLAN_LINKS (plink_… = pro, …). Wallets that haven't logged in
 * yet are remembered and get their plan on first login.
 * Signatures are checked with STRIPE_WEBHOOK_SECRET (no Stripe SDK needed).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Plan, StripeLink, UserAccount } from '../../shared/types.js';
import { PLANS } from '../../shared/types.js';
import type { JsonDb } from '../db/jsonDb.js';
import { createLogger } from '../lib/logger.js';

const log = createLogger('stripe');

/** Stripe's default tolerance: reject events signed more than 5 minutes ago (replays). */
const TOLERANCE_SEC = 300;

export class SignatureError extends Error {}

/** Check the Stripe-Signature header against the raw request body. */
export function verifyStripeSignature(rawBody: Buffer, header: string | undefined, secret: string, now = Date.now()): void {
  if (!header) throw new SignatureError('Missing Stripe-Signature header.');
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length) throw new SignatureError('Malformed Stripe-Signature header.');
  if (Math.abs(now / 1000 - Number(t)) > TOLERANCE_SEC) throw new SignatureError('Stripe event timestamp is too old.');
  const expected = Buffer.from(createHmac('sha256', secret).update(`${t}.${rawBody.toString('utf8')}`).digest('hex'));
  const ok = sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
  if (!ok) throw new SignatureError('Stripe signature does not match.');
}

interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const asPlan = (v: unknown): Plan | null => (typeof v === 'string' && PLANS.includes(v.toLowerCase() as Plan) && v.toLowerCase() !== 'free' ? (v.toLowerCase() as Plan) : null);
const ACTIVE = new Set(['active', 'trialing']);
const ENDED = new Set(['canceled', 'unpaid', 'incomplete_expired']);

export class StripeBilling {
  constructor(
    private readonly db: JsonDb,
    /** Payment Link id → plan, from STRIPE_PLAN_LINKS. */
    private readonly linkPlans: Record<string, Plan>,
  ) {}

  /** Apply one verified event. Returns a short description for the log / response. */
  handle(event: StripeEvent): string {
    if (!this.db.markStripeEvent(event.id)) return 'duplicate (already handled)';
    const o = event.data.object;
    let result = 'ignored';
    if (event.type === 'checkout.session.completed') result = this.checkoutCompleted(o);
    else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      result = this.subscriptionChanged(o, event.type.endsWith('deleted'));
    }
    this.db.save();
    log.info(`${event.type} ${event.id}: ${result}`);
    return result;
  }

  private checkoutCompleted(s: Record<string, unknown>): string {
    const wallet = str(s.client_reference_id);
    const meta = (s.metadata ?? {}) as Record<string, unknown>;
    const plan = asPlan(meta.plan) ?? (str(s.payment_link) ? this.linkPlans[s.payment_link as string] : undefined) ?? null;
    if (!wallet) return 'no wallet (client_reference_id) on the payment: upgrade it by hand with npm run set-plan';
    if (!plan) return `paid, but no plan found for ${wallet}: add metadata plan=pro|elite to the Payment Link, or STRIPE_PLAN_LINKS`;
    if (s.payment_status && s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return `payment ${String(s.payment_status)}: plan not changed yet`;
    const link: StripeLink = {
      customerId: str(s.customer),
      subscriptionId: str(s.subscription),
      status: 'active',
      plan,
      updatedAt: new Date().toISOString(),
    };
    return this.apply(wallet, link, plan);
  }

  private subscriptionChanged(sub: Record<string, unknown>, deleted: boolean): string {
    const id = str(sub.id);
    const status = deleted ? 'canceled' : str(sub.status) ?? 'unknown';
    if (!id) return 'no subscription id';
    const user = this.db.listUsers().find((u) => u.stripe?.subscriptionId === id);
    const pending = this.db.listPendingPlans().find(([, l]) => l.subscriptionId === id);
    const link = user?.stripe ?? pending?.[1];
    if (!link) return `subscription ${id} is not linked to a wallet`;
    const next: StripeLink = { ...link, status, updatedAt: new Date().toISOString() };
    const plan: Plan | null = ACTIVE.has(status) ? link.plan : ENDED.has(status) ? 'free' : null; // past_due etc.: keep for now
    if (user) {
      user.stripe = next;
      if (plan) user.plan = plan;
      this.db.upsertUser(user);
      return `${user.id}: ${status}${plan ? ` → ${plan}` : ' (plan kept while Stripe retries the payment)'}`;
    }
    this.db.setPendingPlan(pending![0], plan === 'free' ? null : next);
    return `pending ${pending![0]}: ${status}`;
  }

  /** Give a wallet its plan now, or on its first login. */
  private apply(wallet: string, link: StripeLink, plan: Plan): string {
    const key = wallet.trim().toLowerCase();
    const user = this.db.listUsers().find((u) => u.address.toLowerCase() === key || u.id.toLowerCase() === key);
    if (user) {
      user.plan = plan;
      user.stripe = link;
      this.db.upsertUser(user);
      return `${user.id} → ${plan}`;
    }
    this.db.setPendingPlan(key, link);
    return `${wallet} → ${plan} on first login (wallet hasn't logged in yet)`;
  }
}

/** On first login, hand over a plan that was paid for before the account existed. */
export function claimPendingPlan(db: JsonDb, user: UserAccount): boolean {
  const link = db.getPendingPlan(user.address);
  if (!link) return false;
  user.plan = ACTIVE.has(link.status) ? link.plan : user.plan;
  user.stripe = link;
  db.setPendingPlan(user.address, null);
  log.info(`${user.id} claimed a pre-paid ${link.plan} plan`);
  return true;
}

/** "plink_abc=pro, plink_def=elite" → { plink_abc: 'pro', … } */
export function parseLinkPlans(raw: string): Record<string, Plan> {
  const out: Record<string, Plan> = {};
  for (const pair of raw.split(/[;,]/)) {
    const [id, plan] = pair.split('=').map((x) => x?.trim());
    const p = asPlan(plan);
    if (id && p) out[id] = p;
  }
  return out;
}
