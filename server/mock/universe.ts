/**
 * Simulated crypto-Twitter universe for running the scanner without API keys.
 *
 * Each mock token has a "profile" that drives both its social behaviour
 * (how fast it trends, how many bots shill it) and its on-chain facts (LP,
 * mint authority, holders), so the dashboard shows realistic situations:
 * organic runners with clean contracts, bot-pumped rugs, slow burners, etc.
 *
 * All accounts and projects are fictional.
 */
import type { Chain, RawTweet, SafetyFacts, XAuthor } from '../../shared/types.js';
import { between, hashString, mulberry32, pick, poisson } from '../lib/random.js';

export type MockProfile = 'organic' | 'mixed' | 'botPump' | 'rug' | 'slowBurn';

export interface MockToken {
  address: string;
  chain: Chain;
  name: string;
  symbol: string;
  projectHandle: string | null;
  profile: MockProfile;
  bornAt: number;
  /** Minutes from birth until peak tweet rate. */
  peakAfterMin: number;
  /** Tweets per minute at peak. */
  peakRate: number;
  /** Decay time constant after the peak (minutes). */
  decayMin: number;
  priceUsd: number;
  liquidityUsd: number;
}

const rng = mulberry32(Date.now() & 0xffffffff);

// ── Name generation ──────────────────────────────────────────

const NAME_HEADS = ['Pepe', 'Frog', 'Moon', 'Chad', 'Neko', 'Turbo', 'Giga', 'Based', 'Rocket', 'Degen', 'Pixel', 'Shiba', 'Lobster', 'Hamster', 'Goblin', 'Otter', 'Quokka', 'Wizard', 'Capy', 'Yeti'];
const NAME_TAILS = ['Inu', 'Coin', 'AI', 'Wif Cap', 'Classic', 'Cat', 'Fi', 'King', 'Protocol', 'Rizz', 'Bros', 'Mode', 'Maxi', 'Dao'];

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const HEX = '0123456789abcdef';

function randomString(alphabet: string, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) s += alphabet[Math.floor(rng() * alphabet.length)];
  return s;
}

function randomAddress(chain: Chain): string {
  if (chain === 'solana') {
    // pump.fun-style mints end in "pump"
    const addr = randomString(BASE58, 40);
    return rng() < 0.5 ? addr + 'pump' : addr + randomString(BASE58, 4);
  }
  return '0x' + randomString(HEX, 40);
}

function makeSymbol(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, '').toUpperCase();
  const len = 3 + Math.floor(rng() * 3);
  return rng() < 0.5 ? letters.slice(0, len) : letters[0] + letters.slice(-(len - 1));
}

// ── Accounts ─────────────────────────────────────────────────

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

/** Fictional alpha callers / influencers used by the simulator. */
export const MOCK_ALPHA_CALLERS: XAuthor[] = [
  { id: 'a1', handle: 'sol_sniper_alpha', name: 'Sol Sniper', followers: 412_000, verified: true, createdAt: daysAgo(1400) },
  { id: 'a2', handle: 'basedgemhunter', name: 'Based Gem Hunter', followers: 188_000, verified: true, createdAt: daysAgo(900) },
  { id: 'a3', handle: 'onchain_oracle', name: 'Onchain Oracle', followers: 96_500, verified: true, createdAt: daysAgo(2100) },
  { id: 'a4', handle: 'memewhale_eth', name: 'Meme Whale', followers: 251_000, verified: false, createdAt: daysAgo(1200) },
  { id: 'a5', handle: 'degenlabs_calls', name: 'DegenLabs Calls', followers: 67_300, verified: true, createdAt: daysAgo(600) },
];

const HANDLE_WORDS = ['crypto', 'degen', 'ape', 'moon', 'chart', 'wagmi', 'gm', 'sats', 'alpha', 'trader', 'onchain', 'bags', 'hodl', 'pleb', 'yield'];

function organicAuthor(): XAuthor {
  const handle = `${pick(rng, HANDLE_WORDS)}_${pick(rng, HANDLE_WORDS)}${Math.floor(rng() * 99)}`;
  const followers = Math.round(Math.exp(between(rng, Math.log(80), Math.log(60_000))));
  return {
    id: `o_${handle}`,
    handle,
    name: handle.replace(/_/g, ' '),
    followers,
    verified: followers > 20_000 && rng() < 0.4,
    createdAt: daysAgo(between(rng, 60, 3000)),
  };
}

