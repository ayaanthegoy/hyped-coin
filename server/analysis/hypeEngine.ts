/**
 * Hype Analysis Engine: turns a token's raw mentions into aggregate metrics
 * (velocity, reach, sentiment, bot ratio) and a composite 0–100 Hype Score.
 *
 * Score composition (before bot penalty):
 *   45%  tweet velocity          (log-scaled, 20 tweets/min ≈ max)
 *   30%  weighted reach          (log10 of non-bot follower sum, 10M ≈ max)
 *   15%  sentiment               (-1 → 0, +1 → 1)
 *   10%  alpha-caller attention  (3+ caller mentions ≈ max)
 * The result is then multiplied by (1 − 0.6 × botRatio) so bot-driven
 * volume can't fake its way to the top.
 */
import type { HypeMetrics, Mention, TopCaller, Trend } from '../../shared/types.js';

export interface HypeConfig {
  velocityWindowMin: number;
  reachWindowMin: number;
  highHypeMinVelocity: number;
  highHypeMinUniqueAuthors: number;
  highHypeMaxBotRatio: number;
}

/** Bump whenever the formula or its weights change, so recorded scores stay comparable. */
export const X_HYPE_VERSION = 'x-hype-1';
const VELOCITY_CAP = 20;
const REACH_CAP_LOG10 = 7;
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

export const emptyHype = (): HypeMetrics => ({
  velocity: 0,
  prevVelocity: 0,
  velocityChangePct: 0,
  trend: 'flat',
  uniqueAuthors: 0,
  weightedReach: 0,
  sentiment: 0,
  botRatio: 0,
  alphaCallerMentions: 0,
  totalMentions: 0,
  hypeScore: 0,
  isHighHype: false,
});

/**
 * Compute hype metrics for one token.
 * @param mentions every retained mention of the token (any order)
 */
export function computeHype(mentions: Mention[], cfg: HypeConfig, now = Date.now()): HypeMetrics {
  if (!mentions.length) return emptyHype();

  const vWin = cfg.velocityWindowMin * 60_000;
  const rWin = cfg.reachWindowMin * 60_000;

  let current = 0;
  let previous = 0;
  const reachMentions: Mention[] = [];
  for (const m of mentions) {
    const age = now - Date.parse(m.createdAt);
    if (age <= vWin) current++;
    else if (age <= 2 * vWin) previous++;
    if (age <= rWin) reachMentions.push(m);
  }

  const velocity = current / cfg.velocityWindowMin;
  const prevVelocity = previous / cfg.velocityWindowMin;
  const velocityChangePct = prevVelocity > 0 ? ((velocity - prevVelocity) / prevVelocity) * 100 : velocity > 0 ? 100 : 0;
  const trend: Trend = velocityChangePct > 15 ? 'rising' : velocityChangePct < -15 ? 'falling' : 'flat';

  // Reach: count each author once, and ignore bots entirely.
  const authors = new Map<string, Mention>();
  let bots = 0;
  let alpha = 0;
  let sentimentSum = 0;
  let sentimentWeight = 0;
  for (const m of reachMentions) {
    authors.set(m.authorHandle, m);
    if (m.isAlphaCaller) alpha++;
    if (m.isBotLike) {
      bots++;
      continue;
    }
    // Bigger accounts move sentiment more, but only logarithmically.
    const w = Math.log10(m.authorFollowers + 10);
    sentimentSum += m.sentiment * w;
    sentimentWeight += w;
  }
  const weightedReach = [...authors.values()].filter((m) => !m.isBotLike).reduce((sum, m) => sum + m.authorFollowers, 0);
  const botRatio = reachMentions.length ? bots / reachMentions.length : 0;
  const sentiment = sentimentWeight ? sentimentSum / sentimentWeight : 0;

  const vN = Math.min(1, Math.log1p(velocity) / Math.log1p(VELOCITY_CAP));
  const rN = Math.min(1, Math.log10(weightedReach + 1) / REACH_CAP_LOG10);
  const sN = (sentiment + 1) / 2;
  const aN = Math.min(1, alpha / 3);
  const raw = 0.45 * vN + 0.3 * rN + 0.15 * sN + 0.1 * aN;
  const botMultiplier = 1 - 0.6 * botRatio;
  const hypeScore = Math.round(100 * raw * botMultiplier);

  const isHighHype =
    velocity >= cfg.highHypeMinVelocity &&
    authors.size >= cfg.highHypeMinUniqueAuthors &&
    botRatio <= cfg.highHypeMaxBotRatio;

  return {
    velocity: round(velocity),
    prevVelocity: round(prevVelocity),
    velocityChangePct: Math.round(velocityChangePct),
    trend,
    uniqueAuthors: authors.size,
    weightedReach,
    sentiment: round(sentiment),
    botRatio: round(botRatio),
    alphaCallerMentions: alpha,
    totalMentions: mentions.length,
    hypeScore,
    isHighHype,
    components: {
      version: X_HYPE_VERSION,
      velocity: round(vN, 3),
      reach: round(rN, 3),
      sentiment: round(sN, 3),
      alpha: round(aN, 3),
      botMultiplier: round(botMultiplier, 3),
    },
  };
}

/** The most influential non-bot accounts talking about a token. */
export function topCallers(mentions: Mention[], limit = 5): TopCaller[] {
  const byHandle = new Map<string, TopCaller>();
  for (const m of mentions) {
    if (m.isBotLike) continue;
    const existing = byHandle.get(m.authorHandle);
    if (existing) {
      existing.mentions++;
      existing.followers = Math.max(existing.followers, m.authorFollowers);
    } else {
      byHandle.set(m.authorHandle, {
        handle: m.authorHandle,
        followers: m.authorFollowers,
        verified: m.authorVerified,
        isAlphaCaller: m.isAlphaCaller,
        mentions: 1,
      });
    }
  }
  return [...byHandle.values()]
    .sort((a, b) => Number(b.isAlphaCaller) - Number(a.isAlphaCaller) || b.followers - a.followers)
    .slice(0, limit);
}
