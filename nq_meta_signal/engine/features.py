"""Causal feature matrix: every value at bar i uses only data up to and including bar i's close."""
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
COINS = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "DOGEUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT")
HOUR = 3_600_000


BAR_MS = {"1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": HOUR, "4h": 4 * HOUR}
SOURCE = {"1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "15m", "1h": "1h", "4h": "1h"}   # native file each timeframe is built from


def resample(k, bar_ms, n):
    """Merge n consecutive native candles into one, aligned to UTC multiples of bar_ms; drop incomplete blocks."""
    blk = (k[:, 0] // bar_ms).astype(np.int64)
    edges = np.flatnonzero(np.diff(blk)) + 1
    starts = np.r_[0, edges]; ends = np.r_[edges, len(k)]
    full = (ends - starts) == n
    starts, ends = starts[full], ends[full]
    return np.column_stack([k[starts, 0], k[starts, 1],
                            np.maximum.reduceat(k[:, 2], np.r_[0, edges])[full],
                            np.minimum.reduceat(k[:, 3], np.r_[0, edges])[full],
                            k[ends - 1, 4]] + [np.add.reduceat(k[:, j], np.r_[0, edges])[full] for j in (5, 6, 7, 8)])


def resample_loose(k, bar_ms, min_frac=0.8):
    """Like resample(), but keeps blocks with >= min_frac of their minutes (index CFD data has occasional gaps)."""
    blk = (k[:, 0] // bar_ms).astype(np.int64)
    edges = np.flatnonzero(np.diff(blk)) + 1
    starts = np.r_[0, edges]; ends = np.r_[edges, len(k)]
    n = bar_ms // 60_000
    keep = (ends - starts) >= max(1, int(min_frac * n))
    agg = lambda f, j: f.reduceat(k[:, j], starts)[keep]
    return np.column_stack([blk[starts][keep] * bar_ms, k[starts[keep], 1], agg(np.maximum, 2), agg(np.minimum, 3), k[ends[keep] - 1, 4]]
                           + [agg(np.add, j) for j in (5, 6, 7, 8)])


def _london_to_utc(t):
    from datetime import datetime, timezone
    from zoneinfo import ZoneInfo
    lon = ZoneInfo("Europe/London"); day = t // 86_400_000; out = np.empty_like(t)
    for d in np.unique(day):
        m = day == d
        out[m] = t[m] - int(datetime.fromtimestamp(int(d) * 86400 + 43200, tz=timezone.utc).astimezone(lon).utcoffset().total_seconds()) * 1000
    return out


def load(sym, tf):
    src = SOURCE[tf]
    if not os.path.exists(os.path.join(DATA, f"{sym}_{src}.npz")) and os.path.exists(os.path.join(DATA, f"{sym}_1m.npz")):
        k = np.load(os.path.join(DATA, f"{sym}_1m.npz"))["k"]            # index data: build every timeframe from 1m
        if os.environ.get("CLOCKFIX") == "1":                             # 2026-10-03: stored clock = London wall time
            k = k.copy(); k[:, 0] = _london_to_utc(k[:, 0].astype(np.int64))
        if tf != "1m":
            k = resample_loose(k, BAR_MS[tf])
        fp = os.path.join(DATA, f"{sym}_funding.npz")
        if not os.path.exists(fp):
            np.savez_compressed(fp, f=np.array([[0.0, 0.0]]))
        return k, np.load(fp)["f"]
    k = np.load(os.path.join(DATA, f"{sym}_{src}.npz"))["k"]
    if tf != src:
        k = resample(k, BAR_MS[tf], BAR_MS[tf] // BAR_MS[src])
    f = np.load(os.path.join(DATA, f"{sym}_funding.npz"))["f"]
    return k, f


# ── vectorised helpers ────────────────────────────────────────────────────────
def ema(x, n):
    a = 2 / (n + 1); out = np.empty_like(x); out[0] = x[0]
    for i in range(1, len(x)):
        out[i] = a * x[i] + (1 - a) * out[i - 1]
    out[:n] = np.nan
    return out


def rma(x, n):
    out = np.full_like(x, np.nan)
    if len(x) < n:
        return out
    out[n - 1] = np.nanmean(x[:n])
    for i in range(n, len(x)):
        out[i] = (x[i] + (n - 1) * out[i - 1]) / n
    return out


def roll(x, n, fn):
    from numpy.lib.stride_tricks import sliding_window_view
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = fn(sliding_window_view(x, n), axis=1)
    return out


def rank(x, n):
    from numpy.lib.stride_tricks import sliding_window_view
    out = np.full(len(x), np.nan)
    w = sliding_window_view(x, n + 1)
    out[n:] = (w[:, :-1] < w[:, -1:]).mean(axis=1)
    return out


def lag(x, k):
    out = np.full_like(x, np.nan); out[k:] = x[:-k]
    return out


def rsi(c, n):
    d = np.diff(c, prepend=c[0])
    up, dn = rma(np.maximum(d, 0), n), rma(np.maximum(-d, 0), n)
    return 100 - 100 / (1 + up / np.where(dn == 0, 1e-12, dn))


def build(sym, tf, btc=None):
    k, fund = load(sym, tf)
    t, o, h, l, c, v, qv, nt, tb = (k[:, j] for j in range(9))
    N = len(c)
    F = {}
    pc = lag(c, 1); pc[0] = c[0]
    tr = np.maximum(h - l, np.maximum(abs(h - pc), abs(l - pc)))
    atr = rma(tr, 14)
    A = np.where(atr > 0, atr, np.nan)
    rng = np.where(h > l, h - l, np.nan)

    # candles (last 5)
    for j in range(5):
        oo, hh, ll, cc = (lag(x, j) if j else x for x in (o, h, l, c))
        F[f"body{j}"] = (cc - oo) / A
        F[f"uwick{j}"] = (hh - np.maximum(oo, cc)) / A
        F[f"lwick{j}"] = (np.minimum(oo, cc) - ll) / A
        F[f"range{j}"] = (hh - ll) / A
        F[f"cloc{j}"] = (cc - ll) / np.where(hh > ll, hh - ll, np.nan)
    body = c - o; ab = abs(body)
    uw = h - np.maximum(o, c); lw = np.minimum(o, c) - l
    F["p_hammer"] = ((lw > 2 * ab) & (uw < ab) & (rng > 0.5 * A)).astype(float)
    F["p_star"] = ((uw > 2 * ab) & (lw < ab) & (rng > 0.5 * A)).astype(float)
    F["p_doji"] = (ab < 0.1 * rng).astype(float)
    F["p_bull_engulf"] = ((lag(c, 1) < lag(o, 1)) & (c > o) & (c >= lag(o, 1)) & (o <= lag(c, 1))).astype(float)
    F["p_bear_engulf"] = ((lag(c, 1) > lag(o, 1)) & (c < o) & (c <= lag(o, 1)) & (o >= lag(c, 1))).astype(float)
    F["p_inside"] = ((h < lag(h, 1)) & (l > lag(l, 1))).astype(float)
    F["p_outside"] = ((h > lag(h, 1)) & (l < lag(l, 1))).astype(float)
    up = (c > o).astype(float)
    F["p_3up"] = up * lag(up, 1) * lag(up, 2)
    F["p_3down"] = (1 - up) * (1 - lag(up, 1)) * (1 - lag(up, 2))
    F["p_morning_star"] = ((lag(c, 2) < lag(o, 2)) & (abs(lag(c, 1) - lag(o, 1)) < 0.3 * lag(A, 1)) & (c > o) & (c > (lag(o, 2) + lag(c, 2)) / 2)).astype(float)
    F["p_evening_star"] = ((lag(c, 2) > lag(o, 2)) & (abs(lag(c, 1) - lag(o, 1)) < 0.3 * lag(A, 1)) & (c < o) & (c < (lag(o, 2) + lag(c, 2)) / 2)).astype(float)
    F["streak"] = np.zeros(N)
    s = 0
    for i in range(N):
        s = (s + 1 if s >= 0 else 1) if c[i] > o[i] else (s - 1 if s <= 0 else -1) if c[i] < o[i] else 0
        F["streak"][i] = s

    # chart position / trend
    lc = np.log(c)
    vol = A / c
    for n in (1, 3, 6, 12, 24, 48, 96, 200):
        F[f"ret{n}"] = (lc - lag(lc, n)) / (vol * np.sqrt(n))
    e20, e50, e200 = ema(c, 20), ema(c, 50), ema(c, 200)
    F["d_ema20"], F["d_ema50"], F["d_ema200"] = (c - e20) / A, (c - e50) / A, (c - e200) / A
    F["ema50_200"] = (e50 - e200) / A
    F["ema50_slope"] = (e50 - lag(e50, 5)) / A
    for n in (20, 100):
        hi, lo = roll(h, n, np.max), roll(l, n, np.min)
        F[f"pos{n}"] = (c - lo) / np.where(hi > lo, hi - lo, np.nan)
        F[f"to_hi{n}"] = (hi - c) / A
        F[f"to_lo{n}"] = (c - lo) / A

    # overbought / oversold
    F["rsi2"], F["rsi7"], F["rsi14"] = rsi(c, 2), rsi(c, 7), rsi(c, 14)
    hh14, ll14 = roll(h, 14, np.max), roll(l, 14, np.min)
    F["stoch"] = 100 * (c - ll14) / np.where(hh14 > ll14, hh14 - ll14, np.nan)
    tp = (h + l + c) / 3
    m20 = roll(tp, 20, np.mean)
    md = roll(tp, 20, lambda w, axis: np.mean(abs(w - w.mean(axis=axis, keepdims=True)), axis=axis))
    F["cci"] = (tp - m20) / (0.015 * np.where(md > 0, md, np.nan))
    mid, sd = roll(c, 20, np.mean), roll(c, 20, np.std)
    F["bb_pctb"] = (c - (mid - 2 * sd)) / np.where(sd > 0, 4 * sd, np.nan)
    F["z20"] = (c - mid) / np.where(sd > 0, sd, np.nan)
    macd = ema(c, 12) - ema(c, 26)
    F["macd_hist"] = (macd - ema(np.nan_to_num(macd), 9)) / A
    upm, dnm = h - lag(h, 1), lag(l, 1) - l
    pdm = np.where((upm > dnm) & (upm > 0), upm, 0.0); mdm = np.where((dnm > upm) & (dnm > 0), dnm, 0.0)
    trs = rma(tr, 14); pdi, mdi = 100 * rma(pdm, 14) / trs, 100 * rma(mdm, 14) / trs
    F["di_diff"] = pdi - mdi
    F["adx"] = rma(np.nan_to_num(100 * abs(pdi - mdi) / np.where(pdi + mdi > 0, pdi + mdi, np.nan)), 14)

    # volatility
    F["atr_pct"] = vol
    F["atr_rank"] = rank(vol, 100)
    F["bbw_rank"] = rank(sd / mid, 100)
    r1 = np.diff(lc, prepend=lc[0])
    F["rv_ratio"] = roll(r1, 24, np.std) / roll(r1, 168, np.std)

    # volume & order flow
    vma = roll(v, 20, np.mean)
    F["rvol"] = v / vma
    F["vol_rank"] = rank(v, 100)
    tbr = tb / np.where(v > 0, v, np.nan)
    F["taker_buy"] = tbr
    F["taker_buy6"] = roll(tb, 6, np.sum) / roll(v, 6, np.sum)
    F["taker_buy24"] = roll(tb, 24, np.sum) / roll(v, 24, np.sum)
    F["taker_dev"] = F["taker_buy24"] - roll(tbr, 200, np.nanmean)
    F["cvd24"] = roll(2 * tb - v, 24, np.sum) / roll(v, 24, np.sum)
    F["trades_rel"] = nt / roll(nt, 20, np.mean)
    ts = qv / np.where(nt > 0, nt, np.nan)
    F["tradesize_rel"] = ts / roll(ts, 100, np.nanmean)
    obv = np.cumsum(np.sign(np.diff(c, prepend=c[0])) * v)
    F["obv_slope"] = (obv - lag(obv, 20)) / roll(v, 20, np.sum)
    F["vol_price_corr"] = roll(np.sign(r1) * (v / np.where(vma > 0, vma, np.nan)), 12, np.mean)

    # funding (last value published at or before the bar close)
    close_t = t + BAR_MS[tf] - 1
    idx = np.searchsorted(fund[:, 0], close_t, side="right") - 1
    fr = np.where(idx >= 0, fund[np.clip(idx, 0, None), 1], np.nan)
    F["funding"] = fr * 1e4
    fser = fund[:, 1]
    fmean3 = np.convolve(fser, np.ones(3) / 3, "full")[:len(fser)]
    F["funding3"] = np.where(idx >= 0, fmean3[np.clip(idx, 0, None)], np.nan) * 1e4
    fz_mu = np.array([fser[max(0, j - 90):j + 1].mean() for j in range(len(fser))])
    fz_sd = np.array([fser[max(0, j - 90):j + 1].std() + 1e-9 for j in range(len(fser))])
    F["funding_z"] = np.where(idx >= 0, ((fser - fz_mu) / fz_sd)[np.clip(idx, 0, None)], np.nan)

    # calendar
    hr = (t // HOUR) % 24; dow = (t // (24 * HOUR) + 3) % 7
    F["hour_sin"], F["hour_cos"] = np.sin(2 * np.pi * hr / 24), np.cos(2 * np.pi * hr / 24)
    F["dow"] = dow
    if BAR_MS[tf] < HOUR:
        F["minute"] = (t // 60_000) % 60

    # market context (BTC)
    if btc is not None:
        bt = dict(zip(btc["t"], range(len(btc["t"]))))
        bi = np.array([bt.get(x, -1) for x in t])
        ok = bi >= 0
        for name in ("ret1", "ret6", "ret24", "d_ema200", "taker_buy6", "funding"):
            col = np.full(N, np.nan); col[ok] = btc[name][bi[ok]]
            F[f"btc_{name}"] = col
        F["rel_btc24"] = F["ret24"] - F["btc_ret24"]

    return t, o, c, A, F
