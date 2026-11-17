"""Shared pieces for the 'all strategies combined' study (2026-10-06).

Data: histdata CFD 1-minute bars (NSXUSD = Nasdaq-100, SPXUSD = S&P 500), clock = London wall time -> converted to UTC.
Contracts: NQ $20/pt, ES $50/pt. Costs per contract round trip = $2.50 commission per side + 1 tick slippage per side
(NQ $15 = 0.75 pt, ES $30 = 0.60 pt).
Periods: research = start -> END - 365 days, exam = the last 365 days (locked until the final check).
Trade record (every strategy returns a list of these):
    (t_in, t_out, side, px_in, px_out, qty)   t_in = fill time (bar open, ms UTC), t_out = time the exit is KNOWN
    (an exit filled at a bar's open -> that bar's open time; an intrabar stop/target -> that bar's close time).
"""
import os
import sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view as swv

ML = os.path.dirname(os.path.abspath(__file__))          # engine folder (st5m_backtest.py, features.py)
HERE = os.path.dirname(os.path.abspath(__file__))
NY = ZoneInfo("America/New_York")
LON = ZoneInfo("Europe/London")
DAY = 86_400_000
TICK = 0.25
MKT = {"NQ": dict(sym="NSXUSD", pv=20.0), "ES": dict(sym="SPXUSD", pv=50.0)}
COST_USD = {"NQ": 2 * 2.50 + 2 * TICK * 20.0, "ES": 2 * 2.50 + 2 * TICK * 50.0}


# ── data ─────────────────────────────────────────────────────
def _offsets(day, tz):
    ud, inv = np.unique(day, return_inverse=True)
    off = np.array([datetime.fromtimestamp(int(d) * 86400 + 43200, tz=timezone.utc).astimezone(tz).utcoffset().total_seconds()
                    for d in ud], np.int64) * 1000
    return off[inv]


