/**
 * Token Sales: presales, ICOs, IDOs and IEOs from ICO Drops (icodrops.com).
 *
 * ICO Drops has no public API, so its "Active" and "Upcoming" pages are read
 * as HTML (refreshed every 30 min), and each project's page is read once every
 * 6 h for the round details: price, goal, sale platform (where to buy),
 * unlock / vesting terms, investors and official links.
 *
 * Page layouts change: every field is optional, and a parse failure shows up
 * as an error on the tab instead of fake data.
 */
import type { Launch, LaunchLink, TokenSaleInfo } from '../../shared/types.js';
import type { JsonDb } from '../db/jsonDb.js';
import { RateLimiter } from '../lib/http.js';
import { createLogger } from '../lib/logger.js';
import { scoreTokenSale } from '../security/launchSafety.js';

const log = createLogger('token-sales');

const SITE = 'https://icodrops.com';
const LIST_EVERY_MS = 30 * 60_000;
const DETAIL_EVERY_MS = 6 * 3_600_000;
const DETAILS_PER_CYCLE = 8;
const MAX_PER_LIST = 50;

export interface SaleRow {
  slug: string;
  name: string;
  ticker: string | null;
  round: string;
  raised: string | null;
  valuation: string | null;
  investors: string[];
  ecosystems: string[];
  categories: string[];
  dateText: string | null;
  imageUrl: string | null;
  list: 'active' | 'upcoming';
}

export interface SaleDetail {
  links: LaunchLink[];
  price: string | null;
  goal: string | null;
  platform: string | null;
  vesting: string | null;
  saleUrl: string | null;
  roundDate: string | null;
  roundsCount: number | null;
  description: string | null;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;?/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\\u2019/g, '’');
