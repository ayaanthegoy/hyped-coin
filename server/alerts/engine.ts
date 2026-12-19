/**
 * Alert rules, checked after every scan cycle for each user's ★ watchlist.
 * Change-based rules (CA posted, safety turned red, graduated) compare with the
 * previous state seen and never fire on first sight; time-based rules fire once
 * inside their window. Every alert is recorded so it is never sent twice.
 */
import type { AlertRule, AlertSettings, Launch, SafetyGrade, Token, UserAccount } from '../../shared/types.js';
import { ALERT_RULES } from '../../shared/types.js';
import type { AlertPrefs, JsonDb } from '../db/jsonDb.js';
import { createLogger } from '../lib/logger.js';
import { DISCORD_WEBHOOK, sendDiscord, type TelegramBot } from './channels.js';

const log = createLogger('alerts');

const SOON_MS = 15 * 60_000;
const GRADUATING_PCT = 90;

export const defaultRules = (): Record<AlertRule, boolean> => Object.fromEntries(ALERT_RULES.map((r) => [r, true])) as Record<AlertRule, boolean>;

interface Seen {
  ca: boolean;
  grade: SafetyGrade | null;
  curve: number;
  graduated: boolean;
}

interface Alert {
  key: string;
  rule: AlertRule;
  text: string;
}

const label = (l: { ticker?: string | null; name?: string | null; symbol?: string | null }) =>
  'ticker' in l && l.ticker ? `$${l.ticker}` : 'symbol' in l && l.symbol ? `$${l.symbol}` : l.name ?? 'A coin';
const mins = (ms: number) => Math.max(1, Math.round(ms / 60_000));

/** Why a coin is graded red, in the same words as the dashboard (the scorers' "HIGH RISK" text is not sent). */
export function redFlagReason(s: { factors?: { status: string }[] }): string {
  const n = (k: string) => (s.factors ?? []).filter((f) => f.status === k).length;
  const checks = (c: number) => `${c} check${c === 1 ? '' : 's'}`;
  const parts = [n('fail') ? `${checks(n('fail'))} failed` : '', n('unknown') ? `${checks(n('unknown'))} could not be verified` : ''].filter(Boolean);
  return parts.length ? parts.join(', ') : 'score below the red line';
}

export class AlertEngine {
  private readonly seen = new Map<string, Seen>();

  constructor(
    private readonly db: JsonDb,
    private readonly telegram: TelegramBot | null,
    private readonly publicUrl: string,
    /** Only accounts whose plan includes alerts get them (Elite). */
    private readonly allowed: (user: UserAccount) => boolean = () => true,
  ) {}

  prefs(userId: string): AlertPrefs {
    return this.db.getAlertPrefs(userId) ?? { rules: defaultRules(), telegramChatId: null, discordWebhook: null };
  }

  settings(userId: string): AlertSettings {
    const p = this.prefs(userId);
    return {
      telegramAvailable: Boolean(this.telegram?.ready),
      telegramConnected: Boolean(p.telegramChatId),
      discordConnected: Boolean(p.discordWebhook),
      discordHint: p.discordWebhook ? `…/webhooks/${p.discordWebhook.split('/webhooks/')[1]?.slice(0, 6)}…` : null,
      rules: { ...defaultRules(), ...p.rules },
    };
  }

  update(userId: string, patch: { rules?: Partial<Record<AlertRule, unknown>>; discordWebhook?: unknown; telegram?: null }): AlertSettings {
    const p = this.prefs(userId);
    if (patch.rules) for (const r of ALERT_RULES) if (typeof patch.rules[r] === 'boolean') p.rules[r] = patch.rules[r] as boolean;
    if (patch.discordWebhook !== undefined) {
      if (patch.discordWebhook === null || patch.discordWebhook === '') p.discordWebhook = null;
      else if (typeof patch.discordWebhook === 'string' && DISCORD_WEBHOOK.test(patch.discordWebhook.trim())) p.discordWebhook = patch.discordWebhook.trim();
      else throw new Error('That is not a Discord webhook URL (Server Settings → Integrations → Webhooks → Copy Webhook URL).');
    }
    if (patch.telegram === null) p.telegramChatId = null;
    this.db.setAlertPrefs(userId, p);
    this.db.save();
    return this.settings(userId);
  }

  linkTelegram(userId: string, chatId: string): void {
    const p = this.prefs(userId);
    p.telegramChatId = chatId;
    this.db.setAlertPrefs(userId, p);
    this.db.save();
  }

  unlinkTelegramChat(chatId: string): void {
    for (const u of this.db.listUsers()) {
      const p = this.db.getAlertPrefs(u.id);
      if (p?.telegramChatId === chatId) this.db.setAlertPrefs(u.id, { ...p, telegramChatId: null });
    }
    this.db.save();
  }

  /** Send a message to every connected channel; returns which worked. */
  async deliver(userId: string, text: string): Promise<{ sent: string[]; errors: string[] }> {
    const p = this.prefs(userId);
    const sent: string[] = [];
    const errors: string[] = [];
    if (p.telegramChatId && this.telegram?.ready) {
      await this.telegram
        .send(p.telegramChatId, text)
        .then(() => sent.push('Telegram'))
        .catch((e: Error) => errors.push(`Telegram: ${e.message}`));
    }
    if (p.discordWebhook) {
      await sendDiscord(p.discordWebhook, text)
        .then(() => sent.push('Discord'))
        .catch((e: Error) => errors.push(`Discord: ${e.message}`));
    }
    return { sent, errors };
  }

