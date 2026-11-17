"""NQ Meta-Model A signal app (signals only, no orders).

The model reads 7 strategies that were NOT built on Nasdaq (v1 ribbon 1m, ST ribbon V3.3 1m, Math Matrix ES,
Math Matrix Auto, Mean Reversion, AI Forecast 1h, AI Forecast 4h), what they are doing right now, plus market context,
and on a 5-minute close inside 09:30-16:00 New York it may say BUY or SELL NQ:
    entry  = next open (market),  stop = 1 x ATR(14, 5-min),  target = 2 x ATR,  exit after 60 minutes otherwise.
Tested (walk-forward, 1 NQ, $15 round trip): research 2019-2025 PF 1.26, +$5.3k/yr, max DD $8.2k;
locked last 12 months PF 2.01 on 94 trades (small sample, likely flattered). It FAILED the cross-market check.
Forward-test on MNQ before trusting it.

Usage:
    python signal_app.py              one check now
    python signal_app.py --loop       check after every 5-minute close (Ctrl+C to stop)
    python signal_app.py --history 5  the signals it would have given over the last N days (max ~6: Yahoo keeps 7 days of 1-min)
Data: Yahoo Finance NQ=F (free, DELAYED ~10 min) + Binance BTCUSDT. Needs: pip install numpy
"""
import csv
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "engine"))
import common as C  # noqa: E402
import features as FT  # noqa: E402
import meta as MT  # noqa: E402

YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval={iv}&range={rng}"
BINANCE = "https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=1000&endTime={end}"
LOG = os.path.join(HERE, "signals.csv")
NQ_PV, MNQ_PV = 20.0, 2.0


# ── data ─────────────────────────────────────────────────────
def _get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for k in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception:
            if k == 2:
                raise
            time.sleep(3)


def yahoo(iv, rng, sym="NQ=F"):
    res = _get(YAHOO.format(sym=sym, iv=iv, rng=rng))["chart"]["result"][0]
    q = res["indicators"]["quote"][0]
    rows = {}
    for k, ts in enumerate(res.get("timestamp") or []):
        v = (q["open"][k], q["high"][k], q["low"][k], q["close"][k])
        if None not in v:
            rows[int(ts) * 1000] = v
    step = {"1m": 60_000, "5m": 300_000, "60m": 3_600_000}[iv]
    t = np.array(sorted(x for x in rows if x % step == 0), dtype=np.int64)   # Yahoo adds an unaligned "live" bar: drop it
    a = np.array([rows[x] for x in t], dtype=float)
    return t, a[:, 0], a[:, 1], a[:, 2], a[:, 3]


def binance_btc(hours=3200):
    out, end = {}, int(time.time() * 1000)
    while len(out) < hours:
        rows = _get(BINANCE.format(end=end))
        if not rows:
            break
        for r in rows:
            out[int(r[0])] = [int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5]), float(r[7]),
                              float(r[8]), float(r[9]), int(r[6])]
        end = int(rows[0][0]) - 1
        time.sleep(0.3)
    k = np.array([out[x] for x in sorted(out)], dtype=float)
    return k


def fetch():
    d = {"1m": yahoo("1m", "7d"), "5m": yahoo("5m", "60d"), "60m": yahoo("60m", "730d"), "btc": binance_btc()}
    if np.any(d["60m"][0] % 3_600_000):              # Yahoo hourly bars must sit on the hour (UTC); else build them from 5m
        d["60m"] = C.resample(*d["5m"], 60)
    return d


# ── one evaluation at the last completed 5-minute bar ────────
def cut(series, mins, X):
    t, o, h, l, c = series
    keep = t + mins * 60_000 <= X                   # completed bars only
    t, o, h, l, c = t[keep], o[keep], h[keep], l[keep], c[keep]
    # synthetic next bar: lets orders decided on the last close "fill" at its open (as in the backtest)
    nt = t[-1] + mins * 60_000
    return np.r_[t, nt], np.r_[o, c[-1]], np.r_[h, c[-1]], np.r_[l, c[-1]], np.r_[c, c[-1]]


