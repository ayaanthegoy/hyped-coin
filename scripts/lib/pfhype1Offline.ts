/**
 * pf-hype-1 features for recorded coins, built the same way the recorder builds them live: values "k minutes
 * ago" are the carried-forward recorded state (rows are written on change), falling back to the launch values.
 */
import { pfHype1Features, type PfHype1Features } from '../../server/research/pfHypeV1.js';
import { stateAt, type Coin } from './study1Core.js';

export function featureRows(c: Coin): PfHype1Features[] {
  const base = { rs: c.devBuySol, mc: c.launchMc ?? c.createMc };
  let peak = base.mc;
  return c.rows.map((r) => {
    peak = Math.max(peak, r.mc);
    return pfHype1Features({
      ageMs: r.t - c.created,
      rs: r.rs,
      mc: r.mc,
      peak,
      progress: r.bp,
      status: r.st,
      txPerMin: r.tx,
      txCapped: r.txc,
      socials: r.soc,
      mayhem: c.mayhem,
      devBuySol: c.devBuySol,
      creatorCoins: c.creatorCoins,
      at: (ms) => {
        const s = stateAt(c.rows, r.t - ms);
        return s ? { rs: s.rs, mc: s.mc } : base;
      },
    });
  });
}
