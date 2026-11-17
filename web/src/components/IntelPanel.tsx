/**
 * "Everything we know about $TOKEN — right now": market data (DexScreener),
 * social data (X posts in the last 60 minutes), signals and price change over
 * time, in four columns.
 */
import type { Token } from '../../../shared/types';
import { compact, formatUsd } from '../lib/format';
import { usePlan } from '../lib/plan';
import { LockIcon } from './Locked';

type Row = [label: string, value: string, tone?: 'up' | 'down' | 'lock'];

const pct = (n: number | null | undefined): [string, 'up' | 'down' | undefined] =>
  n === null || n === undefined ? ['–', undefined] : [`${n > 0 ? '+' : ''}${n.toFixed(1)}%`, n > 0 ? 'up' : n < 0 ? 'down' : undefined];
const usd = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n >= 1000 ? `$${compact(n)}` : formatUsd(n));
const ago = (iso: string | null | undefined) => {
  if (!iso) return '–';
  const h = (Date.now() - Date.parse(iso)) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
};

function Column({ title, color, rows }: { title: string; color: string; rows: Row[] }) {
  return (
    <div className="min-w-0">
      <h4 className={`mb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${color}`}>{title}</h4>
      <dl>
        {rows.map(([label, value, tone]) => (
          <div key={label} className="flex items-center justify-between gap-3 border-b border-white/5 py-2.5 text-sm last:border-0">
            <dt className="truncate text-slate-400">{label}</dt>
            <dd
              className={`num shrink-0 font-semibold ${tone === 'up' ? 'text-emerald-400' : tone === 'down' ? 'text-red-400' : tone === 'lock' ? 'text-lime-300' : 'text-slate-50'}`}
            >
              {tone === 'lock' ? <LockIcon className="inline h-3.5 w-3.5" /> : value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function IntelPanel({ token }: { token: Token }) {
  const { info } = usePlan();
  const m = token.market;
  const s = token.social;
  const h = token.hype;
  const [d24, t24] = pct(m?.priceChange.h24);
  const arrow = h.trend === 'rising' ? ' ↑' : h.trend === 'falling' ? ' ↓' : '';
  const safetyLocked = info ? !info.safety : false;

  const market: Row[] = [
    ['Price', usd(token.priceUsd)],
    ['24h change', d24, t24],
    ['Market cap', usd(m?.marketCapUsd)],
    ['Volume (24h)', usd(m?.volume24hUsd)],
    ['Liquidity', usd(token.liquidityUsd)],
    ['Buys / sells (24h)', m?.buys24h !== null && m?.buys24h !== undefined ? `${compact(m.buys24h)} / ${compact(m.sells24h ?? 0)}` : '–'],
    ['Pair age', ago(m?.pairCreatedAt)],
  ];
  const social: Row[] = [
    ['Mentions', s ? `${compact(s.mentions)} /60m` : '–'],
    ['Engagements', s ? `${compact(s.engagements)} /60m` : '–'],
    ['Views', s?.views ? `${compact(s.views)} /60m` : '–'],
    ['Creators', s ? `${compact(s.creators)} /60m` : '–'],
    ['Sentiment', s ? `${s.bullishPct}% Bullish` : '–', s ? (s.bullishPct >= 50 ? 'up' : 'down') : undefined],
    ['Social dom.', s ? `${s.socialDominancePct}%` : '–'],
    ['Top network', 'X'],
  ];
  const signals: Row[] = [
    ['Hype Score', `${h.hypeScore}${arrow}`, h.trend === 'rising' ? 'up' : h.trend === 'falling' ? 'down' : undefined],
    ['High Hype', h.isHighHype ? 'Yes' : 'No', h.isHighHype ? 'up' : undefined],
    ['Velocity', `${h.velocity}/min`],
    ['Bullish posts', s ? String(s.bullishPosts) : '–'],
    ['Bearish posts', s ? String(s.bearishPosts) : '–'],
    ['Bot share', `${Math.round(h.botRatio * 100)}%`, h.botRatio > 0.4 ? 'down' : undefined],
    ['Safety Score', safetyLocked ? '' : token.safety ? `${token.safety.score}/100` : 'Scanning…', safetyLocked ? 'lock' : undefined],
  ];
  const series: Row[] = (['m5', 'h1', 'h6', 'h24'] as const).map((k) => {
    const [v, t] = pct(m?.priceChange[k]);
    return [{ m5: '5 min', h1: '1 hour', h6: '6 hours', h24: '24 hours' }[k], v, t];
  });
  series.push(['Hype trend', `${h.velocityChangePct > 0 ? '+' : ''}${h.velocityChangePct}%`, h.velocityChangePct > 0 ? 'up' : h.velocityChangePct < 0 ? 'down' : undefined]);
  series.push(['Updated', m ? `${ago(m.updatedAt)} ago` : 'not on a DEX']);

  return (
    <section className="hc-glow rounded-2xl bg-slate-950/50 p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="rounded-lg bg-lime-400/10 px-2.5 py-1 font-mono text-sm font-bold text-lime-300 ring-1 ring-lime-400/30">${token.symbol ?? '???'}</span>
        <h3 className="font-display text-base font-semibold tracking-tight text-slate-50">Everything we know about {token.name ?? token.symbol ?? 'this coin'} — right now</h3>
      </div>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        <Column title="Market data" color="text-emerald-400" rows={market} />
        <Column title="Social data" color="text-blue-300" rows={social} />
        <Column title="Signals" color="text-lime-300" rows={signals} />
        <Column title="Time-series" color="text-amber-400" rows={series} />
      </div>
    </section>
  );
}