def btc_context(k, tf, X):
    k = k[k[:, 9] < X]                                # BTC hours closed by X
    if tf == "4h":
        k = FT.resample(k[:, :9], 4 * 3_600_000, 4)
    else:
        k = k[:, :9]
    orig = FT.load
    FT.load = lambda sym, tf_: (k, np.array([[0.0, 0.0]]))
    try:
        t, o, c, A, F = FT.build("BTCUSDT", tf)
    finally:
        FT.load = orig
    return {"t": t, **{n: F[n] for n in ("ret1", "ret6", "ret24", "d_ema200", "taker_buy6", "funding")}}


def evaluate(d, models, X=None):
    meta, crypto = models
    t5 = d["5m"][0]
    if X is None:
        now = int(time.time() * 1000)
        x5 = int(t5[t5 + 300_000 <= now][-1]) + 300_000          # close of the last completed 5-min bar
        t1 = d["1m"][0]
        x1 = int(t1[t1 + 60_000 <= now][-1]) + 60_000            # 1-min data must reach that close too
        X = min(x5, x1 - x1 % 300_000)
    B1 = C.Bars(*cut(d["1m"], 1, X), 1)
    B5 = C.Bars(*cut(d["5m"], 5, X), 5)
    h1 = cut(d["60m"], 60, X)
    Bh = C.Bars(*h1, 60); Bh.tf = "1h"
    real = C.resample(*[a[:-1] for a in h1], 240)
    B4 = C.Bars(*cut(real, 240, X), 240); B4.tf = "4h"
    T = MT.all_trades(B1, B5, Bh, B4, btc_context(d["btc"], "1h", X), btc_context(d["btc"], "4h", X), crypto)
    F = {k: MT.strategy_features(B5, v) for k, v in T.items()}
    ctx, atr5 = MT.context(B5)
    Xm, fn = MT.matrix(F, meta["scripts"], ctx)
    assert fn == meta["features"], "feature list does not match the trained model"
    pL, pS = MT.scores(meta, Xm)
    n = B5.n - 1                                       # drop the synthetic bar
    return dict(B5=B5, n=n, pL=pL[:n], pS=pS[:n], atr=atr5[:n], X=X, T=T, F=F, thr=meta["threshold"])


def replay(E, start_ms):
    """signals + bracket outcomes exactly like the backtest (no overlapping trades)."""
    B5, n, thr = E["B5"], E["n"], E["thr"]
    o, h, l, c = B5.o, B5.h, B5.l, B5.c
    rth = B5.in_sess(570, 960)[:n]
    conf = np.fmax(E["pL"], E["pS"])
    out, busy = [], -1
    for i in np.flatnonzero((conf >= thr) & rth & np.isfinite(E["atr"]) & (B5.t[:n] >= start_ms)):
        if i <= busy:
            continue
        d = 1 if E["pL"][i] >= E["pS"][i] else -1
        a = E["atr"][i]
        tr = dict(i=int(i), side=d, signal_close=float(c[i]), atr=float(a), conf=float(conf[i]))
        if i + 1 >= n:                                 # signal on the newest bar: entry is the next open
            tr.update(status="NEW", entry=float(c[i]), stop=float(c[i] - d * a), target=float(c[i] + 2 * d * a))
            out.append(tr)
            break
        e = o[i + 1]; stop = e - d * a; tgt = e + 2 * d * a
        tr.update(entry=float(e), stop=float(stop), target=float(tgt))
        ex = None
        for j in range(i + 1, min(i + 13, n)):
            r = C.intrabar(d, o[j], h[j], l[j], stop, tgt)
            if r:
                ex = (j, r[0], r[1]); break
        if ex is None and i + 12 < n:
            ex = (i + 12, c[i + 12], "60 min")
        if ex is None:
            tr.update(status="OPEN", last=float(c[n - 1]))
            out.append(tr)
            break
        tr.update(status="CLOSED", exit=float(ex[1]), why=ex[2], exit_i=int(ex[0]))
        out.append(tr)
        busy = ex[0]
    return out


def ts(ms):
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).astimezone(C.NY).strftime("%a %d %b %H:%M ET")


