/** Number formats for the board: short, aligned, no guessing (null → "–"). */
export type Unit = 'usd' | 'sol';

export function money(usd: number | null, unit: Unit, solUsd: number | null): string {
  if (usd === null) return '–';
  if (unit === 'sol' && solUsd) {
    const s = usd / solUsd;
    return `${s >= 1000 ? `${(s / 1000).toFixed(1)}k` : s >= 10 ? s.toFixed(0) : s.toFixed(2)} SOL`;
  }
  const a = Math.abs(usd);
  if (a >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(usd / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(usd / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  if (a > 0 && a < 1) return '<$1';
  return `$${usd.toFixed(0)}`;
}

export function pct(v: number | null, digits = 1): string {
  if (v === null || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  const n = a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a >= 100 ? a.toFixed(0) : a.toFixed(digits);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${n}%`;
}

export function age(ms: number | null, now: number): string {
  if (ms === null) return '–';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export const sol = (v: number | null) => (v === null ? '–' : `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} SOL`);

export const changeTone = (v: number | null) => (v === null || v === 0 ? 'text-ink-300' : v > 0 ? 'text-emerald-400' : 'text-rose-400');
