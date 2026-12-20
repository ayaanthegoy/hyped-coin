/**
 * pump.fun research cohort: every new pump.fun coin is followed for 24 hours,
 * whether anyone has the dashboard open or not.
 *
 *   discovery   PumpPortal's free websocket (token creations + migrations)
 *   price       the coin's bonding-curve account, read from Solana RPC
 *               (after graduation: DexScreener)
 *   activity    recent transactions on the curve (Solana RPC), first hour only, in queue order
 *               (Amendment 4: the free endpoint cannot serve every coin to 6 h)
 *   socials     the coin's metadata JSON
 *   safety      RugCheck through the existing provider, scored exactly like
 *               the dashboard's Pump.fun Radar (scorePumpfun)
 *
 * Snapshot cadence: every 60 s for the first hour, then every 5 min to 24 h.
 * A row is written when anything changed, plus fixed checkpoints, so dead
 * coins stay in the data (as losses) instead of disappearing.
 */
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import type { LaunchSafety } from '../../shared/types.js';
import { createLogger } from '../lib/logger.js';
import { scorePumpfun } from '../security/launchSafety.js';
import type { SecurityProvider } from '../security/providers/SecurityProvider.js';
import { scoreSafety } from '../security/safetyScorer.js';
import { PF_HYPE_VERSION, pfHypeV0 } from './pfHypeV0.js';
import { PF_HYPE1_VERSION, pfHypeV1, TIERS, explainTier } from './pfHypeV1.js';
import type { BoardRow, PumpSignal, WalletInfo } from '../../shared/types.js';
import { BotTracker, CoinWallets, PumpTradeFeed, type TradeEvent, type TradeFeedStats } from './pumpTrades.js';
import {
  coinMetadata,
  curveMcapSol,
  curveProgressPct,
  dexQuotes,
  initialVirtualSol,
  isCustomCurve,
  launchMcapSol,
  realSol,
  solUsd,
  type CoinMetadata,
  type CurveState,
  type SolanaRpc,
} from './solana.js';
import type { ResearchStore } from './store.js';

const log = createLogger('research:pumpfun');

const FEED_URL = 'wss://pumpportal.fun/api/data';
const MIN = 60_000;
const HOUR = 60 * MIN;
const TRACK_MS = 24 * HOUR;
const TICK_MS = 5_000;
const CHECKPOINTS = [5 * MIN, 15 * MIN, 30 * MIN, HOUR, 6 * HOUR, 24 * HOUR];
/**
 * Coins below these are not worth an activity / metadata / safety lookup yet. Market cap is checked too
 * because "mayhem mode" coins keep almost no SOL in the curve account.
 */
const ACTIVE_SOL = 0.5;
const ACTIVE_MCAP_SOL = 40;
const SAFETY_MIN_SOL = 2;
const SAFETY_MIN_MCAP_SOL = 60;
/** Activity (transactions per minute) is measured while a coin is this young (Amendment 4; was 6 h). */
const TX_WINDOW_MS = HOUR;
export const PF_SAFETY_VERSION = 'pf-safety-1';

interface Sample {
  t: number;
  rs: number;
  mc: number;
}

/** A followed coin in pump.fun's list shape (see feedCoins). */
export interface FeedCoin {
  mint: string;
  name?: string;
  symbol?: string;
  description?: string;
  image_uri?: string;
  twitter: string | null;
  telegram: string | null;
  website: string | null;
  creator: string;
  created_timestamp: number;
  complete: boolean;
  progressPct: number;
  usd_market_cap?: number;
  bonding_curve: string;
}

interface Coin {
  mint: string;
  curve: string;
  creator: string;
  uri: string | null;
  createdAt: number;
  /** pump.fun "mayhem mode" coin (different curve settings; reported as its own group). */
  mayhem: boolean;
  /** Virtual token reserves before any buy (raw units), to measure curve progress for any curve settings. */
  vTok0: number | null;
  /** Virtual minus real token reserves (fixed for a coin's life), from its first on-chain read. */
  tokOffset?: number | null;
  /** Total token supply (raw units) from the on-chain read (1B tokens for standard and mayhem coins as of Dec 2026). */
  supplyRaw?: number;
  /** When `progress` was last read on chain. */
  progressAt?: number;
  /** Launch values checked against the curve on chain (the feed assumes the standard curve). */
  chainBase?: boolean;
  /** Curve started at a non-standard price (null until read on chain). */
  customCurve?: boolean | null;
  base: Sample;
  hist: Sample[];
  peak: number;
  last: { mc: number; rs: number; st: string; sf: number | null } | null;
  status: 'curve' | 'amm' | 'gone';
  progress: number;
  nextSnapAt: number;
  checkpoints: number;
  /** capped: the lookup returned its 1,000-transaction maximum, so perMin is a lower bound (200+). */
  tx: { t: number; perMin: number; capped?: boolean } | null;
  txCheckedRs: number | null;
  nextTxAt: number;
  meta: CoinMetadata | null;
  metaTried: boolean;
  safety: LaunchSafety | null;
  safetyChecks: number;
  liquidityUsd: number | null;
  /** Coins by this creator when this one launched (as written on the create row); pf-hype-1 input. */
  creatorCoins?: number;
  /** pf-hype-1 history (11 min, so a 5-minute lookback always finds an earlier snapshot); kept apart from v0's `hist`. */
  hist1?: Sample[];
  name?: string | null;
  symbol?: string | null;
}

