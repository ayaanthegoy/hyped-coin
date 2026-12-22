/**
 * Live behaviour for the terminal board, without re-rendering the board:
 * - one shared 1-second clock; only the small counters that subscribe to it re-render each second;
 * - a flash ref: on a real change of a value (lib/terminal flashDir) the element's class restarts a 900 ms tint.
 *   Done on the element directly, so a flash never re-renders React. Reduced motion: the CSS removes it.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flashDir } from '../lib/terminal';

let second = Date.now();
const subs = new Set<() => void>();
let timer: number | null = null;
function subscribe(f: () => void) {
  subs.add(f);
  if (timer === null)
    timer = window.setInterval(() => {
      second = Date.now();
      subs.forEach((s) => s());
    }, 1000);
  return () => {
    subs.delete(f);
    if (!subs.size && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}
/** Wall-clock time, updated once a second, for counters only. */
export const useSecond = () => useSyncExternalStore(subscribe, () => second);

const reduce = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
/** Settings → Flash animations (off: values update without the tint). */
let flashOn = true;
export const setFlashEnabled = (on: boolean) => {
  flashOn = on;
  if (typeof document !== 'undefined') document.documentElement.dataset.flash = on ? 'on' : 'off';
};
let tints: Record<string, string> | null = null;
/** Flash colours from the tokens (read once): up / down at the strong (22%) or soft (14%) alpha. */
function tint(dir: 'up' | 'down', soft: boolean): string {
  if (!tints) {
    const css = getComputedStyle(document.documentElement);
    const ch = (n: string) => css.getPropertyValue(n).trim();
    const a = (n: string) => ch(n) || (n === '--flash-soft' ? '0.14' : '0.22');
    tints = {};
    for (const d of ['up', 'down'] as const) for (const s of [false, true]) tints[`${d}${s}`] = `rgb(${ch(`--c-${d}`)} / ${a(s ? '--flash-soft' : '--flash-strong')})`;
  }
  return tints[`${dir}${soft}`];
}

/**
 * Flash an element when `value` really changes: its background tints up / down and fades out over 900 ms. Web
 * Animations, so no class juggling and no forced layout; none at all with reduced motion (the value and its
 * +/− sign still update). `soft` uses the lighter tint for rows with coloured text.
 */
export function useFlash<T extends HTMLElement>(value: number | null | undefined, soft = false) {
  const ref = useRef<T>(null);
  const prev = useRef(value);
  useEffect(() => {
    const dir = flashDir(prev.current, value);
    prev.current = value;
    const el = ref.current;
    if (!dir || !el || !flashOn || reduce?.matches || !el.animate) return;
    el.animate([{ backgroundColor: tint(dir, soft) }, { backgroundColor: 'transparent' }], { duration: 900, easing: 'ease-out' });
  }, [value, soft]);
  return ref;
}

/**
 * Minutes since `value` last changed, once that is over `limitMs` (else null). For a feed refreshed on a timer
 * (the server's SOL price, every 5 min) a value that stops changing means refreshes are failing. Counted from
 * when this page first saw the value, so it can only under-state the age.
 */
export function useUnchangedFor(value: number | null, limitMs: number): number | null {
  const seen = useRef<{ v: number | null; at: number }>({ v: value, at: Date.now() });
  const [, tick] = useState(0);
  if (value !== seen.current.v) seen.current = { v: value, at: Date.now() };
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const age = Date.now() - seen.current.at;
  return value !== null && age > limitMs ? Math.floor(age / 60_000) : null;
}
