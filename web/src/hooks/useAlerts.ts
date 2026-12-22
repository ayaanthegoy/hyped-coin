/**
 * The browser-side alert rules (lib/alertRules): kept in this browser, run on every board refresh, delivered as an
 * in-app toast, a short sound (Web Audio, no file) and, if the user turned it on and allowed it, a browser
 * notification. The last 50 alerts fired are kept for the history list.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardRow } from '../../../shared/types';
import { FIRED_KEY, newAlertState, parseFired, parseRules, pushHistory, RULES_KEY, runAlerts, type AlertRule, type FiredAlert } from '../lib/alertRules';
import type { History } from '../lib/coinView';

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked: this visit only */
  }
};

let ctx: AudioContext | null = null;
/** One short two-tone blip at the given volume (0–1). */
export function playBlip(volume: number) {
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.25 * volume), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    g.connect(ctx.destination);
    for (const [f, at] of [
      [880, 0],
      [1320, 0.09],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t + at);
      o.connect(g);
      o.start(t + at);
      o.stop(t + at + 0.12);
    }
  } catch {
    /* no audio */
  }
}

export function useAlerts(o: { rows: readonly BoardRow[] | null; now: number; watched: ReadonlySet<string>; historyOf: (m: string) => History | undefined; sound: { on: boolean; volume: number }; toast: (text: string, action?: { label: string; run: () => void }) => void; onOpen: (mint: string) => void }) {
  const [rules, setRulesState] = useState<AlertRule[]>(() => parseRules(read(RULES_KEY)));
  const [fired, setFired] = useState<FiredAlert[]>(() => parseFired(read(FIRED_KEY)));
  const [unseen, setUnseen] = useState(0);
  const state = useRef(newAlertState());
  const live = useRef(o);
  live.current = o;

  const setRules = useCallback((next: AlertRule[]) => {
    setRulesState(next);
    write(RULES_KEY, next);
  }, []);

  useEffect(() => {
    const { rows, now, watched, historyOf, sound, toast, onOpen } = live.current;
    if (!rows) return;
    const fresh = runAlerts(rules, rows, state.current, { now, watched, historyOf });
    if (!fresh.length) return;
    const byRule = new Map(rules.map((r) => [r.id, r]));
    let beep = false;
    for (const a of fresh) {
      const r = byRule.get(a.ruleId);
      if (!r) continue;
      if (r.deliver.toast) toast(`Alert: ${a.name} · ${a.text}`, { label: 'Open coin', run: () => onOpen(a.mint) });
      if (r.deliver.sound) beep = true;
      if (r.deliver.browser && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const n = new Notification(`HypedCoin alert: ${a.name}`, { body: `${a.text}. Research data, not financial advice.`, tag: a.id });
          n.onclick = () => {
            window.focus();
            onOpen(a.mint);
          };
        } catch {
          /* notifications unavailable */
        }
      }
    }
    if (beep && sound.on) playBlip(sound.volume);
    setFired((h) => {
      const next = pushHistory(h, fresh);
      write(FIRED_KEY, next);
      return next;
    });
    setUnseen((n) => n + fresh.length);
    const lastBy = new Map(fresh.map((a) => [a.ruleId, a.at]));
    setRules(rules.map((r) => (lastBy.has(r.id) ? { ...r, lastFiredAt: lastBy.get(r.id)! } : r)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.rows]);

  const clearHistory = useCallback(() => {
    setFired([]);
    write(FIRED_KEY, []);
  }, []);
  return { rules, setRules, fired, clearHistory, unseen, markSeen: useCallback(() => setUnseen(0), []), on: rules.filter((r) => r.on).length };
}
