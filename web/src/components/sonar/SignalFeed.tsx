/**
 * Signal feed: the ticker's events as a timestamped list, newest first. A polite live region announces only
 * meaningful new events (a signal at 80+, a new red flag or collapse on a watched coin); never timers.
 */
import { useEffect, useState } from 'react';
import { announceable, type EventTone, type SonarEvent } from '../../lib/sonar';
import { useWatchlist } from '../../lib/watchlist';

const TONE: Record<EventTone, string> = { signal: 'text-accent-fg', danger: 'text-danger', warn: 'text-warning', neutral: 'text-fg' };
const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function SignalFeed({ events, fresh, onPick }: { events: SonarEvent[]; fresh: SonarEvent[]; onPick: (mint: string) => void }) {
  const { ids } = useWatchlist();
  const [say, setSay] = useState('');
  useEffect(() => {
    const e = fresh.find((x) => announceable(x, ids));
    if (e) setSay(`${e.text.replace(/^[▲✕!] /, '')}. ${e.detail}`);
  }, [fresh, ids]);

  return (
    <section aria-labelledby="feed-h" className="flex min-h-0 flex-col rounded-lg border border-line bg-surface px-4 py-3">
      <h2 id="feed-h" className="font-mono text-xs font-semibold tracking-[0.08em] text-subtle">
        SIGNAL FEED
      </h2>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {say}
      </div>
      {events.length ? (
        <ul className="mt-1 max-h-72 overflow-y-auto font-mono text-[13px] leading-snug">
          {events.slice(0, 40).map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-1.5 last:border-0">
              <time className="num text-subtle" dateTime={new Date(e.at).toISOString()} title={e.observed ? 'When this page saw it' : undefined}>
                {clock(e.at)}
                {e.observed ? '*' : ''}
              </time>
              <button type="button" onClick={() => onPick(e.mint)} className={`min-h-6 rounded text-left hover:underline ${TONE[e.tone]}`}>
                {e.text}
              </button>
              {e.detail && <span className="text-subtle">· {e.detail}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">No signals, flags or Telegram calls in the last 6 hours on this board yet.</p>
      )}
      {events.some((e) => e.observed) && <p className="mt-2 text-xs text-subtle">* time this page noticed it (the data has no exact time).</p>}
    </section>
  );
}
