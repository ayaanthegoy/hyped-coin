/**
 * Settings (round 2, section 6), kept in this browser: density, columns (show / hide, order) and the right rail, card
 * candle size, currency, sound (with a test), flash animations, hidden coins (unhide), the keyboard shortcuts, and
 * resets. Every change applies at once.
 */
import { STAGES } from '../../lib/terminal';
import { CANDLES, moveColumn, SHORTCUTS, toggleColumn, unhideCoin, type Settings } from '../../lib/settings';
import { since } from '../../lib/terminal';
import { intervalLabel } from '../../lib/coinView';
import { useSecond } from '../../hooks/useLive';
import { playBlip } from '../../hooks/useAlerts';
import { btnCls, Section, Seg, Sheet, Toggle } from './Sheet';

export function SettingsPanel({ settings: s, onChange, onClose, onResetAll, onResetFilters, onCopyLink }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void; onResetAll: () => void; onResetFilters: () => void; onCopyLink: () => void }) {
  const now = useSecond();
  const title = (k: string) => STAGES.find((x) => x.key === k)!.title;
  return (
    <Sheet
      title="Settings"
      sub="Kept in this browser."
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnCls} onClick={onResetFilters} title="All three columns back to their default filters and sort">
            Reset filters
          </button>
          <button type="button" className={btnCls} onClick={onResetAll} title="Settings, filters, scan mode and hidden coins back to defaults (rules and presets are kept)">
            Reset all settings
          </button>
        </>
      }
    >
      <Section title="Display">
        <div className="flex items-center justify-between gap-2 text-sm">
          Card size
          <Seg label="Card size" value={s.density} onChange={(v) => onChange({ ...s, density: v })} options={[{ value: 'comfortable', label: 'Comfortable', title: 'With the candle chart (about 132 px)' }, { value: 'compact', label: 'Compact', title: 'No chart row (about 96 px): more coins on screen' }]} />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          Card candles
          <Seg label="Card candle size" value={s.cardCandleMs} onChange={(v) => onChange({ ...s, cardCandleMs: v })} options={CANDLES.map((ms) => ({ value: ms, label: ms === 0 ? 'Auto' : intervalLabel(ms), title: ms === 0 ? 'Per coin: the smallest candle size whose history fills the chart (a quiet coin shows a longer span)' : `${intervalLabel(ms)} candles on every card` }))} />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          Values in
          <Seg label="Currency" value={s.unit} onChange={(v) => onChange({ ...s, unit: v })} options={[{ value: 'usd', label: 'USD' }, { value: 'sol', label: 'SOL' }]} />
        </div>
        <Toggle
          checked={s.holdOnHover}
          onChange={(v) => onChange({ ...s, holdOnHover: v })}
          label="Hold order while hovering"
          hint="Cards stop re-sorting while your mouse is over a column, so nothing jumps under your cursor. Prices still update. Resumes when the mouse leaves, the window loses focus, or after 10 s without movement."
        />
        <Toggle checked={s.flash} onChange={(v) => onChange({ ...s, flash: v })} label="Flash values when they change" hint="Off: values still update, without the 900 ms tint. Always off when your system asks for reduced motion." />
      </Section>

      <Section title="Columns">
        <ul className="space-y-1.5">
          {s.columns.map((k, i) => (
            <li key={k} className="flex items-center gap-2">
              <Toggle checked={!s.hiddenColumns.includes(k)} onChange={(v) => onChange(toggleColumn(s, k, v))} label={title(k)} />
              <span className="ml-auto flex gap-1">
                <button type="button" className={`${btnCls} h-7 px-2 text-xs`} disabled={i === 0} onClick={() => onChange(moveColumn(s, k, -1))} aria-label={`Move left: ${title(k)}`}>
                  Move left
                </button>
                <button type="button" className={`${btnCls} h-7 px-2 text-xs`} disabled={i === s.columns.length - 1} onClick={() => onChange(moveColumn(s, k, 1))} aria-label={`Move right: ${title(k)}`}>
                  Move right
                </button>
              </span>
            </li>
          ))}
        </ul>
        <Toggle checked={s.rail} onChange={(v) => onChange({ ...s, rail: v })} label="Signals feed and trades panel on the right" hint="On narrower screens it opens from the “Signals feed” button instead." />
        <p className="text-2xs text-subtle">At least one column stays shown.</p>
      </Section>

      <Section title="Sound">
        <Toggle checked={s.sound.on} onChange={(v) => onChange({ ...s, sound: { ...s.sound, on: v } })} label="Play a sound for alerts" />
        <div className="flex items-center gap-3 text-sm">
          <label htmlFor="vol" className="shrink-0">
            Volume
          </label>
          <input id="vol" type="range" min={0} max={1} step={0.05} value={s.sound.volume} disabled={!s.sound.on} onChange={(e) => onChange({ ...s, sound: { ...s.sound, volume: Number(e.target.value) } })} className="min-w-0 flex-1 accent-[rgb(var(--c-accent))]" />
          <span className="num w-10 shrink-0 text-right font-mono text-xs text-muted">{Math.round(s.sound.volume * 100)}%</span>
          <button type="button" className={`${btnCls} h-7 px-2 text-xs`} disabled={!s.sound.on} onClick={() => playBlip(s.sound.volume)}>
            Test sound
          </button>
        </div>
      </Section>

      <Section title="Hidden coins" aside={s.hiddenCoins.length ? `${s.hiddenCoins.length}` : undefined}>
        {s.hiddenCoins.length === 0 ? (
          <p className="text-xs text-subtle">No hidden coins. Use “Hide” on a coin card to keep it off the board.</p>
        ) : (
          <ul className="divide-y divide-line rounded border border-line">
            {[...s.hiddenCoins].reverse().map((h) => (
              <li key={h.mint} className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="truncate text-sm text-fg">{h.name}</span>
                <span className="num font-mono text-2xs text-subtle">
                  {h.mint.slice(0, 4)}…{h.mint.slice(-4)} · hidden {since(h.at, now)} ago
                </span>
                <button type="button" className={`${btnCls} ml-auto h-7 px-2 text-xs`} onClick={() => onChange(unhideCoin(s, h.mint))} aria-label={`Unhide ${h.name}`}>
                  Unhide
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Share">
        <button type="button" className={btnCls} onClick={onCopyLink}>
          Copy a link to this view
        </button>
        <p className="text-2xs text-subtle">The link opens the board with your filters and sort.</p>
      </Section>

      <Section title="Keyboard shortcuts">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded-chip border border-line-strong px-1.5 font-mono text-2xs text-fg-2">{k}</kbd>
              </dt>
              <dd className="text-fg-2">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </Sheet>
  );
}
