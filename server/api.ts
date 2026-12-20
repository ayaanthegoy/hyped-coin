/**
 * HTTP API for the dashboard.
 *
 *   GET /api/health            liveness + mode info
 *   GET /api/plan              the visitor's plan: modes they can open, alerts on/off, upgrade link
 *   GET /api/feed?mode=        snapshot for one scan mode (polling fallback for the stream)
 *        &chain=solana|base|ethereum  &highHype=1  &minSafety=0..100
 *   GET /api/tokens/:id        one token + its most recent mentions
 *   GET /api/stream?mode=      Server-Sent Events: pushes a fresh snapshot of that mode every scan cycle
 *   GET /api/settings/interval  current Apify run interval
 *   POST /api/settings/interval { intervalSeconds }  change it at runtime (0 = pause)
 *   POST /api/scan { mode }    "Scan now": start an Apify run immediately (simulator / free launch sources: run one cycle)
 *   GET /api/settings/mode?mode=  whether that mode uses (paid) live X scans
 *   POST /api/admin/plan { account, plan }  set an account's plan (Authorization: Bearer ADMIN_TOKEN)
 *   POST /api/admin/history { on }          chart history collection on/off at run time (same token)
 *   POST /api/stripe/webhook   Stripe events: unlock / re-lock plans automatically (signed with STRIPE_WEBHOOK_SECRET)
 *   GET/POST /api/settings/interval  the signed-in user's own X auto-scan choice
 *   GET /api/launches/:id      one launch with all of its posts
 *   GET /api/gas               network fee snapshot (Ethereum, Base, Solana), cached 30 s
 *   POST /api/auth/nonce { chain, address }                 wallet login step 1: message to sign
 *   POST /api/auth/verify { chain, address, signature, walletName }  step 2: check it, start a session
 *   GET /api/auth/me           the signed-in account (401 if none)
 *   POST /api/auth/logout      end the session
 *   GET/PUT /api/watchlist { ids }  the signed-in user's starred launches / tokens
 *   GET/PUT /api/alerts        alert channels + rules; POST /api/alerts/telegram-link, POST /api/alerts/test
 *
 * Each dashboard picks its own mode; the worker scans the modes being watched.
 * Modes and alerts outside the visitor's plan are locked (see plans.ts).
 *
 * In production (after `npm run build`) it also serves the dashboard from /dist.
 */
import type { HistoryResponse, RecentResponse } from './history/priceHistory.js';
import express, { type Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FeedSnapshot, LaunchDetail, ScanIntervalSettings, ScanMode, ScanModeSettings, ScanNowResponse, TokenDetail } from '../shared/types.js';
import type { BoardResponse, ChannelTrustCard, Launch, PumpSignal, SignalRow, TelegramActivity, Token } from '../shared/types.js';
import type { AuthChallenge, AuthSession } from '../shared/types.js';
import type { Plan, UserAccount } from '../shared/types.js';
import { CHAINS, KIND_MODE, modePlan, PLAN_LABEL, PLAN_MODES, PLANS, SCAN_MODES } from '../shared/types.js';
import { canAlert, canOpen, canSeeSafety, planInfo, planOf } from './plans.js';
import { parseLinkPlans, SignatureError, StripeBilling, verifyStripeSignature } from './billing/stripe.js';
import { AuthError, AuthService, clearSessionCookie, readCookie, SESSION_COOKIE, sessionCookie } from './auth/authService.js';
import { config, MIN_APIFY_INTERVAL_SECONDS } from './config.js';
import type { JsonDb } from './db/jsonDb.js';
import type { ScheduledXSource } from './ingestion/sources/scheduledXSource.js';
import { getGas } from './gas.js';
import { createLogger } from './lib/logger.js';
import type { TelegramBot } from './alerts/channels.js';
import type { AlertEngine } from './alerts/engine.js';
import type { ScannerWorker } from './worker.js';
import { SERVED_FILE } from './research/store.js';

const log = createLogger('api');

