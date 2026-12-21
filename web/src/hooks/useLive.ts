/**
 * Live behaviour for the terminal board, without re-rendering the board:
 * - one shared 1-second clock; only the small counters that subscribe to it re-render each second;
 * - a flash ref: on a real change of a value (lib/terminal flashDir) the element's class restarts a 900 ms tint.
 *   Done on the element directly, so a flash never re-renders React. Reduced motion: the CSS removes it.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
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
    if (!dir || !el || reduce?.matches || !el.animate) return;
    el.animate([{ backgroundColor: tint(dir, soft) }, { backgroundColor: 'transparent' }], { duration: 900, easing: 'ease-out' });
  }, [value, soft]);
  return ref;
}
