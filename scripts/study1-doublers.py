"""Exploratory: what did coins that doubled look like at age 5 minutes?

Same population and entry as the Study I base rate: complete coins (24 h checkpoint, no documented
tracking incident), entered at the first snapshot at or after age 5 min; "doubled" = the highest
market cap within 24 h of entry is at least 2x the entry market cap.
Discovery on tuning days 1-4, replication on held-out days 5-8. Not part of the pre-registered tests.

Usage: python3 scripts/study1-doublers.py
"""
import json, os, glob, statistics
from datetime import datetime, timezone, timedelta

DIR = 'data/research-server'
START = datetime(2026, 12, 9, tzinfo=timezone.utc)
INCIDENTS = [('2026-12-09T20:16:00Z', '2026-12-09T21:09:00Z'), ('2026-12-15T16:03:00Z', '2026-12-15T22:16:00Z'),
             ('2026-12-16T06:36:00Z', '2026-12-16T06:58:00Z')]
P = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
INC = [(P(a), P(b)) for a, b in INCIDENTS]
DAY = 86400


def load(d_from, d_to):
    coins = {}
    lo = (START + timedelta(days=d_from - 1)).date().isoformat()
    hi = (START + timedelta(days=d_to + 1)).date().isoformat()
    files = sorted(f for f in glob.glob(f'{DIR}/pumpfun-*.ndjson') if lo <= os.path.basename(f)[8:18] < hi)
    for f in files:
        for line in open(f):
            try:
                r = json.loads(line)
            except Exception:
                continue
            ev = r.get('ev')
            if ev == 'create':
                t = P(r['t'])
                day = int((t - START.timestamp()) // DAY) + 1
                if d_from <= day <= d_to:
                    coins[r['mint']] = dict(created=t, day=day, mayhem=bool(r.get('mayhem')), createMc=r.get('mc'), custom=None,
                                            entry=None, peak=0, peakT=None, t2x=None, last=None, has24=False)
                continue
            c = coins.get(r.get('mint'))
            if not c:
                continue
            if ev == 'launch':
                c['custom'] = bool(r.get('custom'))
                continue
            if ev:
                continue
            t = P(r['t'])
            if r.get('cp') == '24h':
                c['has24'] = True
            if c['entry'] is None:
                if r['age'] >= 300:
                    c['entry'] = dict(t=t, mc=r['mc'], rs=r.get('rs') or 0, bp=r.get('bp') or 0, tx=r.get('tx'), soc=r.get('soc'),
                                      hype=r.get('hype') or 0, hc=r.get('hc') or {}, sf=r.get('sf'), sg=r.get('sg'), st=r.get('st'), liq=r.get('liq'))
                    c['peak'] = r['mc']; c['peakT'] = t
                else:
                    c['pre'] = r  # carried value just before age 5 min
                continue
            if t <= c['entry']['t'] + DAY:
                if r['mc'] > c['peak']:
                    c['peak'] = r['mc']; c['peakT'] = t
                if c['t2x'] is None and r['mc'] >= 2 * c['entry']['mc']:
                    c['t2x'] = t
                c['last'] = r['mc']
    out = []
    for c in coins.values():
        e = c['entry']
        if not c['has24'] or e is None or not e['mc']:
            continue
        if any(c['created'] < b and c['created'] + DAY > a for a, b in INC):
            continue
        c['x2'] = c['peak'] >= 2 * e['mc']
        out.append(c)
    return out


def rate(cs):
    n = len(cs)
    return (sum(c['x2'] for c in cs) / n * 100, n) if n else (float('nan'), 0)


FEATURES = [
    ('Market cap at 5 min (SOL)', lambda c: c['entry']['mc'], [0, 28, 30, 35, 50, 100, 1e9]),
    ('SOL bought into curve by 5 min', lambda c: c['entry']['rs'], [-1, 0.01, 0.5, 2, 5, 15, 1e9]),
    ('Bonding progress at 5 min (%)', lambda c: c['entry']['bp'], [-1, 1, 5, 15, 40, 99.9, 1e9]),
    ('Rise since creation (x)', lambda c: c['entry']['mc'] / c['createMc'] if c['createMc'] else None, [0, 0.99, 1.05, 1.5, 3, 1e9]),
    ('Trades per minute at 5 min', lambda c: c['entry']['tx'], [-1, 1, 5, 20, 60, 1e9]),
    ('Social links (0-3)', lambda c: c['entry']['soc'], [-1, 0.5, 1.5, 2.5, 3.5]),
    ('Hype score at 5 min', lambda c: c['entry']['hype'], [-1, 10, 30, 50, 70, 101]),
    ('Safety score at 5 min', lambda c: c['entry']['sf'], [-1, 40, 60, 75, 90, 101]),
    ('Hour created (UTC)', lambda c: datetime.fromtimestamp(c['created'], timezone.utc).hour, [-1, 5.5, 11.5, 17.5, 24]),
]


def table(tune, held):
    L = []
    for name, fn, edges in FEATURES:
        L.append(f'\n### {name}\n\n| Range | Tuning: doubled | n | Held-out: doubled | n |\n|---|---|---|---|---|')
        for lo, hi in zip(edges, edges[1:]):
            sel = lambda cs: [c for c in cs if fn(c) is not None and lo < fn(c) <= hi]
            (r1, n1), (r2, n2) = rate(sel(tune)), rate(sel(held))
            if n1 + n2 == 0:
                continue
            L.append(f'| > {lo} to {hi} | {r1:.1f}% | {n1} | {r2:.1f}% | {n2} |')
        miss = lambda cs: [c for c in cs if fn(c) is None]
        (r1, n1), (r2, n2) = rate(miss(tune)), rate(miss(held))
        if n1 + n2:
            L.append(f'| not measured | {r1:.1f}% | {n1} | {r2:.1f}% | {n2} |')
    for name, key in [('Mayhem mode', 'mayhem'), ('Curve state graduated by 5 min', None)]:
        if key:
            L.append(f'\n### {name}\n\n| Value | Tuning: doubled | n | Held-out: doubled | n |\n|---|---|---|---|---|')
            for v in (False, True):
                (r1, n1), (r2, n2) = rate([c for c in tune if c[key] == v]), rate([c for c in held if c[key] == v])
                L.append(f'| {v} | {r1:.1f}% | {n1} | {r2:.1f}% | {n2} |')
    return L


def after(cs, label):
    d = [c for c in cs if c['x2']]
    if not d:
        return []
    mins = [(c['t2x'] - c['entry']['t']) / 60 for c in d if c['t2x']]
    held24 = [c['last'] / c['entry']['mc'] for c in d if c['last']]
    return [f'\n### After doubling ({label}, {len(d)} coins)\n',
            f'- Median minutes from entry to first 2x: {statistics.median(mins):.0f}; within 30 min: {100*sum(m<=30 for m in mins)/len(mins):.0f}%; within 1 h: {100*sum(m<=60 for m in mins)/len(mins):.0f}%',
            f'- Value at 24 h: median {statistics.median(held24):.2f}x entry; still at least 2x: {100*sum(h>=2 for h in held24)/len(held24):.0f}%; below entry: {100*sum(h<1 for h in held24)/len(held24):.0f}%; below 0.1x: {100*sum(h<0.1 for h in held24)/len(held24):.0f}%',
            f'- Median peak: {statistics.median(c["peak"]/c["entry"]["mc"] for c in d):.2f}x entry']


if __name__ == '__main__':
    tune, held = load(1, 4), load(5, 8)
    r1, r2 = rate(tune), rate(held)
    L = ['# Exploratory: what doubling coins looked like at age 5 minutes', '',
         f'Base rate: tuning {r1[0]:.1f}% of {r1[1]}; held-out {r2[0]:.1f}% of {r2[1]}. Not a pre-registered test.']
    L += table(tune, held)
    L += after(tune, 'tuning') + after(held, 'held-out')
    os.makedirs('data/analysis', exist_ok=True)
    open('data/analysis/study1-doublers.md', 'w').write('\n'.join(L) + '\n')
    print('\n'.join(L))
