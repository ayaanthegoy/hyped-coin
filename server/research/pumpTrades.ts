/**
 * pump.fun buyer wallets, free: every buy and sell on the bonding curve emits an Anchor `TradeEvent` in the
 * program's logs ("Program data: <base64>"). We subscribe to those logs on a Solana websocket (logsSubscribe,
 * mentions = the pump.fun program), decode each trade, and keep a per-coin wallet summary for the recorder.
 *
 * Read-only. Pure decoding and the wallet maths are exported for tests.
 */
import WebSocket from 'ws';
import { createHash } from 'node:crypto';
import { createLogger } from '../lib/logger.js';

const log = createLogger('research:trades');

export const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const TRADE_DISC = createHash('sha256').update('event:TradeEvent').digest().subarray(0, 8);
const LAMPORTS = 1e9;

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = '';
  while (n > 0n) {
    s = B58[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = '1' + s;
  }
  return s;
}

export interface TradeEvent {
  mint: string;
  /** SOL moved (excluding fees). */
  sol: number;
  tokens: number;
  isBuy: boolean;
  user: string;
  /** Unix seconds, from the event. */
  ts: number;
  vSol: number;
  vTok: number;
  rSol: number;
}

/** Decode one "Program data:" payload; null if it is not a pump.fun TradeEvent. */
export function decodeTradeEvent(b64: string): TradeEvent | null {
  const b = Buffer.from(b64, 'base64');
  if (b.length < 8 + 32 + 8 + 8 + 1 + 32 + 8 + 8 * 4 || !b.subarray(0, 8).equals(TRADE_DISC)) return null;
  let o = 8;
  const mint = base58(b.subarray(o, o + 32));
  o += 32;
  const sol = Number(b.readBigUInt64LE(o)) / LAMPORTS;
  o += 8;
  const tokens = Number(b.readBigUInt64LE(o)) / 1e6;
  o += 8;
  const isBuy = b[o] === 1;
  o += 1;
  const user = base58(b.subarray(o, o + 32));
  o += 32;
  const ts = Number(b.readBigInt64LE(o));
  o += 8;
  const vSol = Number(b.readBigUInt64LE(o)) / LAMPORTS;
  o += 8;
  const vTok = Number(b.readBigUInt64LE(o)) / 1e6;
  o += 8;
  const rSol = Number(b.readBigUInt64LE(o)) / LAMPORTS;
  return { mint, sol, tokens, isBuy, user, ts, vSol, vTok, rSol };
}

/** Trade events in one transaction's logs (a transaction can hold several trades). */
export function tradesInLogs(logs: string[]): TradeEvent[] {
  const out: TradeEvent[] = [];
  for (const l of logs) {
    if (!l.startsWith('Program data: ')) continue;
    const ev = decodeTradeEvent(l.slice(14));
    if (ev) out.push(ev);
  }
  return out;
}

/** Wallet summary written on each snapshot row (`w`). */
export interface WalletSummary {
  /** Unique buyer wallets so far. */
  ub: number;
  /** Unique seller wallets so far. */
  us: number;
  bSol: number;
  sSol: number;
  /** Share of all SOL bought that came from the 3 biggest buyers (0-1). */
  top3: number;
  /** Buys (not by the creator) in the first 3 slots of trading: snipers / bundles. */
  snipe: number;
  snipeSol: number;
  /** SOL the creator wallet has sold so far. */
  devSold: number;
  /** Buyers that bought many different coins in the last hour (bots). */
  bots: number;
  /** Buyers on the smart-wallet list. */
  smart: number;
}

const SNIPE_SLOTS = 2;

/** Per-coin wallet state, fed every trade for the coin in arrival order. */
export class CoinWallets {
  private readonly bought = new Map<string, number>();
  private readonly sellers = new Set<string>();
  private firstSlot: number | null = null;
  private bSol = 0;
  private sSol = 0;
  private snipe = 0;
  private snipeSol = 0;
  private devSold = 0;
  /** Trades in the last 5 minutes (dashboard volume / buys / sells). */
  private recent: { t: number; sol: number; buy: boolean }[] = [];
  /** Market cap in SOL after the latest trade (standard 1B-token supply). */
  private lastMc: { t: number; mcSol: number; vTokRaw: number } | null = null;

  constructor(private readonly creator: string) {}

  /**
   * In-memory 5-minute trade buffer for the board (volume, buys, sells). Off until after the Study III analysis
   * (BOARD_TRADE_WINDOW=on to enable): a 65-minute local load test peaked at 57% of the 768 MB limit and was still
   * rising, and the buffer is only trimmed past 2,000 trades per coin. Off = nothing stored, the board shows "—".
   */
  static keepRecent = false;

  /** Volume, buys and sells over the last 5 minutes (null while the buffer is off). */
  window(now = Date.now()): { volSol: number; buys: number; sells: number } | null {
    if (!CoinWallets.keepRecent) return null;
    this.recent = this.recent.filter((r) => now - r.t <= 5 * 60_000);
    let volSol = 0;
    let buys = 0;
    let sells = 0;
    for (const r of this.recent) {
      volSol += r.sol;
      if (r.buy) buys++;
      else sells++;
    }
    return { volSol, buys, sells };
  }

  lastMarketCap(): { t: number; mcSol: number; vTokRaw: number } | null {
    return this.lastMc;
  }

  hasBought(wallet: string): boolean {
    return this.bought.has(wallet);
  }

