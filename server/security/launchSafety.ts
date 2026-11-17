/**
 * Safety scoring for launches (Launch Radar). Same idea as safetyScorer.ts:
 * every factor gets points plus a plain-words reason, unknowns never earn full
 * points, and nothing is hidden: low scores are shown with their red flags.
 *
 *   X launches     announcer account · scam phrases · hype quality · links · launch type
 *   pump.fun       contract permissions · liquidity · holders · socials · creator history
 *   token sales    "due-diligence score": venue · backers · tokenomics · transparency · track record
 *
 * When on-chain data exists (RugCheck / GoPlus via the existing provider), its
 * liquidity / mint / holder factors are added and the total is rescaled to 0–100.
 */
import type { LaunchFactor, LaunchSafety, SafetyReport } from '../../shared/types.js';
import { gradeFor, isTrapped, TRAP_CAP } from './safetyScorer.js';

type Factor = LaunchFactor;

export function buildReport(factors: Factor[], title: string, onChain: boolean): LaunchSafety {
  const max = factors.reduce((s, f) => s + f.maxPoints, 0) || 1;
  const pts = factors.reduce((s, f) => s + f.points, 0);
  const trapped = isTrapped(factors);
  const score = Math.min(trapped ? TRAP_CAP : 100, Math.max(0, Math.round((100 * pts) / max)));
  const grade = gradeFor(score);
  const fails = factors.filter((f) => f.status === 'fail').length;
  const headline = trapped
    ? 'HIGH RISK: the contract blocks or heavily taxes selling. Do not buy.'
    : grade === 'green'
      ? 'LOWER RISK: the main checks look fine.'
      : grade === 'yellow'
        ? `MODERATE RISK: ${fails ? `${fails} red flag${fails > 1 ? 's' : ''}` : 'some checks missing or unverified'}. Be careful with size.`
        : `HIGH RISK: ${fails} red flag${fails === 1 ? '' : 's'}. Shown so you can see it, not because it looks safe.`;
  return {
    score,
    grade,
    headline,
    title,
    factors,
    unknownCount: factors.filter((f) => f.status === 'unknown').length,
    onChain,
    checkedAt: new Date().toISOString(),
  };
}

/** Liquidity / mint / holder lines from an on-chain SafetyReport (the project-account line is handled per kind). */
export function onChainFactors(report: SafetyReport): Factor[] {
  return report.factors.filter((f) => f.key !== 'socialAccount').map((f) => ({ ...f, label: `On-chain: ${f.label}` }));
}

// ── Shared detectors ─────────────────────────────────────────

