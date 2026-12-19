/**
 * Tabs (WAI-ARIA tabs, automatic activation): one tab in the Tab order, arrow keys move and select, Home/End jump.
 * Segmented is the same keyboard model for a small set of choices that isn't switching panels (role="radiogroup").
 */
import { useId, useRef, type ReactNode } from 'react';
import { cn } from './cn';
import { moveIndex } from './keys';

export function Tabs<T extends string>({ label, value, onChange, tabs, panelId }: { label: string; value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number }[]; panelId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.value === value);
    const n = moveIndex(e.key, i, tabs.length, 'horizontal');
    if (n === null) return;
    e.preventDefault();
    onChange(tabs[n].value);
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[n]?.focus();
  };
  return (
    <div ref={ref} role="tablist" aria-label={label} onKeyDown={onKey} className="flex gap-1 border-b border-line">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button key={t.value} id={`${id}-${t.value}`} type="button" role="tab" aria-selected={active} aria-controls={panelId} tabIndex={active ? 0 : -1} onClick={() => onChange(t.value)}
            className={cn('tap -mb-px inline-flex h-9 items-center gap-1.5 border-b-2 px-3 text-sm font-medium', active ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')}>
            {t.label}
            {t.count !== undefined && <span className="num text-xs text-subtle">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ label, value, onChange, options, hideLabel }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; hideLabel?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const onKey = (e: React.KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value);
    const n = moveIndex(e.key, i, options.length, 'horizontal') ?? moveIndex(e.key, i, options.length, 'vertical');
    if (n === null) return;
    e.preventDefault();
    onChange(options[n].value);
    ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[n]?.focus();
  };
  return (
    <div className="inline-flex items-center gap-2">
      <span id={id} className={cn('text-xs font-medium text-muted', hideLabel && 'sr-only')}>{label}</span>
      <div ref={ref} role="radiogroup" aria-labelledby={id} onKeyDown={onKey} className="inline-flex rounded border border-line-strong p-0.5">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
              className={cn('tap inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium', on ? 'bg-surface-3 text-fg' : 'text-muted hover:text-fg')}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
