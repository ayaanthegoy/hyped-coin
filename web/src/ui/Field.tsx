/** Form controls. Each has a visible label (placeholder text is never the label); hint and error are linked by id. */
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';
import { IconChevronDown } from './icons';

const CONTROL = 'tap h-9 w-full rounded border border-line-strong bg-surface px-3 text-sm text-fg placeholder:text-subtle hover:border-muted disabled:opacity-50';

function Wrap({ id, label, hint, error, hideLabel, children }: { id: string; label: string; hint?: string; error?: string; hideLabel?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className={cn('block text-xs font-medium text-muted', hideLabel && 'sr-only')}>
        {label}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-subtle">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs text-danger">{error}</p>}
    </div>
  );
}
const describedBy = (id: string, hint?: string, error?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; hideLabel?: boolean };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, hideLabel, id, className, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap id={fid} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <input ref={ref} id={fid} aria-invalid={error ? true : undefined} aria-describedby={describedBy(fid, hint, error)} className={cn(CONTROL, error && 'border-danger', className)} {...rest} />
    </Wrap>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; hideLabel?: boolean; options: { value: string; label: string }[] };
/** Native <select>: keyboard and screen-reader behaviour come from the browser. */
export function Select({ label, hint, hideLabel, options, id, className, ...rest }: SelectProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap id={fid} label={label} hint={hint} hideLabel={hideLabel}>
      <div className="relative">
        <select id={fid} aria-describedby={describedBy(fid, hint)} className={cn(CONTROL, 'appearance-none pr-8', className)} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <IconChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
      </div>
    </Wrap>
  );
}

export function Checkbox({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined}
        className="tap mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong accent-[rgb(var(--c-accent))]" />
      <div>
        <label htmlFor={id} className="text-sm text-fg">{label}</label>
        {hint && <p id={`${id}-hint`} className="text-xs text-subtle">{hint}</p>}
      </div>
    </div>
  );
}

/** On/off switch (role="switch"); the state is also written out ("On" / "Off"), not shown by colour alone. */
export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span id={`${id}-label`} className="text-sm text-fg">{label}</span>
        {hint && <p id={`${id}-hint`} className="text-xs text-subtle">{hint}</p>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-label`} aria-describedby={hint ? `${id}-hint` : undefined} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('tap inline-flex h-7 shrink-0 items-center gap-2 rounded border px-1 text-xs font-medium', checked ? 'border-accent bg-accent-soft text-accent-fg' : 'border-line-strong bg-surface text-muted')}>
        <span aria-hidden className={cn('h-5 w-5 rounded-sm', checked ? 'order-2 bg-accent' : 'bg-line-strong')} />
        <span className={checked ? 'order-1 pl-1' : 'pr-1'}>{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}
