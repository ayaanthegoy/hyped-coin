# Independent rerun of the Study III main result, following RERUN-STUDY3.md literally (standard library only).
import json, sys, os, math, bisect
from datetime import datetime, timezone
D = sys.argv[1]
ms = lambda s: int(datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp() * 1000)
W0, W1 = ms('2026-12-18T06:00:00Z'), ms('2026-12-25T06:00:00Z')
MIN, HOUR, DAY = 60000, 3600000, 86400000
created, rows = {}, {}
files = [f'pumpfun-2026-12-{d}.ndjson' for d in range(18, 27)]
for f in files:
    with open(os.path.join(D, f), encoding='utf-8') as fh:
        for line in fh:
            try: r = json.loads(line)
            except Exception: continue
            ev = r.get('ev')
            if ev == 'create':
                t = ms(r['t'])
                if W0 <= t < W1: created[r['mint']] = t; rows[r['mint']] = []
            elif ev is None:
                L = rows.get(r.get('mint'))
                if L is not None: L.append((ms(r['t']), r.get('mc') or 0, r.get('hype') or 0, r.get('hype1') or 0, r.get('cp')))
print('coins', len(created))
inc = [(ms('2026-12-18T08:12:00Z'), ms('2026-12-18T08:13:24Z')), (ms('2026-12-18T08:47:00Z'), ms('2026-12-18T08:48:05Z')),
       (ms('2026-12-18T09:15:00Z'), ms('2026-12-18T09:16:21Z')), (ms('2026-12-18T23:28:00Z'), ms('2026-12-18T23:29:26Z'))]
comp = []
for m, c in created.items():
    R = rows[m]; R.sort(key=lambda x: x[0])
    if any(x[4] == '24h' for x in R) and not any(c < b and c + DAY > a for a, b in inc): comp.append(m)
print('complete', len(comp))
def last_at(R, t):
    i = bisect.bisect_right([x[0] for x in R], t) - 1
    return R[i] if i >= 0 else None
def entry(m, s):
    R = rows[m]; target = s + MIN
    iv = MIN if target - created[m] < HOUR else 5 * MIN
    for x in R:
        if target <= x[0] <= target + iv: return x[0], x[1]
    st = last_at(R, target)
    return (target, st[1]) if st else None
def doubled(m, et, e):
    return any(et < x[0] <= et + DAY and x[1] >= 2 * e for x in rows[m])
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - h) / d, (c + h) / d
def group(sigs):
    k = n = 0
    for m, s in sigs:
        en = entry(m, s)
        if not en or not en[1] > 0: continue
        n += 1; k += doubled(m, en[0], en[1])
    return k, n
t95 = [(m, next(x[0] for x in rows[m] if x[3] >= 95)) for m in comp if any(x[3] >= 95 for x in rows[m])]
k, n = group(t95); print('tier95', k, n, round(100 * k / n, 1), [round(100 * v, 1) for v in wilson(k, n)])
bk = bn = 0
for m in comp:
    st = last_at(rows[m], created[m] + 5 * MIN)
    if not st or not st[1] > 0: continue
    bn += 1; bk += doubled(m, created[m] + 5 * MIN, st[1])
print('base', bk, bn, round(100 * bk / bn, 2), [round(100 * v, 1) for v in wilson(bk, bn)])
peaks = sorted(((max([x[2] for x in rows[m]] + [0]), m) for m in comp), reverse=True)
thr = peaks[len(t95) - 1][0]
v0 = [(m, next(x[0] for x in rows[m] if x[2] >= thr)) for p, m in peaks if p >= thr]
k0, n0 = group(v0); print('pfhype0 threshold', thr, k0, n0, round(100 * k0 / n0, 1), [round(100 * v, 1) for v in wilson(k0, n0)])