function botAuthor(): XAuthor {
  const handle = `${pick(rng, ['user', 'crypto', 'moon', 'airdrop'])}${Math.floor(10_000_000 + rng() * 89_999_999)}`;
  return {
    id: `b_${handle}`,
    handle,
    name: handle,
    followers: Math.floor(rng() * 40),
    verified: false,
    createdAt: daysAgo(between(rng, 0.5, 12)),
  };
}

// ── Tweet templates ──────────────────────────────────────────

type Template = (t: MockToken, ca: string) => string;

const BULLISH: Template[] = [
  (t, ca) => `$${t.symbol} just broke out, volume is insane 🚀 chart looks like early $BONK. CA: ${ca}`,
  (t, ca) => `Aped a bag of ${t.name} ($${t.symbol}). Team is doxxed, LP burned, community is cooking. ${ca}`,
  (t) => `$${t.symbol} holders are so strong. Dips getting bought instantly, very bullish 📈`,
  (t, ca) => `New gem alert 💎 ${t.name} $${t.symbol} — early, organic, strong community. ${ca} #memecoins`,
  (t) => `Been watching $${t.symbol} all day, higher lows every hour. Accumulating. LFG`,
  (t, ca) => `If you're not in $${t.symbol} yet, NFA but this one has legs. ${ca}`,
];

const NEUTRAL: Template[] = [
  (t, ca) => `Anyone looked at $${t.symbol}? ${ca} seeing it everywhere today`,
  (t) => `What's the thesis on ${t.name}? Genuinely asking`,
  (t, ca) => `$${t.symbol} ${ca} — adding to watchlist, need more data`,
];

const BEARISH: Template[] = [
  (t) => `Careful with $${t.symbol}, dev wallet just moved a big chunk. Looks like a rug setup ⚠️`,
  (t, ca) => `$${t.symbol} ${ca} top holders own way too much supply. Hard pass, scam vibes`,
  (t) => `Sold my $${t.symbol}, chart is dumping and liquidity looks thin. Stay safe`,
];

const BOT_SPAM: Template[] = [
  (t, ca) => `🚀🚀🚀 $${t.symbol} 1000X GEM 🚀🚀🚀 BUY NOW BEFORE CEX LISTING!!! ${ca} $PEPE $DOGE $SHIB $WIF`,
  (t, ca) => `🎁 ${t.name} AIRDROP LIVE 🎁 claim free $${t.symbol} now → t.me/${t.symbol.toLowerCase()}_claim ${ca}`,
  (t, ca) => `$${t.symbol} $${t.symbol} $${t.symbol} 100X EASY 🔥🔥 DM me for early entry ${ca}`,
  (t, ca) => `GIVEAWAY 🎉 follow + RT to win 5 SOL of $${t.symbol}!!! ${ca} #memecoins #solana`,
];

/** Share of each template family, per profile: [bullish, neutral, bearish, bot]. */
const MIX: Record<MockProfile, [number, number, number, number]> = {
  organic: [0.62, 0.2, 0.08, 0.1],
  mixed: [0.45, 0.25, 0.15, 0.15],
  slowBurn: [0.5, 0.3, 0.1, 0.1],
  botPump: [0.15, 0.08, 0.07, 0.7],
  rug: [0.3, 0.1, 0.3, 0.3],
};

/** Social/lifecycle parameters per profile. */
const LIFECYCLE: Record<MockProfile, { peakRate: [number, number]; peakAfterMin: [number, number]; decayMin: [number, number] }> = {
  organic: { peakRate: [3, 9], peakAfterMin: [6, 18], decayMin: [15, 35] },
  mixed: { peakRate: [1.5, 5], peakAfterMin: [4, 12], decayMin: [10, 25] },
  slowBurn: { peakRate: [0.4, 1.4], peakAfterMin: [15, 30], decayMin: [30, 60] },
  botPump: { peakRate: [6, 14], peakAfterMin: [2, 6], decayMin: [5, 10] },
  rug: { peakRate: [2, 6], peakAfterMin: [3, 8], decayMin: [4, 8] },
};

