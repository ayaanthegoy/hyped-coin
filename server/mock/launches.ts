/**
 * Simulated launch announcements for the Upcoming Launches tab when no
 * APIFY_TOKEN is set. A fixed cast of projects (some legit-looking, some
 * scammy) posts countdowns that resolve to real times relative to "now".
 */
import type { RawTweet, XAuthor } from '../../shared/types.js';
import { hashString, mulberry32, pick } from '../lib/random.js';

interface MockLaunch {
  ticker: string;
  handle: string;
  followers: number;
  ageDays: number;
  minutesAhead: number;
  lines: string[];
  urls: string[];
}

const DAY = 86_400_000;

const CAST: MockLaunch[] = [
  {
    ticker: 'GLOOP',
    handle: 'gloopcoin',
    followers: 18_400,
    ageDays: 210,
    minutesAhead: 9,
    lines: ['Stealth launch of $GLOOP on pump.fun in 10 mins. No presale, no team bags. TG: t.me/gloopsol', '$GLOOP fair launch in 10 mins on pump.fun 🫧'],
    urls: ['https://t.me/gloopsol', 'https://gloop.fun'],
  },
  {
    ticker: 'MOONPAW',
    handle: 'moonpaw_sol',
    followers: 2_100,
    ageDays: 45,
    minutesAhead: 55,
    lines: ['$MOONPAW launching in 1 hour on letsbonk.fun 🐾 CA drops at launch', '$MOONPAW going live on bonk.fun soon, CA drops in under an hour'],
    urls: ['https://x.com/moonpaw_sol', 'https://t.me/moonpawportal'],
  },
  {
    ticker: 'BASEDOG',
    handle: 'basedogcoin',
    followers: 6_900,
    ageDays: 120,
    minutesAhead: 300,
    lines: ['$BASEDOG fair launch at 18:00 UTC on Clanker. Built on Base 🔵', 'Reminder: $BASEDOG launch at 18:00 UTC, on base'],
    urls: ['https://basedog.xyz'],
  },
  {
    ticker: 'RICHAPE',
    handle: 'richape_official1',
    followers: 140,
    ageDays: 4,
    minutesAhead: 30,
    lines: [
      '$RICHAPE presale LIVE 🚀 send 1 SOL to our wallet to get 2x allocation! guaranteed 50x, only first 100 wallets',
      '$RICHAPE presale ends in 30 mins, DM me to buy before launch',
    ],
    urls: [],
  },
  {
    ticker: 'TOAD',
    handle: 'toadcto',
    followers: 31_000,
    ageDays: 640,
    minutesAhead: 24 * 60 - 60,
    lines: ['$TOAD fair launch tomorrow on pump.fun. Website + TG in bio', '$TOAD launching tomorrow, no presale, LP burns on graduation'],
    urls: ['https://toadcoin.wtf', 'https://t.me/toadcto'],
  },
];

const SHILLERS = ['degenalpha', 'solhunter', 'cryptocowboy', 'memewhale', 'gemscout', 'callerX'];

export class MockLaunchXSource {
  readonly name = 'x-simulator';
  readonly mode = 'mock' as const;
  private readonly started = Date.now();
  private lastPollAt = 0;

  async fetchLatest(): Promise<RawTweet[]> {
    const now = Date.now();
    const first = this.lastPollAt === 0;
    this.lastPollAt = now;
    const rng = mulberry32(hashString(String(Math.floor(now / 15_000))));
    const out: RawTweet[] = [];

    for (const p of CAST) {
      const launchAt = this.started + p.minutesAhead * 60_000;
      if (now > launchAt + 2 * 3_600_000) continue;
      // The project posts on the first poll, then some accounts repeat it.
      const posts = first ? 1 : rng() < 0.35 ? 1 : 0;
      for (let i = 0; i < posts; i++) {
        const own = first || rng() < 0.3;
        const minsLeft = Math.max(0, Math.round((launchAt - now) / 60_000));
        const text = pick(rng, p.lines).replace(/in 10 mins|in 30 mins|in 1 hour/i, minsLeft > 0 ? `in ${minsLeft} mins` : 'now');
        const author: XAuthor = own
          ? { id: p.handle, handle: p.handle, name: p.ticker, followers: p.followers, verified: false, createdAt: new Date(now - p.ageDays * DAY).toISOString() }
          : (() => {
              const h = pick(rng, SHILLERS);
              return { id: h, handle: h, name: h, followers: 500 + Math.floor(rng() * 40_000), verified: rng() < 0.2, createdAt: new Date(now - (60 + rng() * 900) * DAY).toISOString() };
            })();
        out.push({
          id: `mocklaunch-${p.ticker}-${now}-${i}-${Math.floor(rng() * 1e6)}`,
          text: own ? text : `${text} via @${p.handle}`,
          createdAt: new Date(now).toISOString(),
          author,
          urls: p.urls,
        });
      }
    }
    return out;
  }
}
