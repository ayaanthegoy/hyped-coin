/** Synthetic checks of the per-trade engine (RULES.md sections 4-5). No network. */
import { Engine, netReturn, type TradeSource } from './engine.js';
import type { Trade } from './chain.js';

let fails = 0;
const ok = (c: boolean, msg: string) => {
  if (!c) fails++;
  console.log(`${c ? 'ok  ' : 'FAIL'} ${msg}`);
};
let slot = 1;
const T = (bt: number, price: number, buy: 0 | 1, sol = 1): Trade => ({ slot: slot++, ti: 0, k: 0, bt, buy, sol, price, pool: 0 });
const src = (ts: Trade[]): TradeSource => ({
  async firstFrom(t0, until, pred) {
    return ts.find((t) => t.bt >= t0 && t.bt <= until && pred(t)) ?? null;
  },
  async lastAtOrBefore(t) {
    return [...ts].reverse().find((x) => x.bt <= t) ?? null;
  },
});
const pos = (e: Engine, model: string, speed: number, variant = 'filter') => e.pos.find((p) => p.model.name === model && p.speed === speed && p.variant === variant)!;
async function run(ts: Trade[], S: number, p0: number, oldEntry: { t: number; p: number } | string, zone = true) {
  const e = new Engine(src(ts), S, p0, zone);
  e.setOld(oldEntry);
  for (const t of ts) if (t.bt >= S) await e.trade(t);
  await e.fireTimers(S + 86_400 + 99_999);
  return e;
}

