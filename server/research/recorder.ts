/**
 * Research recorder: collects the evidence for the backtest (docs/study-protocol.md).
 * Runs inside the backend, independent of whether any dashboard is open.
 */
import type { JsonDb } from '../db/jsonDb.js';
import { createLogger } from '../lib/logger.js';
import type { SecurityProvider } from '../security/providers/SecurityProvider.js';
import { PumpfunCohort } from './pumpfunCohort.js';
import { SolanaRpc } from './solana.js';
import { ResearchStore } from './store.js';
import { XCohort } from './xCohort.js';

const log = createLogger('research');

export interface RecorderOptions {
  dir: string;
  rpcUrl: string;
  pumpfunSampleRate: number;
  pumpfunMaxTracked: number;
  /** Solana websocket for pump.fun trade events (buyer wallets); null = off. */
  tradesWsUrl: string | null;
  /** See ResearchStore: delete downloaded day files older than this (0 = never). */
  servedKeepDays: number;
  /** Only with real X data: never record the simulator's fictional tokens. */
  recordX: boolean;
}

export class ResearchRecorder {
  readonly store: ResearchStore;
  readonly pumpfun: PumpfunCohort;
  readonly x: XCohort | null;
  private statusTimer: NodeJS.Timeout | null = null;

  constructor(db: JsonDb, security: SecurityProvider | null, opts: RecorderOptions) {
    this.store = new ResearchStore(opts.dir, 90, opts.servedKeepDays);
    this.pumpfun = new PumpfunCohort(this.store, new SolanaRpc(opts.rpcUrl), security, {
      sampleRate: opts.pumpfunSampleRate,
      maxTracked: opts.pumpfunMaxTracked,
      tradesWsUrl: opts.tradesWsUrl,
    });
    this.x = opts.recordX ? new XCohort(db, this.store) : null;
  }

  start(): void {
    this.store.start();
    this.pumpfun.start();
    this.statusTimer = setInterval(() => this.writeStatus(), 60_000);
    log.info(`recording to ${this.store.dir} (pump.fun${this.x ? ' + X' : ''})`);
    // Study start (protocol amendment 2): written once, never overwritten.
    const start = process.env.RESEARCH_STUDY_START?.trim();
    if (start && !this.store.readState('study-start.json')) {
      if (Number.isNaN(Date.parse(start))) log.warn(`RESEARCH_STUDY_START is not a date: "${start}"`);
      else {
        this.store.writeState('study-start.json', { start: new Date(start).toISOString(), recordedAt: new Date().toISOString(), protocol: 'amendment-2' });
        log.info(`study start recorded: ${new Date(start).toISOString()}`);
      }
    }
  }

  stop(): void {
    if (this.statusTimer) clearInterval(this.statusTimer);
    this.pumpfun.stop();
    this.writeStatus();
    this.store.stop();
  }

  /** Hook for the worker's 'update' event. */
  onScan(): void {
    void this.x?.onUpdate();
  }

  private lastLog = 0;

  private writeStatus(): void {
    const status = {
      t: new Date().toISOString(),
      pumpfun: { tracking: this.pumpfun.tracked(), ...this.pumpfun.stats },
      trades: this.pumpfun.tradeStats(),
      x: this.x ? { tracking: this.x.size(), ...this.x.stats } : null,
    };
    this.store.writeState('status.json', status);
    if (Date.now() - this.lastLog >= 10 * 60_000) {
      this.lastLog = Date.now();
      log.info(
        `pump.fun: ${status.pumpfun.tracking} tracked, ${status.pumpfun.followed} followed, ${status.pumpfun.rows} rows, ${status.pumpfun.errors} errors` +
          (status.trades ? ` · trades: ${status.trades.trades} seen, ${status.trades.rows} rows, ${status.trades.connected ? 'connected' : 'DOWN'}` : '') +
          (status.x ? ` · X: ${status.x.tracking} tracked, ${status.x.rows} rows` : ''),
      );
    }
  }
}
