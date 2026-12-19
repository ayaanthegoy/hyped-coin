/**
 * Tooltip for supplementary text. Shows on hover and on keyboard focus, stays open while the pointer is over it,
 * hides on Escape (WCAG 1.4.13). The trigger is linked with aria-describedby. Never put essential information
 * only in a tooltip.
 */
import { cloneElement, useEffect, useId, useState, type ReactElement } from 'react';
import { cn } from './cn';

export function Tooltip({ text, children, side = 'top' }: { text: string; children: ReactElement; side?: 'top' | 'bottom' }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {cloneElement(children, { 'aria-describedby': id })}
      <span id={id} role="tooltip" className={cn('absolute left-1/2 z-menu w-max max-w-[16rem] -translate-x-1/2 rounded border border-line bg-surface px-2 py-1 text-xs text-fg shadow-float', side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5', !open && 'hidden')}>
        {text}
      </span>
    </span>
  );
}
