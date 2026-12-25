"""Extra check, added AFTER the days 1-4 results were seen (not pre-registered; it changes no locked rule).

Question: the locked winner fills its take-profit at exactly 2x when a trade of >= 0.05 SOL prints at or above 2x.
Could a person or bot really get that price? This re-prices every take-profit of the locked winner as a market
sell at the first real sell whose block time is >= trigger + d (d = 2 s or 30 s), using only fetched trades
inside the fetched coverage. It also measures how long the price stayed at or above the take-profit level.

Usage: python3 -I tp-check.py <cache dir> <winner.json> <run-<tag>.json> <out.json>
"""
import json, os, statistics, sys

cache, winner_path, run_path, out_path = sys.argv[1:5]
model = json.load(open(winner_path))['model']
mints = [c['mint'] for c in json.load(open(run_path))['coins']]
HIGH = 0.05  # high cost per side (RULES.md)


def net(fills):
    return sum(f * m for f, m in fills) * (1 - HIGH) ** 2 - 1


def covered(cov, t):
    return any(a <= t <= b for a, b in cov)


out = {'model': model, 'note': 'added after days 1-4 results were seen; not pre-registered', 'speeds': {}}
for d in (2, 30):
    base, repriced, ratios, stayed, missing = [], [], [], [], 0
    for mint in mints:
        o = json.load(open(os.path.join(cache, mint + '.json')))
        p = next((p for p in o['positions'] if p['model'] == model and p['speed'] == d and p['variant'] == 'filter'), None)
        if not p or p['status'] != 'done' or not p['fills']:
            continue
        fills = [(x['f'], x['m']) for x in p['fills']]
        base.append(net(fills))
        tp = next((x for x in p['fills'] if x['why'] == 'take-profit'), None)
        if not tp:
            repriced.append(net(fills))
            continue
        tr = json.load(open(os.path.join(cache, mint + '.trades.json')))
        e, t0, lvl = p['entryP'], tp['t'], 2 * p['entryP']
        # trade row: [slot, ti, k, blockTime, isBuy, sol, price, pool]
        nxt = next((r for r in tr if r[3] >= t0 + d and not r[4] and covered(o['coverage'], r[3])), None)
        # the trigger = first qualifying trade at or above the level in the trigger's block; then the first qualifying trade back below it
        i = next((k for k, r in enumerate(tr) if r[3] == t0 and r[6] >= lvl and r[5] >= 0.05), None)
        below = next((r for r in tr[i + 1:] if r[6] < lvl and r[5] >= 0.05), None) if i is not None else None
        if below is not None:
            stayed.append(below[3] - t0)
        if nxt is None or nxt[3] > t0 + d + 600:
            missing += 1
            repriced.append(net(fills))  # keep the original fill; counted in 'missing'
            continue
        m = nxt[6] / e
        ratios.append(m / 2)
        repriced.append(net([(1, m)]))
    q = statistics.quantiles(ratios, n=4) if len(ratios) >= 4 else [None] * 3
    out['speeds'][f'{d}s'] = {
        'positions': len(base),
        'takeProfits': len(ratios) + missing,
        'noSellFoundWithin10min': missing,
        'avgTradeLockedRule': statistics.mean(base),
        'avgTradeTpAsMarketSell': statistics.mean(repriced),
        'tpFillVsLevel': {'median': statistics.median(ratios) if ratios else None, 'p25': q[0], 'p75': q[2],
                          'below90pct': sum(r < 0.9 for r in ratios), 'below50pct': sum(r < 0.5 for r in ratios)},
        'secondsAtOrAboveLevel': {'n': len(stayed), 'median': statistics.median(stayed) if stayed else None,
                                  'under3s': sum(s < 3 for s in stayed), 'under30s': sum(s < 30 for s in stayed)},
    }
json.dump(out, open(out_path, 'w'), indent=1)
print(json.dumps(out, indent=1))
