"""Exploratory: for signalled coins that went on to double, how far below the entry price did they fall first?

Entry follows the Study I convention: signal = first snapshot with hype >= T; entry = first snapshot within one
snapshot interval after signal + 60 s, otherwise the value standing at signal + 60 s. "Doubled" = a snapshot at
>= 2x entry within 24 h. The dip is the lowest snapshot between entry and the first 2x snapshot. Snapshots are
1 min apart under 1 h of age and 5 min after, so brief dips between snapshots are missed (dips are understated).

Usage: python3 scripts/study1-dip-before-double.py
"""
import json, os, glob, statistics, bisect
from datetime import datetime, timezone, timedelta

DIR = 'data/research-server'
START = datetime(2026, 12, 9, tzinfo=timezone.utc)
P = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
INC = [(P(a), P(b)) for a, b in [('2026-12-09T20:16:00Z', '2026-12-09T21:09:00Z'), ('2026-12-15T16:03:00Z', '2026-12-15T22:16:00Z'),
                                  ('2026-12-16T06:36:00Z', '2026-12-16T06:58:00Z')]]
DAY = 86400


def load(d_from, d_to):
    coins = {}
    lo = (START + timedelta(days=d_from - 1)).date().isoformat()
    hi = (START + timedelta(days=d_to + 1)).date().isoformat()
    for f in sorted(f for f in glob.glob(f'{DIR}/pumpfun-*.ndjson') if lo <= os.path.basename(f)[8:18] < hi):
        for line in open(f):
            try:
                r = json.loads(line)
            except Exception:
                continue
            if r.get('ev') == 'create':
                t = P(r['t'])
                if d_from <= int((t - START.timestamp()) // DAY) + 1 <= d_to:
                    coins[r['mint']] = dict(created=t, rows=[], has24=False)
                continue
            if r.get('ev'):
                continue
            c = coins.get(r.get('mint'))
            if c:
                c['rows'].append((P(r['t']), r['mc'], r.get('hype') or 0, r['age']))
                if r.get('cp') == '24h':
                    c['has24'] = True
    return [c for c in coins.values() if c['has24'] and not any(c['created'] < b and c['created'] + DAY > a for a, b in INC)]


def dips(coins, T):
    out = []
    for c in coins:
        rows = sorted(c['rows'])
        sig = next((i for i, r in enumerate(rows) if r[2] >= T), None)
        if sig is None:
            continue
        want = rows[sig][0] + 60
        cad = 60 if rows[sig][3] < 3600 else 300
        ts = [r[0] for r in rows]
        j = bisect.bisect_left(ts, want)
        if j < len(rows) and rows[j][0] <= want + cad:
            ei = j
        else:
            ei = max(0, j - 1)
        et, emc = rows[ei][0], rows[ei][1]
        if not emc:
            continue
        low = emc
        for t, mc, _, _ in rows[ei + 1:]:
            if t > et + DAY:
                break
            if mc >= 2 * emc:
                out.append(dict(dip=low / emc - 1, mins=(t - et) / 60))
                break
            low = min(low, mc)
    return out


def summary(d, n_sig, label):
    if not d:
        return [f'{label}: none']
    dd = [x['dip'] for x in d]
    share = lambda f: 100 * sum(1 for x in dd if f(x)) / len(dd)
    return [f'\n### {label}: {len(d)} of {n_sig} signalled coins doubled\n',
            f'| Lowest point before doubling | Share of doublers |', '|---|---|',
            f'| Never below entry | {share(lambda x: x >= 0):.0f}% |',
            f'| Dipped below entry at some point | {share(lambda x: x < 0):.0f}% |',
            f'| Fell 10% or more | {share(lambda x: x <= -0.10):.0f}% |',
            f'| Fell 25% or more | {share(lambda x: x <= -0.25):.0f}% |',
            f'| Fell 50% or more (would have hit a -50% stop) | {share(lambda x: x <= -0.50):.0f}% |',
            f'\nMedian lowest point: {100*statistics.median(dd):+.0f}%; median minutes from entry to 2x: {statistics.median(x["mins"] for x in d):.0f}']


if __name__ == '__main__':
    L = ['# Exploratory: dip before doubling, for signalled coins', '']
    for label, (a, b) in [('Tuning days 1-4', (1, 4)), ('Held-out days 5-8', (5, 8))]:
        coins = load(a, b)
        for T in (70, 80):
            d = dips(coins, T)
            n_sig = sum(1 for c in coins if any(r[2] >= T for r in c['rows']))
            L += summary(d, n_sig, f'{label}, hype >= {T}')
    open('data/analysis/study1-dip-before-double.md', 'w').write('\n'.join(L) + '\n')
    print('\n'.join(L))