def show(E, trades, header=True):
    B5, n = E["B5"], E["n"]
    lag = (time.time() * 1000 - E["X"]) / 60000
    if header:
        state = ", ".join(f"{k} {'LONG' if E['F'][k][0][n - 1] > 0 else 'SHORT' if E['F'][k][0][n - 1] < 0 else 'flat'}"
                          for k in E["F"])
        print(f"\nlast 5-min bar closed {ts(E['X'])} (data {lag:.0f} min old) | NQ {B5.c[n - 1]:.2f} | "
              f"long {E['pL'][-1]:.3f} short {E['pS'][-1]:.3f} (signal at >= {E['thr']:.3f})")
        print(f"  scripts now: {state}")
    for tr in trades:
        side = "BUY" if tr["side"] == 1 else "SELL"
        when = ts(int(B5.close_t[tr["i"]]))
        base = (f"  {side:<4} signal {when} | entry ~{tr['entry']:.2f} stop {tr['stop']:.2f} target {tr['target']:.2f} "
                f"(ATR {tr['atr']:.2f}, confidence {tr['conf']:.3f})")
        if tr["status"] == "CLOSED":
            pts = tr["side"] * (tr["exit"] - tr["entry"])
            print(base + f" -> {tr['why']} {tr['exit']:.2f}: {pts:+.2f} pts = ${pts * NQ_PV - 15:+,.0f} NQ / ${pts * MNQ_PV - 6:+,.0f} MNQ")
        elif tr["status"] == "OPEN":
            pts = tr["side"] * (tr["last"] - tr["entry"])
            left = 12 - (n - 1 - tr["i"])
            print(base + f" -> STILL OPEN ({pts:+.2f} pts now, time exit in {left * 5} min)")
        else:
            print("\a" + "=" * 100)
            print(f"  NEW {side} SIGNAL on the {when} close: {side} NQ at the next open, stop {tr['stop']:.2f}, "
                  f"target {tr['target']:.2f}, close after 60 min if neither is hit")
            if lag > 6:
                print(f"  WARNING: the data is {lag:.0f} min old (Yahoo delay). Price may already have moved - check before acting.")
            print("=" * 100)
            new = not os.path.exists(LOG)
            with open(LOG, "a", newline="") as f:
                w = csv.writer(f)
                if new:
                    w.writerow(["signal_bar_close_ET", "side", "ref_price", "stop", "target", "atr", "confidence", "data_age_min"])
                w.writerow([when, side, f"{tr['entry']:.2f}", f"{tr['stop']:.2f}", f"{tr['target']:.2f}", f"{tr['atr']:.2f}",
                            f"{tr['conf']:.4f}", f"{lag:.0f}"])


def main():
    models = MT.load_models()
    args = sys.argv[1:]
    if args[:1] == ["--history"]:
        days = float(args[1]) if len(args) > 1 else 5
        d = fetch()
        E = evaluate(d, models)
        trades = replay(E, E["X"] - int(days * C.DAY))
        show(E, trades)
        done = [x for x in trades if x["status"] == "CLOSED"]
        if done:
            pts = np.array([x["side"] * (x["exit"] - x["entry"]) for x in done])
            print(f"\n{len(done)} closed signals in the last {days:g} days: {int((pts > 0).sum())} won, "
                  f"net ${(pts * NQ_PV - 15).sum():+,.0f} per NQ / ${(pts * MNQ_PV - 6).sum():+,.0f} per MNQ")
        elif not trades:
            print(f"\nno signals in the last {days:g} days (it trades ~80 times a year, i.e. ~1-2 a week)")
        return
    loop = args[:1] == ["--loop"]
    while True:
        try:
            d = fetch()
            E = evaluate(d, models)
            trades = replay(E, E["X"] - 2 * 3_600_000)      # anything from the last 2 hours (an open trade or a new one)
            show(E, [x for x in trades if x["status"] in ("NEW", "OPEN")] or [])
        except Exception as e:                                # network hiccups: report and try again next bar
            print(f"{datetime.now():%H:%M:%S} check failed: {e}")
        if not loop:
            break
        now = time.time()
        time.sleep(300 - now % 300 + 45)                      # 45 s after the next 5-minute boundary


if __name__ == "__main__":
    main()
