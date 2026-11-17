/** Header chip with live network fees: Ethereum / Base gas and how busy Solana is. Refreshes every minute. */
import { useEffect, useState } from 'react';
import type { GasInfo } from '../../../shared/types';

const fmt = (n: number) => (n >= 1 ? n.toFixed(1) : Number(n.toPrecision(2)).toString());

export function GasChip() {
  const [gas, setGas] = useState<GasInfo | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/gas')
        .then((r) => (r.ok ? r.json() : null))
        .then((g: GasInfo | null) => alive && g && setGas(g))
        .catch(() => undefined);
    load();
    const id = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  if (!gas) return null;
  const solLevel = gas.solBusyShare === null ? null : gas.solBusyShare > 0.5 ? 'busy' : gas.solBusyShare > 0.15 ? 'moderate' : 'quiet';
  const solColor = solLevel === 'busy' ? 'text-red-400' : solLevel === 'moderate' ? 'text-amber-400' : 'text-emerald-400';
  const tip = [
    gas.ethSwapEth !== null && `Ethereum: a token swap costs about ${fmt(gas.ethSwapEth)} ETH in gas`,
    gas.baseSwapEth !== null && `Base: a swap costs about ${fmt(gas.baseSwapEth)} ETH`,
    solLevel &&
      `Solana: ${solLevel}${gas.solPrioritySol ? ` (when busy, a typical priority fee is ~${fmt(gas.solPrioritySol)} SOL per swap)` : ''}; base fee 0.000005 SOL`,
    `Updated ${new Date(gas.updatedAt).toLocaleTimeString()}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-slate-900/60 px-3 py-1.5 text-xs text-slate-400 shadow-sm" title={tip}>
      <span aria-hidden>⛽</span>
      {gas.ethGwei !== null && (
        <span>
          ETH <span className="num font-medium text-slate-100">{fmt(gas.ethGwei)}</span> gwei
        </span>
      )}
      {gas.baseGwei !== null && (
        <span>
          · Base <span className="num font-medium text-slate-100">{fmt(gas.baseGwei)}</span> gwei
        </span>
      )}
      {solLevel && (
        <span>
          · SOL <span className={`font-medium ${solColor}`}>{solLevel}</span>
        </span>
      )}
    </span>
  );
}
