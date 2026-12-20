/**
 * Backend entry point: wires sources, providers, worker and API together.
 *
 *   npm run backend     scan loop + API server
 *   npm run scan:once   run a single scan cycle, print the top tokens, exit
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { JsonDb } from './db/jsonDb.js';
import { DexScreenerProvider, MockMetadataProvider, type MetadataProvider } from './enrichment/metadata.js';
import { IngestionService } from './ingestion/ingestionService.js';
import { MockXSource } from './ingestion/sources/mockXSource.js';
import type { XSource } from './ingestion/sources/XSource.js';
import { ApifyXSource } from './ingestion/sources/apifyXSource.js';
import type { ScheduledXSource } from './ingestion/sources/scheduledXSource.js';
import { TwitterApisXSource } from './ingestion/sources/twitterApisXSource.js';
import { XApiClient } from './ingestion/xApiClient.js';
import { PumpfunTracker } from './launch/pumpfun.js';
import { TokenSalesTracker } from './launch/tokenSales.js';
import { LAUNCH_QUERIES, XLaunchTracker } from './launch/xLaunches.js';
import { MockLaunchXSource } from './mock/launches.js';
import { createLogger } from './lib/logger.js';
import { MOCK_ALPHA_CALLERS, MockUniverse } from './mock/universe.js';
import { createApi } from './api.js';
import { TelegramBot } from './alerts/channels.js';
import { AlertEngine } from './alerts/engine.js';
import { LiveSecurityProvider } from './security/providers/liveSecurityProvider.js';
import { MockSecurityProvider } from './security/providers/mockSecurityProvider.js';
import type { SecurityProvider } from './security/providers/SecurityProvider.js';
import { ScannerWorker } from './worker.js';
import { attachHistory } from './history/priceHistory.js';
import { ResearchRecorder } from './research/recorder.js';
import { TelegramListener, channelCards, loadChannels } from './telegram/listener.js';
import { CalledCoinDetails, calledToBoardRow } from './launch/calledCoins.js';
import type { BoardResponse, BoardRow } from '../shared/types.js';
import { CoinWallets } from './research/pumpTrades.js';
import { addPeakAndSignal, checkMarketCap, loadWarningConfig, ObservedPeaks, RelaunchIndex, untestedWarnings } from './launch/boardEnrich.js';
import { canAlert } from './plans.js';
import type { ScanMode } from '../shared/types.js';
import { KIND_MODE } from '../shared/types.js';

const log = createLogger('main');

function bootstrap() {
  const db = new JsonDb(config.dataFile);
  const xClient = config.xBearerToken ? new XApiClient(config.xBearerToken) : null;
  // The universe is only needed for mock sources/providers.
  const universe = config.ingestionMode === 'mock' || config.securityMode === 'mock' ? new MockUniverse() : null;

  // The live X provider (X_PROVIDER). Everything else only sees the shared ScheduledXSource.
  const apify: ScheduledXSource | null =
    config.ingestionMode !== 'live'
      ? null
      : config.xProvider === 'twitterapis'
        ? new TwitterApisXSource({
            apiKey: config.twitterApis.apiKey,
            hashtags: config.hashtags,
            alphaCallers: config.alphaCallers,
            extraQueries: config.apify.extraQueries,
            pollIntervalMs: config.twitterApis.pollIntervalMs,
            maxPages: config.twitterApis.maxPages,
            dailyBudgetUsd: config.twitterApis.dailyBudgetUsd,
            hardCapUsd: config.twitterApis.hardCapUsd,
            costPerCallUsd: config.twitterApis.costPerCallUsd,
            usageFile: config.twitterApis.usageFile,
          })
        : new ApifyXSource({
            token: config.apify.token,
            actorId: config.apify.actorId,
            hashtags: config.hashtags,
            alphaCallers: config.alphaCallers,
            extraQueries: config.apify.extraQueries,
            pollIntervalMs: config.apify.pollIntervalMs,
            maxItems: config.apify.maxItemsPerRun,
            maxChargeUsd: config.apify.maxChargeUsdPerRun,
            reserveUsd: config.apify.reserveUsd,
          });
  if (apify) log.info(`X provider: ${apify.provider}`);
  const sources: XSource[] = apify ? [apify] : [new MockXSource(universe!)];

  const metadata: MetadataProvider = config.ingestionMode === 'live' ? new DexScreenerProvider() : new MockMetadataProvider(universe!);

  const security: SecurityProvider =
    config.securityMode === 'live' ? new LiveSecurityProvider(xClient, config.goplusApiKey) : new MockSecurityProvider(universe!);

  // In mock mode the simulated influencers count as alpha callers.
  const alphaCallers = new Set(config.ingestionMode === 'mock' ? MOCK_ALPHA_CALLERS.map((a) => a.handle.toLowerCase()) : config.alphaCallers);

  const ingestion = new IngestionService(sources, db, alphaCallers, config.hype.mentionRetentionMin * 60_000);

  // Launch Radar. RugCheck / GoPlus are free, so launches always get real on-chain checks.
  const launchSecurity = new LiveSecurityProvider(xClient, config.goplusApiKey);
  const mockLaunches = apify ? null : new MockLaunchXSource();
  const launchTrackers = { pumpfun: new PumpfunTracker(db, launchSecurity, config.launch.pumpfunGraduatingPct) };
  const worker = new ScannerWorker(db, ingestion, metadata, security, config, {
    x: new XLaunchTracker(db, launchSecurity),
    pumpfun: launchTrackers.pumpfun,
    sales: new TokenSalesTracker(db),
    fetchLaunchTweets: (prefetched) => (mockLaunches ? mockLaunches.fetchLatest() : prefetched ? Promise.resolve(prefetched) : ingestion.collect()),
    xError: () => ingestion.getSourceStatus()[0]?.lastError ?? null,
  });

  // The dashboard's interval choice (e.g. Paused) wins over .env after a restart.
  if (apify && db.apifyIntervalSec !== undefined) apify.setIntervalMs(db.apifyIntervalSec * 1000);

  // Free server storage: delete research files already copied off the server. RESEARCH_PRUNE lists
  // name:bytes pairs; a file is deleted only if its size matches exactly (i.e. it is the copy that was pulled).
  for (const item of (process.env.RESEARCH_PRUNE ?? '').split(',').filter(Boolean)) {
    const [name, bytes] = item.split(':');
    if (!/^[\w.-]+$/.test(name)) continue;
    const file = path.join(config.research.dir, name);
    try {
      const size = fs.statSync(file).size;
      if (size === Number(bytes)) {
        fs.unlinkSync(file);
        log.info(`research: pruned ${name} (${size} bytes, copied off the server)`);
      } else log.warn(`research: kept ${name}: size ${size} does not match ${bytes}`);
    } catch {
      log.info(`research: ${name} not present`);
    }
  }

  // Research recorder (backtest evidence). X is only recorded from real scans, never the simulator.
  const recordX = config.research.enabled && Boolean(apify) && config.research.xIntervalSec > 0;
  const recorder = config.research.enabled
    ? new ResearchRecorder(db, launchSecurity, {
        dir: config.research.dir,
        rpcUrl: config.research.solanaRpcUrl,
        pumpfunSampleRate: config.research.pumpfunSampleRate,
        pumpfunMaxTracked: config.research.pumpfunMaxTracked,
        tradesWsUrl: config.research.tradesWsUrl === 'off' ? null : config.research.tradesWsUrl,
        servedKeepDays: config.research.servedKeepDays,
        recordX,
      })
    : null;
  if (recorder) launchTrackers.pumpfun.setFallback(() => recorder.pumpfun.feedCoins());
  // The API's interval logic keeps X scanning at least every RESEARCH_X_INTERVAL_SEC while recording.
  if (recordX) log.info(`research: X scanned at least every ${config.research.xIntervalSec}s for the study (${config.xProvider === 'apify' ? `credit guard: stops below $${config.apify.reserveUsd}` : `daily cap $${config.twitterApis.hardCapUsd}`})`);

  // The Apify run searches for whatever the watched modes need (both query sets when Hype and Launches are both open).
  const launchQueries = config.launch.xQueries.length ? config.launch.xQueries.map((q) => `${q} -filter:retweets`) : LAUNCH_QUERIES;
  worker.on('modes', (modes: Set<ScanMode>) => {
    if (!apify) return;
    const hype = modes.has('hype') || !modes.has('x-launches');
    apify.setSearchTerms([...(hype ? apify.defaultSearchTerms() : []), ...(modes.has('x-launches') ? launchQueries : [])]);
  });

  // Elite users' alerts need their watchlisted coins scanned even when no dashboard is open.
  worker.setBackgroundModes(() => {
    const modes = new Set<ScanMode>();
    if (recordX) modes.add('hype');
    for (const u of db.listUsers()) {
      const prefs = db.getAlertPrefs(u.id);
      if (!canAlert(u) || !prefs || (!prefs.telegramChatId && !prefs.discordWebhook)) continue;
      for (const id of u.watchlist ?? []) {
        const launch = db.getLaunch(id);
        if (launch) modes.add(KIND_MODE[launch.kind]);
        else if (db.getToken(id)) modes.add('hype');
      }
    }
    return modes;
  });

  log.info(`ingestion: ${config.ingestionMode} · security: ${config.securityMode} · scan every ${config.scanIntervalMs / 1000}s · default plan: ${config.plans.defaultPlan}`);
  if (config.ingestionMode === 'live' && config.securityMode === 'mock') {
    log.warn('live tweets with MOCK safety data: safety scores will not reflect real contracts');
  }
  // Alerts for watchlisted coins: checked after every scan cycle.
  let engine: AlertEngine | null = null;
  const telegram = config.alerts.telegramBotToken
    ? new TelegramBot(
        config.alerts.telegramBotToken,
        (userId, chatId) => engine?.linkTelegram(userId, chatId),
        (chatId) => engine?.unlinkTelegramChat(chatId),
      )
    : null;
  engine = new AlertEngine(db, telegram, config.alerts.publicUrl, canAlert);
  const alerts = engine;
  let alerting = false;
  worker.on('update', () => {
    if (alerting) return;
    alerting = true;
    void alerts
      .run()
      .catch((err) => log.error(`alerts: ${(err as Error).message}`))
      .finally(() => (alerting = false));
  });

  if (recorder) worker.on('update', () => recorder.onScan());

  return { db, worker, apify, alerts, telegram, recorder, launchTrackers };
}

async function main() {
  const { db, worker, apify, alerts, telegram, recorder, launchTrackers } = bootstrap();

  if (process.argv.includes('--once')) {
    worker.watch('hype');
    await worker.tick();
    const { stats, tokens } = worker.snapshot('hype');
    console.log(`\n${stats.trackedTokens} tokens · ${stats.highHypeTokens} high hype · ${stats.tweetsPerMinute} tweets/min\n`);
    console.table(
      tokens.slice(0, 15).map((t) => ({
        ticker: t.symbol ?? '?',
        chain: t.chain,
        'tw/min': t.hype.velocity,
        hype: t.hype.hypeScore,
        high: t.hype.isHighHype ? 'YES' : '',
        bots: `${Math.round(t.hype.botRatio * 100)}%`,
        safety: t.safety ? `${t.safety.score} (${t.safety.grade})` : '-',
      })),
    );
    return;
  }

  void telegram?.start();
  recorder?.start();

  let calledDetailsRef: CalledCoinDetails | null = null;
  // Live Telegram listener: public t.me pages, no login. Off unless TELEGRAM_LISTENER=on.
  const tl = config.telegramListener;
  const listener =
    tl.enabled
      ? new TelegramListener({
          showNames: tl.showNames,
          resolve: (a) => recorder?.pumpfun.mintForCurve(a) ?? null,
          safetyOf: (m) => recorder?.pumpfun.safetyGrade(m) ?? null,
          mcOf: (m) => recorder?.pumpfun.mcUsd(m) ?? calledDetailsRef?.list().find((c) => c.mint === m)?.usd_market_cap ?? null,
          record: recorder ? (row) => recorder.store.append('telegram', row) : undefined,
        })
      : null;
  // Reload the last 48 h of calls so a restart doesn't empty the Telegram panels.
  if (listener && recorder) {
    const dir = path.resolve(config.research.dir);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^telegram-\d{4}-\d{2}-\d{2}\.ndjson$/.test(f)).sort().slice(-3) : [];
    const rows: object[] = [];
    for (const f of files)
      for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n'))
        if (line.trim())
          try {
            rows.push(JSON.parse(line));
          } catch {
            /* a half-written last line */
          }
    const n = listener.restore(rows as Parameters<typeof listener.restore>[0]);
    if (n) log.info(`telegram: restored ${n} calls from the last 48 h`);
  }
  // Coins called on Telegram stay on the Pump.fun tab while the recorder follows them (24 h).
  // Called coins the recorder no longer follows (older than 24 h) get their details from DexScreener.
  // (Also coins the recorder holds but can't show, e.g. lost track of after graduation.)
  const fromRecorder = () => (listener && recorder ? recorder.pumpfun.feedCoins(listener.calledMints()) : []);
  const calledDetails =
    listener && recorder
      ? new CalledCoinDetails(() => {
          const shown = new Set(fromRecorder().map((c) => c.mint));
          return listener.calledMints().filter((m) => !shown.has(m));
        })
      : null;
  calledDetails?.start();
  calledDetailsRef = calledDetails;
  // Board 5-minute trade buffer: off until after the Study III analysis (memory; see CoinWallets.keepRecent).
  CoinWallets.keepRecent = process.env.BOARD_TRADE_WINDOW?.trim() === 'on';
  /** The board includes the newest coins up to this cap, plus every graduating, graduated and Telegram-called coin. */
  const BOARD_NEWEST = 150;
  const warningCfg = loadWarningConfig();
  const relaunch = new RelaunchIndex();
  let relaunchBuiltAt = 0;
  let tracked = 0;
  const observedPeaks = new ObservedPeaks();
  const board = (): BoardResponse => {
    const called = listener?.calledMints() ?? [];
    const rows = recorder ? recorder.pumpfun.boardRows({ newest: BOARD_NEWEST, stretchPct: config.launch.pumpfunGraduatingPct, extra: called }) : [];
    const have = new Set(rows.map((r) => r.mint));
    for (const c of calledDetails?.list() ?? []) if (!have.has(c.mint)) rows.push(calledToBoardRow(c));
    if (listener) for (const r of rows) r.telegram = listener.boardFor(r.mint);
    const solUsd = recorder?.pumpfun.solPriceUsd() ?? null;
    const now = Date.now();
    if (recorder && now - relaunchBuiltAt > 30_000) {
      const followed = recorder.pumpfun.feedCoins();
      relaunch.build(followed, now);
      tracked = followed.length;
      observedPeaks.prune(now);
      relaunchBuiltAt = now;
    }
    const out = rows.map((r) => {
      const sig = recorder?.pumpfun.signalFor(r.mint) ?? null;
      const checked = checkMarketCap(r, solUsd);
      const recorded = r.mayhem || !solUsd ? null : (recorder?.pumpfun.peakMcSol(r.mint) ?? 0) * solUsd || null;
      const seen = observedPeaks.update(r.mint, checked.mcUsd, now);
      const row = addPeakAndSignal(checked, Math.max(recorded ?? 0, seen ?? 0) || null, sig);
      const creator = relaunch.creator(r.mint);
      const w = sig?.wallets && !sig.wallets.partial ? sig.wallets : null;
      row.creator = creator;
      row.warnings = untestedWarnings(row, { creator, relaunches: creator ? relaunch.launches(creator, r.name, r.symbol) : 0, sellers: w?.sellers ?? null, buyers: w?.buyers ?? null }, warningCfg);
      return row;
    });
    sampleBoardPriced(out, now);
    return { rows: out, solUsd, generatedAt: new Date().toISOString(), tradeFeed: recorder?.pumpfun.tradeFeedConnected() ?? null, tracked, newestCap: BOARD_NEWEST };
  };
  if (listener && recorder) launchTrackers.pumpfun.setPinned(() => [...fromRecorder(), ...(calledDetails?.list() ?? [])]);
  listener?.start().catch((err) => log.error(`telegram listener failed to start: ${(err as Error).message}`));
  const shippedChannels = loadChannels();

  // Chart history (read-only hooks on the recorder; in memory, nothing written).
  // HISTORY=off starts with collection off; POST /api/admin/history switches it at run time.
  const hist = recorder ? attachHistory(recorder.pumpfun, recorder.store.dir, { enabled: process.env.HISTORY?.trim().toLowerCase() !== 'off', reportMs: Number(process.env.HISTORY_REPORT_SEC) > 0 ? Number(process.env.HISTORY_REPORT_SEC) * 1000 : undefined }) : null;
  // Coins only the board prices (Telegram-called coins from DexScreener): record the market cap the board computes
  // for them, every 3 s, whether or not anyone is viewing (same rows and checks as the board build, nothing else).
  let boardSampledAt = 0;
  const sampleBoardPriced = (rows: BoardRow[], now: number) => {
    if (!hist?.enabled) return;
    boardSampledAt = now;
    for (const r of rows) if (r.source === 'dexscreener' && !(r.mcIssue && !r.mayhem)) hist.boardSample(r.mint, now, r.mcUsd);
  };
  const boardPricedTimer = hist
    ? setInterval(() => {
        const now = Date.now();
        if (now - boardSampledAt < 2_500) return; // the board build just did it
        const followed = (m: string) => !!recorder?.pumpfun.priceInfo(m);
        const solUsd = recorder?.pumpfun.solPriceUsd() ?? null;
        sampleBoardPriced((calledDetails?.list() ?? []).filter((c) => !followed(c.mint)).map((c) => checkMarketCap(calledToBoardRow(c), solUsd)), now);
      }, 3_000)
    : null;
  boardPricedTimer?.unref();
  const app = createApi(db, worker, apify, alerts, telegram, {
    signalFor: (mint) => recorder?.pumpfun.signalFor(mint) ?? null,
    topSignals: (min, limit) => recorder?.pumpfun.topSignals(min, limit) ?? [],
    telegramFor: (mint) => listener?.activityFor(mint) ?? null,
    channelCards: () => listener?.cards() ?? channelCards(shippedChannels, tl.showNames),
    listenerStatus: () => (listener ? listener.stats : null),
    board,
    recent: hist ? (mints) => hist.recent(mints) : undefined,
    historySwitch: hist ? (on) => hist.setEnabled(on) : undefined,
    timing: hist ? (kind, ms) => hist.noteBoard(kind, ms) : undefined,
    coinHistory: hist ? (mint) => hist.coinHistory(mint) : undefined,
  });
  const server = app.listen(config.port, () => log.info(`API listening on http://localhost:${config.port}`));
  worker.start();

  const shutdown = () => {
    log.info('shutting down…');
    worker.stop();
    telegram?.stop();
    void listener?.stop();
    calledDetails?.stop();
    if (boardPricedTimer) clearInterval(boardPricedTimer);
    hist?.stop();
    recorder?.stop();
    db.save();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  log.error(err.stack ?? String(err));
  process.exit(1);
});
