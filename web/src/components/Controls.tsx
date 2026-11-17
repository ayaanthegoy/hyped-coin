/**
 * Shared form controls: pill-shaped select with a chevron, segmented pill
 * group, pill search box, and the soft "surface" style used by every card.
 */
import { type ReactNode, useEffect, useRef } from 'react';

/** Card surface: no hard border, subtle lift from the background, diffused shadow. */
export const SURFACE = 'rounded-2xl bg-slate-900/50 shadow-[0_8px_30px_rgb(0,0,0,0.12)]';

export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className={className}>
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.06l3.71-3.83a.75.75 0 1 1 1.08 1.04l-4.25 4.39a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export interface Option<T> {
  value: T;
  label: string;
}

export function PillSelect<T extends string | number>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  /** Screen-reader label. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={String(value)}
        disabled={disabled}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onChange(o.value);
        }}
        className="cursor-pointer appearance-none rounded-full bg-slate-800/70 py-1.5 pl-3.5 pr-8 text-xs font-medium text-slate-200 shadow-sm transition-colors duration-200 hover:bg-slate-700/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-slate-900"
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      <Chevron className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
    </label>
  );
}

/** A row of pill buttons where one is selected. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-full bg-slate-800/60 p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 ${
              active ? 'bg-slate-100 text-slate-900 shadow' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** True when the key press is going into a text field (so shortcuts must not fire). */
const typingIn = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * Search box with global shortcuts:
 *   "/" or "s"  focus the search box (when not typing elsewhere and no dialog is open)
 *   Escape      clear the search and leave the box (dialogs handle their own Escape)
 */
export function SearchPill({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      const el = input.current;
      if (!el) return;
      if ((e.key === '/' || e.key === 's' || e.key === 'S') && !typingIn(e.target)) {
        e.preventDefault();
        el.focus();
        el.select();
      } else if (e.key === 'Escape') {
        // Clear the search; if focus sits in a pill dropdown, leave it too.
        if (latest.current.value) latest.current.onChange('');
        if (document.activeElement === el || document.activeElement?.tagName === 'SELECT') (document.activeElement as HTMLElement).blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Search</span>
      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-500">
        <path
          fillRule="evenodd"
          d="M9 3.5a5.5 5.5 0 1 0 3.47 9.77l3.13 3.13a.75.75 0 1 0 1.06-1.06l-3.13-3.13A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
          clipRule="evenodd"
        />
      </svg>
      <input
        ref={input}
        value={value}
        aria-keyshortcuts="/ s Escape"
        title="Press / or S to search, Esc to clear"
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-52 rounded-full bg-slate-800/70 py-1.5 pl-8 pr-8 text-xs text-slate-100 shadow-sm transition-colors duration-200 placeholder:text-slate-500 hover:bg-slate-700/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
      />
      <kbd aria-hidden className="pointer-events-none absolute right-2.5 rounded bg-slate-700/60 px-1.5 text-[10px] font-medium text-slate-400">/</kbd>
    </label>
  );
}

/** Small ⓘ icon with a hover/focus tooltip. Safe to place inside a button (renders spans only). */
export function InfoTip({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="group/info relative inline-flex">
      <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden className="h-3.5 w-3.5 text-slate-500 transition-colors group-hover/info:text-slate-300">
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.25v3a.75.75 0 0 0 1.5 0v-3.5A.75.75 0 0 0 10 9H9Z"
          clipRule="evenodd"
        />
      </svg>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-56 -translate-x-1/2 rounded-lg bg-slate-800 px-3 py-2 text-left text-xs font-normal normal-case leading-snug tracking-normal text-slate-200 opacity-0 shadow-xl transition-opacity duration-200 group-hover/info:opacity-100"
      >
        {children}
      </span>
    </span>
  );
}