export interface PumpfunCohortOptions {
  /** 0–1 share of new coins to follow (hash-based, so the sample is unbiased). 1 = all. */
  sampleRate: number;
  maxTracked: number;
  /** Solana websocket for pump.fun trade events (buyer wallets); null = off. */
  tradesWsUrl?: string | null;
}

/**
 * Each wallet's FIRST buy of a coin is written to buyers-*.ndjson (bots re-trade the same coin many times; the first
 * buy is what the smart-wallet list needs), only in the coin's first hour and once its curve passes this %.
 */
const TRADES_MIN_PROGRESS = 10;
const TRADES_BUFFER_MAX = 3_000;

/**
 * Hard limit on one queued job. A request's own timeout normally ends a slow call, but on Day 3 of Study I one
 * activity lookup never settled at all, and because each queue runs one job at a time the whole activity queue
 * waited behind it for nine hours. This limit guarantees a queue always moves on.
 */
const JOB_DEADLINE_MS = 60_000;

export function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`job exceeded ${ms / 1000}s deadline`)), ms);
  });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}

/**
 * Market cap after the latest trade: price from the trade's virtual reserves (right for any starting price,
 * mayhem coins included) times the supply, 1B tokens unless the coin's own supply was read on chain.
 * Checked 18 Dec: 8 mayhem and 4 standard curves all had 1B supply and the standard reserve offset.
 */
export function liveMcSol(c: { supplyRaw?: number }, trade: { mcSol: number } | null): number | null {
  if (!trade) return null;
  return c.supplyRaw ? trade.mcSol * (c.supplyRaw / 1e15) : trade.mcSol;
}

/** pump.fun standard curve: virtual minus real token reserves (1,073,000,000 − 793,100,000 tokens, raw units). */
const STANDARD_TOK_OFFSET = 279_900_000_000_000;

/**
 * Curve progress from the latest trade (seconds old) rather than the last on-chain read (minutes old).
 * Uses the coin's own reserve offset once read on chain; before that, the standard curve's when the starting
 * token reserves match it.
 */
export function liveProgress(c: { vTok0: number | null; tokOffset?: number | null; mayhem: boolean; progressAt?: number }, trade: { t: number; vTokRaw: number } | null): number | null {
  if (!trade || !c.vTok0) return null;
  if (c.progressAt && c.progressAt >= trade.t) return null;
  const standard = Math.abs(c.vTok0 / 1_073_000_000_000_000 - 1) < 0.01;
  const offset = c.tokOffset ?? (standard ? STANDARD_TOK_OFFSET : null);
  if (offset === null || c.vTok0 <= offset) return null;
  return Math.max(0, Math.min(100, (100 * (c.vTok0 - trade.vTokRaw)) / (c.vTok0 - offset)));
}

export class PumpfunCohort {
  private readonly coins = new Map<string, Coin>();
  private ws: WebSocket | null = null;
  private wsDownSince: number | null = null;
  private reconnectDelay = 2_000;
  private timer: NodeJS.Timeout | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private busy = false;
  private ammBusy = false;
  private ammTimer: NodeJS.Timeout | null = null;
  private lagSince: number | null = null;
  private stopped = false;
  private sol: { usd: number; at: number } | null = null;
  private readonly creators = new Map<string, number>();
  private readonly txQueue: string[] = [];
  private readonly metaQueue: string[] = [];
  private readonly safetyQueue: string[] = [];
  readonly stats = { created: 0, followed: 0, skipped: 0, rows: 0, migrated: 0, errors: 0, lastError: null as string | null };
  // Buyer wallets (not persisted: after a restart a coin's wallet summary covers only trades seen since, flagged `wi`).
  private tradeFeed: PumpTradeFeed | null = null;
  private tradeFeedSince = 0;
  private readonly wallets = new Map<string, CoinWallets>();
  private readonly tradeBuf = new Map<string, string[]>();
  private readonly tradeFlushed = new Set<string>();
  private readonly bots = new BotTracker();
  /**
   * Read-only price hooks for the charts' history (server/history/priceHistory.ts). Called with values the recorder
   * already has; they change nothing it writes.
   */
  priceListener: { snapshot(mint: string, t: number, mcSol: number): void; trade(mint: string, t: number, mcSol: number, sol: number): void } | null = null;
  /** Hook failures (caught; never reach the recorder). */
  priceHookErrors = 0;

