/**
 * Side sheet for the terminal's panels (filters, alerts, settings): flat, right-hand, 420 px (full screen under
 * 640 px), focus kept inside, Esc or the Close button closes and focus returns to what opened it. Small form
 * pieces shared by the panels live here too.
 */
import { useRef, type ReactNode } from 'react';
import { useFocusTrap } from '../../ui/Dialog';
import { cn } from '../../ui/cn';

export function Sheet({ title, sub, onClose, children, footer, width = 420, labelledBy }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);
  const id = labelledBy ?? `sheet-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="fixed inset-0 z-dialog flex justify-end bg-bg/70" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="flex h-full w-full flex-col border-l border-line-strong bg-bg-2 text-fg focus:outline-none" style={{ maxWidth: width }}>
        <div className="flex shrink-0 items-start gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id={id} className="text-[15px] font-semibold">
              {title}
            </h2>
            {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
          </div>
          <button type="button" onClick={onClose} title="Close (Esc)" className="tap h-[30px] shrink-0 rounded border border-line-strong px-2.5 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg">
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" tabIndex={-1}>
          {children}
        </div>
        {footer && <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Section({ title, id, children, aside }: { title: string; id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} data-field={id} className="scroll-mt-2 border-b border-line px-4 py-3">
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="label-caps text-subtle">{title}</h3>
        {aside && <span className="ml-auto text-2xs text-subtle">{aside}</span>}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Toggle({ checked, onChange, label, hint, count, disabled, title }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; count?: number | null; disabled?: boolean; title?: string }) {
  return (
    <label className={cn('flex items-start gap-2.5 text-sm', disabled ? 'cursor-not-allowed text-muted' : 'cursor-pointer text-fg')} title={title}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--c-accent))]" />
      <span className="min-w-0 flex-1">
        {label}
        {hint && <span className="block text-xs text-subtle">{hint}</span>}
      </span>
      {count != null && <span className="num shrink-0 font-mono text-2xs text-muted">{count.toLocaleString('en-US')} hidden</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, label, placeholder, disabled, title, step }: { value: number | null; onChange: (v: number | null) => void; label: string; placeholder: string; disabled?: boolean; title?: string; step?: number }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={label}
      title={title ?? label}
      placeholder={placeholder}
      disabled={disabled}
      step={step ?? 'any'}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' || !Number.isFinite(Number(e.target.value)) ? null : Number(e.target.value))}
      className="num tap h-8 w-full min-w-0 rounded border border-line-input bg-bg px-2 font-mono text-sm text-fg placeholder:text-subtle disabled:cursor-not-allowed disabled:border-line-strong disabled:bg-surface"
    />
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded border border-line-strong p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn('tap h-7 min-w-[34px] rounded-chip px-2 text-sm', value === o.value ? 'bg-raised font-medium text-fg' : 'text-muted hover:text-fg')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const btnCls = 'tap inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded border border-line-strong px-3 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg disabled:cursor-not-allowed disabled:border-line disabled:text-subtle disabled:opacity-60 disabled:hover:bg-transparent';
export const primaryCls = 'tap inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded bg-accent px-3 text-sm font-semibold text-accent-on hover:brightness-95 disabled:opacity-60';
export const selectCls = 'tap h-8 rounded border border-line-input bg-bg px-2 text-sm text-fg';
export const textCls = 'tap h-8 w-full min-w-0 rounded border border-line-input bg-bg px-2 text-sm text-fg placeholder:text-subtle';