  /** Check every watched item against every user's rules. Called after each scan cycle. */
  async run(now = Date.now()): Promise<number> {
    const launches = new Map(this.db.listLaunches().map((l) => [l.id, l]));
    const tokens = new Map(this.db.listTokens().map((t) => [t.id, t]));
    const due = new Map<string, Alert[]>(); // item id → alerts (same for every watcher)

    const watchedIds = new Set(this.db.listUsers().flatMap((u) => u.watchlist ?? []));
    for (const id of watchedIds) {
      const item = launches.get(id) ?? tokens.get(id);
      if (!item) continue;
      due.set(id, 'kind' in item ? this.launchAlerts(item, now) : this.tokenAlerts(item));
    }

    let sentCount = 0;
    for (const u of this.db.listUsers()) {
      if (!this.allowed(u)) continue;
      const p = this.db.getAlertPrefs(u.id);
      if (!p || (!p.telegramChatId && !p.discordWebhook)) continue;
      const rules = { ...defaultRules(), ...p.rules };
      for (const id of u.watchlist ?? []) {
        for (const a of due.get(id) ?? []) {
          if (!rules[a.rule] || !this.db.markAlertSent(`${u.id}|${a.key}`)) continue;
          const r = await this.deliver(u.id, a.text);
          if (r.sent.length) sentCount++;
          for (const e of r.errors) log.warn(`alert to ${u.id}: ${e}`);
        }
      }
    }
    this.db.pruneAlertLog();
    if (sentCount) {
      this.db.save();
      log.info(`${sentCount} alert${sentCount > 1 ? 's' : ''} sent`);
    }
    return sentCount;
  }

  private remember(id: string, now: Seen): Seen | undefined {
    const before = this.seen.get(id);
    this.seen.set(id, now);
    return before;
  }

  private launchAlerts(l: Launch, now: number): Alert[] {
    const out: Alert[] = [];
    const name = label(l);
    const link = `${this.publicUrl}`;
    const safety = l.safety ? `Safety ${l.safety.score}/100` : 'Safety not checked yet';
    const prev = this.remember(l.id, {
      ca: Boolean(l.ca),
      grade: l.safety?.grade ?? null,
      curve: l.bondingCurvePct ?? 0,
      graduated: l.status === 'graduated',
    });

    if (prev && !prev.ca && l.ca) {
      out.push({
        key: `${l.id}|ca`,
        rule: 'caPosted',
        text: `🚀 ${name}: contract address posted\nCA: ${l.ca}\n${l.whereToBuy[0] ? `Buy: ${l.whereToBuy[0].url}\n` : ''}${safety}\nAlways double-check the CA on the project's own account.\n${link}`,
      });
    }
    const at = l.launchAt ? Date.parse(l.launchAt) : null;
    if (at && at > now && at - now <= SOON_MS && l.status === 'upcoming') {
      const what = l.kind === 'token-sale' ? `${l.name ?? name} sale (${l.sale?.round ?? 'token sale'}) starts` : `${name} launches`;
      out.push({ key: `${l.id}|soon|${l.launchAt}`, rule: 'launchSoon', text: `⏰ ${what} in ${mins(at - now)} min${l.platform ? ` on ${l.platform}` : ''}.\n${safety}\n${link}` });
    }
    const end = l.endsAt ? Date.parse(l.endsAt) : null;
    if (end && end > now && end - now <= SOON_MS && l.status === 'sale-open') {
      out.push({ key: `${l.id}|ending|${l.endsAt}`, rule: 'saleEnding', text: `⌛ ${l.name ?? name} sale ends in ${mins(end - now)} min (${l.sale?.round ?? 'token sale'}).\n${link}` });
    }
    if (l.kind === 'pumpfun') {
      if ((l.bondingCurvePct ?? 0) >= GRADUATING_PCT && l.status !== 'graduated') {
        out.push({ key: `${l.id}|curve90`, rule: 'graduating', text: `🎓 ${name} bonding curve at ${l.bondingCurvePct}%: about to list on PumpSwap.\n${safety}\n${link}` });
      }
      if (prev && !prev.graduated && l.status === 'graduated') {
        out.push({ key: `${l.id}|graduated`, rule: 'graduating', text: `✅ ${name} graduated: now trading on PumpSwap.\n${link}` });
      }
    }
    if (prev && prev.grade && prev.grade !== 'red' && l.safety?.grade === 'red') {
      out.push({ key: `${l.id}|red|${l.safety.checkedAt}`, rule: 'turnedRisky', text: `⚠️ ${name} now shows red flags (Safety ${l.safety.score}) · ${redFlagReason(l.safety)}\n${link}` });
    }
    return out;
  }

  private tokenAlerts(t: Token): Alert[] {
    const prev = this.remember(t.id, { ca: true, grade: t.safety?.grade ?? null, curve: 0, graduated: false });
    if (prev && prev.grade && prev.grade !== 'red' && t.safety?.grade === 'red') {
      return [{ key: `${t.id}|red|${t.safety.checkedAt}`, rule: 'turnedRisky', text: `⚠️ ${label(t)} now shows red flags (Safety ${t.safety.score}) · ${redFlagReason(t.safety)}\n${this.publicUrl}` }];
    }
    return [];
  }
}
