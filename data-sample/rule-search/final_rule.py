"""HypedCoin final rule, LOCKED 27 Dec 2026 (NZ), found on Study III days 1-4 only. Do not change.

Buy a coin at its first row (ages 1, 2, 3, 5, 10, 15, 30, 60 min) where ALL are true:
  1. 200 <= mc_sol <= 411
  2. buyers_now >= 11
  3. snipers / buyers_now >= 0.08
A blank value means the condition is false. One trade per coin.

Usage: python final_rule.py data.csv.gz
"""
import csv, gzip, sys

def fires(r):
    try:
        mc, buyers, snipers = float(r["mc_sol"]), float(r["buyers_now"]), float(r["snipers"])
    except ValueError:
        return False
    return 200 <= mc <= 411 and buyers >= 11 and snipers / buyers >= 0.08

def run(path):
    first = {}
    with gzip.open(path, "rt", newline="") as f:
        for r in csv.DictReader(f):
            if fires(r) and (r["id"] not in first or float(r["age_min"]) < float(first[r["id"]]["age_min"])):
                first[r["id"]] = r
    return list(first.values())

if __name__ == "__main__":
    t = run(sys.argv[1]); n = len(t)
    avg = lambda c: sum(float(r[c]) for r in t) / n
    print(f"trades {n} | wins {sum(float(r['win_1h']) for r in t):.0f} ({avg('win_1h'):.1%}) | net_low {avg('net_low'):+.2%} | net_high {avg('net_high'):+.2%}")
    for d in sorted({r["day"] for r in t}, key=float):
        x = [float(r["net_low"]) for r in t if r["day"] == d]
        print(f"  day {d}: {len(x)} trades, net_low {sum(x)/len(x):+.2%}")