const clean = (html: string | undefined) => {
  if (!html) return null;
  const s = decode(html.replace(/<div class="Tooltip-Section"[\s\S]*?<\/div>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  return s && s !== '—' && s !== '-' ? s : null;
};
const tooltips = (html: string | undefined) => [...new Set([...(html ?? '').matchAll(/data-tooltip-text="([^"]+)"/g)].map((m) => decode(m[1])))];

/** Parse an ICO Drops list page (Active / Upcoming). */
export function parseList(html: string, list: SaleRow['list']): SaleRow[] {
  const rows: SaleRow[] = [];
  for (const chunk of html.split(/<li class="Tbl-Row Tbl-Row--usual"/).slice(1)) {
    const cell = (name: string) => chunk.match(new RegExp(`Tbl-Row__item--${name}">([\\s\\S]*?)</div>\\s*(?:<div class="Tbl-Row__item|</li>)`))?.[1];
    const slug = chunk.match(/href="\/([a-z0-9-]+)\/"/)?.[1];
    const name = clean(chunk.match(/Cll-Project__name[^"]*">([\s\S]*?)<\/p>/)?.[1]);
    if (!slug || !name) continue;
    // Only token sales and launches, not airdrop / points campaigns.
    if (NOT_A_SALE.test(clean(cell('round')) ?? '')) continue;
    rows.push({
      slug,
      name,
      ticker: clean(chunk.match(/Cll-Project__ticker">([\s\S]*?)<\/p>/)?.[1]),
      round: clean(cell('round')) ?? 'Token sale',
      raised: clean(cell('raised')),
      valuation: clean(cell('pre-valuation')),
      investors: tooltips(cell('investors')),
      ecosystems: tooltips(cell('ecosystem')),
      categories: (clean(cell('categories')) ?? '').split(/,\s*/).filter(Boolean),
      dateText: clean(chunk.match(/Tbl-Row__item--date">\s*<time[^>]*>([\s\S]*?)<\/time>/)?.[1]),
      imageUrl: chunk.match(/data-src="([^"]+)"/)?.[1] ?? null,
      list,
    });
    if (rows.length >= MAX_PER_LIST) break;
  }
  return rows;
}

/** Parse a project page for links and the current round's details. */
export function parseDetail(html: string): SaleDetail {
  const header = html.slice(0, html.indexOf('Project-Page-Rounds') > 0 ? html.indexOf('Project-Page-Rounds') : undefined);
  const links: LaunchLink[] = [];
  const seen = new Set<string>();
  for (const m of header.matchAll(/<a class="capsule[^"]*" href="([^"]+)"[\s\S]*?capsule__text">([^<]+)<\/span>/g)) {
    const label = decode(m[2]).trim();
    if (seen.has(label) || /icodrops|dropstab/i.test(m[1])) continue;
    seen.add(label);
    links.push({ label: label === 'Twitter' ? 'X' : label, url: decode(m[1]) });
  }

  const start = html.indexOf('data-current-round');
  const round = start > 0 ? html.slice(start, start + 12_000) : '';
  const field = (title: string) =>
    clean(round.match(new RegExp(`Rounds-Card-Info-Block__title">${title}</span>[\\s\\S]*?Rounds-Card-Info-Block__value">([\\s\\S]*?)</span>`))?.[1]);
  const roundText = clean(round) ?? '';
  const vesting = roundText.match(/Distribution:\s*(.*?)(?:\s+Source:|$)/)?.[1]?.trim() ?? null;
  const saleUrl = round.match(/Source:[\s\S]{0,200}?href="([^"]+)"/)?.[1] ?? roundText.match(/Source:\s*(https?:\/\/\S+)/)?.[1] ?? null;
  const roundsCount = Number(clean(html)?.match(/In (\d+) rounds?/)?.[1] ?? NaN);

  return {
    links,
    price: field('Price'),
    goal: field('Goal'),
    platform: clean(round.match(/Rounds-Card-Info-Block__title">Platform<\/span>[\s\S]*?investor-name">([\s\S]*?)<\/span>/)?.[1]) ?? field('Platform'),
    vesting: vesting && vesting.length > 3 ? vesting.slice(0, 240) : null,
    saleUrl: saleUrl ? decode(saleUrl) : null,
    roundDate: clean(round.match(/Cpsl-Couple__r-part"[^>]*>([\s\S]*?)<\/time>/)?.[1]),
    roundsCount: Number.isFinite(roundsCount) ? roundsCount : null,
    description: decode(html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? '') || null,
  };
}

const NOT_A_SALE = /retrodrop|airdrop|points|farming|testnet|quest|campaign/i;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "10h left" → end time; "from Nov 14, 2025" / "Oct 05" → start date. */
export function saleDates(text: string | null, now: number): { start: string | null; end: string | null } {
  if (!text) return { start: null, end: null };
  const left = text.match(/(\d+)\s*([dhm])\s*left/i);
  if (left) {
    const ms = Number(left[1]) * ({ d: 86_400_000, h: 3_600_000, m: 60_000 } as const)[left[2].toLowerCase() as 'd' | 'h' | 'm'];
    return { start: null, end: new Date(now + ms).toISOString() };
  }
  const d = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:,\s*(\d{4}))?/i);
  if (d) {
    const month = MONTHS.indexOf(d[1].slice(0, 3).toLowerCase());
    let year = d[3] ? Number(d[3]) : new Date(now).getUTCFullYear();
    let at = Date.UTC(year, month, Number(d[2]), 12);
    if (!d[3] && at < now - 180 * 86_400_000) at = Date.UTC(++year, month, Number(d[2]), 12);
    return { start: new Date(at).toISOString(), end: null };
  }
  return { start: null, end: null };
}

export class TokenSalesTracker {
  private readonly limiter = new RateLimiter(1_500);
  private readonly details = new Map<string, { detail: SaleDetail; at: number }>();
  private rows: SaleRow[] = [];
  private lastList = 0;
  lastError: string | null = null;

  constructor(private readonly db: JsonDb) {}

  private async get(url: string): Promise<string> {
    await this.limiter.acquire();
    const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (HypedCoin Scanner)', accept: 'text/html' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
    return res.text();
  }

  /** Refresh the lists (every 30 min, or when forced) and fetch a few project pages per cycle. */
  async poll(force = false): Promise<number> {
    const now = Date.now();
    if (force || now - this.lastList > LIST_EVERY_MS || !this.rows.length) {
      this.lastList = now;
      try {
        const [active, upcoming] = await Promise.all([this.get(`${SITE}/category/active-ico/`), this.get(`${SITE}/category/upcoming-ico/`)]);
        const rows = [...parseList(active, 'active'), ...parseList(upcoming, 'upcoming')];
        if (!rows.length) throw new Error('ICO Drops layout changed: no projects found on the list pages');
        this.rows = rows;
        this.lastError = null;
      } catch (err) {
        this.lastError = `ICO Drops: ${(err as Error).message}`;
        log.warn(this.lastError);
      }
    }

    // Project pages: missing ones first, then the oldest.
    const due = this.rows
      .filter((r) => now - (this.details.get(r.slug)?.at ?? 0) > DETAIL_EVERY_MS)
      .sort((a, b) => (this.details.get(a.slug)?.at ?? 0) - (this.details.get(b.slug)?.at ?? 0))
      .slice(0, DETAILS_PER_CYCLE);
    for (const r of due) {
      try {
        this.details.set(r.slug, { detail: parseDetail(await this.get(`${SITE}/${r.slug}/`)), at: now });
      } catch (err) {
        log.warn(`ICO Drops page ${r.slug}: ${(err as Error).message}`);
        this.details.set(r.slug, { detail: this.details.get(r.slug)?.detail ?? emptyDetail(), at: now - DETAIL_EVERY_MS + 15 * 60_000 });
      }
    }

    // Rebuild the launch records from the current lists.
    const keep = new Set<string>();
    let created = 0;
    for (const r of this.rows) {
      const id = `token-sale:${r.slug}`;
      keep.add(id);
      if (!this.db.getLaunch(id)) created++;
      this.db.upsertLaunch(this.toLaunch(r, this.details.get(r.slug)?.detail ?? null, now));
    }
    for (const l of this.db.listLaunches()) if (l.kind === 'token-sale' && !keep.has(l.id) && this.rows.length) this.db.deleteLaunch(l.id);
    return created;
  }

  private toLaunch(r: SaleRow, d: SaleDetail | null, now: number): Launch {
    const existing = this.db.getLaunch(`token-sale:${r.slug}`);
    const dates = saleDates(r.dateText, now);
    const roundDates = saleDates(d?.roundDate ?? null, now);
    const page = `${SITE}/${r.slug}/`;
    const platform = d?.platform ?? r.round.match(/\bon\s+(.+)$/i)?.[1] ?? null;
    const links = d?.links ?? [];
    const sale: TokenSaleInfo = {
      round: r.round,
      price: d?.price ?? null,
      goal: d?.goal ?? null,
      raised: r.raised,
      valuation: r.valuation,
      vesting: d?.vesting ?? null,
      categories: r.categories,
      dateText: r.dateText,
    };
    const has = (re: RegExp) => links.some((l) => re.test(l.label));
    return {
      id: `token-sale:${r.slug}`,
      kind: 'token-sale',
      name: r.name,
      ticker: r.ticker,
      chain: r.ecosystems[0] ?? null,
      imageUrl: r.imageUrl,
      description: d?.description ?? null,
      status: r.list === 'active' ? 'sale-open' : 'upcoming',
      // "from …" is when the sale started; only "Xd left" gives an end. A round's own date is only a
      // reliable start for upcoming sales (for open ones it is often the closing date).
      launchAt: dates.start ?? (r.list === 'upcoming' ? roundDates.start : null),
      endsAt: dates.end,
      launchTimeText: r.dateText,
      launchTimeConfidence: dates.start || dates.end ? 'exact' : null,
      platform,
      whereToBuy: [
        ...(d?.saleUrl ? [{ label: `${platform ?? r.round} sale page`, url: d.saleUrl }] : []),
        ...(!d?.saleUrl && platform ? [{ label: `${platform} (search the project there)`, url: page }] : []),
      ],
      links,
      owner: {
        summary: r.investors.length ? `Backed by ${r.investors.slice(0, 3).join(', ')}${r.investors.length > 3 ? '…' : ''}` : 'Team / backers not listed',
        handle: links.find((l) => l.label === 'X')?.url.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]+)/)?.[1] ?? null,
        wallet: null,
        walletUrl: null,
        followers: null,
        verified: false,
        accountAgeDays: null,
        coinsCreated: null,
      },
      backers: r.investors,
      ca: null,
      bondingCurvePct: null,
      marketCapUsd: null,
      sale,
      hype: null,
      topCallers: [],
      posts: [],
      // Scored once the project page has been read (until then the card shows "Scanning…").
      safety: !d
        ? null
        : scoreTokenSale({
            round: r.round,
            platform,
            backers: r.investors,
            vesting: sale.vesting,
            valuation: sale.valuation,
            links: { website: has(/website/i), whitepaper: has(/whitepaper|docs/i), x: has(/^x$/i), community: has(/telegram|discord/i) },
            roundsCount: d.roundsCount,
          }),
      sources: [{ label: 'ICO Drops', url: page }],
      firstSeenAt: existing?.firstSeenAt ?? new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
  }
}

const emptyDetail = (): SaleDetail => ({
  links: [],
  price: null,
  goal: null,
  platform: null,
  vesting: null,
  saleUrl: null,
  roundDate: null,
  roundsCount: null,
  description: null,
});