  add(ev: TradeEvent, slot: number, now = Date.now()): void {
    if (this.firstSlot === null) this.firstSlot = slot;
    if (CoinWallets.keepRecent) {
      this.recent.push({ t: now, sol: ev.sol, buy: ev.isBuy });
      if (this.recent.length > 2000) this.recent = this.recent.filter((r) => now - r.t <= 5 * 60_000);
    }
    if (ev.vTok > 0) this.lastMc = { t: now, mcSol: (ev.vSol * 1e9) / ev.vTok, vTokRaw: ev.vTok * 1e6 };
    if (ev.isBuy) {
      this.bSol += ev.sol;
      this.bought.set(ev.user, (this.bought.get(ev.user) ?? 0) + ev.sol);
      if (ev.user !== this.creator && slot <= this.firstSlot + SNIPE_SLOTS) {
        this.snipe++;
        this.snipeSol += ev.sol;
      }
    } else {
      this.sSol += ev.sol;
      this.sellers.add(ev.user);
      if (ev.user === this.creator) this.devSold += ev.sol;
    }
  }

  summary(isBot: (w: string) => boolean, smart: ReadonlySet<string>): WalletSummary {
    const amounts = [...this.bought.values()].sort((a, b) => b - a);
    const top3 = this.bSol > 0 ? amounts.slice(0, 3).reduce((s, x) => s + x, 0) / this.bSol : 0;
    let bots = 0;
    let sm = 0;
    for (const w of this.bought.keys()) {
      if (isBot(w)) bots++;
      if (smart.has(w)) sm++;
    }
    const r = (x: number) => Math.round(x * 1e4) / 1e4;
    return { ub: this.bought.size, us: this.sellers.size, bSol: r(this.bSol), sSol: r(this.sSol), top3: r(top3), snipe: this.snipe, snipeSol: r(this.snipeSol), devSold: r(this.devSold), bots, smart: sm };
  }
}

/** Wallets that bought at least `minCoins` different coins within the last hour are treated as bots. */
export class BotTracker {
  private readonly seen = new Map<string, Map<string, number>>();
  constructor(private readonly minCoins = 20, private readonly windowMs = 3_600_000) {}

  buy(wallet: string, mint: string, t: number): void {
    let m = this.seen.get(wallet);
    if (!m) this.seen.set(wallet, (m = new Map()));
    m.set(mint, t);
  }

  isBot(wallet: string): boolean {
    return (this.seen.get(wallet)?.size ?? 0) >= this.minCoins;
  }

  /** Drop entries older than the window (call every few minutes). */
  sweep(now: number): void {
    for (const [w, m] of this.seen) {
      for (const [mint, t] of m) if (now - t > this.windowMs) m.delete(mint);
      if (!m.size) this.seen.delete(w);
    }
  }

  size(): number {
    return this.seen.size;
  }
}

export interface TradeFeedStats {
  connected: boolean;
  txs: number;
  trades: number;
  reconnects: number;
  lastMessageAt: number | null;
}

/** logsSubscribe client with reconnect. `onTrade` gets every successful pump.fun trade. */
export class PumpTradeFeed {
  private ws: WebSocket | null = null;
  private stopped = false;
  private downSince: number | null = null;
  private watchdog: NodeJS.Timeout | null = null;
  readonly stats: TradeFeedStats = { connected: false, txs: 0, trades: 0, reconnects: 0, lastMessageAt: null };

  constructor(
    private readonly url: string,
    private readonly onTrade: (ev: TradeEvent, slot: number, sig: string) => void,
    private readonly onGap: (fromMs: number, toMs: number) => void,
  ) {}

  start(): void {
    this.stopped = false;
    this.connect();
    // A socket that stays open but goes silent is as bad as a closed one: reconnect after 60 s of silence.
    this.watchdog = setInterval(() => {
      if (this.ws && this.stats.lastMessageAt && Date.now() - this.stats.lastMessageAt > 60_000) {
        log.warn('trade feed silent for 60 s; reconnecting');
        this.ws.terminate();
      }
    }, 15_000);
  }

  stop(): void {
    this.stopped = true;
    if (this.watchdog) clearInterval(this.watchdog);
    this.ws?.close();
  }

  private connect(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.on('open', () => {
      ws.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'logsSubscribe', params: [{ mentions: [PUMP_PROGRAM] }, { commitment: 'confirmed' }] }));
      this.stats.connected = true;
      this.stats.lastMessageAt = Date.now();
      if (this.downSince !== null) {
        this.onGap(this.downSince, Date.now());
        this.downSince = null;
      }
      log.info('trade feed connected');
    });
    ws.on('message', (data) => {
      this.stats.lastMessageAt = Date.now();
      let m: { params?: { result?: { context?: { slot?: number }; value?: { signature: string; err: unknown; logs: string[] } } } };
      try {
        m = JSON.parse(String(data));
      } catch {
        return;
      }
      const v = m.params?.result?.value;
      if (!v || v.err) return; // failed transactions moved nothing
      this.stats.txs++;
      const slot = m.params?.result?.context?.slot ?? 0;
      for (const ev of tradesInLogs(v.logs)) {
        this.stats.trades++;
        try {
          this.onTrade(ev, slot, v.signature);
        } catch (err) {
          log.error(`trade handler: ${(err as Error).message}`);
        }
      }
    });
    const down = (why: string) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stats.connected = false;
      if (this.downSince === null) this.downSince = Date.now();
      if (this.stopped) return;
      this.stats.reconnects++;
      log.warn(`trade feed down (${why}); reconnecting in 3 s`);
      setTimeout(() => this.connect(), 3_000);
    };
    ws.on('close', () => down('closed'));
    ws.on('error', (err) => down(err.message));
  }
}
