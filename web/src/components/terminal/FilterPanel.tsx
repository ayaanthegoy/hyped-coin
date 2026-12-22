/**
 * One column's filters (round 2, section 2): sort, presets, activity and trap toggles with how many each hides, every
 * field the board has (min / max), and the fields that need live trade data, built disabled. Changes apply as they
 * are made, with "Showing N of M". Opening from a header chip scrolls to that chip's field.
 */
import { useEffect, useState } from 'react';
import {
  defaultColumn,
  deletePreset,
  MC_PRESETS_K,
  PART_B_FIELDS,
  PART_B_TIP,
  RANGE_FIELDS,
  renamePreset,
  savePreset,
  SIGNAL_MINS,
  SORTS,
  type ColumnKey,
  type ColumnSetup,
  type Filters,
  type Preset,
  type Range,
  type RangeKey,
  type SortKey,
} from '../../lib/boardFilters';
import type { ColumnList } from '../../lib/terminal';
import { btnCls, NumberInput, primaryCls, Section, Seg, selectCls, Sheet, textCls, Toggle } from './Sheet';

export function FilterPanel({
  column,
  title,
  setup,
  onChange,
  onApplyAll,
  onClose,
  list,
  focusField,
  presets,
  onPresets,
  safetyLocked,
}: {
  column: ColumnKey;
  title: string;
  setup: ColumnSetup;
  onChange: (s: ColumnSetup) => void;
  onApplyAll: () => void;
  onClose: () => void;
  list: ColumnList;
  /** Panel field to scroll to on open (from a header chip). */
  focusField: string | null;
  presets: Preset[];
  onPresets: (p: Preset[]) => void;
  safetyLocked: boolean;
}) {
  const f = setup.filters;
  const set = (patch: Partial<Filters>) => onChange({ ...setup, filters: { ...f, ...patch } });
  const setRange = (key: RangeKey, r: Range) => {
    const ranges = { ...f.ranges };
    if (r.min === null && r.max === null) delete ranges[key];
    else ranges[key] = r;
    set({ ranges });
  };
  const [ageUnit, setAgeUnit] = useState<'min' | 'h'>(() => ((f.ranges.ageMin?.max ?? f.ranges.ageMin?.min ?? 0) >= 120 ? 'h' : 'min'));
  const [presetId, setPresetId] = useState('');
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const shown = list.sorted.length;
  const chosen = presets.find((p) => p.id === presetId) ?? null;

  useEffect(() => {
    if (!focusField) return;
    const el = document.querySelector<HTMLElement>(`[data-field="${focusField}"]`);
    el?.scrollIntoView({ block: 'start' });
    el?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, [focusField]);

  const row = (key: RangeKey) => {
    const field: { label: string; unit: string; bounds: 'both' | 'min' | 'max'; hint?: string } = RANGE_FIELDS.find((x) => x.key === key)!;
    const rg = f.ranges[key] ?? { min: null, max: null };
    const locked = key === 'safety' && safetyLocked;
    const isAge = key === 'ageMin';
    const k = isAge && ageUnit === 'h' ? 60 : 1;
    const to = (v: number | null) => (v === null ? null : +(v / k).toFixed(2));
    const from = (v: number | null) => (v === null ? null : v * k);
    const unit = isAge ? ageUnit : field.unit;
    return (
      <div key={key} data-field={key} className="scroll-mt-2">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-sm text-fg" title={field.hint}>
            {field.label} <span className="text-xs text-subtle">({unit})</span>
          </span>
          {isAge && (
            <select aria-label="Age unit" value={ageUnit} onChange={(e) => setAgeUnit(e.target.value as 'min' | 'h')} className={`${selectCls} h-7 text-xs`}>
              <option value="min">minutes</option>
              <option value="h">hours</option>
            </select>
          )}
          {field.bounds !== 'max' && (
            <span className="w-[84px]">
              <NumberInput value={to(rg.min)} onChange={(v) => setRange(key, { ...rg, min: from(v) })} label={`${field.label} min`} placeholder="Min" disabled={locked} title={locked ? 'Safety scores are in Pro' : undefined} />
            </span>
          )}
          {field.bounds !== 'min' && (
            <span className="w-[84px]">
              <NumberInput value={to(rg.max)} onChange={(v) => setRange(key, { ...rg, max: from(v) })} label={`${field.label} max`} placeholder="Max" disabled={locked} />
            </span>
          )}
        </div>
        {key === 'mcK' && (
          <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label="Market cap minimum presets">
            {MC_PRESETS_K.map((p) => (
              <button key={p} type="button" aria-pressed={rg.min === p} onClick={() => setRange('mcK', { ...rg, min: rg.min === p ? null : p })} className={`tap h-7 rounded-chip border px-2 font-mono text-2xs ${rg.min === p ? 'border-accent text-accent' : 'border-line-strong text-muted hover:text-fg'}`}>
                ≥ ${p}K
              </button>
            ))}
          </div>
        )}
        {field.hint && key !== 'mcK' && <p className="mt-0.5 text-2xs text-subtle">{field.hint}</p>}
      </div>
    );
  };
  const group = (g: string) => RANGE_FIELDS.filter((x) => x.group === g).map((x) => row(x.key));

  return (
    <Sheet
      title={`Filters · ${title}`}
      sub={
        <span className="num font-mono" role="status">
          Showing {shown.toLocaleString('en-US')} of {list.total.toLocaleString('en-US')} coins at this stage
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnCls} onClick={() => onChange(defaultColumn(column))} title="Back to this column's defaults (no trades and traps hidden)">
            Clear all
          </button>
          <button type="button" className={btnCls} onClick={onApplyAll} title="Copy this column's filters and sort to the other two columns">
            Apply to all columns
          </button>
          <button type="button" className={`${primaryCls} ml-auto`} onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <Section title="Sort" id="sort">
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="f-sort">
            Sort by
          </label>
          <select id="f-sort" value={setup.sort} onChange={(e) => onChange({ ...setup, sort: e.target.value as SortKey })} className={`${selectCls} min-w-0 flex-1`}>
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                Sort by {s.label.toLowerCase()}
              </option>
            ))}
          </select>
          <Seg label="Sort direction" value={setup.dir} onChange={(d) => onChange({ ...setup, dir: d })} options={[{ value: 'desc', label: 'High → low' }, { value: 'asc', label: 'Low → high' }]} />
        </div>
        <p className="text-2xs text-subtle">Coins with no value for the sort go last.</p>
      </Section>

      <Section title="Presets" id="presets">
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="f-preset">
            Preset
          </label>
          <select
            id="f-preset"
            value={presetId}
            onChange={(e) => {
              const id = e.target.value;
              setPresetId(id);
              setRenaming(false);
              const p = presets.find((x) => x.id === id);
              if (p) onChange(JSON.parse(JSON.stringify(p.setup)) as ColumnSetup);
            }}
            className={`${selectCls} min-w-0 flex-1`}
          >
            <option value="">Load a preset…</option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.starter ? ' (starter)' : ''}
              </option>
            ))}
          </select>
          {chosen && (
            <>
              <button type="button" className={btnCls} onClick={() => (setRenaming(true), setName(chosen.name))}>
                Rename
              </button>
              <button type="button" className={btnCls} onClick={() => (onPresets(deletePreset(presets, chosen.id)), setPresetId(''))}>
                Delete
              </button>
            </>
          )}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (renaming && chosen) {
              onPresets(renamePreset(presets, chosen.id, name));
              setRenaming(false);
            } else {
              const next = savePreset(presets, name, setup);
              onPresets(next);
              setPresetId(next.find((p) => p.name.toLowerCase() === name.trim().toLowerCase())?.id ?? '');
            }
            setName('');
          }}
        >
          <input aria-label={renaming ? 'New preset name' : 'Name for a new preset'} placeholder={renaming ? 'New name' : 'Name these filters, e.g. Early movers'} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={textCls} />
          <button type="submit" className={btnCls} disabled={!name.trim()}>
            {renaming ? 'Rename' : 'Save as preset'}
          </button>
        </form>
        <p className="text-2xs text-subtle">A preset is this column’s filters and sort, kept in this browser. Saving with an existing name updates it.</p>
      </Section>

      <Section title="Activity" id="activity">
        <Toggle
          checked={f.hideNoTrades}
          onChange={(v) => set({ hideNoTrades: v })}
          label="Hide coins with no trades in the last 5 min"
          hint="Only where that is known: DexScreener trade counts, or curve coins this page watched for 5 min with the trade feed on. Coins we can’t tell about stay visible."
          count={f.hideNoTrades ? list.hidden.noTrades : null}
        />
        <Toggle
          checked={f.hideFlat}
          onChange={(v) => set({ hideFlat: v })}
          label="Also hide coins with a flat market cap for 5 min (may hide some that traded)"
          hint="For coins whose trades we can’t see, mostly graduated coins priced from snapshots every 1–5 min."
          count={f.hideFlat ? list.hidden.flat : null}
        />
      </Section>

      <Section title="Traps and missing market cap" id="traps">
        <Toggle checked={f.hideTraps} onChange={(v) => set({ hideTraps: v })} label="Hide traps" hint="Coins with red flags (safety grade red) and coins that collapsed 80%+ from their peak." count={f.hideTraps ? list.hidden.trap : null} />
        <Toggle
          checked={f.hideNoMcap}
          onChange={(v) => set({ hideNoMcap: v })}
          label="Hide coins with no market cap"
          hint="The board sends some coins without a market cap (mostly mayhem-mode coins, and untraded coins DexScreener has no price for). They can't be charted or compared. Shown or not, they always sort after coins with one."
          count={f.hideNoMcap ? list.hidden.noMcap : null}
        />
      </Section>

      <Section title="Signal" id="signal">
        <Seg label="Minimum signal" value={f.signalMin} onChange={(v) => set({ signalMin: v })} options={SIGNAL_MINS.map((t) => ({ value: t, label: t ? `${t}+` : 'Any', title: t ? `Current signal ${t} or higher` : 'Any coin, with or without a signal' }))} />
        <p className="text-2xs text-subtle">The current signal only (a signal that has lapsed doesn’t count). Signals exist for recorder coins only.</p>
      </Section>

      <Section title="Market">{group('Market')}</Section>
      <Section title="Trading, last 5 min">{group('Trading, last 5 min')}</Section>
      <Section title="Wallets">{group('Wallets')}</Section>

      <Section title="Safety and checks" id="checks">
        {row('safety')}
        <Toggle checked={f.hideUntested} onChange={(v) => set({ hideUntested: v })} label="Hide coins with untested warnings" hint="Serial creator, relaunch, possible impersonation and similar: new checks, not yet tested against outcomes." />
        <Toggle checked={f.hideUnchecked} onChange={(v) => set({ hideUnchecked: v })} disabled={safetyLocked} title={safetyLocked ? 'Safety scores are in Pro' : undefined} label="Hide coins whose safety isn’t checked yet" hint="Includes all DexScreener-priced coins (they aren’t safety-checked)." />
        <div className="flex items-center justify-between gap-2 text-sm">
          Mayhem coins
          <Seg label="Mayhem coins" value={f.mayhem} onChange={(v) => set({ mayhem: v })} options={[{ value: 'any', label: 'Show' }, { value: 'only', label: 'Only' }, { value: 'hide', label: 'Hide' }]} />
        </div>
      </Section>

      <Section title="Telegram calls" id="telegram">
        <div className="flex items-center gap-2 text-sm">
          <span className="flex-1">At least</span>
          <span className="w-[72px]">
            <NumberInput value={f.tgMin} onChange={(v) => set({ tgMin: v })} label="Minimum Telegram calls" placeholder="Calls" step={1} />
          </span>
          <span>calls from channels with trust ≥</span>
          <span className="w-[64px]">
            <NumberInput value={f.tgTrustMin} onChange={(v) => set({ tgTrustMin: v })} label="Minimum channel trust" placeholder="Any" step={1} />
          </span>
        </div>
        <p className="text-2xs text-subtle">Trust is the channel’s 0–100 score on the Callers page. Calls from tracked channels in the last 48 h.</p>
      </Section>

      <Section title="Links" id="links">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Toggle checked={f.need.web} onChange={(v) => set({ need: { ...f.need, web: v } })} label="Has website" />
          <Toggle checked={f.need.x} onChange={(v) => set({ need: { ...f.need, x: v } })} label="Has X" />
          <Toggle checked={f.need.telegram} onChange={(v) => set({ need: { ...f.need, telegram: v } })} label="Has Telegram" />
        </div>
        <p className="text-2xs text-subtle">Links are looked up for active coins only; a coin never looked up counts as unknown.</p>
      </Section>

      <Section title="Words" id="words">
        <label className="block text-sm">
          Name or ticker includes any of
          <input value={f.include} onChange={(e) => set({ include: e.target.value })} placeholder="e.g. cat, dog" className={`${textCls} mt-1`} />
        </label>
        <label className="block text-sm">
          Hide names or tickers with any of
          <input value={f.exclude} onChange={(e) => set({ exclude: e.target.value })} placeholder="e.g. trump, elon" className={`${textCls} mt-1`} />
        </label>
      </Section>

      <Section title="Missing data" id="unknown">
        <Toggle checked={f.includeUnknown} onChange={(v) => set({ includeUnknown: v })} label="Keep coins with no data for a filter" hint="E.g. a buyers filter keeps DexScreener coins, which have no buyer count. Off: they are hidden." />
      </Section>

      <Section title="Needs live trade data (next update)" id="partb">
        {PART_B_FIELDS.map((x) => (
          <div key={x.key} className="flex items-center gap-2" title={PART_B_TIP}>
            <span className="min-w-0 flex-1 text-sm text-muted">
              {x.label} <span className="text-xs text-subtle">({x.unit})</span>
            </span>
            <span className="w-[84px]">
              <NumberInput value={null} onChange={() => undefined} label={`${x.label}: ${PART_B_TIP}`} placeholder="–" disabled title={PART_B_TIP} />
            </span>
          </div>
        ))}
        <p className="text-2xs text-subtle">{PART_B_TIP}: these need per-trade and holder data the app doesn’t have yet. Nothing is estimated.</p>
      </Section>
    </Sheet>
  );
}