const RED_FLAGS: [RegExp, string][] = [
  [/\bsend\s+(?:\d+(?:\.\d+)?\s*)?(?:sol|eth|bnb|usdt|usdc)\b[^.]{0,40}\bto\b|\bsend (?:it )?to (?:this|my|our) (?:wallet|address)/i, 'asks people to send crypto to a wallet (the most common presale scam)'],
  [/\bdm (?:me |us )?(?:to buy|for (?:wl|whitelist|presale|allocation|spots?))/i, 'asks people to DM to buy or get an allocation'],
  [/\bguarantee[ds]?\b[^.]{0,30}\b(?:\d+x|profit|returns?|gains?)/i, 'promises guaranteed profit'],
  [/\brisk[- ]free\b|\bcan(?:'|no)t lose\b/i, 'promises risk-free gains'],
  [/\b(?:whitelist|wl) fee\b|\bpay (?:to|for) (?:get )?(?:wl|whitelist)\b/i, 'charges a whitelist fee'],
  [/\bconnect (?:your )?wallet\b[^.]{0,40}\bclaim\b|\bclaim (?:your )?(?:free )?(?:airdrop|tokens)\b/i, 'wallet-connect "claim" link (wallet-drainer pattern)'],
  [/\b(?:presale|contribute|contribution)\b[^.]{0,60}\b(?:wallet|address)\b/i, 'private presale paid straight to a wallet address'],
  [/\b(?:first|only)\s+\d+\s+(?:people|buyers|wallets)\b/i, 'urgency pressure ("first N only")'],
];

export function findRedFlags(texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const [re, label] of RED_FLAGS) if (re.test(text)) found.add(label);
  return [...found];
}

/** Launchpads where anyone can launch with a bonding curve / fair launch (no presale wallet). */
export const FAIR_LAUNCH_PLATFORMS: [RegExp, string][] = [
  [/pump\.?fun|pumpswap/i, 'pump.fun'],
  [/bonk\.?fun|letsbonk/i, 'letsbonk.fun'],
  [/launchlab|raydium/i, 'Raydium'],
  [/believe(?:app)?/i, 'Believe'],
  [/moonshot/i, 'Moonshot'],
  [/four\.?meme/i, 'four.meme'],
  [/clanker/i, 'Clanker'],
  [/zora/i, 'Zora'],
  [/virtuals/i, 'Virtuals'],
  [/meteora/i, 'Meteora'],
  [/uniswap/i, 'Uniswap'],
];

// ── X launches ───────────────────────────────────────────────

export interface XLaunchInput {
  announcer: { handle: string; followers: number; verified: boolean; ageDays: number | null } | null;
  posts: number;
  uniqueAccounts: number;
  botRatio: number;
  coordinated: boolean;
  redFlags: string[];
  hasWebsite: boolean;
  hasTelegram: boolean;
  hasProjectX: boolean;
  platform: string | null;
  isPresale: boolean;
}

export function scoreXLaunch(x: XLaunchInput, onChain: SafetyReport | null): LaunchSafety {
  const f: Factor[] = [];

  // Announcer account
  {
    const base = { key: 'announcer', label: 'Announcer account', maxPoints: 25 };
    const a = x.announcer;
    if (!a) f.push({ ...base, status: 'unknown', points: 6, reasoning: 'CAUTION: Could not tell which account announced this launch.' });
    else if (a.ageDays === null)
      f.push({ ...base, status: 'unknown', points: 8, reasoning: `CAUTION: The age of @${a.handle} could not be checked (${a.followers.toLocaleString()} followers).` });
    else if (a.ageDays < 14)
      f.push({ ...base, status: 'fail', points: 2, reasoning: `WARNING: @${a.handle} is only ${a.ageDays} days old. Brand-new accounts announcing launches are a classic rug pattern.` });
    else if (a.ageDays < 60 || a.followers < 300)
      f.push({ ...base, status: 'warn', points: 11, reasoning: `CAUTION: @${a.handle} is ${a.ageDays} days old with ${a.followers.toLocaleString()} followers. Little track record.` });
    else
      f.push({
        ...base,
        status: 'pass',
        points: Math.min(25, 18 + (a.followers >= 5000 ? 5 : 0) + (a.verified ? 2 : 0)),
        reasoning: `OK: @${a.handle} is ${a.ageDays} days old with ${a.followers.toLocaleString()} followers${a.verified ? ' and is verified' : ''}.`,
      });
  }

  // Scam phrases
  {
    const base = { key: 'redFlags', label: 'Scam phrases', maxPoints: 30 };
    if (!x.redFlags.length) f.push({ ...base, status: 'pass', points: 30, reasoning: `OK: No known scam phrases in ${x.posts} post${x.posts === 1 ? '' : 's'}.` });
    else
      f.push({
        ...base,
        status: 'fail',
        points: x.redFlags.length === 1 ? 8 : 0,
        reasoning: `WARNING: Posts ${x.redFlags.join('; ')}. Legit fair launches never need you to send money to a wallet or DM someone.`,
      });
  }

  // Hype quality
  {
    const base = { key: 'hypeQuality', label: 'Who is hyping it', maxPoints: 20 };
    const bots = Math.round(x.botRatio * 100);
    const coord = x.coordinated ? ' Several accounts posted near-identical text (coordinated shilling).' : '';
    if (x.uniqueAccounts <= 1)
      f.push({ ...base, status: 'warn', points: 10, reasoning: `CAUTION: Only one account is talking about it so far.${coord}` });
    else if (x.botRatio <= 0.2 && !x.coordinated)
      f.push({ ...base, status: 'pass', points: 20, reasoning: `OK: ${x.uniqueAccounts} different accounts, ${bots}% bot-like.` });
    else if (x.botRatio <= 0.4)
      f.push({ ...base, status: 'warn', points: x.coordinated ? 6 : 12, reasoning: `CAUTION: ${bots}% of posts look bot-like.${coord}` });
    else f.push({ ...base, status: 'fail', points: 2, reasoning: `WARNING: ${bots}% of posts look bot-like. The hype is probably paid or botted.${coord}` });
  }

  // Links / transparency
  {
    const base = { key: 'links', label: 'Website & community', maxPoints: 15 };
    const have = [x.hasWebsite && 'website', x.hasTelegram && 'Telegram', x.hasProjectX && 'project X account'].filter(Boolean) as string[];
    if (have.length >= 2) f.push({ ...base, status: 'pass', points: 15, reasoning: `OK: Has a ${have.join(', ')}.` });
    else if (have.length === 1) f.push({ ...base, status: 'warn', points: 8, reasoning: `CAUTION: Only a ${have[0]} was found.` });
    else f.push({ ...base, status: 'fail', points: 2, reasoning: 'WARNING: No website, Telegram or project account found in the posts.' });
  }

  // Launch type
  {
    const base = { key: 'launchType', label: 'Launch type', maxPoints: 10 };
    if (x.isPresale)
      f.push({ ...base, status: 'warn', points: 3, reasoning: 'CAUTION: This is a presale. Presale money goes to the team before any token exists; many never deliver.' });
    else if (x.platform)
      f.push({ ...base, status: 'pass', points: 10, reasoning: `OK: Fair launch on ${x.platform}: everyone buys at the same time on a public platform.` });
    else f.push({ ...base, status: 'unknown', points: 5, reasoning: 'CAUTION: The posts do not say where it launches.' });
  }

  if (onChain) f.push(...onChainFactors(onChain));
  return buildReport(f, 'Safety score', Boolean(onChain));
}

// ── pump.fun ─────────────────────────────────────────────────

export interface PumpInput {
  graduated: boolean;
  hasWebsite: boolean;
  hasTelegram: boolean;
  /** Link is to an X profile (not just someone else's tweet). */
  hasOwnX: boolean;
  /** X link points to a post by another account (borrowed narrative). */
  borrowedTweet: string | null;
  coinsByCreator: number;
}

export function scorePumpfun(p: PumpInput, onChain: SafetyReport | null): LaunchSafety {
  const f: Factor[] = [];

  if (onChain) {
    // RugCheck can't see a bonding curve as a locked pool, so before graduation explain the curve instead.
    for (const x of onChainFactors(onChain)) {
      if (x.key === 'liquidity' && !p.graduated)
        f.push({ ...x, status: 'pass', points: 25, reasoning: 'OK: Liquidity sits in the pump.fun bonding curve, not with the creator, so it cannot be pulled. (The creator can still sell their own coins.)' });
      else f.push(x);
    }
  } else {
    f.push({
      key: 'permissions',
      label: 'Contract permissions',
      status: 'pass',
      points: 25,
      maxPoints: 25,
      reasoning: 'OK: Coins made by the pump.fun program have mint and freeze authority revoked: no extra supply can be minted and wallets cannot be frozen.',
    });
    f.push({
      key: 'liquidity',
      label: 'Liquidity',
      status: 'pass',
      points: 25,
      maxPoints: 30,
      reasoning: p.graduated
        ? 'OK: Graduated coins move to PumpSwap and the pool tokens are burned, so the creator cannot pull liquidity.'
        : 'OK: Liquidity sits in the pump.fun bonding curve, not with the creator, so it cannot be pulled. (The creator can still sell their own coins.)',
    });
    f.push({ key: 'holders', label: 'Top holders', status: 'unknown', points: 8, maxPoints: 25, reasoning: 'CAUTION: Holder spread not checked yet (on-chain check runs for the most active coins first).' });
  }

  // Socials
  {
    const base = { key: 'socials', label: 'Socials', maxPoints: 15 };
    const have = [p.hasWebsite && 'website', p.hasTelegram && 'Telegram', p.hasOwnX && 'X account'].filter(Boolean) as string[];
    if (p.borrowedTweet && !p.hasOwnX)
      f.push({ ...base, status: 'warn', points: 4, reasoning: `CAUTION: The "Twitter" link is someone else's post (${p.borrowedTweet}), not the coin's own account. Typical of quick copycat coins.` });
    else if (have.length >= 2) f.push({ ...base, status: 'pass', points: 15, reasoning: `OK: Has a ${have.join(', ')}.` });
    else if (have.length === 1) f.push({ ...base, status: 'warn', points: 8, reasoning: `CAUTION: Only a ${have[0]}.` });
    else f.push({ ...base, status: 'fail', points: 0, reasoning: 'WARNING: No socials at all. Most coins like this are abandoned within minutes.' });
  }

  // Creator history
  {
    const base = { key: 'creator', label: 'Creator history', maxPoints: 20 };
    const n = p.coinsByCreator;
    if (n >= 4) f.push({ ...base, status: 'fail', points: 0, reasoning: `WARNING: This wallet has created ${n} coins since the scanner started. Serial launchers usually dump each one.` });
    else if (n >= 2) f.push({ ...base, status: 'warn', points: 8, reasoning: `CAUTION: This wallet has created ${n} coins since the scanner started.` });
    else f.push({ ...base, status: 'pass', points: 16, reasoning: 'OK: No other coins from this wallet seen this session (the scanner only sees coins since it started).' });
  }

  return buildReport(f, 'Safety score', Boolean(onChain));
}

// ── Token sales ──────────────────────────────────────────────

/** Large exchanges and established launchpads. */
const TOP_VENUES =
  /binance|bybit|okx|coinbase|kraken|kucoin|gate|bitget|mexc|htx|coinlist|dao ?maker|polkastarter|seedify|chaingpt|fjord|legion|echo|sonar|buidlpad|kaito|cookie|trust ?wallet|metamask|jupiter|bitmart/i;
const LAUNCHPADS = /ido|ieo|launchpad|launchpool|pad\b|kommunitas|eesee|poolz|bscs|spores|gamefi|enjinstarter|weslaunch|tokensoft|bounce|ape ?terminal|red ?kite|daomaker/i;

export interface SaleInput {
  round: string;
  platform: string | null;
  backers: string[];
  vesting: string | null;
  valuation: string | null;
  links: { website: boolean; whitepaper: boolean; x: boolean; community: boolean };
  roundsCount: number | null;
}

export function scoreTokenSale(s: SaleInput): LaunchSafety {
  const f: Factor[] = [];
  const venue = `${s.round} ${s.platform ?? ''}`;

  {
    const base = { key: 'venue', label: 'Where the sale happens', maxPoints: 25 };
    if (TOP_VENUES.test(venue)) f.push({ ...base, status: 'pass', points: 25, reasoning: `OK: Sold through ${s.platform ?? s.round}, a large exchange or established launchpad that vets projects.` });
    else if (LAUNCHPADS.test(venue)) f.push({ ...base, status: 'warn', points: 15, reasoning: `CAUTION: Sold on ${s.platform ?? s.round}, a smaller launchpad with lighter vetting.` });
    else if (/presale|private/i.test(s.round))
      f.push({ ...base, status: 'fail', points: 4, reasoning: `WARNING: ${s.round} run by the project itself. Your money goes straight to the team with no launchpad protection.` });
    else f.push({ ...base, status: 'unknown', points: 8, reasoning: 'CAUTION: The sale platform is not listed.' });
  }
  {
    const base = { key: 'backers', label: 'Investors / backers', maxPoints: 20 };
    const n = s.backers.length;
    if (n >= 3) f.push({ ...base, status: 'pass', points: 20, reasoning: `OK: Backed by ${s.backers.slice(0, 5).join(', ')}${n > 5 ? ` and ${n - 5} more` : ''}.` });
    else if (n >= 1) f.push({ ...base, status: 'warn', points: 12, reasoning: `CAUTION: Only ${n} listed backer${n > 1 ? 's' : ''}: ${s.backers.join(', ')}.` });
    else f.push({ ...base, status: 'unknown', points: 5, reasoning: 'CAUTION: No investors listed.' });
  }
  {
    const base = { key: 'tokenomics', label: 'Tokenomics disclosed', maxPoints: 20 };
    const have = [s.vesting && 'unlock/vesting terms', s.valuation && 'valuation'].filter(Boolean) as string[];
    if (have.length === 2) f.push({ ...base, status: 'pass', points: 20, reasoning: `OK: Discloses ${have.join(' and ')}.` });
    else if (have.length === 1) f.push({ ...base, status: 'warn', points: 10, reasoning: `CAUTION: Only discloses ${have[0]}.` });
    else f.push({ ...base, status: 'unknown', points: 4, reasoning: 'CAUTION: No vesting or valuation published. You cannot tell how many tokens insiders can sell.' });
  }
  {
    const base = { key: 'transparency', label: 'Website, docs & socials', maxPoints: 20 };
    const l = s.links;
    const have = [l.website && 'website', l.whitepaper && 'whitepaper/docs', l.x && 'X', l.community && 'Telegram/Discord'].filter(Boolean) as string[];
    if (have.length >= 4) f.push({ ...base, status: 'pass', points: 20, reasoning: `OK: Has ${have.join(', ')}.` });
    else if (have.length >= 2) f.push({ ...base, status: 'warn', points: 12, reasoning: `CAUTION: Has ${have.join(', ')} only.` });
    else f.push({ ...base, status: 'fail', points: 3, reasoning: `WARNING: Almost no public presence${have.length ? ` (only ${have[0]})` : ''}.` });
  }
  {
    const base = { key: 'trackRecord', label: 'Track record', maxPoints: 15 };
    const r = s.roundsCount;
    if (r === null) f.push({ ...base, status: 'unknown', points: 5, reasoning: 'CAUTION: Earlier funding rounds unknown.' });
    else if (r >= 2) f.push({ ...base, status: 'pass', points: 15, reasoning: `OK: ${r} funding rounds on record.` });
    else f.push({ ...base, status: 'warn', points: 8, reasoning: 'CAUTION: First funding round: no history yet.' });
  }

  return buildReport(f, 'Due-diligence score', false);
}
