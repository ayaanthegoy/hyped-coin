/**
 * Pump.fun screen, "Sonar + Live Tape": tape, header, then the radar beside the contact panel and signal feed,
 * then the list. One live source (useBoardFeed); Freeze stops all of it.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBoardFeed } from '../../hooks/useBoardFeed';
import { lastSignal, strongest } from '../../lib/sonar';
import { Board } from '../board/Board';
import { ContactPanel } from './ContactPanel';
import { Radar, RadarCaption } from './Radar';
import { SignalFeed } from './SignalFeed';
import { SonarHeader } from './SonarHeader';
import { Ticker } from './Ticker';

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

export function SonarScreen({ nav, footerLinks }: { nav?: ReactNode; footerLinks?: ReactNode }) {
  const feed = useBoardFeed();
  const { data, now, seen } = feed;
  const rows = data?.rows ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ mint: string; n: number } | null>(null);
  const contactMint = useRef<string | null>(null);

  const contact = useMemo(() => {
    const c = strongest(rows, feed.signals, now, seen, contactMint.current);
    contactMint.current = c?.mint ?? null;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, feed.signals, now]);
  const pickedRow = picked ? rows.find((r) => r.mint === picked) ?? feed.lastRows.get(picked) ?? null : null;
  const open = (mint: string) => setFocus({ mint, n: Date.now() });
  const wide = useMedia('(min-width: 1024px)');
  const caption = data ? <RadarCaption rows={rows} now={now} tracked={data.tracked} /> : null;

  return (
    <div data-live={!feed.frozen}>
      <Ticker events={feed.events} rows={rows} />
      <SonarHeader
        tracked={data?.tracked ?? null}
        onBoard={data ? rows.length : null}
        error={feed.error}
        frozen={feed.frozen}
        onFreeze={feed.setFrozen}
        pending={feed.pending}
        onShowPending={feed.showPending}
        nav={nav}
      />
      <main id="main" tabIndex={-1} className="space-y-6 px-4 py-4 focus:outline-none sm:px-6 sm:py-5 lg:px-8">
        {/* Phones: radar, contact, key, feed. Wide screens: radar and key left, contact and feed right. */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[480px_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="mx-auto w-full max-w-[min(600px,max(260px,calc(100svh-330px)))] lg:max-w-none">
              {data ? (
                <Radar rows={rows} now={now} seen={seen} selected={picked ?? contact?.mint ?? null} onSelect={setPicked} live={!feed.frozen} />
              ) : (
                <div className="grid aspect-square w-full place-items-center rounded-full border border-radar-ring bg-radar" role="status">
                  <span className="font-mono text-xs text-subtle">{feed.error ? `✕ ${feed.error}` : 'Loading the radar…'}</span>
                </div>
              )}
            </div>
            {wide && caption}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <ContactPanel contact={contact} picked={pickedRow} now={now} solUsd={data?.solUsd ?? null} last={lastSignal(feed.events)} onOpen={open} onBack={() => setPicked(null)} />
            {!wide && caption}
            <SignalFeed events={feed.events} fresh={feed.fresh} onPick={setPicked} />
          </div>
        </div>

        <section aria-labelledby="list-h" className="space-y-3">
          <h2 id="list-h" className="text-lg font-bold text-fg">
            All coins on the board
          </h2>
          <Board focus={focus} feed={{ data, rows: feed.listRows, error: feed.error, now, lastRows: feed.lastRows }} />
        </section>

        <footer className="space-y-2 border-t border-line pt-4 text-xs text-subtle">
          <p>Odds: share of coins at each signal that doubled within 24 h, first estimate from Study I days 5–8 (all coins: 1.9%). Not financial advice: most new coins go to zero.</p>
          {footerLinks && <p className="flex flex-wrap gap-4">{footerLinks}</p>}
        </footer>
      </main>
    </div>
  );
}
