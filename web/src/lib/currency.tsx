/**
 * USD ↔ SOL / ETH display toggle. Prices are converted with FIXED demo rates
 * (DEMO_ASSET_USD), not live market prices: swap these for a live price feed
 * before showing conversions to paying users.
 */
import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

/** Fixed demo rates: USD value of one unit of each asset. */
export const DEMO_ASSET_USD = { SOL: 150, ETH: 2500 } as const;
export type Asset = keyof typeof DEMO_ASSET_USD;
export type Unit = 'usd' | 'crypto';

const STORAGE_KEY = 'hc-price-unit';

const CurrencyContext = createContext<{ unit: Unit; toggle: () => void }>({ unit: 'usd', toggle: () => undefined });

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [unit, setUnit] = useState<Unit>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'crypto' ? 'crypto' : 'usd';
    } catch {
      return 'usd';
    }
  });
  const toggle = useCallback(() => {
    setUnit((u) => {
      const next: Unit = u === 'usd' ? 'crypto' : 'usd';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* per-viewer convenience only */
      }
      return next;
    });
  }, []);
  return <CurrencyContext.Provider value={{ unit, toggle }}>{children}</CurrencyContext.Provider>;
}

export const useCurrency = () => useContext(CurrencyContext);

/** Solana coins are shown in SOL, everything else in ETH. */
export const assetFor = (chain: string | null): Asset => (chain?.toLowerCase() === 'solana' ? 'SOL' : 'ETH');

/** "$0.06" → 0.06, "$200 K" → 200000, "$10.2 M" → 10200000. Null when it isn't a dollar amount. */
export function parseUsd(text: string | number | null | undefined): number | null {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const m = text?.replace(/,/g, '').match(/\$\s*([\d.]+)\s*([KMB])?/i);
  if (!m) return null;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] ?? '').toUpperCase() as 'K' | 'M' | 'B'] ?? 1;
  const v = Number(m[1]) * mult;
  return Number.isFinite(v) ? v : null;
}

export function formatCrypto(usd: number, asset: Asset): string {
  const v = usd / DEMO_ASSET_USD[asset];
  const num =
    v >= 1000
      ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
      : v >= 1
        ? v.toLocaleString('en', { maximumFractionDigits: 2 })
        : Number(v.toPrecision(2)).toString();
  return `${num} ${asset}`;
}

/** Display a USD amount (text like "$0.06" or a number) in the viewer's chosen unit. */
export function useMoney() {
  const { unit } = useCurrency();
  return (value: string | number | null | undefined, chain: string | null, usdText: string): string => {
    if (unit === 'usd') return usdText;
    const usd = parseUsd(value);
    return usd === null ? usdText : formatCrypto(usd, assetFor(chain));
  };
}

/** Small text toggle: "Show in SOL / ETH" ↔ "Show in USD". */
export function CurrencyToggle() {
  const { unit, toggle } = useCurrency();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={unit === 'crypto'}
      title={`Prices in ${unit === 'usd' ? 'USD' : 'SOL / ETH'} (conversion uses fixed demo rates: 1 SOL = $${DEMO_ASSET_USD.SOL}, 1 ETH = $${DEMO_ASSET_USD.ETH})`}
      className="rounded-full px-2.5 py-1 text-xs font-medium text-blue-300 transition-colors duration-200 hover:bg-blue-500/10 hover:text-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
    >
      {unit === 'usd' ? 'Show in SOL / ETH' : 'Show in USD'}
    </button>
  );
}
