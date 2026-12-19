/** Pure keyboard helpers shared by Menu, Tabs, Segmented and Dialog (unit-tested in tests/uiFoundations.test.ts). */

/** Next index for arrow / Home / End keys in a list of `count` items (wraps). null = the key isn't a move key. */
export function moveIndex(key: string, index: number, count: number, orientation: 'vertical' | 'horizontal' = 'vertical'): number | null {
  if (count <= 0) return null;
  const next = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const prev = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
  if (key === next) return (index + 1 + count) % count;
  if (key === prev) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** Focus trap: which focusable element Tab / Shift+Tab should move to, or null to let the browser handle it. */
export function trapIndex(current: number, count: number, shift: boolean): number | null {
  if (count === 0) return -1; // nothing focusable: keep focus on the container
  if (current === -1) return shift ? count - 1 : 0; // focus is outside the list (e.g. on the container)
  if (!shift && current === count - 1) return 0;
  if (shift && current === 0) return count - 1;
  return null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Visible, focusable elements inside a container, in DOM order. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
}