// 1. grid stop: trigger on first qualifying trade at/below level, fill at first sell >= trigger + d
{
  const ts = [T(160, 1.0, 1), T(200, 0.95, 1), T(300, 0.85, 1), T(301, 0.84, 1), T(302, 0.83, 0), T(330, 0.7, 0), T(400, 0.6, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  const a = pos(e, 'old-TP50-SL10', 2);
  ok(a.fills[0].why === 'stop' && Math.abs(a.fills[0].m - 0.83) < 1e-9, `SL10 at 2 s fills at the first sell 2 s after the trigger (0.83): ${a.fills[0].m}`);
  const b = pos(e, 'old-TP50-SL10', 30);
  ok(Math.abs(b.fills[0].m - 0.7) < 1e-9, `SL10 at 30 s fills at the first sell 30 s after the trigger (0.70): ${b.fills[0].m}`);
}
// 2. tiny-trade filter: a 0.01 SOL trade below the stop triggers only without the filter
{
  const ts = [T(160, 1.0, 1), T(200, 0.5, 0, 0.01), T(205, 0.98, 0), T(260, 2.1, 1)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  ok(pos(e, 'old-TP100-SL20', 2, 'filter').fills[0].why === 'take-profit', 'filter: dust trade at -50% ignored, TP +100% fills');
  ok(pos(e, 'old-TP100-SL20', 2, 'nofilter').fills[0].why === 'stop', 'no filter: dust trade at -50% triggers the stop');
}
// 3. take-profit: limit at exactly the level, only once the order is live (entry + d)
{
  const ts = [T(160, 1.0, 1), T(161, 2.5, 1), T(200, 1.6, 0), T(300, 1.0, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  ok(pos(e, 'old-TP50-SL50', 2).fills[0].m === 1.5 && pos(e, 'old-TP50-SL50', 2).fills[0].t === 200, 'TP50 at 2 s: the trade 1 s after entry does not fill; fills at 1.5 at t=200');
  ok(pos(e, 'old-TP100-SL50', 30).fills[0].why === '24 h', 'TP100 at 30 s: never reached after the order is live -> 24 h exit');
}
// 4. new entry: limit at 0.8 p0 live from S + d to S + 4 min; gap below 0.65 p0
{
  const e1 = await run([T(101, 0.7, 0), T(150, 0.9, 1)], 100, 1.0, 'no price');
  ok(pos(e1, 'new-TP50-SL50', 30).status === 'skip' && pos(e1, 'new-TP50-SL50', 30).skip === 'not filled', 'new entry at 30 s: dip at S+1 s is before the order is live -> not filled');
  ok(pos(e1, 'new-TP50-SL50', 2).status === 'skip' && pos(e1, 'new-TP50-SL50', 2).skip === 'not filled', 'new entry at 2 s: dip at S+1 s is before S+2 s -> not filled');
  const e2 = await run([T(130, 0.6, 0), T(140, 0.9, 1)], 100, 1.0, 'no price');
  ok(pos(e2, 'new-TP50-SL50', 2).skip === 'gapped past limit', 'first trade at/below the limit is below 0.65 p0 -> gapped past limit');
  const e3 = await run([T(130, 0.79, 0), T(200, 1.25, 1)], 100, 1.0, 'no price');
  const p = pos(e3, 'new-TP50-SL50', 2);
  ok(p.entryP === 0.8 && p.fills[0].why === 'take-profit', `limit fills at 0.8 p0, then +50% at 1.2: entry ${p.entryP}`);
  const e4 = await run([T(130, 0.79, 0)], 100, 1.0, 'no price', false);
  ok(pos(e4, 'new-TP50-SL50', 2).skip === 'outside zone', 'outside the zone -> skipped');
}
// 5. timed exits: 1 h and 24 h fill at the first sell at least d after the timer
{
  const ts = [T(160, 1.0, 1), T(3760, 1.3, 1), T(3763, 1.2, 0), T(3800, 1.1, 0), T(160 + 86_400 + 5, 0.4, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  ok(Math.abs(pos(e, 'A (old entry, sell at 1 h)', 2).fills[0].m - 1.2) < 1e-9, '1 h exit at 2 s: first sell at >= entry + 3602 s (1.2)');
  ok(Math.abs(pos(e, 'A (old entry, sell at 1 h)', 30).fills[0].m - 1.1) < 1e-9, '1 h exit at 30 s: first sell at >= entry + 3630 s (1.1)');
  ok(Math.abs(pos(e, 'old-TP100-SL60', 2).fills[0].m - 0.4) < 1e-9, '24 h exit: first sell at >= entry + 24 h + 2 s');
}
// 6. scale-out: TP1, TP2 on one trade, then trailing stop 25% below the highest qualifying price
{
  const ts = [T(160, 1.0, 1), T(200, 2.2, 1), T(300, 3.0, 1), T(400, 2.2, 1), T(403, 2.1, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  const c = pos(e, 'C (old entry, scale-out)', 2);
  const why = c.fills.map((f) => f.why).join(',');
  ok(why === 'TP1,TP2,trailing stop' && Math.abs(c.fills[2].f - 0.15) < 1e-9 && Math.abs(c.fills[2].m - 2.1) < 1e-9, `C: ${why}; last 15% at 2.1`);
  const r = netReturn(c.fills, 0.05);
  ok(Math.abs(r - ((0.5 * 1.35 + 0.35 * 2 + 0.15 * 2.1) * 0.95 * 0.95 - 1)) < 1e-12, 'net return formula unchanged');
}
// 7. scale-out time exit at 20 min if TP1 not filled
{
  const ts = [T(160, 1.0, 1), T(500, 1.1, 1), T(1361, 1.05, 1), T(1362, 1.02, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  const c = pos(e, 'C (old entry, scale-out)', 2);
  ok(c.fills[0].why === 'time exit' && Math.abs(c.fills[0].m - 1.02) < 1e-9, `C time exit at entry + 20 min, first sell 2 s later: ${c.fills[0].why} ${c.fills[0].m}`);
}
// 8. crash tracking from the old entry, qualifying trades only
{
  const ts = [T(160, 1.0, 1), T(200, 0.7, 0), T(201, 0.1, 0, 0.01), T(260, 0.2, 0)];
  const e = await run(ts, 100, 1.0, { t: 160, p: 1.0 });
  ok(e.crash.t20 === 200 && e.crash.t75 === 260, `crash -20% at 200, -75% at 260 (dust ignored): ${e.crash.t20} ${e.crash.t75}`);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
