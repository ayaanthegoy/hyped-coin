"""Market data recorder: saves real futures bars WITH VOLUME so we build our own history over time.

Free source: Yahoo Finance chart API (delayed ~10-15 min, fine for recording).
  1-minute bars: Yahoo keeps only the last ~7 days  -> we save them every run so nothing is lost.
  5-minute bars: Yahoo keeps the last ~60 days.
Files: marketdata/store/<SYMBOL>_<interval>.csv  (time_utc_ms, open, high, low, close, volume), de-duplicated, sorted.

Usage:
  python3 recorder.py              # one pass
  python3 recorder.py --loop 21600 # keep running, one pass every 6 hours (leave it running in a terminal)
Standard library only.
"""
import csv
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
STORE = os.path.join(HERE, "store")
SYMBOLS = ["NQ=F", "ES=F", "MNQ=F", "MES=F"]
INTERVALS = {"1m": "7d", "5m": "60d"}
URL = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval={iv}&range={rng}"


def fetch(sym, iv, rng):
    req = urllib.request.Request(URL.format(sym=sym, iv=iv, rng=rng), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=40) as r:
        data = json.load(r)
    res = data["chart"]["result"][0]
    q = res["indicators"]["quote"][0]
    rows = []
    for k, ts in enumerate(res.get("timestamp") or []):
        o, h, l, c, v = q["open"][k], q["high"][k], q["low"][k], q["close"][k], q["volume"][k]
        if None in (o, h, l, c):
            continue
        rows.append((int(ts) * 1000, o, h, l, c, int(v or 0)))
    return rows


def merge(path, rows):
    old = {}
    if os.path.exists(path):
        with open(path) as f:
            for r in csv.reader(f):
                if r and r[0].isdigit():
                    old[int(r[0])] = r
    before = len(old)
    now_ms = int(time.time() * 1000)
    for r in rows:
        if r[0] > now_ms - 5 * 60_000:      # skip the bar that is still forming
            continue
        old[r[0]] = [str(r[0])] + [repr(float(x)) for x in r[1:5]] + [str(r[5])]
    tmp = path + ".tmp"
    with open(tmp, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["time_utc_ms", "open", "high", "low", "close", "volume"])
        for k in sorted(old):
            w.writerow(old[k])
    os.replace(tmp, path)
    return len(old) - before, len(old)


def one_pass():
    os.makedirs(STORE, exist_ok=True)
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    for sym in SYMBOLS:
        for iv, rng in INTERVALS.items():
            path = os.path.join(STORE, f"{sym.replace('=F', '')}_{iv}.csv")
            for attempt in range(4):
                try:
                    added, total = merge(path, fetch(sym, iv, rng))
                    print(f"{stamp} {sym:6s} {iv}: +{added} new bars, {total} stored", flush=True)
                    break
                except Exception as e:  # network hiccup / rate limit: wait and retry
                    print(f"{stamp} {sym} {iv}: retry {attempt + 1} after error: {e}", flush=True)
                    time.sleep(30 * (attempt + 1))
            time.sleep(2)


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--loop":
        every = int(sys.argv[2])
        while True:
            one_pass()
            time.sleep(every)
    else:
        one_pass()
