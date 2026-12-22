/**
 * Alert rules panel (round 2, section 4): a rule builder that reads as a sentence, the rules (on / off, edit, delete,
 * last fired), the last 50 alerts fired (click to open the coin), and the server's existing Telegram / Discord
 * alerts for watchlist coins. Rules run in this browser on the board data; per-rule Telegram is "coming soon".
 */
import { useState } from 'react';
import { conditionText, MOVE_MINS, newRule, ruleSentence, SCOPE_TEXT, type AlertRule, type Condition, type FiredAlert, type Scope } from '../../lib/alertRules';
import { since } from '../../lib/terminal';
import { useSecond } from '../../hooks/useLive';
import { btnCls, NumberInput, primaryCls, Section, selectCls, Sheet, Toggle } from './Sheet';

const KINDS: { kind: Condition['kind']; label: string }[] = [
  { kind: 'signal', label: 'reaches a signal' },
  { kind: 'mcap', label: 'market cap crosses' },
  { kind: 'move', label: 'moves by' },
  { kind: 'call', label: 'is called on Telegram' },
  { kind: 'risk', label: 'gets a red flag or collapses' },
];
const defaultCond = (k: Condition['kind']): Condition =>
  k === 'signal' ? { kind: 'signal', min: 90 } : k === 'mcap' ? { kind: 'mcap', dir: 'above', usd: 50_000 } : k === 'move' ? { kind: 'move', dir: 'either', pct: 20, mins: 5 } : k === 'call' ? { kind: 'call', trustMin: 60 } : { kind: 'risk' };

