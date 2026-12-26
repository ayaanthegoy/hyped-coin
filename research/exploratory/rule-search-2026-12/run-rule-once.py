"""Runs the locked final_rule.py once, unchanged, and saves the trades it picks.
   python3 -I run-rule-once.py final_rule.py <data.csv.gz> <trades-out.csv>
The script is executed exactly as `python final_rule.py data.csv.gz` (its printed result is the official one); the
trades it chose are then read from its own variable `t` and written out for the comparison script."""
import csv, hashlib, runpy, sys

rule, data, out = sys.argv[1:4]
assert hashlib.sha256(open(rule, 'rb').read()).hexdigest() == '80e4d49fe7d3d77f1e07cdef0906a5a7a85aba988c40def7077116dcc78596df', 'rule file changed'
sys.argv = [rule, data]
g = runpy.run_path(rule, run_name='__main__')
t = sorted(g['t'], key=lambda r: r['id'])
with open(out, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(t[0].keys()))
    w.writeheader()
    w.writerows(t)
print(f'saved {len(t)} trades to {out}')
