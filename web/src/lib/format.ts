/** Display formatting helpers. */
import { SAFETY_LABEL } from './display';
import type { Chain, SafetyGrade } from '../../../shared/types';

export const compact = (n: number) =>
  new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: n < 1000 ? 0 : 1 }).format(n);

export const shortAddress = (a: string) => `${a.slice(0, 5)}…${a.slice(-4)}`;

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function formatUsd(n: number | null): string {
  if (n === null) return '–';
  if (n >= 1) return `$${compact(n)}`;
  // Tiny meme prices: keep 3 significant digits.
  return `$${n.toPrecision(3)}`;
}

export const CHAIN_META: Record<Chain, { label: string; className: string; explorer: (a: string) => string }> = {
  solana: {
    label: 'Solana',
    className: 'bg-[#9945ff]/15 text-[#c9a3ff] ring-[#9945ff]/30',
    explorer: (a) => `https://solscan.io/token/${a}`,
  },
  base: {
    label: 'Base',
    className: 'bg-[#0052ff]/15 text-[#8fb0ff] ring-[#0052ff]/35',
    explorer: (a) => `https://basescan.org/token/${a}`,
  },
  ethereum: {
    label: 'Ethereum',
    className: 'bg-[#8a92b2]/15 text-[#c3c8dc] ring-[#8a92b2]/30',
    explorer: (a) => `https://etherscan.io/token/${a}`,
  },
};

/** "08:42" under an hour, "5h 12m" under a day, else "3d 4h". */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 3600) return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

export const dexscreenerUrl = (chain: Chain, address: string) => `https://dexscreener.com/${chain}/${address}`;

export const GRADE_META: Record<SafetyGrade, { label: string; color: string; icon: string }> = {
  // Only a red result is supported as a warning (Study I); green and yellow are not signs of safety.
  green: { label: SAFETY_LABEL.green, color: '#b4b9c2', icon: '–' },
  yellow: { label: SAFETY_LABEL.yellow, color: '#b4b9c2', icon: '–' },
  red: { label: SAFETY_LABEL.red, color: 'var(--status-critical)', icon: '!' },
};
