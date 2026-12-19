/**
 * Tape across the top: recent events (signals, red flags, collapses, Telegram calls) and the coins flagged right now.
 * Decorative for screen readers (the signal feed holds the same events). Pauses on hover and focus and with its
 * button; still with reduced motion or Freeze (then it is a static line).
 */
import { useState } from 'react';
import type { BoardRow } from '../../../../shared/types';
import { displayName, redFlag, type EventTone, type SonarEvent } from '../../lib/sonar';
import { cn } from '../../ui/cn';

const TONE: Record<EventTone, string> = { signal: 'text-accent-fg', danger: 'text-danger', warn: 'text-warning', neutral: 'text-muted' };

export function tapeItems(events: SonarEvent[], rows: BoardRow[]): { key: string; text: string; tone: EventTone }[] {
  const out = events.slice(0, 16).map((e) => ({ key: e.id, text: e.text, tone: e.tone }));
  if (out.length < 12) {
    // Fill with coins flagged now (state, not events: no time is claimed).
    for (const r of rows.filter(redFlag).slice(0, 4)) out.push({ key: `rf:${r.mint}`, text: `✕ ${displayName(r)} red flags`, tone: 'danger' });
    const collapsed = rows.filter((r) => r.collapsed && !redFlag(r)).sort((a, b) => (b.peakMcUsd ?? 0) - (a.peakMcUsd ?? 0));
    for (const r of collapsed.slice(0, 12 - out.length)) out.push({ key: `co:${r.mint}`, text: `✕ ${displayName(r)} −${Math.round(r.drawdownPct ?? 80)}% from peak`, tone: 'danger' });
  }
  return out;
}

export function Ticker({ events, rows }: { events: SonarEvent[]; rows: BoardRow[] }) {
  const [paused, setPaused] = useState(false);
  const items = tapeItems(events, rows);
  if (!items.length) return null;
  const line = (copy: number) =>
    items.map((t) => (
      <span key={`${copy}:${t.key}`} className={TONE[t.tone]}>
        {t.text}
      </span>
    ));
  return (
    <div className="sonar-tape-wrap flex items-center border-b border-line bg-surface" data-paused={paused}>
      <div className="min-w-0 flex-1 overflow-hidden" aria-hidden>
        <div className={cn('sonar-tape flex w-max gap-8 whitespace-nowrap py-2 pl-4 font-mono text-[13px]')}>
          {line(0)}
          {line(1)}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        className="tap mx-2 h-7 shrink-0 rounded border border-line-strong px-2 font-mono text-xs text-muted hover:text-fg"
      >
        {paused ? '▶ Play tape' : '❚❚ Pause tape'}
      </button>
    </div>
  );
}
