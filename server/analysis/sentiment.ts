/**
 * Lightweight, dependency-free sentiment and bot/spam analysis tuned for
 * crypto Twitter. It's a lexicon scorer, not an ML model, which keeps it
 * fast, explainable, and easy to tweak. Swap in an LLM or a transformer
 * later behind the same `analyzeTweet` signature.
 */
import type { RawTweet, SentimentLabel } from '../../shared/types.js';

// Weighted lexicons (word or phrase → weight). Multi-word phrases are matched first.
const BULLISH: Record<string, number> = {
  'send it': 1.5, 'lfg': 1.2, 'bullish': 1.5, 'moon': 0.8, 'mooning': 1.2, 'gem': 0.8, 'breakout': 1.3,
  'broke out': 1.3, 'accumulating': 1.2, 'aped': 1, 'ape in': 1, 'higher lows': 1.3, 'strong community': 1.3,
  'strong': 0.6, 'lp burned': 1.2, 'doxxed': 1, 'undervalued': 1.2, 'early': 0.6, 'cooking': 0.9,
  'wagmi': 0.8, 'pump': 0.4, 'legs': 0.8, 'organic': 0.9, 'buying': 0.8, 'bought': 0.6, '🚀': 0.5, '📈': 0.8,
  '💎': 0.5, '🔥': 0.4,
};

const BEARISH: Record<string, number> = {
  'rug': 2, 'rugged': 2.2, 'rug pull': 2.2, 'scam': 2, 'honeypot': 2.5, 'dump': 1.2, 'dumping': 1.5,
  'sold': 0.8, 'sell': 0.6, 'careful': 1, 'stay safe': 1.1, 'hard pass': 1.6, 'avoid': 1.4, 'dev sold': 2,
  'dev wallet': 1, 'thin liquidity': 1.4, 'liquidity looks thin': 1.4, 'bearish': 1.5, 'dead': 1.2, 'exit': 0.8,
  'too much supply': 1.3, 'ngmi': 1, 'fud': 0.5, '⚠️': 0.8, '📉': 1,
};

/** Phrases strongly associated with shill/spam/scam bots. */
const SPAM_PATTERNS: RegExp[] = [
  /\bairdrop\b/i,
  /\bclaim\b.*\b(now|free|here)\b/i,
  /\bgiveaway\b/i,
  /\bdm (me|for)\b/i,
  /t\.me\//i,
  /\b\d{3,5}x\b/i, // "1000X"
  /\bbefore (cex|binance) listing\b/i,
  /\bfollow \+ ?rt\b/i,
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function lexiconScore(text: string, lexicon: Record<string, number>): number {
  let score = 0;
  for (const [term, weight] of Object.entries(lexicon)) {
    // Emoji can't use \b word boundaries.
    const re = /^[\w ]+$/.test(term) ? new RegExp(`\\b${escape(term)}\\b`, 'gi') : new RegExp(escape(term), 'g');
    const hits = text.match(re)?.length ?? 0;
    score += Math.min(hits, 3) * weight;
  }
  return score;
}

export interface TweetAnalysis {
  sentiment: number;
  label: SentimentLabel;
  botScore: number;
  isBotLike: boolean;
  /** Human-readable reasons the tweet looked bot-like (for debugging/tooltips). */
  botSignals: string[];
}

export function analyzeTweet(tweet: RawTweet, now = Date.now()): TweetAnalysis {
  const text = tweet.text;
  const lower = text.toLowerCase();

  // ── Sentiment ──────────────────────────────────────────────
  const pos = lexiconScore(lower, BULLISH);
  const neg = lexiconScore(lower, BEARISH);
  // Squash to [-1, 1]; bearish words weigh a bit more (risk-averse by design).
  const raw = pos - neg * 1.2;
  const sentiment = Math.tanh(raw / 3);
  const label: SentimentLabel = sentiment > 0.2 ? 'bullish' : sentiment < -0.2 ? 'bearish' : 'neutral';

  // ── Bot / spam heuristics ─────────────────────────────────
  const signals: string[] = [];
  let bot = 0;
  const { author } = tweet;

  if (author.createdAt) {
    const ageDays = (now - Date.parse(author.createdAt)) / 86_400_000;
    if (ageDays < 14) {
      bot += 0.3;
      signals.push(`account ${Math.max(0, Math.round(ageDays))}d old`);
    }
  }
  if (author.followers < 50) {
    bot += 0.25;
    signals.push(`${author.followers} followers`);
  }
  if (/\d{6,}$/.test(author.handle)) {
    bot += 0.2;
    signals.push('auto-generated handle');
  }
  const cashtagCount = text.match(/\$[A-Za-z]{2,10}/g)?.length ?? 0;
  if (cashtagCount >= 4) {
    bot += 0.2;
    signals.push(`${cashtagCount} cashtags`);
  }
  const spamHits = SPAM_PATTERNS.filter((re) => re.test(text)).length;
  if (spamHits) {
    bot += Math.min(0.45, spamHits * 0.2);
    signals.push('spam phrasing');
  }
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length > 20 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6) {
    bot += 0.1;
    signals.push('shouting');
  }
  const emojiCount = text.match(/\p{Extended_Pictographic}/gu)?.length ?? 0;
  if (emojiCount >= 6) {
    bot += 0.1;
    signals.push('emoji spam');
  }

  const botScore = Math.min(1, bot);
  return { sentiment, label, botScore, isBotLike: botScore >= 0.5, botSignals: signals };
}

/**
 * Catches coordinated shilling: many accounts posting near-identical text.
 * Normalizes text (drops addresses, numbers, handles, links) and counts
 * distinct authors per fingerprint over a sliding window.
 */
export class DuplicateTracker {
  private seen = new Map<string, { authors: Set<string>; lastAt: number }>();

  constructor(
    private readonly windowMs = 30 * 60_000,
    private readonly threshold = 3,
  ) {}

  private fingerprint(text: string): string {
    return text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, '')
      .replace(/0x[a-f0-9]{40}/g, '')
      .replace(/[1-9a-hj-np-z]{32,44}/gi, '')
      .replace(/@\w+/g, '')
      .replace(/[\d\s]+/g, ' ')
      .trim();
  }

  /** Record a tweet; returns true once the same text has come from `threshold`+ authors. */
  record(text: string, authorId: string, at: number): boolean {
    const key = this.fingerprint(text);
    if (key.length < 15) return false;
    const entry = this.seen.get(key) ?? { authors: new Set<string>(), lastAt: at };
    entry.authors.add(authorId);
    entry.lastAt = at;
    this.seen.set(key, entry);
    return entry.authors.size >= this.threshold;
  }

  prune(now: number): void {
    for (const [key, entry] of this.seen) if (now - entry.lastAt > this.windowMs) this.seen.delete(key);
  }
}