def load_1m(mkt):
    cache = os.path.join(HERE, f"_{mkt}_1m.npz")
    if os.path.exists(cache):
        z = np.load(cache)
        return z["t"], z["o"], z["h"], z["l"], z["c"]
    k = np.load(os.path.join(ML, "data", f"{MKT[mkt]['sym']}_1m.npz"))["k"]
    t = k[:, 0].astype(np.int64)
    t = t - _offsets(t // DAY, LON)                      # London wall clock -> UTC
    o, h, l, c = (k[:, j].astype(float) for j in (1, 2, 3, 4))
    srt = np.argsort(t, kind="stable")
    t, o, h, l, c = t[srt], o[srt], h[srt], l[srt], c[srt]
    keep = np.r_[True, t[1:] != t[:-1]]
    t, o, h, l, c = t[keep], o[keep], h[keep], l[keep], c[keep]
    np.savez(cache, t=t, o=o, h=h, l=l, c=c)
    return t, o, h, l, c


def resample(t, o, h, l, c, minutes):
    key = t // (minutes * 60_000)
    idx = np.flatnonzero(np.r_[True, key[1:] != key[:-1]])
    end = np.r_[idx[1:] - 1, len(t) - 1]
    return key[idx] * minutes * 60_000, o[idx], np.maximum.reduceat(h, idx), np.minimum.reduceat(l, idx), c[end]


class Bars:
    """OHLC on one timeframe plus clocks. mins = bar length in minutes."""

    def __init__(self, t, o, h, l, c, mins):
        self.t, self.o, self.h, self.l, self.c, self.mins = t, o, h, l, c, mins
        self.n = len(c)
        loc = t + _offsets(t // DAY, NY)
        self.ny_mod = ((loc // 60_000) % 1440).astype(np.int64)          # minute of day, New York (bar OPEN time)
        self.ny_day = loc // DAY                                         # calendar day, New York
        self.fut_day = (loc + 6 * 3_600_000) // DAY                      # CME trading day (starts 18:00 NY)
        self.ny_dow = (self.ny_day + 3) % 7                              # 0 = Monday
        self.close_t = t + mins * 60_000

    def in_sess(self, start, end, tz_shift=0):
        """Pine time(tf, "HHMM-HHMM") on bar open time; tz_shift minutes added to NY (Chicago = -60). Mon-Fri only."""
        m = (self.ny_mod + tz_shift) % 1440
        return (m >= start) & (m < end) & (self.ny_dow < 5)


# ── Pine building blocks ─────────────────────────────────────
def nz_first(x):
    return np.flatnonzero(~np.isnan(x))


def sma(x, n):
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = swv(x, n).mean(axis=1)
    return out


def stdev(x, n):                       # ta.stdev = population std
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = swv(x, n).std(axis=1)
    return out


def rsum(x, n):
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        cs = np.r_[0.0, np.cumsum(x)]
        out[n - 1:] = cs[n:] - cs[:-n]
    return out


def highest(x, n):
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = swv(x, n).max(axis=1)
    return out


def lowest(x, n):
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = swv(x, n).min(axis=1)
    return out


def ema(x, n):
    """ta.ema: seeded with the SMA of the first n values."""
    out = np.full(len(x), np.nan)
    if len(x) < n:
        return out
    a = 2.0 / (n + 1)
    prev = float(np.mean(x[:n]))
    out[n - 1] = prev
    xs = x.tolist()
    res = out.tolist()
    for i in range(n, len(x)):
        prev = a * xs[i] + (1 - a) * prev
        res[i] = prev
    return np.array(res)


def rma(x, n):
    out = np.full(len(x), np.nan)
    v = np.flatnonzero(~np.isnan(x))
    if len(v) < n:
        return out
    s = v[0]
    prev = float(np.mean(x[s:s + n]))
    res = out.tolist()
    res[s + n - 1] = prev
    xs = x.tolist()
    a = 1.0 / n
    for i in range(s + n, len(x)):
        xi = xs[i]
        if xi == xi:
            prev = prev + a * (xi - prev)
        res[i] = prev
    return np.array(res)


def wma(x, n):
    w = np.arange(1, n + 1, dtype=float)
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = np.convolve(x, w[::-1], mode="valid") / w.sum()
    return out


def hma(x, n):
    a = 2 * wma(x, n // 2) - wma(x, n)
    m = int(np.sqrt(n))
    out = np.full(len(x), np.nan)
    v = nz_first(a)
    if len(v):
        out[v[0]:] = wma(a[v[0]:], m)
    return out


def true_range(h, l, c):
    pc = np.r_[np.nan, c[:-1]]
    tr = np.fmax(h - l, np.fmax(np.abs(h - pc), np.abs(l - pc)))
    tr[0] = h[0] - l[0]
    return tr


def atr(h, l, c, n=14):
    return rma(true_range(h, l, c), n)


def rsi(c, n):
    d = np.r_[np.nan, np.diff(c)]
    up = rma(np.where(np.isnan(d), np.nan, np.maximum(d, 0)), n)
    dn = rma(np.where(np.isnan(d), np.nan, np.maximum(-d, 0)), n)
    with np.errstate(divide="ignore", invalid="ignore"):
        r = 100 - 100 / (1 + up / dn)
    r[(dn == 0) & ~np.isnan(dn)] = 100.0
    return r


def cmo(c, n):
    d = np.r_[np.nan, np.diff(c)]
    up = rsum(np.where(d > 0, d, 0.0), n)
    dn = rsum(np.where(d < 0, -d, 0.0), n)
    with np.errstate(divide="ignore", invalid="ignore"):
        return 100 * (up - dn) / (up + dn)


def dmi(h, l, c, n=14, sm=14):
    up = np.r_[np.nan, np.diff(h)]
    dn = np.r_[np.nan, -np.diff(l)]
    pdm = np.where(np.isnan(up), np.nan, np.where((up > dn) & (up > 0), up, 0.0))
    mdm = np.where(np.isnan(dn), np.nan, np.where((dn > up) & (dn > 0), dn, 0.0))
    trr = rma(np.r_[np.nan, true_range(h, l, c)[1:]], n)
    with np.errstate(divide="ignore", invalid="ignore"):
        plus = 100 * rma(pdm, n) / trr
        minus = 100 * rma(mdm, n) / trr
        s = plus + minus
        adx = 100 * rma(np.abs(plus - minus) / np.where(s == 0, 1, s), sm)
    return plus, minus, adx


def shift(x, k=1):
    out = np.full(len(x), np.nan)
    if k < len(x):
        out[k:] = x[:len(x) - k]
    return out


def crossover(a, b):
    return (a > b) & (shift(a) <= shift(b))


def crossunder(a, b):
    return (a < b) & (shift(a) >= shift(b))


def chop(h, l, c, n=14):
    with np.errstate(divide="ignore", invalid="ignore"):
        return 100 * np.log10(rsum(true_range(h, l, c), n) / np.maximum(highest(h, n) - lowest(l, n), TICK)) / np.log10(n)


def eff_ratio(c, n=20):
    d = np.abs(np.r_[np.nan, np.diff(c)])
    return np.abs(c - shift(c, n)) / np.maximum(rsum(d, n), TICK)


def htf_prev(B, minutes, fn):
    """request.security(tf, fn(close)[1], lookahead_on) -> value of the last COMPLETED higher-tf bar."""
    key = B.t // (minutes * 60_000)
    idx = np.flatnonzero(np.r_[True, key[1:] != key[:-1]])
    end = np.r_[idx[1:] - 1, B.n - 1]
    hh = np.maximum.reduceat(B.h, idx); ll = np.minimum.reduceat(B.l, idx)
    v = fn(B.o[idx], hh, ll, B.c[end])
    grp = np.cumsum(np.r_[True, key[1:] != key[:-1]]) - 1
    return np.r_[np.nan, v][grp]


def supertrend(h, l, c, n, mult):
    a = rma(true_range(h, l, c), n)
    src = (h + l) / 2
    up = (src - mult * a).tolist(); dn = (src + mult * a).tolist(); cl = c.tolist(); al = a.tolist()
    out = [1] * len(c)
    upT = dnT = float("nan"); d = 1
    for i in range(len(cl)):
        if al[i] != al[i]:
            out[i] = d
            continue
        upPrev = up[i] if upT != upT else upT
        dnPrev = dn[i] if dnT != dnT else dnT
        upT = max(up[i], upPrev) if cl[i] > upPrev else up[i]
        dnT = min(dn[i], dnPrev) if cl[i] < dnPrev else dn[i]
        d = 1 if (d == -1 and cl[i] > dnPrev) else (-1 if (d == 1 and cl[i] < upPrev) else d)
        out[i] = d
    return np.array(out, np.int8), a


def squeeze(B, n=20, bbm=2.0, kcm=1.5):
    basis = sma(B.c, n); dev = bbm * stdev(B.c, n)
    ub, lb = basis + dev, basis - dev
    ma = ema(B.c, n); ak = sma(true_range(B.h, B.l, B.c), n)
    uk, lk = ma + kcm * ak, ma - kcm * ak
    sq = (lb > lk) & (ub < uk)
    rel = (lb < lk) | (ub > uk)
    return basis, ub, lb, sq, rel


# ── fills ────────────────────────────────────────────────────
def intrabar(d, o, h, l, stop, tgt):
    """TradingView broker emulator for one bar: returns (price, 'stop'/'target') or None.
    Gap through a level fills at the open; both inside the bar -> high first when the high is nearer the open."""
    if stop is not None and stop == stop:
        if (d == 1 and o <= stop) or (d == -1 and o >= stop):
            return o, "stop"
    if tgt is not None and tgt == tgt:
        if (d == 1 and o >= tgt) or (d == -1 and o <= tgt):
            return o, "target"
    hs = stop is not None and stop == stop
    ht = tgt is not None and tgt == tgt
    for up_leg in ((True, False) if (h - o) < (o - l) else (False, True)):
        if up_leg:
            if d == 1 and ht and h >= tgt:
                return tgt, "target"
            if d == -1 and hs and h >= stop:
                return stop, "stop"
        else:
            if d == 1 and hs and l <= stop:
                return stop, "stop"
            if d == -1 and ht and l <= tgt:
                return tgt, "target"
    return None


# ── results ──────────────────────────────────────────────────
def to_usd(trades, mkt):
    pv, cost = MKT[mkt]["pv"], COST_USD[mkt]
    return np.array([q * (s * (px1 - px0) * pv - cost) for (_, _, s, px0, px1, q) in trades])


def stats(trades, mkt, lo=None, hi=None):
    tr = [x for x in trades if (lo is None or x[0] >= lo) and (hi is None or x[0] < hi)]
    if not tr:
        return dict(n=0, pf=0.0, net=0.0, per_yr=0.0, dd=0.0, win=0.0, avg=0.0, yrs_pos="0/0", by_year={})
    u = to_usd(tr, mkt)
    span = max((tr[-1][0] - tr[0][0]) / (365.25 * DAY), 0.5) if lo is None else max(((hi or tr[-1][0]) - lo) / (365.25 * DAY), 0.25)
    eq = np.cumsum(u)
    yr = np.array([datetime.fromtimestamp(x[0] / 1000, tz=timezone.utc).year for x in tr])
    by = {int(y): round(float(u[yr == y].sum())) for y in np.unique(yr)}
    gl = -u[u <= 0].sum()
    return dict(n=len(u), pf=round(float(u[u > 0].sum() / gl), 3) if gl > 0 else 99.0, net=round(float(u.sum())),
                per_yr=round(float(u.sum() / span)), dd=round(float((np.maximum.accumulate(np.r_[0, eq]) - np.r_[0, eq]).max())),
                win=round(float((u > 0).mean()), 3), avg=round(float(u.mean()), 1),
                yrs_pos=f"{sum(v > 0 for v in by.values())}/{len(by)}", by_year=by)


def fmt(s):
    if not s["n"]:
        return "no trades"
    return (f"{s['n']:6d} tr  win {100 * s['win']:4.1f}%  PF {s['pf']:5.2f}  avg ${s['avg']:+7.1f}  ${s['per_yr']:+9,}/yr  "
            f"DD ${s['dd']:9,}  yrs+ {s['yrs_pos']}")
