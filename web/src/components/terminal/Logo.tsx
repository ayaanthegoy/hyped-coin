/** The flat candle-H mark (one colour, lime on dark; docs/design/logo/candle-h.svg) and the mono wordmark. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <g fill="rgb(var(--c-accent))" stroke="rgb(var(--c-accent))" strokeLinecap="square">
        <path d="M9 6v20" strokeWidth="1.5" fill="none" />
        <rect x="6" y="10" width="6" height="12" stroke="none" />
        <path d="M23 3v19" strokeWidth="1.5" fill="none" />
        <rect x="20" y="6" width="6" height="11" stroke="none" />
        <path d="M12 17 20 12.5" strokeWidth="2.5" fill="none" />
      </g>
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <Mark />
      <span className={compact ? 'sr-only' : 'font-mono text-sm font-semibold tracking-[0.08em] text-fg'}>HYPEDCOIN</span>
    </span>
  );
}