const PROFILE_WEIGHTS: [MockProfile, number][] = [
  ['organic', 0.25],
  ['mixed', 0.25],
  ['slowBurn', 0.2],
  ['botPump', 0.15],
  ['rug', 0.15],
];

function pickProfile(): MockProfile {
  let r = rng();
  for (const [profile, weight] of PROFILE_WEIGHTS) {
    if ((r -= weight) <= 0) return profile;
  }
  return 'mixed';
}

// ── Universe ─────────────────────────────────────────────────

export class MockUniverse {
  private tokens = new Map<string, MockToken>();
  private lastSpawnAt = Date.now();
  private tweetSeq = 0;

  constructor(
    private readonly maxActive = 22,
    private readonly spawnEveryMs = 75_000,
  ) {
    // Seed tokens staggered into the past so the dashboard is populated immediately.
    const seeded: MockProfile[] = ['organic', 'organic', 'mixed', 'botPump', 'rug', 'slowBurn', 'mixed', 'organic', 'slowBurn'];
    seeded.forEach((profile, i) => this.spawn(profile, Date.now() - (i * 4 + rng() * 6) * 60_000));
  }

  /** Look up a simulated token by address (used by mock metadata/security providers). */
  get(address: string): MockToken | undefined {
    return this.tokens.get(address.toLowerCase());
  }

  spawn(profile: MockProfile = pickProfile(), bornAt = Date.now()): MockToken {
    const chain = pick(rng, ['solana', 'solana', 'solana', 'base', 'base', 'ethereum'] as const);
    const name = `${pick(rng, NAME_HEADS)} ${pick(rng, NAME_TAILS)}`;
    const life = LIFECYCLE[profile];
    const token: MockToken = {
      address: randomAddress(chain),
      chain,
      name,
      symbol: makeSymbol(name),
      projectHandle:
        profile === 'botPump' && rng() < 0.4 ? null : `${name.replace(/\s+/g, '').toLowerCase()}_${chain === 'solana' ? 'sol' : chain}`,
      profile,
      bornAt,
      peakRate: between(rng, ...life.peakRate),
      peakAfterMin: between(rng, ...life.peakAfterMin),
      decayMin: between(rng, ...life.decayMin),
      priceUsd: Number((10 ** between(rng, -7, -2)).toPrecision(3)),
      liquidityUsd: Math.round(10 ** between(rng, 4, 6.3)),
    };
    this.tokens.set(token.address.toLowerCase(), token);
    return token;
  }

  /** Tweets per minute this token is currently receiving. */
  private rateAt(t: MockToken, now: number): number {
    const ageMin = (now - t.bornAt) / 60_000;
    if (ageMin < 0) return 0;
    if (ageMin <= t.peakAfterMin) return t.peakRate * Math.max(0.08, (ageMin / t.peakAfterMin) ** 1.4);
    return t.peakRate * Math.exp(-(ageMin - t.peakAfterMin) / t.decayMin);
  }