function Builder({ init, coin, onSave, onCancel }: { init: AlertRule; coin: { mint: string; name: string } | null; onSave: (r: AlertRule) => void; onCancel: () => void }) {
  const [r, setR] = useState<AlertRule>(init);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const c = r.cond;
  const watchedOnly = c.kind === 'move' || c.kind === 'risk';
  const scopes: Scope[] = [...(r.scope === 'coin' || coin ? (['coin'] as Scope[]) : []), ...(watchedOnly ? (['watched'] as Scope[]) : (['any', 'new', 'watched'] as Scope[]))];
  const setCond = (next: Condition) => {
    const scope = (next.kind === 'move' || next.kind === 'risk') && (r.scope === 'any' || r.scope === 'new') ? 'watched' : r.scope;
    setR({ ...r, cond: next, scope });
  };
  const pick = 'inline-block align-baseline';
  return (
    <form
      aria-label="Alert rule"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(r);
      }}
      className="space-y-3"
    >
      <p className="text-sm leading-9 text-fg">
        <strong className="font-semibold">Notify me</strong> when{' '}
        <select aria-label="Which coins" value={r.scope} onChange={(e) => setR({ ...r, scope: e.target.value as Scope, ...(e.target.value === 'coin' && coin ? { mint: coin.mint, coinName: coin.name } : {}) })} className={`${selectCls} ${pick} font-semibold`}>
          {scopes.map((s) => (
            <option key={s} value={s}>
              {s === 'coin' ? (r.coinName ?? coin?.name ?? 'this coin') : SCOPE_TEXT[s]}
            </option>
          ))}
        </select>{' '}
        <select aria-label="Condition" value={c.kind} onChange={(e) => setCond(defaultCond(e.target.value as Condition['kind']))} className={`${selectCls} ${pick} font-semibold`}>
          {KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>{' '}
        {c.kind === 'signal' && (
          <select aria-label="Signal level" value={c.min} onChange={(e) => setCond({ ...c, min: Number(e.target.value) as 60 | 80 | 90 | 95 })} className={`${selectCls} ${pick} font-semibold`}>
            {[60, 80, 90, 95].map((v) => (
              <option key={v} value={v}>
                ≥ {v}
              </option>
            ))}
          </select>
        )}
        {c.kind === 'mcap' && (
          <>
            <select aria-label="Direction" value={c.dir} onChange={(e) => setCond({ ...c, dir: e.target.value as 'above' | 'below' })} className={`${selectCls} ${pick} font-semibold`}>
              <option value="above">above</option>
              <option value="below">below</option>
            </select>{' '}
            $
            <span className="inline-block w-[90px] align-baseline">
              <NumberInput value={c.usd / 1000} onChange={(v) => setCond({ ...c, usd: Math.max(0, (v ?? 0) * 1000) })} label="Market cap in thousands of dollars" placeholder="50" />
            </span>
            K
          </>
        )}
        {c.kind === 'move' && (
          <>
            <select aria-label="Direction" value={c.dir} onChange={(e) => setCond({ ...c, dir: e.target.value as 'up' | 'down' | 'either' })} className={`${selectCls} ${pick} font-semibold`}>
              <option value="either">±</option>
              <option value="up">up</option>
              <option value="down">down</option>
            </select>{' '}
            <span className="inline-block w-[64px] align-baseline">
              <NumberInput value={c.pct} onChange={(v) => setCond({ ...c, pct: Math.max(1, v ?? 1) })} label="Percent" placeholder="20" />
            </span>
            % in{' '}
            <select aria-label="Minutes" value={c.mins} onChange={(e) => setCond({ ...c, mins: Number(e.target.value) as (typeof MOVE_MINS)[number] })} className={`${selectCls} ${pick} font-semibold`}>
              {MOVE_MINS.map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </>
        )}
        {c.kind === 'call' && (
          <>
            by a channel with trust ≥{' '}
            <span className="inline-block w-[64px] align-baseline">
              <NumberInput value={c.trustMin} onChange={(v) => setCond({ ...c, trustMin: Math.min(100, Math.max(0, v ?? 0)) })} label="Minimum channel trust" placeholder="60" />
            </span>
          </>
        )}
        {c.kind !== 'risk' && (
          <>
            {' '}
            <label className="inline-flex items-center gap-1.5 align-baseline">
              <input type="checkbox" checked={r.noRedFlags} onChange={(e) => setR({ ...r, noRedFlags: e.target.checked })} className="h-4 w-4 accent-[rgb(var(--c-accent))]" />
              <strong className="font-semibold">and</strong> has no red flags
            </label>
          </>
        )}
        .
      </p>
      {watchedOnly && <p className="text-2xs text-subtle">Moves and risk alerts are for watched coins (or one coin): the page keeps up to 60 minutes of each coin’s price.</p>}
      <fieldset className="space-y-1.5">
        <legend className="label-caps mb-1 text-subtle">Tell me by</legend>
        <Toggle checked={r.deliver.toast} onChange={(v) => setR({ ...r, deliver: { ...r.deliver, toast: v } })} label="Message on this page" />
        <Toggle checked={r.deliver.sound} onChange={(v) => setR({ ...r, deliver: { ...r.deliver, sound: v } })} label="Sound" hint="Volume and on / off in Settings." />
        <Toggle
          checked={r.deliver.browser}
          disabled={perm === 'unsupported' || perm === 'denied'}
          onChange={async (v) => {
            if (v && perm === 'default') {
              const p = await Notification.requestPermission();
              setPerm(p);
              if (p !== 'granted') return;
            }
            setR({ ...r, deliver: { ...r.deliver, browser: v } });
          }}
          label="Browser notification"
          hint={perm === 'denied' ? 'Blocked in this browser’s site settings.' : perm === 'unsupported' ? 'This browser doesn’t support notifications.' : 'Your browser asks for permission the first time. Works while this page is open.'}
        />
        <Toggle checked={false} disabled onChange={() => undefined} label="Telegram (coming soon)" title="Custom rules can't reach Telegram yet: that needs the server" hint="The server’s Telegram alerts cover 5 fixed events for watchlist coins (below)." />
      </fieldset>
      <p className="rounded border border-line bg-bg px-2.5 py-2 text-xs text-fg-2">{ruleSentence(r)}</p>
      <div className="flex gap-2">
        <button type="submit" className={primaryCls}>
          Save rule
        </button>
        <button type="button" className={btnCls} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AlertsPanel({
  rules,
  onRules,
  fired,
  onClearHistory,
  onOpen,
  onClose,
  coin,
  onServerAlerts,
}: {
  rules: AlertRule[];
  onRules: (r: AlertRule[]) => void;
  fired: FiredAlert[];
  onClearHistory: () => void;
  onOpen: (mint: string) => void;
  onClose: () => void;
  /** Opened from a card's "Alert me": the builder starts with this coin. */
  coin: { mint: string; name: string } | null;
  onServerAlerts: () => void;
}) {
  const now = useSecond();
  const [editing, setEditing] = useState<AlertRule | null>(() => (coin ? newRule({ scope: 'coin', mint: coin.mint, coinName: coin.name, cond: { kind: 'move', dir: 'either', pct: 20, mins: 5 }, noRedFlags: false }) : rules.length ? null : newRule()));
  const on = rules.filter((r) => r.on).length;
  return (
    <Sheet title={`Alerts · ${on} on`} sub="Rules run in this browser on the live board, while this page is open. Research data, not financial advice." onClose={onClose} width={480}>
      <Section title={editing && rules.some((r) => r.id === editing.id) ? 'Edit rule' : 'New rule'} id="builder">
        {editing ? (
          <Builder
            key={editing.id}
            init={editing}
            coin={coin}
            onCancel={() => setEditing(null)}
            onSave={(r) => {
              onRules(rules.some((x) => x.id === r.id) ? rules.map((x) => (x.id === r.id ? r : x)) : [...rules, r]);
              setEditing(null);
            }}
          />
        ) : (
          <button type="button" className={primaryCls} onClick={() => setEditing(newRule())}>
            Add a rule
          </button>
        )}
      </Section>

      <Section title="Your rules" aside={`${on} of ${rules.length} on`}>
        {rules.length === 0 ? (
          <p className="text-xs text-subtle">No rules yet. Add one above, or use “Alert” on a coin card.</p>
        ) : (
          <ul className="space-y-2">
            {rules.map((r) => (
              <li key={r.id} className="rounded border border-line bg-surface p-2.5">
                <p className={r.on ? 'text-sm text-fg' : 'text-sm text-muted'}>{ruleSentence(r)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-fg-2">
                    <input type="checkbox" checked={r.on} onChange={(e) => onRules(rules.map((x) => (x.id === r.id ? { ...x, on: e.target.checked } : x)))} className="h-4 w-4 accent-[rgb(var(--c-accent))]" />
                    {r.on ? 'On' : 'Off'}
                  </label>
                  <span className="num font-mono text-2xs text-subtle">{r.lastFiredAt ? `last fired ${since(r.lastFiredAt, now)} ago` : 'not fired yet'}</span>
                  <span className="ml-auto flex gap-1.5">
                    <button type="button" className={`${btnCls} h-7 px-2 text-xs`} onClick={() => setEditing(r)} aria-label={`Edit: ${conditionText(r.cond)}`}>
                      Edit
                    </button>
                    <button type="button" className={`${btnCls} h-7 px-2 text-xs`} onClick={() => onRules(rules.filter((x) => x.id !== r.id))} aria-label={`Delete: ${conditionText(r.cond)}`}>
                      Delete
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-2xs text-subtle">A rule fires when its condition becomes true for a coin; coins that already match when the page opens don’t fire. Each coin fires a rule at most once every 10 minutes.</p>
      </Section>

      <Section title="Alerts fired" aside={fired.length ? `last ${fired.length}` : undefined}>
        {fired.length === 0 ? (
          <p className="text-xs text-subtle">Nothing has fired yet. Alerts appear here as your rules match.</p>
        ) : (
          <>
            <ul className="divide-y divide-line rounded border border-line">
              {fired.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onOpen(a.mint)} className="tap flex w-full items-baseline gap-2 px-2.5 py-1.5 text-left hover:bg-surface-2">
                    <span className="num w-12 shrink-0 font-mono text-2xs text-subtle">{since(a.at, now)}</span>
                    <span className="truncate text-sm font-semibold text-fg">{a.name}</span>
                    <span className="truncate text-xs text-fg-2">{a.text}</span>
                    <span className="ml-auto shrink-0 text-2xs text-subtle">Open</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={`${btnCls} h-7 text-xs`} onClick={onClearHistory}>
              Clear the list
            </button>
          </>
        )}
      </Section>

      <Section title="Telegram and Discord (server alerts)">
        <p className="text-xs text-fg-2">The server can also message you on Telegram or Discord for 5 fixed events on your watchlist coins (graduation, safety turning red, and launch events). Elite plan.</p>
        <button type="button" className={btnCls} onClick={onServerAlerts}>
          Set up Telegram and Discord alerts
        </button>
      </Section>
    </Sheet>
  );
}