  /** Run a price hook; any error is counted and logged (throttled), never thrown into the recorder. */
  private priceHook(call: (l: NonNullable<PumpfunCohort['priceListener']>) => void): void {
    const l = this.priceListener;
    if (!l) return;
    try {
      call(l);
    } catch (err) {
      this.priceHookErrors++;
      if (this.priceHookErrors <= 5 || this.priceHookErrors % 1_000 === 0) log.warn(`price history hook failed (${this.priceHookErrors} so far, recording unaffected): ${(err as Error)?.message ?? String(err)}`);
    }
  }
  private smart: ReadonlySet<string> = new Set();
  private tradeRows = 0;
  // Dashboard view of the latest scores (not persisted).
  private readonly live = new Map<string, PumpSignal>();
  private readonly peaks = new Map<string, { score: number; at: string }>();
  private readonly curveToMint = new Map<string, string>();
  private botTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly store: ResearchStore,
    private readonly rpc: SolanaRpc,
    private readonly security: SecurityProvider | null,
    private readonly opts: PumpfunCohortOptions,
  ) {}

  tracked(): number {
    return this.coins.size;
  }

  start(): void {
    this.stopped = false;
    this.restore();
    this.connect();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.ammTimer = setInterval(() => void this.tickAmm(), TICK_MS);
    this.saveTimer = setInterval(() => this.persist(), 5 * MIN);
    void this.drain(this.txQueue, (m) => this.checkTx(m));
    void this.drain(this.metaQueue, (m) => this.loadMeta(m));
    void this.drain(this.safetyQueue, (m) => this.checkSafety(m));
    if (this.opts.tradesWsUrl) {
      this.smart = new Set(this.store.readState<string[]>('smart-wallets.json') ?? []);
      this.tradeFeedSince = Date.now();
      this.tradeFeed = new PumpTradeFeed(
        this.opts.tradesWsUrl,
        (ev, slot) => this.onTrade(ev, slot),
        (from, to) => this.store.gap({ kind: 'feed-down', source: 'trades', from: new Date(from).toISOString(), to: new Date(to).toISOString(), seconds: Math.round((to - from) / 1000) }),
      );
      this.tradeFeed.start();
      this.botTimer = setInterval(() => this.bots.sweep(Date.now()), 5 * MIN);
    }
  }

  tradeStats(): (TradeFeedStats & { rows: number; wallets: number; smartList: number }) | null {
    if (!this.tradeFeed) return null;
    return { ...this.tradeFeed.stats, rows: this.tradeRows, wallets: this.bots.size(), smartList: this.smart.size };
  }

  private onTrade(ev: TradeEvent, slot: number): void {
    const now = Date.now();
    if (ev.isBuy) this.bots.buy(ev.user, ev.mint, now);
    const c = this.coins.get(ev.mint);
    if (!c) return;
    let w = this.wallets.get(c.mint);
    if (!w) this.wallets.set(c.mint, (w = new CoinWallets(c.creator)));
    const firstBuy = ev.isBuy && !w.hasBought(ev.user);
    w.add(ev, slot);
    if (this.priceListener && c.status === 'curve') {
      this.priceHook((l) => {
        const mc = liveMcSol(c, w.lastMarketCap());
        if (mc !== null) l.trade(c.mint, now, mc, ev.sol);
      });
    }
    if (!firstBuy || now - c.createdAt > HOUR) return;
    const row = JSON.stringify({ t: ev.ts * 1000, m: c.mint, w: ev.user, s: Math.round(ev.sol * 1e6) / 1e6, sl: slot });
    if (this.tradeFlushed.has(c.mint)) {
      this.store.appendRaw('buyers', row);
      this.tradeRows++;
      return;
    }
    const buf = this.tradeBuf.get(c.mint) ?? [];
    if (buf.length < TRADES_BUFFER_MAX) buf.push(row);
    this.tradeBuf.set(c.mint, buf);
  }

  /** Once a coin's curve passes TRADES_MIN_PROGRESS in its first hour, write its buffered trades and keep writing. */
  private maybeFlushTrades(c: Coin, now: number): void {
    if (!this.tradeFeed || this.tradeFlushed.has(c.mint)) return;
    if (now - c.createdAt > HOUR) {
      this.tradeBuf.delete(c.mint);
      return;
    }
    if (c.progress < TRADES_MIN_PROGRESS && c.status === 'curve') return;
    this.tradeFlushed.add(c.mint);
    for (const r of this.tradeBuf.get(c.mint) ?? []) {
      this.store.appendRaw('buyers', r);
      this.tradeRows++;
    }
    this.tradeBuf.delete(c.mint);
  }

  private walletInfo(c: Coin): WalletInfo | null {
    const w = this.wallets.get(c.mint)?.summary((x) => this.bots.isBot(x), this.smart);
    if (!w) return null;
    return { buyers: w.ub, sellers: w.us, boughtSol: w.bSol, soldSol: w.sSol, top3Share: w.top3, snipers: w.snipe, sniperSol: w.snipeSol, creatorSoldSol: w.devSold, botBuyers: w.bots, partial: c.createdAt < this.tradeFeedSince };
  }

  private updateLive(c: Coin, now: number, age: number, mc: number, oldScore: number, h1: ReturnType<typeof pfHypeV1>): void {
    const at = new Date(now).toISOString();
    const prev = this.peaks.get(c.mint);
    if (h1.score > 0 && (!prev || h1.score > prev.score)) this.peaks.set(c.mint, { score: h1.score, at });
    // "Why": the tier reached, or the lowest tier not yet reached (what it would take).
    const shown = TIERS.find((t) => t.score === h1.score) ?? [...TIERS].sort((a, b) => a.score - b.score)[0];
    this.live.set(c.mint, {
      score: h1.score,
      version: PF_HYPE1_VERSION,
      why: { tier: shown.score, conditions: explainTier(shown, h1.features) },
      peak: this.peaks.get(c.mint) ?? null,
      oldScore,
      wallets: this.tradeFeed ? this.walletInfo(c) : null,
      marketCapSol: Math.round(mc * 100) / 100,
      bondingPct: Math.round(c.progress * 10) / 10,
      ageMin: Math.round(age / MIN),
      at,
    });
  }

  /** Latest signal for a coin the recorder follows (null if not followed). */
  signalFor(mint: string): PumpSignal | null {
    return this.live.get(mint) ?? null;
  }

  /** Live market cap in USD (latest trade, else latest snapshot); null if unknown. */
  mcUsd(mint: string): number | null {
    const c = this.coins.get(mint);
    const usd = this.sol?.usd;
    if (!c || !usd) return null;
    const trade = c.status === 'curve' ? this.wallets.get(mint)?.lastMarketCap() ?? null : null;
    return (liveMcSol(c, trade) ?? c.last?.mc ?? c.base.mc) * usd;
  }

  /** For the charts' history: when a coin was created, whether it is on the curve, and its price now (SOL). */
  priceInfo(mint: string): { createdAt: number; curve: boolean; mcSol: number } | null {
    const c = this.coins.get(mint);
    if (!c || c.status === 'gone') return null;
    const lastTrade = this.wallets.get(mint)?.lastMarketCap() ?? null;
    const mcSol = (c.status === 'curve' ? liveMcSol(c, lastTrade) : null) ?? c.last?.mc ?? c.base.mc;
    return { createdAt: c.createdAt, curve: c.status === 'curve', mcSol };
  }

  tradeFeedConnected(): boolean | null {
    return this.tradeFeed ? this.tradeFeed.stats.connected : null;
  }

  solPriceUsd(): number | null {
    return this.sol?.usd ?? null;
  }

  /**
   * Rows for the Pump.fun board: the newest coins, coins past STRETCH_PCT on the curve, and coins that graduated,
   * all within the 24 h the recorder follows them, plus any mints in `extra` it still holds.
   */
  boardRows(opts: { newest: number; stretchPct: number; extra?: Iterable<string> }): BoardRow[] {
    const usd = this.sol?.usd ?? null;
    const now = Date.now();
    const all = [...this.coins.values()].filter((c) => c.status !== 'gone');
    const pick = new Map<string, Coin>();
    for (const c of [...all].sort((a, b) => b.createdAt - a.createdAt).slice(0, opts.newest)) pick.set(c.mint, c);
    for (const c of all) if (c.status === 'amm' || (liveProgress(c, this.wallets.get(c.mint)?.lastMarketCap() ?? null) ?? c.progress) >= opts.stretchPct) pick.set(c.mint, c);
    for (const m of opts.extra ?? []) {
      const c = this.coins.get(m);
      if (c && c.status !== 'gone') pick.set(m, c);
    }
    const out: BoardRow[] = [];
    for (const c of pick.values()) {
      const w = this.wallets.get(c.mint);
      const sum = w?.summary((x) => this.bots.isBot(x), this.smart) ?? null;
      const win = w?.window(now) ?? null;
      const lastTrade = w?.lastMarketCap() ?? null;
      // After graduation the price comes from the DEX snapshot, not the last curve trade.
      const mcSol = (c.status === 'curve' ? liveMcSol(c, lastTrade) : null) ?? c.last?.mc ?? c.base.mc;
      const progress = c.status === 'amm' ? 100 : liveProgress(c, lastTrade) ?? c.progress;
      // 5-minute change from the snapshot history (carried forward), against the live value.
      let ref: Sample | null = null;
      for (const h of c.hist1 ?? []) if (h.t <= now - 5 * MIN) ref = h;
      // The feed's launch value assumes the standard 30-SOL start; only trust it once checked on chain.
      if (!ref && now - c.createdAt < 5 * MIN && c.chainBase) ref = c.base;
      const sig = this.live.get(c.mint);
      const partial = c.createdAt < this.tradeFeedSince;
      const sf = c.safety;
      out.push({
        mint: c.mint,
        name: c.name ?? null,
        symbol: c.symbol ?? null,
        image: c.meta?.image ?? null,
        createdAt: c.createdAt,
        createdIsPool: false,
        stage: c.status === 'amm' ? 'graduated' : progress >= opts.stretchPct ? 'stretch' : 'new',
        curvePct: Math.round(progress * 10) / 10,
        mcUsd: usd ? mcSol * usd : null,
        change5m: ref && ref.mc > 0 ? Math.round(((mcSol - ref.mc) / ref.mc) * 1000) / 10 : null,
        vol5mUsd: win && usd ? win.volSol * usd : null,
        buys5m: win?.buys ?? null,
        sells5m: win?.sells ?? null,
        buyers: sum && !partial ? sum.ub : null,
        top3Share: sum && !partial ? sum.top3 : null,
        sniperSol: sum && !partial ? sum.snipeSol : null,
        creatorSoldSol: sum ? sum.devSold : null,
        botShare: sum && sum.ub > 0 ? sum.bots / sum.ub : null,
        creatorCoins: c.creatorCoins ?? this.creators.get(c.creator) ?? null,
        mayhem: c.mayhem,
        socials: { x: c.meta?.twitter ?? null, telegram: c.meta?.telegram ?? null, web: c.meta?.website ?? null },
        socialsKnown: c.metaTried,
        signal: sig ? sig.score : null,
        signalPeak: this.peaks.get(c.mint)?.score ?? null,
        safety: sf && sf.onChain ? { score: sf.score, grade: sf.grade as 'green' | 'yellow' | 'red' } : null,
        telegram: null,
        source: 'recorder',
      });
    }
    return out;
  }

  /** Highest market cap (SOL) recorded for a coin, for the board's drawdown display. Read-only. */
  peakMcSol(mint: string): number | null {
    return this.coins.get(mint)?.peak ?? null;
  }

  /** Safety grade the recorder found for a coin, if checked. */
  safetyGrade(mint: string): 'green' | 'yellow' | 'red' | null {
    return (this.coins.get(mint)?.safety?.grade as 'green' | 'yellow' | 'red' | undefined) ?? null;
  }

  /**
   * The coins this recorder follows, in the shape of pump.fun's coin list, for the Pump.fun tab
   * (pump.fun's own list endpoint was withdrawn). Newest first.
   */
  feedCoins(only?: Iterable<string>): FeedCoin[] {
    const usd = this.sol?.usd ?? null;
    const out: FeedCoin[] = [];
    const list = only ? [...only].map((m) => this.coins.get(m)).filter((c): c is Coin => Boolean(c)) : this.coins.values();
    for (const c of list) {
      if (c.status === 'gone') continue;
      const mc = c.last?.mc ?? c.base.mc;
      out.push({
        mint: c.mint,
        name: c.name ?? undefined,
        symbol: c.symbol ?? undefined,
        description: c.meta?.description ?? undefined,
        image_uri: c.meta?.image ?? undefined,
        twitter: c.meta?.twitter ?? null,
        telegram: c.meta?.telegram ?? null,
        website: c.meta?.website ?? null,
        creator: c.creator,
        created_timestamp: c.createdAt,
        complete: c.status === 'amm',
        progressPct: c.status === 'amm' ? 100 : c.progress,
        usd_market_cap: usd ? mc * usd : undefined,
        bonding_curve: c.curve,
      });
    }
    return out.sort((a, b) => b.created_timestamp - a.created_timestamp);
  }

  /** Mint for a pump.fun bonding-curve address (Telegram calls sometimes post the curve). */
  mintForCurve(curve: string): string | null {
    return this.curveToMint.get(curve) ?? null;
  }

  /** Coins scoring at least `min` right now (scored within the last 10 minutes), strongest and newest first. */
  topSignals(min = 80, limit = 30): { mint: string; name: string | null; symbol: string | null; signal: PumpSignal }[] {
    const now = Date.now();
    const out: { mint: string; name: string | null; symbol: string | null; signal: PumpSignal }[] = [];
    for (const [mint, sig] of this.live) {
      if (sig.score < min || now - Date.parse(sig.at) > 10 * MIN) continue;
      const c = this.coins.get(mint);
      out.push({ mint, name: c?.name ?? null, symbol: c?.symbol ?? null, signal: sig });
    }
    return out.sort((a, b) => b.signal.score - a.signal.score || a.signal.ageMin - b.signal.ageMin).slice(0, limit);
  }

  private forgetTrades(mint: string): void {
    this.live.delete(mint);
    this.peaks.delete(mint);
    this.wallets.delete(mint);
    this.tradeBuf.delete(mint);
    this.tradeFlushed.delete(mint);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.ammTimer) clearInterval(this.ammTimer);
    if (this.saveTimer) clearInterval(this.saveTimer);
    if (this.botTimer) clearInterval(this.botTimer);
    this.tradeFeed?.stop();
    this.ws?.close();
    this.persist();
  }

  // ── Discovery ─────────────────────────────────────────────

  private connect(): void {
    if (this.stopped) return;
    const ws = new WebSocket(FEED_URL);
    this.ws = ws;
    ws.on('open', () => {
      if (this.wsDownSince) {
        const now = Date.now();
        this.store.gap({ kind: 'feed-down', source: 'pumpportal', from: new Date(this.wsDownSince).toISOString(), to: new Date(now).toISOString(), seconds: Math.round((now - this.wsDownSince) / 1000) });
        this.wsDownSince = null;
      }
      this.reconnectDelay = 2_000;
      ws.send(JSON.stringify({ method: 'subscribeNewToken' }));
      ws.send(JSON.stringify({ method: 'subscribeMigration' }));
      log.info('new-coin feed connected');
    });
    ws.on('message', (data) => {
      try {
        this.onMessage(JSON.parse(String(data)));
      } catch {
        /* ignore malformed frames */
      }
    });
    ws.on('error', (err) => log.warn(`feed error: ${err.message}`));
    ws.on('close', () => {
      if (this.stopped) return;
      this.wsDownSince ??= Date.now();
      log.warn(`feed closed; reconnecting in ${this.reconnectDelay / 1000}s`);
      setTimeout(() => this.connect(), this.reconnectDelay);
      this.reconnectDelay = Math.min(60_000, this.reconnectDelay * 2);
    });
  }

  private onMessage(m: Record<string, unknown>): void {
    if (m.txType === 'create' && typeof m.mint === 'string' && typeof m.bondingCurveKey === 'string') {
      // Only pump.fun's own launchpad (the feed can also carry other launchpads with other account layouts).
      if (m.pool !== undefined && m.pool !== 'pump') return;
      this.stats.created++;
      if (!sampled(m.mint, this.opts.sampleRate) || this.coins.size >= this.opts.maxTracked) {
        this.stats.skipped++;
        return;
      }
      const now = Date.now();
      const mc = Number(m.marketCapSol) || 0;
      const rs = Number(m.solAmount) || 0;
      const creator = String(m.traderPublicKey ?? '');
      this.creators.set(creator, (this.creators.get(creator) ?? 0) + 1);
      const coin: Coin = {
        creatorCoins: this.creators.get(creator),
        name: typeof m.name === 'string' ? m.name.slice(0, 60) : null,
        symbol: typeof m.symbol === 'string' ? m.symbol.slice(0, 20) : null,
        mint: m.mint,
        curve: m.bondingCurveKey,
        creator,
        uri: typeof m.uri === 'string' ? m.uri : null,
        createdAt: now,
        mayhem: Boolean(m.is_mayhem_mode),
        vTok0: Number.isFinite(Number(m.vTokensInBondingCurve)) ? (Number(m.vTokensInBondingCurve) + (Number(m.initialBuy) || 0)) * 1e6 : null,
        base: { t: now, rs, mc },
        hist: [{ t: now, rs, mc }],
        peak: mc,
        last: null,
        status: 'curve',
        progress: 0,
        nextSnapAt: now + MIN,
        checkpoints: 0,
        tx: null,
        txCheckedRs: null,
        nextTxAt: now + 2 * MIN,
        meta: null,
        metaTried: false,
        safety: null,
        safetyChecks: 0,
        liquidityUsd: null,
      };
      this.coins.set(m.mint, coin);
      this.curveToMint.set(m.bondingCurveKey, m.mint);
      this.stats.followed++;
      this.store.append('pumpfun', {
        ev: 'create',
        t: new Date(now).toISOString(),
        mint: m.mint,
        name: m.name ?? null,
        symbol: m.symbol ?? null,
        creator,
        creatorCoins: this.creators.get(creator),
        curve: m.bondingCurveKey,
        mc: round(mc, 4),
        devBuySol: round(rs, 4),
        mayhem: Boolean(m.is_mayhem_mode),
      });
    } else if (m.txType === 'migrate' && typeof m.mint === 'string') {
      const c = this.coins.get(m.mint);
      if (c && c.status === 'curve') {
        c.status = 'amm';
        c.progress = 100;
        c.nextSnapAt = Date.now();
        this.stats.migrated++;
      }
    }
  }

  // ── Snapshot loop ─────────────────────────────────────────

  /**
   * Bonding-curve snapshots (Solana RPC only). Graduated coins and the SOL price come from DexScreener in
   * their own loop (tickAmm), so a slow or failing DexScreener can no longer hold up curve snapshots
   * (it did on Day 1, 20:16-21:09 UTC).
   */
  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const now = Date.now();
      const due = [...this.coins.values()].filter((c) => c.nextSnapAt <= now && c.status !== 'amm');
      this.trackLag(due, now);
      for (let i = 0; i < due.length && i < 1_000; i += 100) await this.snapCurves(due.slice(i, i + 100), now);
    } catch (err) {
      this.fail(err);
    } finally {
      this.busy = false;
    }
  }

  private async tickAmm(): Promise<void> {
    if (this.ammBusy) return;
    this.ammBusy = true;
    try {
      const now = Date.now();
      await this.refreshSol(now);
      const amm = [...this.coins.values()].filter((c) => c.nextSnapAt <= now && c.status === 'amm');
      for (let i = 0; i < amm.length && i < 300; i += 30) await this.snapAmm(amm.slice(i, i + 30), now);
    } catch (err) {
      this.fail(err);
    } finally {
      this.ammBusy = false;
    }
  }

  /** Log a snapshot-lag gap while curve snapshots run more than 3 minutes behind schedule. */
  private trackLag(due: Coin[], now: number): void {
    const worst = due.reduce((m, c) => Math.max(m, now - c.nextSnapAt), 0);
    if (worst > 3 * MIN) {
      if (!this.lagSince) log.warn(`curve snapshots ${Math.round(worst / 1000)}s behind schedule`);
      this.lagSince ??= now - worst;
    } else if (this.lagSince && worst < MIN) {
      this.store.gap({ kind: 'snapshot-lag', source: 'pumpfun', from: new Date(this.lagSince).toISOString(), to: new Date(now).toISOString(), seconds: Math.round((now - this.lagSince) / 1000) });
      this.lagSince = null;
    }
  }

  private async refreshSol(now: number): Promise<void> {
    if (this.sol && now - this.sol.at < 5 * MIN) return;
    try {
      const usd = await solUsd();
      if (usd) this.sol = { usd, at: now };
    } catch (err) {
      this.fail(err);
    }
  }

  private async snapCurves(batch: Coin[], now: number): Promise<void> {
    let states;
    try {
      states = await this.rpc.curves(batch.map((c) => c.curve));
    } catch (err) {
      this.fail(err);
      return;
    }
    batch.forEach((c, i) => {
      const s = states[i];
      if (!s) {
        c.status = 'gone';
        this.record(c, now, c.last?.mc ?? c.base.mc, c.last?.rs ?? c.base.rs);
        return;
      }
      if (s.complete) {
        c.status = 'amm';
        c.progress = 100;
        c.nextSnapAt = now; // price it from the DEX on the next tick
        return;
      }
      const mc = curveMcapSol(s);
      if (mc === null) return;
      if (!c.chainBase) this.fixLaunch(c, s, now);
      c.status = 'curve';
      c.tokOffset = s.virtualTokenReserves - s.realTokenReserves;
      c.supplyRaw = s.tokenTotalSupply;
      c.progress = curveProgressPct(s, c.vTok0);
      c.progressAt = now;
      this.record(c, now, mc, realSol(s));
    });
  }

  /**
   * First on-chain read: rebuild the launch market cap from the curve itself. Most coins now start
   * at a custom price (often far below, sometimes far above, the standard 30-SOL curve the feed
   * assumes), which would otherwise look like an instant crash or pump in the 5-minute ratio
   * (and can fire a false hype signal). Every coin's starting reserves are logged ("launch" rows).
   */
  private fixLaunch(c: Coin, s: CurveState, now: number): void {
    c.chainBase = true;
    c.customCurve = isCustomCurve(s);
    const launchMc = launchMcapSol(s, c.base.rs);
    if (launchMc === null) return;
    const feedMc = c.base.mc;
    const corrected = Math.abs(launchMc / Math.max(feedMc, 1e-9) - 1) > 0.02;
    if (corrected) {
      c.base = { ...c.base, mc: launchMc };
      c.hist = c.hist.map((h) => (h.t === c.base.t ? { ...h, mc: launchMc } : h));
    }
    if (c.customCurve || corrected) {
      this.store.append('pumpfun', {
        ev: 'launch',
        t: new Date(now).toISOString(),
        mint: c.mint,
        feedMc: round(feedMc, 4),
        launchMc: round(launchMc, 4),
        vSol0: round(initialVirtualSol(s) / 1e9, 4),
        custom: c.customCurve ? 1 : 0,
      });
    }
  }

  private async snapAmm(batch: Coin[], now: number): Promise<void> {
    let quotes;
    try {
      quotes = await dexQuotes('solana', batch.map((c) => c.mint));
    } catch (err) {
      this.fail(err);
      return;
    }
    for (const c of batch) {
      const q = quotes.get(c.mint);
      const usd = this.sol?.usd;
      if (q?.marketCapUsd && usd) {
        c.liquidityUsd = q.liquidityUsd;
        this.record(c, now, q.marketCapUsd / usd, c.last?.rs ?? 0);
      } else {
        // Not indexed yet: carry the last value forward and try again soon.
        this.record(c, now, c.last?.mc ?? c.peak, c.last?.rs ?? 0);
      }
    }
  }

  /** Update a coin's state at `now`, score it, and write a row if anything changed or a checkpoint passed. */
  private record(c: Coin, now: number, mc: number, rs: number): void {
    this.priceHook((l) => l.snapshot(c.mint, now, mc));
    const age = now - c.createdAt;
    c.hist.push({ t: now, rs, mc });
    c.hist = c.hist.filter((h) => now - h.t <= 6 * MIN);
    c.peak = Math.max(c.peak, mc);

    const ref = c.hist.find((h) => now - h.t >= 4 * MIN) ?? (age < 5 * MIN ? c.base : c.hist[0]);
    const features = {
      inflowSol5m: rs - ref.rs,
      mcapRatio5m: ref.mc > 0 ? mc / ref.mc : 1,
      bondingPctPerMin: c.status === 'curve' ? c.progress / Math.max(1, age / MIN) : 0,
      txPerMin: c.tx && now - c.tx.t <= 15 * MIN ? c.tx.perMin : null,
      socials: c.meta ? [c.meta.website, c.meta.telegram, c.meta.twitter].filter(Boolean).length : null,
      drawdownFromPeak: c.peak > 0 ? 1 - mc / c.peak : 0,
    };
    const hype = pfHypeV0(features);
    c.hist1 = [...(c.hist1 ?? []), { t: now, rs, mc }].filter((h) => now - h.t <= 11 * MIN);
    // pf-hype-1: same inputs as the offline backtest (scripts/lib/pfhype1Offline.ts), values k minutes ago carried forward.
    const hype1 = pfHypeV1({
      ageMs: age,
      rs,
      mc,
      peak: c.peak,
      progress: c.progress,
      status: c.status,
      txPerMin: features.txPerMin,
      txCapped: features.txPerMin !== null && !!c.tx?.capped,
      socials: features.socials,
      mayhem: c.mayhem,
      devBuySol: c.base.rs,
      creatorCoins: c.creatorCoins ?? this.creators.get(c.creator) ?? 1,
      at: (msAgo) => {
        // Last snapshot at or before then; the launch values if the coin is younger; if history is missing
        // (e.g. just after a restart), the oldest snapshot kept, so a gap never looks like a jump from launch.
        let s: Sample | null = null;
        for (const h of c.hist1 ?? []) if (h.t <= now - msAgo) s = h;
        return s ?? (age < msAgo ? c.base : (c.hist1?.[0] ?? c.base));
      },
    });

    this.updateLive(c, now, age, mc, hype.score, hype1);

    let checkpoint: string | null = null;
    while (c.checkpoints < CHECKPOINTS.length && age >= CHECKPOINTS[c.checkpoints]) {
      checkpoint = label(CHECKPOINTS[c.checkpoints]);
      c.checkpoints++;
    }
    const sf = c.safety?.score ?? null;
    const changed =
      !c.last ||
      Math.abs(mc - c.last.mc) / Math.max(c.last.mc, 1e-9) > 0.005 ||
      Math.abs(rs - c.last.rs) > 0.001 ||
      c.last.st !== c.status ||
      c.last.sf !== sf;

    if (changed || checkpoint) {
      const usd = this.sol?.usd ?? null;
      this.store.append('pumpfun', {
        t: new Date(now).toISOString(),
        mint: c.mint,
        age: Math.round(age / 1000),
        st: c.status,
        mh: c.mayhem ? 1 : 0,
        mc: round(mc, 4),
        mcUsd: usd ? Math.round(mc * usd) : null,
        solUsd: usd,
        rs: round(rs, 4),
        bp: round(c.progress, 1),
        liq: c.liquidityUsd,
        tx: features.txPerMin,
        ...(features.txPerMin !== null && c.tx?.capped ? { txc: 1 } : {}),
        soc: features.socials,
        hype: hype.score,
        hc: hype.components,
        hv: PF_HYPE_VERSION,
        hype1: hype1.score,
        hv1: PF_HYPE1_VERSION,
        ...(this.tradeFeed
          ? {
              w: this.wallets.get(c.mint)?.summary((x) => this.bots.isBot(x), this.smart) ?? null,
              ...(c.createdAt < this.tradeFeedSince ? { wi: 1 } : {}),
            }
          : {}),
        sf,
        sg: c.safety?.grade ?? null,
        sv: c.safety ? PF_SAFETY_VERSION : null,
        ...(checkpoint ? { cp: checkpoint } : {}),
      });
      this.stats.rows++;
      c.last = { mc, rs, st: c.status, sf };
    }

    // Queue enrichment for coins that show real activity.
    if (rs >= ACTIVE_SOL || mc >= ACTIVE_MCAP_SOL) {
      if (!c.metaTried && c.uri && !this.metaQueue.includes(c.mint)) this.metaQueue.push(c.mint);
      if (now >= c.nextTxAt && (c.txCheckedRs !== rs || c.mayhem) && age < TX_WINDOW_MS && !this.txQueue.includes(c.mint)) this.txQueue.push(c.mint);
    }
    const safetyDue = (c.safetyChecks === 0 && age >= 5 * MIN) || (c.safetyChecks === 1 && age >= 30 * MIN);
    if (this.security && (rs >= SAFETY_MIN_SOL || mc >= SAFETY_MIN_MCAP_SOL) && safetyDue && !this.safetyQueue.includes(c.mint)) this.safetyQueue.push(c.mint);

    this.maybeFlushTrades(c, now);
    if (age >= TRACK_MS) {
      this.coins.delete(c.mint);
      this.curveToMint.delete(c.curve);
      this.forgetTrades(c.mint);
      return;
    }
    c.nextSnapAt = now + (age < HOUR ? MIN : 5 * MIN);
  }

  // ── Enrichment queues ─────────────────────────────────────

  private async drain(queue: string[], fn: (mint: string) => Promise<void>): Promise<void> {
    while (!this.stopped) {
      const mint = queue.shift();
      if (!mint) {
        await new Promise((r) => setTimeout(r, 1_000));
        continue;
      }
      if (queue.length > 500) queue.splice(0, queue.length - 500); // keep the newest work if we fall behind
      try {
        await withDeadline(fn(mint), JOB_DEADLINE_MS);
      } catch (err) {
        this.fail(err);
      }
    }
  }

  private async checkTx(mint: string): Promise<void> {
    const c = this.coins.get(mint);
    if (!c || Date.now() - c.createdAt >= TX_WINDOW_MS) return;
    const { count, capped } = await this.rpc.recentTxCount(c.curve, 300);
    const now = Date.now();
    c.tx = { t: now, perMin: Math.round((count / 5) * 10) / 10, ...(capped ? { capped: true } : {}) };
    c.txCheckedRs = c.last?.rs ?? null;
    c.nextTxAt = now + 2 * MIN;
  }

  private async loadMeta(mint: string): Promise<void> {
    const c = this.coins.get(mint);
    if (!c || c.metaTried || !c.uri) return;
    c.metaTried = true;
    try {
      c.meta = await coinMetadata(c.uri);
    } catch {
      c.meta = null;
    }
  }

  private async checkSafety(mint: string): Promise<void> {
    const c = this.coins.get(mint);
    if (!c || !this.security) return;
    c.safetyChecks++;
    const facts = await this.security.getFacts({ id: `pumpfun:${mint}`, chain: 'solana', address: mint, projectHandle: null, excludeHolders: [c.curve] });
    const onChain = scoreSafety(facts, 'live');
    const tw = c.meta?.twitter ?? null;
    c.safety = scorePumpfun(
      {
        graduated: c.status === 'amm',
        hasWebsite: Boolean(c.meta?.website),
        hasTelegram: Boolean(c.meta?.telegram),
        hasOwnX: Boolean(tw && !/\/status\//.test(tw)),
        borrowedTweet: tw && /\/status\//.test(tw) ? tw : null,
        coinsByCreator: this.creators.get(c.creator) ?? 1,
      },
      onChain,
    );
    c.nextSnapAt = Date.now(); // record the new score promptly
  }

  // ── Persistence ───────────────────────────────────────────

  private persist(): void {
    try {
      this.store.writeState('pumpfun-cohort.json', { savedAt: Date.now(), coins: [...this.coins.values()], creators: [...this.creators] });
    } catch (err) {
      this.fail(err);
    }
  }

  private restore(): void {
    const s = this.store.readState<{ savedAt: number; coins: Coin[]; creators: [string, number][] }>('pumpfun-cohort.json');
    if (!s) return;
    const now = Date.now();
    for (const [k, v] of s.creators ?? []) this.creators.set(k, v);
    for (const c of s.coins ?? []) {
      if (now - c.createdAt >= TRACK_MS) continue;
      c.nextSnapAt = now;
      c.hist = [];
      c.mayhem ??= false;
      c.vTok0 ??= null;
      this.coins.set(c.mint, c);
      this.curveToMint.set(c.curve, c.mint);
    }
    log.info(`resumed ${this.coins.size} coins from the last run`);
  }

  private fail(err: unknown): void {
    this.stats.errors++;
    this.stats.lastError = (err as Error).message;
    if (this.stats.errors % 20 === 1) log.warn(`(${this.stats.errors} errors so far) ${this.stats.lastError}`);
  }
}

/** Deterministic, unbiased sampling by hashing the mint address. */
export function sampled(mint: string, rate: number): boolean {
  if (rate >= 1) return true;
  if (rate <= 0) return false;
  return createHash('sha1').update(mint).digest().readUInt32BE(0) / 0xffffffff < rate;
}

function label(ms: number): string {
  return ms >= HOUR ? `${ms / HOUR}h` : `${ms / MIN}m`;
}

function round(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