  /** Generate every tweet published in the interval (fromMs, toMs]. */
  generateTweets(fromMs: number, toMs: number): RawTweet[] {
    this.maybeSpawn(toMs);
    const tweets: RawTweet[] = [];
    const minutes = Math.max(0, (toMs - fromMs) / 60_000);

    for (const token of this.tokens.values()) {
      // Tokens that died out are kept (so lookups stay stable) but stop tweeting.
      if (this.isDead(token, fromMs)) continue;
      const midRate = this.rateAt(token, (fromMs + toMs) / 2);
      const count = Math.min(poisson(rng, midRate * minutes), 200);
      for (let i = 0; i < count; i++) {
        tweets.push(this.makeTweet(token, fromMs + rng() * (toMs - fromMs)));
      }
    }
    return tweets.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  private isDead(t: MockToken, now: number): boolean {
    return now - t.bornAt > (t.peakAfterMin + 5 * t.decayMin) * 60_000;
  }

  private maybeSpawn(now: number): void {
    const active = [...this.tokens.values()].filter((t) => !this.isDead(t, now)).length;
    if (now - this.lastSpawnAt < this.spawnEveryMs || active >= this.maxActive) return;
    this.lastSpawnAt = now;
    this.spawn();
  }

  private makeTweet(token: MockToken, at: number): RawTweet {
    const [pBull, pNeutral, pBear] = MIX[token.profile];
    const r = rng();
    let family: Template[];
    let author: XAuthor;

    if (r < pBull) {
      family = BULLISH;
      author = rng() < 0.12 ? pick(rng, MOCK_ALPHA_CALLERS) : organicAuthor();
    } else if (r < pBull + pNeutral) {
      family = NEUTRAL;
      author = organicAuthor();
    } else if (r < pBull + pNeutral + pBear) {
      family = BEARISH;
      author = rng() < 0.08 ? pick(rng, MOCK_ALPHA_CALLERS) : organicAuthor();
    } else {
      family = BOT_SPAM;
      author = botAuthor();
    }

    let text = pick(rng, family)(token, token.address);
    // Tag EVM tweets with their chain now and then, like real posters do.
    if (token.chain === 'base' && rng() < 0.7) text += ' #base';
    if (token.chain === 'ethereum' && rng() < 0.4) text += ' #eth';
    if (token.chain === 'solana' && rng() < 0.4) text += ' #solana';

    return {
      id: `mock-${at}-${++this.tweetSeq}`,
      text,
      createdAt: new Date(at).toISOString(),
      author,
      metrics: (() => {
        // Engagement scales with the author's audience; bots get almost none.
        const base = family === BOT_SPAM ? 0.2 : Math.max(1, author.followers / 400);
        const likes = Math.round(base * (0.5 + rng() * 2));
        return { likes, reposts: Math.round(likes * (0.1 + rng() * 0.3)), replies: Math.round(likes * (0.05 + rng() * 0.2)), views: Math.round(likes * (25 + rng() * 60)) };
      })(),
    };
  }
}

/**
 * On-chain/off-chain facts for a simulated token. The profile decides the
 * risk shape; the address hash keeps values stable across restarts.
 */
export function mockSafetyFacts(token: MockToken | undefined, address: string): SafetyFacts {
  const r = mulberry32(hashString(address));
  const profile = token?.profile ?? pick(r, ['organic', 'mixed', 'rug'] as const);
  const handle = token?.projectHandle ?? null;

  switch (profile) {
    case 'organic':
      return {
        lp: { status: r() < 0.6 ? 'burned' : 'locked', lockedPct: Math.round(between(r, 95, 100)) },
        mintAuthority: 'renounced',
        freezeAuthority: token?.chain === 'solana' ? 'renounced' : undefined,
        top10HolderPct: Math.round(between(r, 9, 19)),
        projectAccount: { handle, ageDays: Math.round(between(r, 45, 500)), verified: r() < 0.5, followers: Math.round(between(r, 8_000, 90_000)) },
      };
    case 'slowBurn':
    case 'mixed':
      return {
        lp: { status: 'locked', lockedPct: Math.round(between(r, 55, 92)) },
        mintAuthority: r() < 0.6 ? 'renounced' : 'active',
        freezeAuthority: token?.chain === 'solana' ? 'renounced' : undefined,
        top10HolderPct: Math.round(between(r, 16, 33)),
        projectAccount: { handle, ageDays: Math.round(between(r, 5, 60)), verified: false, followers: Math.round(between(r, 900, 12_000)) },
      };
    case 'botPump':
      return {
        lp: { status: r() < 0.5 ? 'unlocked' : 'unknown', lockedPct: null },
        mintAuthority: r() < 0.7 ? 'active' : 'renounced',
        freezeAuthority: token?.chain === 'solana' ? (r() < 0.5 ? 'active' : 'renounced') : undefined,
        top10HolderPct: Math.round(between(r, 30, 55)),
        projectAccount: { handle, ageDays: handle ? Math.round(between(r, 1, 4)) : null, verified: false, followers: handle ? Math.round(between(r, 50, 900)) : null },
      };
    case 'rug':
      return {
        lp: { status: 'unlocked', lockedPct: 0 },
        mintAuthority: 'active',
        freezeAuthority: token?.chain === 'solana' ? 'active' : undefined,
        top10HolderPct: Math.round(between(r, 45, 78)),
        projectAccount: { handle, ageDays: Math.round(between(r, 1, 3)), verified: false, followers: Math.round(between(r, 100, 2_500)) },
      };
  }
}