function applyFilters(snapshot: FeedSnapshot, req: Request): FeedSnapshot {
  const chain = String(req.query.chain ?? '');
  const highHype = req.query.highHype === '1' || req.query.highHype === 'true';
  const minSafety = Number(req.query.minSafety ?? 0);

  const tokens = snapshot.tokens.filter(
    (t) =>
      (!CHAINS.includes(chain as never) || t.chain === chain) &&
      (!highHype || t.hype.isHighHype) &&
      (!minSafety || (t.safety?.score ?? 0) >= minSafety),
  );
  return { ...snapshot, tokens };
}

const MAX_APIFY_INTERVAL_SECONDS = 24 * 3600;

/** `apify` is null in simulator mode. */
/** The active X provider's configured scan interval. */
const providerIntervalMs = () => (config.xProvider === 'twitterapis' ? config.twitterApis.pollIntervalMs : config.apify.pollIntervalMs);
/**
 * Dashboard auto-scan default before anyone has saved one (fresh database, e.g. a new server).
 * X_DEFAULT_INTERVAL_SEC=0 starts with dashboard scans off; the research recorder still scans
 * every RESEARCH_X_INTERVAL_SEC. Unset = the provider's interval, as before.
 */
const envDefaultIntervalSec = (): number | undefined => {
  const raw = process.env.X_DEFAULT_INTERVAL_SEC?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

/** Research-backed extras (all optional: the dashboard works without the recorder or the listener). */
export interface ApiExtras {
  signalFor?: (mint: string) => PumpSignal | null;
  topSignals?: (min: number, limit: number) => { mint: string; name: string | null; symbol: string | null; signal: PumpSignal }[];
  telegramFor?: (mint: string) => TelegramActivity | null;
  channelCards?: () => ChannelTrustCard[];
  listenerStatus?: () => object | null;
  board?: () => BoardResponse;
  /** Last 5 minutes per board coin (B1a); null while history is switched off. */
  recent?: (mints: string[]) => Promise<RecentResponse | null>;
  /** Turn history collection on or off at run time (admin); returns the new state. */
  historySwitch?: (on: boolean) => boolean;
  /** Timing note for the history module's event-loop report. */
  timing?: (kind: 'build' | 'send', ms: number) => void;
  /** One coin's snapshot history, 24 h (B1). */
  coinHistory?: (mint: string) => HistoryResponse | null;
}

export function createApi(db: JsonDb, worker: ScannerWorker, apify: ScheduledXSource | null, alerts: AlertEngine, telegram: TelegramBot | null, extras: ApiExtras = {}) {
  const app = express();
  app.disable('x-powered-by');

  const auth = new AuthService(db);
  const viewer = (req: Request): UserAccount | null => auth.userForToken(readCookie(req.headers.cookie, SESSION_COOKIE));
  /** The mode asked for, or the first one the visitor's plan includes. */
  const modeFor = (req: Request, user: UserAccount | null): ScanMode => {
    const m = String(req.query.mode ?? (req.body as { mode?: unknown } | undefined)?.mode ?? '');
    return SCAN_MODES.includes(m as ScanMode) ? (m as ScanMode) : PLAN_MODES[planOf(user)][0];
  };
  const lockedMsg = (mode: ScanMode) => `${PLAN_LABEL[modePlan(mode)]} plan required for this tab.`;
  /** Attach the recorder's signal and Telegram calls to pump.fun launches, and Telegram calls to Solana tokens. */
  const enrichLaunch = (l: Launch): Launch => {
    if (l.kind !== 'pumpfun' || !l.ca) return l;
    return { ...l, signal: extras.signalFor?.(l.ca) ?? null, telegram: extras.telegramFor?.(l.ca) ?? null };
  };
  const enrichToken = (t: Token): Token => (t.chain === 'solana' && extras.telegramFor ? { ...t, telegram: extras.telegramFor(t.address) } : t);
  /** A snapshot as this visitor may see it: modes outside their plan come back empty and locked. */
  const view = (mode: ScanMode, user: UserAccount | null): FeedSnapshot => {
    const raw = worker.snapshot(mode);
    const snap = { ...raw, tokens: raw.tokens.map(enrichToken), launches: raw.launches.map(enrichLaunch) };
    if (!canOpen(user, mode)) return { ...snap, tokens: [], launches: [], launchSourceError: null, locked: { requiredPlan: modePlan(mode) } };
    if (canSeeSafety(user)) return { ...snap, locked: null, safetyLocked: false };
    // Free: the scores never leave the server.
    return {
      ...snap,
      locked: null,
      safetyLocked: true,
      tokens: snap.tokens.map((t) => ({ ...t, safety: null })),
      launches: snap.launches.map((l) => ({ ...l, safety: null })),
    };
  };

  // ── Personal X auto-scan ────────────────────────────────
  // Everyone watching an X tab has their own auto-scan choice; X is scraped as often as the
  // fastest of them (X data is shared, so nobody's choice can pause anyone else's feed).
  const defaultIntervalSec = () => db.apifyIntervalSec ?? envDefaultIntervalSec() ?? providerIntervalMs() / 1000;
  const xViewers = new Map<symbol, string | null>();
  const isX = (m: ScanMode) => m === 'hype' || m === 'x-launches';
  const prefOf = (userId: string | null) => (userId ? db.getUser(userId)?.scanIntervalSec : undefined) ?? defaultIntervalSec();
  const effectiveIntervalSec = () => {
    const wants = [...xViewers.values()].map(prefOf);
    if (!wants.length) wants.push(defaultIntervalSec()); // X tabs scanned only for Elite alerts
    const on = wants.filter((sec) => sec > 0);
    // The research recorder needs X scanned at least this often (credit-guarded in the source).
    if (config.research.enabled && config.research.xIntervalSec > 0) on.push(config.research.xIntervalSec);
    return on.length ? Math.min(...on) : 0;
  };
  const applyInterval = () => {
    if (!apify) return;
    const ms = effectiveIntervalSec() * 1000;
    if (ms !== apify.getIntervalMs()) apify.setIntervalMs(ms);
  };
  const addXViewer = (mode: ScanMode, user: UserAccount | null): (() => void) => {
    if (!isX(mode)) return () => undefined;
    const key = Symbol(mode);
    xViewers.set(key, user?.id ?? null);
    applyInterval();
    return () => {
      xViewers.delete(key);
      applyInterval();
    };
  };
  applyInterval();

  // Polling clients (no stream) keep their mode scanned for a minute after each request.
  const leases = new Map<ScanMode, { release: () => void; timer: NodeJS.Timeout }>();
  const touch = (mode: ScanMode, user: UserAccount | null = null) => {
    const lease = leases.get(mode);
    if (lease) clearTimeout(lease.timer);
    else if (!worker.isWatched(mode)) void Promise.resolve().then(() => worker.tick(true));
    let release = lease?.release;
    if (!release) {
      const releaseWatch = worker.watch(mode);
      const releaseX = addXViewer(mode, user);
      release = () => (releaseWatch(), releaseX());
    }
    const done = release;
    leases.set(mode, { release: done, timer: setTimeout(() => (leases.delete(mode), done()), 60_000).unref() });
  };

  app.get('/api/health', (_req, res) => {
    const { stats } = worker.snapshot('pumpfun');
    res.json({ ok: true, lastScanAt: stats.lastScanAt, sources: stats.sources, securityMode: stats.securityMode });
  });

  // Research export: lets `npm run research:pull` copy the recording off the server.
  // Off unless RESEARCH_EXPORT_TOKEN is set; the token goes in the x-research-token header.
  const exportToken = process.env.RESEARCH_EXPORT_TOKEN?.trim() ?? '';
  const exportAllowed = (req: Request) => {
    const given = Buffer.from(String(req.get('x-research-token') ?? ''));
    const want = Buffer.from(exportToken);
    return exportToken.length >= 16 && given.length === want.length && timingSafeEqual(given, want);
  };
  const researchDir = path.resolve(config.research.dir);
  app.get('/api/research/files', (req, res) => {
    if (!exportAllowed(req)) return res.status(404).json({ error: 'Not found' });
    const files = fs.existsSync(researchDir)
      ? fs.readdirSync(researchDir, { withFileTypes: true })
          .filter((e) => e.isFile())
          .map((e) => {
            const st = fs.statSync(path.join(researchDir, e.name));
            return { name: e.name, size: st.size, modifiedAt: st.mtime.toISOString() };
          })
      : [];
    res.json({ files });
  });
  app.get('/api/research/files/:name', (req, res) => {
    if (!exportAllowed(req)) return res.status(404).json({ error: 'Not found' });
    const name = req.params.name;
    const file = path.join(researchDir, name);
    if (!/^[\w.-]+$/.test(name) || path.dirname(file) !== researchDir || !fs.existsSync(file)) return res.status(404).json({ error: 'Not found' });
    const size = fs.statSync(file).size;
    const whole = !req.get('range');
    res.sendFile(file, (err) => {
      // Note files that were downloaded in full, so the recorder may delete them later (RESEARCH_SERVED_KEEP_DAYS).
      if (err || !whole) return;
      try {
        const servedPath = path.join(researchDir, SERVED_FILE);
        const served = fs.existsSync(servedPath) ? (JSON.parse(fs.readFileSync(servedPath, 'utf8')) as Record<string, number>) : {};
        served[name] = size;
        fs.writeFileSync(servedPath, JSON.stringify(served));
      } catch {
        /* best effort: a missing note only means the file is kept */
      }
    });
  });

  // Pump.fun board (same plan as the Pump.fun tab). Safety grades follow the Safety Score plan rule.
  let boardCache: { at: number; body: BoardResponse } | null = null;
  app.get('/api/board', (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'pumpfun')) return res.status(403).json({ error: lockedMsg('pumpfun'), upgrade: true });
    if (!extras.board) return res.json({ rows: [], solUsd: null, generatedAt: new Date().toISOString(), tradeFeed: null } satisfies BoardResponse);
    const now = Date.now();
    if (!boardCache || now - boardCache.at > 2_000) {
      const t0 = performance.now();
      boardCache = { at: now, body: extras.board() };
      extras.timing?.('build', performance.now() - t0);
    }
    const body = boardCache.body;
    const t1 = performance.now();
    res.json(canSeeSafety(user) ? body : { ...body, rows: body.rows.map((r) => ({ ...r, safety: null })) });
    extras.timing?.('send', performance.now() - t1);
  });

  // Last 5 minutes of every board coin, so a new visitor sees candles at once (B1a). Same plan as the board.
  // Built only when asked, in short slices (never one long event-loop turn), one shared build at a time, kept 3 s.
  let recentCache: { at: number; body: string | null } | null = null;
  let recentBuild: Promise<string | null> | null = null;
  app.get('/api/recent', async (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'pumpfun')) return res.status(403).json({ error: lockedMsg('pumpfun'), upgrade: true });
    if (!extras.recent || !extras.board) return res.status(404).json({ error: 'No recent history on this server' });
    const now = Date.now();
    let body: string | null;
    if (recentCache && now - recentCache.at <= 3_000) body = recentCache.body;
    else {
      if (!recentBuild) {
        // The page loads the board alongside this, so the board's own cache is normally fresh; reuse it up to 30 s.
        if (!boardCache || now - boardCache.at > 30_000) boardCache = { at: now, body: extras.board() };
        const mints = boardCache.body.rows.map((r) => r.mint);
        recentBuild = extras
          .recent(mints)
          .then((r) => (r ? JSON.stringify(r) : null))
          .then((b) => {
            recentCache = { at: Date.now(), body: b };
            return b;
          })
          .finally(() => {
            recentBuild = null;
          });
      }
      try {
        body = await recentBuild;
      } catch {
        return res.status(500).json({ error: 'Recent history failed' });
      }
    }
    if (body === null) return res.status(404).json({ error: 'Recent history is switched off' });
    res.set('Cache-Control', 'private, max-age=3').type('application/json').send(body);
  });

  // One coin's snapshot history (pop-up's older candles, B1). Same plan as the board.
  app.get('/api/coin/:mint/history', (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'pumpfun')) return res.status(403).json({ error: lockedMsg('pumpfun'), upgrade: true });
    if (!extras.coinHistory) return res.status(404).json({ error: 'No history on this server' });
    const body = extras.coinHistory(String(req.params.mint));
    if (!body) return res.status(404).json({ error: 'No history for this coin' });
    res.set('Cache-Control', 'private, max-age=30').json(body);
  });

  // One coin's live signal and Telegram calls (board detail panel).
  app.get('/api/coin/:mint', (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'pumpfun')) return res.status(403).json({ error: lockedMsg('pumpfun'), upgrade: true });
    const mint = String(req.params.mint);
    res.json({ signal: extras.signalFor?.(mint) ?? null, telegram: extras.telegramFor?.(mint) ?? null });
  });

  // Strongest pump.fun signals right now (same plan as the Pump.fun tab).
  app.get('/api/signals', (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'pumpfun')) return res.status(403).json({ error: lockedMsg('pumpfun'), upgrade: true });
    const min = Math.max(60, Math.min(95, Number(req.query.min) || 80));
    const rows: SignalRow[] = (extras.topSignals?.(min, 30) ?? []).map((r) => ({
      ...r,
      telegram: extras.telegramFor?.(r.mint) ?? null,
      pumpUrl: `https://pump.fun/coin/${r.mint}`,
    }));
    res.json({ rows, recording: Boolean(extras.topSignals) });
  });

  // Channel Trust Scores (a safety feature: same plan as Safety Scores).
  app.get('/api/telegram/channels', (req, res) => {
    const user = viewer(req);
    if (!canSeeSafety(user)) return res.status(403).json({ error: 'Pro plan required for channel trust scores.', upgrade: true });
    res.json({ channels: extras.channelCards?.() ?? [], listener: extras.listenerStatus?.() ?? null });
  });

  app.get('/api/plan', (req, res) => {
    res.json(planInfo(viewer(req)));
  });

  app.get('/api/feed', (req, res) => {
    const user = viewer(req);
    const mode = modeFor(req, user);
    if (canOpen(user, mode)) touch(mode, user);
    res.json(applyFilters(view(mode, user), req));
  });

  app.get('/api/tokens/:id', (req, res) => {
    if (!canOpen(viewer(req), 'hype')) return res.status(403).json({ error: lockedMsg('hype'), upgrade: true });
    const token = db.getToken(req.params.id);
    if (!token) return res.status(404).json({ error: 'token not found' });
    const all = db.mentionsForToken(token.id, 500);
    const topPosts = all
      .filter((m) => !m.isBotLike)
      .sort((a, b) => (b.engagement ?? 0) - (a.engagement ?? 0) || b.authorFollowers - a.authorFollowers)
      .slice(0, 5);
    const body: TokenDetail = { token: canSeeSafety(viewer(req)) ? token : { ...token, safety: null }, recentMentions: all.slice(0, 25), topPosts };
    res.json(body);
  });

  // ── Wallet login ─────────────────────────────────────────
  const secureCookies = process.env.NODE_ENV === 'production';
  const sendAuthError = (res: express.Response, err: unknown) => {
    if (err instanceof AuthError) return res.status(err.status).json({ error: err.message });
    log.error(`auth: ${(err as Error).stack ?? err}`);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  };

  app.post('/api/auth/nonce', express.json(), (req, res) => {
    try {
      const body = (req.body ?? {}) as { chain?: unknown; address?: unknown };
      const origin = req.get('origin') ?? `${req.protocol}://${req.get('host')}`;
      const challenge: AuthChallenge = auth.createChallenge(body.chain, body.address, origin);
      res.json(challenge);
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/auth/verify', express.json(), (req, res) => {
    try {
      const body = (req.body ?? {}) as { chain?: unknown; address?: unknown; signature?: unknown; walletName?: unknown };
      const r = auth.verify(body.chain, body.address, body.signature, body.walletName);
      res.setHeader('Set-Cookie', sessionCookie(r.token, r.expiresAt, secureCookies));
      const session: AuthSession = { user: r.user, isNew: r.isNew };
      log.info(`${r.isNew ? 'new account' : 'sign-in'}: ${r.user.id}`);
      res.json(session);
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const user = auth.userForToken(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!user) return res.status(401).json({ error: 'Not signed in.' });
    const session: AuthSession = { user };
    res.json(session);
  });

  const MAX_WATCHLIST = 500;
  app.get('/api/watchlist', (req, res) => {
    const user = auth.userForToken(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!user) return res.status(401).json({ error: 'Log in to save a watchlist.' });
    res.json({ ids: user.watchlist ?? [] });
  });

  app.put('/api/watchlist', express.json(), (req, res) => {
    const user = auth.userForToken(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!user) return res.status(401).json({ error: 'Log in to save a watchlist.' });
    const ids = (req.body as { ids?: unknown } | undefined)?.ids;
    if (!Array.isArray(ids) || ids.some((i) => typeof i !== 'string' || i.length > 200)) return res.status(400).json({ error: 'ids must be a list of ids.' });
    user.watchlist = [...new Set(ids as string[])].slice(0, MAX_WATCHLIST);
    db.upsertUser(user);
    db.save();
    res.json({ ids: user.watchlist });
  });

  // ── Alerts ───────────────────────────────────────────────
  const signedIn = (req: express.Request, res: express.Response) => {
    const user = auth.userForToken(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!user) res.status(401).json({ error: 'Log in to set up alerts.' });
    return user;
  };
  /** Changing alerts needs a plan with alerts (Elite). */
  const alertUser = (req: express.Request, res: express.Response) => {
    const user = signedIn(req, res);
    if (user && !canAlert(user)) {
      res.status(403).json({ error: 'Telegram and Discord alerts are part of the Elite plan.', upgrade: true });
      return null;
    }
    return user;
  };

  app.get('/api/alerts', (req, res) => {
    const user = signedIn(req, res);
    if (user) res.json(alerts.settings(user.id));
  });

  app.put('/api/alerts', express.json(), (req, res) => {
    const user = alertUser(req, res);
    if (!user) return;
    try {
      res.json(alerts.update(user.id, (req.body ?? {}) as Parameters<AlertEngine['update']>[1]));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/alerts/telegram-link', (req, res) => {
    const user = alertUser(req, res);
    if (!user) return;
    const url = telegram?.linkFor(user.id);
    if (!url) return res.status(409).json({ error: 'Telegram alerts are not set up on this server yet.' });
    res.json({ url });
  });

  app.post('/api/alerts/test', async (req, res) => {
    const user = alertUser(req, res);
    if (!user) return;
    const r = await alerts.deliver(user.id, '🔔 Test alert from HypedCoin Scanner: alerts are working.');
    if (!r.sent.length && !r.errors.length) return res.status(409).json({ error: 'Connect Telegram or Discord first.' });
    res.json(r);
  });

  app.post('/api/auth/logout', (req, res) => {
    auth.logout(readCookie(req.headers.cookie, SESSION_COOKIE));
    res.setHeader('Set-Cookie', clearSessionCookie(secureCookies));
    res.json({ ok: true });
  });

  app.get('/api/gas', async (_req, res) => {
    res.json(await getGas());
  });

  app.get('/api/launches/:id', (req, res) => {
    const launch = db.getLaunch(req.params.id);
    if (!launch) return res.status(404).json({ error: 'launch not found' });
    const mode = KIND_MODE[launch.kind];
    const user = viewer(req);
    if (!canOpen(user, mode)) return res.status(403).json({ error: lockedMsg(mode), upgrade: true });
    const full = enrichLaunch(launch);
    const body: LaunchDetail = { launch: canSeeSafety(user) ? full : { ...full, safety: null } };
    res.json(body);
  });

  app.get('/api/settings/mode', (req, res) => {
    const mode = modeFor(req, viewer(req));
    const body: ScanModeSettings = { mode, usesXScan: apify !== null && (mode === 'hype' || mode === 'x-launches'), xLive: apify !== null };
    res.json(body);
  });

  const scanCooldown = new Map<string, number>(); // user id / ip → when "Scan now" works again
  const cooldownKey = (req: Request, user: UserAccount | null) => user?.id ?? `ip:${req.ip}`;
  const intervalSettings = (req: Request, user: UserAccount | null): ScanIntervalSettings => {
    const until = scanCooldown.get(cooldownKey(req, user)) ?? 0;
    return {
      intervalSeconds: apify ? apify.getIntervalMs() / 1000 : providerIntervalMs() / 1000,
      mine: user?.scanIntervalSec ?? null,
      defaultSeconds: defaultIntervalSec(),
      scanCooldownUntil: until > Date.now() ? new Date(until).toISOString() : null,
      live: apify !== null,
      scanning: apify?.isScanning() ?? false,
      lastScrapeAt: apify?.lastRunStartedAt() ?? null,
    };
  };

  app.get('/api/settings/interval', (req, res) => {
    res.json(intervalSettings(req, viewer(req)));
  });

  // Saves the signed-in user's own auto-scan choice (it no longer changes anyone else's).
  app.post('/api/settings/interval', express.json(), (req, res) => {
    const user = viewer(req);
    if (!canOpen(user, 'hype')) return res.status(403).json({ error: lockedMsg('hype'), upgrade: true });
    if (!user) return res.status(401).json({ error: 'Log in to save your own auto-scan setting.' });
    if (!apify) return res.status(409).json({ error: 'simulator mode: there is no live X scan to configure' });
    const seconds = (req.body as { intervalSeconds?: unknown } | undefined)?.intervalSeconds;
    if (
      typeof seconds !== 'number' ||
      !Number.isInteger(seconds) ||
      (seconds !== 0 && (seconds < MIN_APIFY_INTERVAL_SECONDS || seconds > MAX_APIFY_INTERVAL_SECONDS))
    ) {
      return res
        .status(400)
        .json({ error: `intervalSeconds must be 0 (off) or an integer from ${MIN_APIFY_INTERVAL_SECONDS} to ${MAX_APIFY_INTERVAL_SECONDS}` });
    }
    user.scanIntervalSec = seconds;
    db.upsertUser(user);
    db.save();
    applyInterval();
    res.json(intervalSettings(req, user));
  });

  app.post('/api/scan', express.json(), async (req, res) => {
    const user = viewer(req);
    const mode = modeFor(req, user);
    if (!canOpen(user, mode)) return res.status(403).json({ error: lockedMsg(mode), upgrade: true });
    touch(mode);
    if (mode === 'pumpfun' || mode === 'token-sales') {
      // Free launch sources: refresh them right now.
      await worker.tick(true);
      const body: ScanNowResponse = { status: 'done', live: false, source: mode === 'pumpfun' ? 'pumpfun' : 'icodrops' };
      return res.json(body);
    }
    if (!apify) {
      // Simulator: no paid scrape to trigger, so just run one scan cycle now.
      await worker.tick(true);
      const body: ScanNowResponse = { status: 'done', live: false, source: 'simulator' };
      return res.json(body);
    }
    // Each "Scan now" starts a paid X scan: one per user every SCAN_NOW_COOLDOWN_SECONDS.
    const ckey = cooldownKey(req, user);
    const until = scanCooldown.get(ckey) ?? 0;
    if (until > Date.now()) {
      return res.status(429).json({ error: `You can start another scan in ${Math.ceil((until - Date.now()) / 1000)}s.`, retryAt: new Date(until).toISOString() });
    }
    const source = worker.snapshot(mode).stats.sources.find((s) => s.name === apify.name);
    if (source?.cooldownUntil && Date.parse(source.cooldownUntil) > Date.now()) {
      return res.status(429).json({
        error: `X scanning is paused until ${new Date(source.cooldownUntil).toLocaleTimeString()}${source.lastError ? `: ${source.lastError}` : ''}`,
      });
    }
    const status = apify.scanNow();
    if (status === 'started') scanCooldown.set(ckey, Date.now() + config.plans.scanNowCooldownSec * 1000);
    const body: ScanNowResponse = { status, live: true, source: 'x' };
    res.status(202).json(body);
    // Process the tweets as soon as the run finishes instead of waiting for the next 15s cycle.
    if (status === 'started') void apify.waitForRun().then(() => worker.tick());
  });

  app.get('/api/stream', (req, res) => {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    const user = viewer(req);
    const mode = modeFor(req, user);
    const send = () => res.write(`event: snapshot\ndata: ${JSON.stringify(applyFilters(view(mode, user), req))}\n\n`);
    send();

    // Only modes in the visitor's plan are scanned for them.
    let release: (() => void) | null = null;
    if (canOpen(user, mode)) {
      const fresh = !worker.isWatched(mode);
      const releaseWatch = worker.watch(mode);
      const releaseX = addXViewer(mode, user);
      release = () => (releaseWatch(), releaseX());
      if (fresh) void worker.tick(true);
    }
    worker.on('update', send);
    // Comment-line heartbeat keeps proxies from closing idle connections.
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => {
      worker.off('update', send);
      clearInterval(heartbeat);
      release?.();
    });
  });

  // ── Stripe: unlock / re-lock plans automatically ─────────
  const billing = new StripeBilling(db, parseLinkPlans(config.plans.stripePlanLinks));
  app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
    const secret = config.plans.stripeWebhookSecret;
    if (!secret) return res.status(404).json({ error: 'Stripe webhook is off: set STRIPE_WEBHOOK_SECRET in .env.' });
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    try {
      verifyStripeSignature(raw, req.get('stripe-signature'), secret);
    } catch (err) {
      log.warn(`stripe webhook rejected: ${(err as Error).message}`);
      return res.status(err instanceof SignatureError ? 400 : 500).json({ error: (err as Error).message });
    }
    let event: Parameters<StripeBilling['handle']>[0];
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON.' });
    }
    if (!event?.id || !event?.type || !event?.data?.object) return res.status(400).json({ error: 'Not a Stripe event.' });
    res.json({ received: true, result: billing.handle(event) });
  });

  // ── Admin: set an account's plan (npm run set-plan) ───────
  const adminOk = (req: Request): boolean => {
    const want = config.plans.adminToken;
    const got = (req.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!want || !got) return false;
    const a = Buffer.from(got);
    const b = Buffer.from(want);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  // Chart history on/off at run time, no restart (the recorder keeps running either way). Body: { "on": false }.
  app.post('/api/admin/history', express.json(), (req, res) => {
    if (!config.plans.adminToken) return res.status(404).json({ error: 'Admin endpoint is off: set ADMIN_TOKEN in .env.' });
    if (!adminOk(req)) return res.status(401).json({ error: 'Wrong admin token.' });
    if (!extras.historySwitch) return res.status(404).json({ error: 'No history module on this server.' });
    const on = (req.body as { on?: unknown })?.on;
    if (typeof on !== 'boolean') return res.status(400).json({ error: 'Send { "on": true } or { "on": false }.' });
    recentCache = null;
    res.json({ history: extras.historySwitch(on) ? 'on' : 'off' });
  });

  app.post('/api/admin/plan', express.json(), (req, res) => {
    if (!config.plans.adminToken) return res.status(404).json({ error: 'Admin endpoint is off: set ADMIN_TOKEN in .env.' });
    if (!adminOk(req)) return res.status(401).json({ error: 'Wrong admin token.' });
    const { account, plan } = (req.body ?? {}) as { account?: unknown; plan?: unknown };
    if (typeof plan !== 'string' || !PLANS.includes(plan as Plan)) return res.status(400).json({ error: `plan must be one of: ${PLANS.join(', ')}` });
    const key = String(account ?? '').trim().toLowerCase();
    const user = db.listUsers().find((u) => u.id.toLowerCase() === key || u.address.toLowerCase() === key);
    if (!user) return res.status(404).json({ error: `No account for "${account}". The wallet must log in once first.` });
    user.plan = plan as Plan;
    db.upsertUser(user);
    db.save();
    log.info(`plan: ${user.id} → ${plan}`);
    res.json({ id: user.id, plan: user.plan });
  });

  // Serve the built dashboard when it exists (production mode).
  const dist = path.resolve('dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
    log.info('serving built dashboard from /dist');
  }

  return app;
}
