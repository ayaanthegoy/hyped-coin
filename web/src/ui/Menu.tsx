/**
 * Menu button (WAI-ARIA menu button pattern): Enter/Space/ArrowDown opens and focuses the first item, arrows move,
 * Home/End jump, Escape closes and returns focus to the button, Tab closes. Items can be actions or radio choices.
 * `label` is the button's accessible name: when the button shows text, the label must contain that text (WCAG 2.5.3).
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';
import { moveIndex } from './keys';
import { IconCheck } from './icons';

export type MenuItem =
  | { kind: 'action'; label: string; onSelect: () => void; tone?: 'danger'; hint?: ReactNode }
  | { kind: 'radio'; label: string; checked: boolean; onSelect: () => void; icon?: ReactNode }
  | { kind: 'separator' }
  | { kind: 'heading'; label: string };

export function Menu({ label, button, items, align = 'right', header }: { label: string; button: ReactNode; items: MenuItem[]; align?: 'left' | 'right'; header?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusables = () => [...(list.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
  const focusAt = (i: number) => focusables()[i]?.focus();

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) btn.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    focusAt(0);
    const outside = (e: MouseEvent) => {
      if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open, close]);

  const onListKey = (e: React.KeyboardEvent) => {
    const els = focusables();
    const i = els.indexOf(document.activeElement as HTMLElement);
    const n = moveIndex(e.key, i, els.length);
    if (n !== null) {
      e.preventDefault();
      focusAt(n);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  return (
    <div className="relative">
      <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="tap inline-flex h-8 items-center gap-2 rounded border border-line-strong bg-surface px-3 text-sm text-fg hover:bg-surface-2">
        {button}
      </button>
      {open && (
        <div ref={list} id={id} role="menu" aria-label={label} onKeyDown={onListKey}
          className={cn('absolute z-menu mt-1 min-w-[14rem] rounded border border-line bg-surface p-1 text-sm shadow-float', align === 'right' ? 'right-0' : 'left-0')}>
          {header}
          {items.map((it, i) =>
            it.kind === 'separator' ? (
              <div key={i} role="separator" className="my-1 h-px bg-line" />
            ) : it.kind === 'heading' ? (
              <div key={i} role="presentation" className="px-2 pb-1 pt-2 text-xs font-medium text-subtle">{it.label}</div>
            ) : (
              <button key={i} type="button" tabIndex={-1} role={it.kind === 'radio' ? 'menuitemradio' : 'menuitem'} aria-checked={it.kind === 'radio' ? it.checked : undefined}
                onClick={() => {
                  it.onSelect();
                  if (it.kind === 'action') close();
                }}
                className={cn('tap flex min-h-[32px] w-full items-center gap-2 rounded px-2 text-left hover:bg-surface-2 focus-visible:bg-surface-2', it.kind === 'action' && it.tone === 'danger' ? 'text-danger' : 'text-fg')}>
                {it.kind === 'radio' && <span className="grid w-4 place-items-center">{it.checked ? <IconCheck className="h-4 w-4" /> : null}</span>}
                {it.kind === 'radio' && it.icon}
                <span className="flex-1">{it.label}</span>
                {it.kind === 'action' && it.hint}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
