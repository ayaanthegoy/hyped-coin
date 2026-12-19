/**
 * Filter sheet for one board column: min / max for every number, link requirements, keywords.
 * Changes apply as you type; "Apply to all columns" copies this column's filters to the others.
 */
import { useEffect, useRef } from 'react';
import { emptyFilters, RANGE_FIELDS, type Filters, type Range, type RangeKey } from '../../lib/boardFilters';
import { IconX } from './icons';

function NumberBox({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={label}
      placeholder={label.endsWith('min') ? 'Min' : 'Max'}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      className="num w-full rounded-md border border-ink-600 bg-ink-900 px-2 py-1.5 text-[13px] text-ink-100 placeholder:text-ink-400 focus:border-blue-500 focus:outline-none"
    />
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 py-1 text-[13px] text-ink-100">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#4c7cf0]" />
      <span>
        {label}
        {hint && <span className="block text-[11px] text-ink-400">{hint}</span>}
      </span>
    </label>
  );
}

export function FilterPanel({
  title,
  filters,
  onChange,
  onApplyAll,
  onClose,
  shown,
  total,
}: {
  title: string;
  filters: Filters;
  onChange: (f: Filters) => void;
  onApplyAll: () => void;
  onClose: () => void;
  shown: number;
  total: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setRange = (key: RangeKey, r: Range) => {
    const ranges = { ...filters.ranges };
    if (r.min === null && r.max === null) delete ranges[key];
    else ranges[key] = r;
    onChange({ ...filters, ranges });
  };
  const groups = [...new Set(RANGE_FIELDS.map((f) => f.group))];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={`Filters: ${title}`}
        className="flex h-full w-full max-w-md flex-col border-l border-ink-700 bg-ink-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-100">Filters: {title}</h2>
            <p className="num text-[12px] text-ink-400">
              Showing {shown} of {total} coins
            </p>
          </div>
          <button onClick={onClose} aria-label="Close filters" className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100">
            <IconX />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {groups.map((g) => (
            <section key={g}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">{g}</h3>
              <div className="space-y-2">
                {RANGE_FIELDS.filter((f) => f.group === g).map((f) => {
                  const r = filters.ranges[f.key] ?? { min: null, max: null };
                  return (
                    <div key={f.key} className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2">
                      <span className="text-[13px] text-ink-100">
                        {f.label} <span className="text-[11px] text-ink-400">({f.unit})</span>
                      </span>
                      <NumberBox label={`${f.label} min`} value={r.min} onChange={(v) => setRange(f.key, { ...r, min: v })} />
                      <NumberBox label={`${f.label} max`} value={r.max} onChange={(v) => setRange(f.key, { ...r, max: v })} />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">Links</h3>
            <Toggle label="Has an X account" checked={filters.need.x} onChange={(v) => onChange({ ...filters, need: { ...filters.need, x: v } })} />
            <Toggle label="Has a Telegram group" checked={filters.need.telegram} onChange={(v) => onChange({ ...filters, need: { ...filters.need, telegram: v } })} />
            <Toggle label="Has a website" checked={filters.need.web} onChange={(v) => onChange({ ...filters, need: { ...filters.need, web: v } })} />
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">Keywords</h3>
            <div className="space-y-2">
              <input
                aria-label="Show only coins matching"
                placeholder="Show only: name, ticker or address (comma separated)"
                value={filters.include}
                onChange={(e) => onChange({ ...filters, include: e.target.value })}
                className="w-full rounded-md border border-ink-600 bg-ink-900 px-2 py-1.5 text-[13px] text-ink-100 placeholder:text-ink-400 focus:border-blue-500 focus:outline-none"
              />
              <input
                aria-label="Hide coins matching"
                placeholder="Hide: words to leave out"
                value={filters.exclude}
                onChange={(e) => onChange({ ...filters, exclude: e.target.value })}
                className="w-full rounded-md border border-ink-600 bg-ink-900 px-2 py-1.5 text-[13px] text-ink-100 placeholder:text-ink-400 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">Other</h3>
            <Toggle label="Hide mayhem-mode coins" checked={filters.hideMayhem} onChange={(v) => onChange({ ...filters, hideMayhem: v })} />
            <Toggle
              label="Keep coins with unknown values"
              hint="Older coins and coins found through Telegram have no wallet data. Off: a filter on that value hides them."
              checked={filters.includeUnknown}
              onChange={(v) => onChange({ ...filters, includeUnknown: v })}
            />
          </section>
        </div>

        <div className="flex items-center gap-2 border-t border-ink-700 px-5 py-3">
          <button onClick={() => onChange(emptyFilters())} className="rounded-md px-3 py-2 text-[13px] text-ink-300 hover:bg-ink-800 hover:text-ink-100">
            Clear
          </button>
          <button onClick={onApplyAll} className="rounded-md px-3 py-2 text-[13px] text-ink-300 hover:bg-ink-800 hover:text-ink-100">
            Apply to all columns
          </button>
          <button onClick={onClose} className="ml-auto rounded-md bg-blue-500 px-4 py-2 text-[13px] font-medium text-accent-on hover:bg-blue-400">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
