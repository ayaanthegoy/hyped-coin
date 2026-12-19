/**
 * Alerts settings: connect Telegram (one-time link to the bot) and/or a
 * Discord webhook, choose which events to be told about, send a test.
 * Alerts cover the coins on the user's ★ watchlist.
 */
import { useEffect, useState } from 'react';
import type { AlertRule, AlertSettings } from '../../../shared/types';
import { useWatchlist } from '../lib/watchlist';
import { usePlan } from '../lib/plan';
import { PlanChip } from './Locked';

const RULE_TEXT: Record<AlertRule, { title: string; sub: string }> = {
  caPosted: { title: 'Contract address posted', sub: 'An announced launch reveals its CA' },
  launchSoon: { title: 'Starting in 15 minutes', sub: 'Launches and token sales about to open' },
  saleEnding: { title: 'Sale ending in 15 minutes', sub: 'Last call for open token sales' },
  graduating: { title: 'Pump.fun graduation', sub: 'Bonding curve passes 90%, or the coin graduates' },
  turnedRisky: { title: 'Safety turns red', sub: 'The score drops into Red flags' },
};

async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

export function AlertsModal({ onClose }: { onClose: () => void }) {
  const { ids } = useWatchlist();
  const { info, upgradeLink } = usePlan();
  const [s, setS] = useState<AlertSettings | null>(null);
  const [webhook, setWebhook] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<AlertSettings>('GET', '/api/alerts').then(setS);

  useEffect(() => {
    load().catch((e: Error) => setMsg({ ok: false, text: e.message }));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While waiting for the user to press Start in Telegram, check every 3 s.
  useEffect(() => {
    if (!s || s.telegramConnected || !busy) return;
    const id = window.setInterval(() => load().catch(() => undefined), 3_000);
    return () => window.clearInterval(id);
  }, [s, busy]);
  useEffect(() => {
    if (s?.telegramConnected && busy) {
      setBusy(false);
      setMsg({ ok: true, text: 'Telegram connected.' });
    }
  }, [s?.telegramConnected, busy]);

  const run = async (fn: () => Promise<void>) => {
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  const connectTelegram = () =>
    run(async () => {
      const { url } = await api<{ url: string }>('POST', '/api/alerts/telegram-link');
      window.open(url, '_blank', 'noopener');
      setBusy(true);
      setMsg({ ok: true, text: 'Telegram opened: press Start in the chat with the bot. This page updates by itself.' });
    });

  if (info && !info.alerts) {
    return (
      <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:pt-16" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="alerts-title"
          className="hc-glow w-full max-w-md animate-fade-in rounded-3xl bg-slate-900 p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-fuchsia-500/10 text-sm font-bold uppercase tracking-wide text-fuchsia-300 ring-1 ring-fuchsia-400/40">Alert</span>
          <h2 id="alerts-title" className="mt-5 font-display text-2xl font-bold tracking-tight text-slate-50">
            Alerts are an <span className="text-fuchsia-300">Elite</span> feature
          </h2>
          <p className="mt-3 text-sm text-slate-400">
            Get pinged on Telegram or Discord the moment a contract is posted, a launch is minutes away, a coin is about to graduate, a sale is closing or a watched coin turns risky.
          </p>
          <p className="mt-2 text-xs text-slate-500">
            You're on <PlanChip plan={info.plan} />.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <a href={upgradeLink('elite')} className="hc-btn-lime" data-lock="buy" data-lock-label="ELITE">
              Upgrade to Elite →
            </a>
            <button onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-slate-400 hover:text-slate-200">
              Not now
            </button>
          </div>
        </div>
      </div>
    );
  }

  const row = 'flex items-center justify-between gap-3 rounded-xl bg-slate-800/50 px-4 py-3';
  const btn = 'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:pt-16" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alerts-title"
        className="w-full max-w-lg animate-fade-in rounded-2xl bg-slate-900 p-6 shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="alerts-title" className="text-lg font-bold tracking-tight text-slate-50">
              Alerts
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Get a message for the coins on your ★ watchlist{ids.size ? ` (${ids.size} starred)` : ''}. Star coins with ☆ on any card.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100" aria-label="Close">
            ✕
          </button>
        </div>

        {!s ? (
          <p className="mt-6 text-sm text-slate-400">{msg?.text ?? 'Loading…'}</p>
        ) : (
          <div className="mt-5 space-y-5">
            <section className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500">Where to send them</h3>
              <div className={row}>
                <div>
                  <div className="text-sm font-medium text-slate-100">Telegram</div>
                  <div className="text-xs text-slate-400">
                    {!s.telegramAvailable ? 'Not set up on this server yet' : s.telegramConnected ? '● Connected' : 'Messages from the HypedCoin bot'}
                  </div>
                </div>
                {s.telegramAvailable &&
                  (s.telegramConnected ? (
                    <button className={`${btn} bg-slate-700/60 text-slate-200 hover:bg-slate-700`} onClick={() => run(async () => setS(await api('PUT', '/api/alerts', { telegram: null })))}>
                      Disconnect
                    </button>
                  ) : (
                    <button className={`${btn} bg-blue-500/20 text-blue-200 hover:bg-blue-500/30`} onClick={connectTelegram}>
                      {busy ? 'Waiting for Start…' : 'Connect Telegram'}
                    </button>
                  ))}
              </div>

              <div className={`${row} flex-col items-stretch`}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-100">Discord</div>
                    <div className="text-xs text-slate-400">{s.discordConnected ? `● Connected (${s.discordHint})` : 'Posts into a channel of your server'}</div>
                  </div>
                  {s.discordConnected && (
                    <button className={`${btn} bg-slate-700/60 text-slate-200 hover:bg-slate-700`} onClick={() => run(async () => setS(await api('PUT', '/api/alerts', { discordWebhook: null })))}>
                      Remove
                    </button>
                  )}
                </div>
                {!s.discordConnected && (
                  <div className="mt-2 flex gap-2">
                    <input
                      value={webhook}
                      onChange={(e) => setWebhook(e.target.value)}
                      placeholder="https://discord.com/api/webhooks/…"
                      className="min-w-0 flex-1 rounded-full bg-slate-900/80 px-3.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                    />
                    <button
                      className={`${btn} bg-blue-500/20 text-blue-200 hover:bg-blue-500/30`}
                      onClick={() =>
                        run(async () => {
                          setS(await api('PUT', '/api/alerts', { discordWebhook: webhook }));
                          setWebhook('');
                          setMsg({ ok: true, text: 'Discord connected.' });
                        })
                      }
                    >
                      Save
                    </button>
                  </div>
                )}
                {!s.discordConnected && <p className="mt-1.5 text-[11px] text-slate-500">In Discord: Server Settings → Integrations → Webhooks → New Webhook → Copy Webhook URL.</p>}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500">What to tell you about</h3>
              {(Object.keys(RULE_TEXT) as AlertRule[]).map((r) => (
                <label key={r} className={`${row} cursor-pointer`}>
                  <div>
                    <div className="text-sm font-medium text-slate-100">{RULE_TEXT[r].title}</div>
                    <div className="text-xs text-slate-400">{RULE_TEXT[r].sub}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={s.rules[r]}
                    onChange={(e) => run(async () => setS(await api('PUT', '/api/alerts', { rules: { [r]: e.target.checked } })))}
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>
              ))}
            </section>

            <div className="flex items-center justify-between gap-3">
              <button
                disabled={!s.telegramConnected && !s.discordConnected}
                className={`${btn} hc-btn-lime disabled:opacity-40`}
                onClick={() =>
                  run(async () => {
                    const r = await api<{ sent: string[]; errors: string[] }>('POST', '/api/alerts/test');
                    setMsg({ ok: !r.errors.length, text: [r.sent.length ? `Test sent to ${r.sent.join(' and ')}.` : '', ...r.errors].filter(Boolean).join(' ') });
                  })
                }
              >
                Send test alert
              </button>
              <span className="text-[11px] text-slate-500">Watched coins update while their tab is being scanned.</span>
            </div>
          </div>
        )}

        {msg && s && <p className={`mt-4 rounded-xl px-4 py-2.5 text-sm ${msg.ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}>{msg.text}</p>}
      </div>
    </div>
  );
}
