/**
 * Telegram trust engine (Phase 5, version tg-trust-1). Pure functions, unit-tested.
 *
 *  - Channel Trust Score (0-100, higher = cleaner record): built only from behaviour that carried over from one half
 *    of the Study II period to the other: collapse rate (rank correlation 0.67), late calls (0.95) and spike-and-dump
 *    calls (0.89), plus audience and Telegram's labels. A channel's doubling rate did NOT carry over (-0.02), so it
 *    is shown for information but is not part of the score. Rates are shrunk toward the all-channel average so a
 *    channel with few calls is not over- or under-rated.
 *  - Call Risk (0-100, higher = more risk signals): uses only what is known at the moment of the call.
 *  - Telegram hype (0-100) for a token: how many channels called it recently, weighted by their trust.
 *
 * Wording rule: outputs describe "risk signals observed" with evidence; never "scam" or "fraud".
 */
export const TG_TRUST_VERSION = 'tg-trust-2';

/** Weight of the all-channel average, in calls: a channel needs well over this many calls to move far from it. */
export const SHRINK_CALLS = 50;

export function shrink(k: number, n: number, prior: number, m = SHRINK_CALLS): number {
  return (k + m * prior) / (n + m);
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export interface Rate {
  k: number;
  n: number;
}
export interface ChannelRecord {
  /** Graded calls that reached 2x within 24 h. */
  hit2x: Rate;
  /** Graded calls worth under 10% of entry after 24 h. */
  collapse: Rate;
  /** Calls made after the price had already doubled in the hour before (with a known earlier price). */
  late: Rate;
  /** Calls whose price peaked within 5 min at 1.5x or more, then fell under half within 1 h. */
  spikeDump: Rate;
  /** Median views per post divided by subscribers; null if unknown. */
  viewsPerSub: number | null;
  scamLabel: boolean;
  fakeLabel: boolean;
}
export interface Priors {
  hit2x: number;
  collapse: number;
  late: number;
  spikeDump: number;
}

export interface TrustResult {
  version: string;
  score: number;
  lowConfidence: boolean;
  parts: { name: string; weight: number; value: number; detail: string }[];
  signals: string[];
  hitRate: { k: number; n: number; adjusted: number; note: string };
}

const pct = (x: number) => `${(100 * x).toFixed(0)}%`;

export function channelTrust(r: ChannelRecord, p: Priors): TrustResult {
  const h = shrink(r.hit2x.k, r.hit2x.n, p.hit2x);
  const c = shrink(r.collapse.k, r.collapse.n, p.collapse);
  const l = shrink(r.late.k, r.late.n, p.late);
  const s = shrink(r.spikeDump.k, r.spikeDump.n, p.spikeDump);
  const parts = [
    { name: 'Calls that did not collapse', weight: 35, value: 1 - c, detail: `${r.collapse.k} of ${r.collapse.n} lost 90%+ in 24 h; adjusted ${pct(c)}` },
    { name: 'Calls made before the rise', weight: 30, value: 1 - l, detail: `${r.late.k} of ${r.late.n} came after the price had already doubled in the past hour; adjusted ${pct(l)}` },
    { name: 'No spike-and-dump pattern', weight: 25, value: clamp01(1 - 4 * s), detail: `${r.spikeDump.k} of ${r.spikeDump.n} spiked within 5 min then halved within 1 h; adjusted ${pct(s)}; zero at 25%` },
    {
      name: 'Real audience',
      weight: 10,
      value: r.viewsPerSub === null ? 0.5 : clamp01(r.viewsPerSub / 0.1),
      detail: r.viewsPerSub === null ? 'views unknown (neutral)' : `median views per post = ${pct(r.viewsPerSub)} of subscribers; full marks at 10%`,
    },
  ];
  let score = parts.reduce((a, x) => a + x.weight * x.value, 0);
  const signals: string[] = [];
  if (r.scamLabel || r.fakeLabel) {
    score = Math.min(score, 10);
    signals.push(`Telegram itself labels this channel ${r.scamLabel ? 'SCAM' : 'FAKE'}`);
  }
  if (r.late.n >= 20 && r.late.k / r.late.n >= 0.4) signals.push(`Late calls: ${pct(r.late.k / r.late.n)} of calls came after the price had already doubled in the past hour`);
  if (r.spikeDump.n >= 20 && r.spikeDump.k / r.spikeDump.n >= 0.1) signals.push(`Spike-and-dump pattern after ${pct(r.spikeDump.k / r.spikeDump.n)} of calls`);
  if (r.collapse.n >= 20 && r.collapse.k / r.collapse.n >= 0.5) signals.push(`${pct(r.collapse.k / r.collapse.n)} of called tokens lost 90%+ within 24 h`);
  if (r.viewsPerSub !== null && r.viewsPerSub < 0.01) signals.push(`Very low views per post (${(100 * r.viewsPerSub).toFixed(1)}% of subscribers): possible inactive or bought audience`);
  const hitRate = { k: r.hit2x.k, n: r.hit2x.n, adjusted: Math.round(1000 * h) / 1000, note: 'for information only: a channel\'s past doubling rate did not predict its later doubling rate' };
  return { version: TG_TRUST_VERSION, score: Math.round(score), lowConfidence: r.collapse.n < 30, parts, signals, hitRate };
}

/** Paid-promotion markers in a post. */
const AD_MARKERS = /(^|[^a-z])(#?ad|#?ads|advert(isement)?|promo(tion|ted)?|sponsored|paid (post|promo)|partner(ship)? post)([^a-z]|$)/i;
export function looksPaid(text: string): boolean {
  return AD_MARKERS.test(text);
}

export interface CallContext {
  /** Price change in the hour before the call (1 = +100%); null if unknown. */
  preRun1h: number | null;
  text: string;
  /** Safety grade of the token at the call, if checked. */
  safetyGrade?: 'green' | 'yellow' | 'red' | null;
  /** An earlier call of the same token within 10 min by a channel that often posts the same tokens. */
  copiedFromNetwork: boolean;
  /** Trust score of the calling channel (from calls before this one). */
  channelTrust: number | null;
}
export interface CallRisk {
  version: string;
  score: number;
  signals: string[];
  /** Context shown to the user that does not add risk points. */
  info: string[];
}

/**
 * Risk at the moment of a call. Points only for signals that carried weight in the hindsight-free check
 * (scripts/telegram-trust.ts): the calling channel's record (calls from weak-record channels collapsed 68% vs 39%),
 * a red token safety grade (Study I: 19% rug vs 5-8%), and paid-promotion wording (few cases; kept, small weight).
 * A price rise before the call is shown as information only: on its own it did not predict collapse.
 */
export function callRisk(c: CallContext): CallRisk {
  let score = 0;
  const signals: string[] = [];
  const info: string[] = [];
  if (c.channelTrust !== null && c.channelTrust < 60) {
    const add = Math.min(45, Math.round((60 - c.channelTrust) * 1.5));
    score += add;
    signals.push(`Calling channel's record shows risk signals (trust ${c.channelTrust} of 100)`);
  }
  if (c.safetyGrade === 'red') {
    score += 35;
    signals.push('Token safety grade is red');
  }
  if (looksPaid(c.text)) {
    score += 10;
    signals.push('Post reads as paid promotion (ad / promo / sponsored)');
  }
  if (c.copiedFromNetwork) {
    score += 10;
    signals.push('Same call posted minutes earlier by a channel that shares many of its calls');
  }
  if (c.preRun1h !== null && c.preRun1h >= 0.5) info.push(`Price already up ${(100 * c.preRun1h).toFixed(0)}% in the hour before the call`);
  return { version: TG_TRUST_VERSION, score: Math.min(100, score), signals, info };
}

/** Telegram hype for a token from the distinct channels that called it in the window. */
export function telegramHype(calls: { channel: string; trust: number | null }[]): number {
  const best = new Map<string, number>();
  for (const c of calls) best.set(c.channel, Math.max(best.get(c.channel) ?? 0, (c.trust ?? 50) / 100));
  const weight = [...best.values()].reduce((a, x) => a + x, 0);
  return Math.round(100 * (1 - Math.exp(-weight / 1.5)));
}

/** Jaccard overlap of two channels' called-token sets (copy-network measure). */
export function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
