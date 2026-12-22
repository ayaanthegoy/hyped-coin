/**
 * Right rail (372 px): the signals feed and the all-coins trades tape.
 * - Feed rows: a big mono mark (lime tier for a signal, amber "!" for an untested warning, red "✕" for a trap), the
 *   coin, what happened, the tested odds line for signals, and a relative time that counts up. Rows that arrive
 *   while you watch slide in with a tint (none with reduced motion).
 * - Screen readers: one polite announcement at most every 5 s, signals only (lib/terminal nextAnnouncement).
 * - Trades tape: the all-coins per-trade feed doesn't exist yet (Part B: B3/B4), so it shows an honest empty state.
 *   No rows are simulated.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { useSecond } from '../../hooks/useLive';
import { nextAnnouncement, since, type FeedEvent } from '../../lib/terminal';
import { cn } from '../../ui/cn';
import { TIER_RESULTS } from '../Signals';

export const oddsSentence = (tier: number) => {
  const r = TIER_RESULTS[tier];
  return r ? `In testing, ${r.doubled} of coins at this signal doubled within 24 h. Most did not.` : '';
};

function Since({ t }: { t: number }) {
  const now = useSecond();
  return <>{since(t, now)}</>;
}

const MARK: Record<FeedEvent['kind'], string> = { signal: 'text-accent', warning: 'text-warning', trap: 'text-down' };
const FLASH: Record<FeedEvent['kind'], string> = { signal: 'row-flash-signal', warning: 'row-flash-warn', trap: 'row-flash-down' };
const WHAT: Record<FeedEvent['kind'], string> = { signal: 'fired', warning: 'untested warning', trap: 'hidden as a trap' };

function FeedRow({ e, fresh, onOpen }: { e: FeedEvent; fresh: boolean; onOpen: (mint: string) => void }) {
  return (
    <li className={cn('border-b border-line', fresh && FLASH[e.kind])}>
      <button type="button" onClick={() => onOpen(e.mint)} className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-surface-2">
        <span className={cn('num w-8 shrink-0 font-mono text-xl font-semibold leading-6', MARK[e.kind])} aria-hidden>
          {e.kind === 'signal' ? e.tier : e.kind === 'warning' ? '!' : '✕'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">
            <span className="font-semibold text-fg">{e.name}</span> <span className="text-muted">{WHAT[e.kind]}</span>
            <span className="sr-only">{e.kind === 'signal' ? `: signal ${e.tier}` : ''}</span>
          </span>
          <span className={cn('block text-xs leading-snug', e.kind === 'signal' ? 'text-muted' : e.kind === 'warning' ? 'text-warning' : 'text-down')}>
            {e.kind === 'signal' ? oddsSentence(e.tier!) : e.kind === 'warning' ? `${e.text} · untested` : e.text}
          </span>
        </span>
        <span className="num shrink-0 font-mono text-2xs text-subtle" title={e.seen ? 'When this page saw it happen' : 'When the server recorded it'}>
          <Since t={e.t} />
          {e.seen && <span className="sr-only"> since this page saw it</span>}
        </span>
      </button>
    </li>
  );
}

function RailView({ feed, loaded, onOpen }: { feed: FeedEvent[]; loaded: boolean; onOpen: (mint: string) => void }) {
  // Rows already there on the first fill don't animate; later arrivals do.
  const initial = useRef<Set<string> | null>(null);
  if (initial.current === null && loaded) initial.current = new Set(feed.map((e) => e.id));
  // Throttled announcer: the newest signal since the last announcement, at most one every 5 s.
  const [say, setSay] = useState('');
  const lastAt = useRef(0);
  const lastId = useRef<string | null>(null);
  const queued = useRef<string | null>(null);
  useEffect(() => {
    const top = feed.find((e) => e.kind === 'signal');
    if (!top || !initial.current || initial.current.has(top.id) || top.id === lastId.current) return;
    lastId.current = top.id;
    queued.current = `Signal ${top.tier}: ${top.name}`;
  }, [feed]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const r = nextAnnouncement(lastAt.current, Date.now(), queued.current);
      if (r.say) {
        setSay(r.say);
        queued.current = null;
        lastAt.current = r.lastAt;
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-2">
      <section aria-labelledby="rail-signals" className="flex min-h-0 flex-[3] flex-col border-b border-line">
        <div className="flex h-[38px] shrink-0 items-center gap-2 border-b border-line px-3">
          <h2 id="rail-signals" className="text-sm font-semibold">
            Signals
          </h2>
          <span className="ml-auto font-mono text-2xs text-subtle">fired · with tested odds</span>
        </div>
        <span className="sr-only" aria-live="polite">
          {say}
        </span>
        {!loaded ? (
          <p className="p-3 text-xs text-subtle">Loading the board…</p>
        ) : feed.length ? (
          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {feed.map((e) => (
              <FeedRow key={e.id} e={e} fresh={!initial.current?.has(e.id)} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          <p className="m-3 border border-dashed border-line p-3 text-xs text-subtle">No coin is at a signal right now. New signals, and coins that become traps while you watch, appear here.</p>
        )}
      </section>
      <section aria-labelledby="rail-trades" className="flex min-h-0 flex-[2] flex-col">
        <div className="flex h-[38px] shrink-0 items-center gap-2 border-b border-line px-3">
          <h2 id="rail-trades" className="text-sm font-semibold">
            Live trades
          </h2>
          <span className="font-mono text-2xs text-subtle">all coins · next update</span>
        </div>
        <table className="w-full table-fixed font-mono text-2xs">
          <caption className="sr-only">Live trades, all coins</caption>
          <thead>
            <tr className="label-caps text-subtle">
              <th scope="col" className="w-[64px] px-3 py-1.5 text-left font-normal">Time</th>
              <th scope="col" className="px-1 py-1.5 text-left font-normal">Coin</th>
              <th scope="col" className="w-[40px] px-1 py-1.5 text-left font-normal">Side</th>
              <th scope="col" className="w-[52px] px-1 py-1.5 text-right font-normal">SOL</th>
              <th scope="col" className="w-[58px] px-3 py-1.5 text-right font-normal">Who</th>
            </tr>
          </thead>
        </table>
        <div className="m-3 border border-dashed border-line p-3 text-xs text-subtle" role="note">
          <p className="text-fg-2">Live trades arrive in the next update.</p>
          <p className="mt-1">The per-trade feed for all coins isn’t built yet. Nothing here is simulated.</p>
        </div>
      </section>
    </div>
  );
}

export const RightRail = memo(RailView);
