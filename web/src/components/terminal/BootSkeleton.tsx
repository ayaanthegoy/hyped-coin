/**
 * First paint: the terminal's frame with flat skeleton cards, shown until the plan (and so the screen) is known.
 * Keep in step with the static copy in web/index.html, which shows before the scripts run.
 */
import { Wordmark } from './Logo';

const COLS = ['On the curve', 'Final stretch', 'Graduated'];

export function BootSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex h-dvh flex-col bg-bg">
      <span className="sr-only">Loading the board</span>
      <div aria-hidden className="flex h-[46px] shrink-0 items-center border-b border-line bg-bg-2 px-3">
        <Wordmark />
      </div>
      <div aria-hidden className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden min-[900px]:grid-cols-3">
        {COLS.map((t, i) => (
          <div key={t} className={i ? 'hidden border-l border-line min-[900px]:block' : ''}>
            <div className="flex h-[38px] items-center border-b border-line px-3 text-sm font-semibold text-fg">{t}</div>
            <div className="space-y-2 p-2">
              {Array.from({ length: 5 }, (_, k) => (
                <div key={k} className="h-[132px] rounded border border-line bg-surface" />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden className="h-[26px] shrink-0 border-t border-line bg-bg-2" />
    </div>
  );
}
