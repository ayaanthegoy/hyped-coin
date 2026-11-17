"""Bar-by-bar ports of every strategy in pine/ (1 contract of exposure each; legs that scale out are fractions of it).

Common Pine semantics: signals on the bar close, market orders fill at the NEXT bar's open, strategy.exit levels
sent together with the entry are live from the fill bar; levels sent only "while in a position" are live from the bar
after the fill bar; close-based exits fill at the next open; intrabar stop/target by the TradingView rule (common.intrabar).
Indicator-only scripts (ST Ribbon V3.3 / STRICT, NQ Trend-Day Pyramid) are traded exactly as their labels say.
"""
import numpy as np

import common as C


OPEN = 2**62          # exit time of a trade that is still open at the end of the data (live use)


def _rec(out, B, f, j, d, pin, pout, q, intrabar):
    out.append((int(B.t[f]), int(B.close_t[j] if intrabar else B.t[j]), int(d), float(pin), float(pout), float(q)))


def _rec_open(out, B, f, d, pin, q):
    out.append((int(B.t[f]), OPEN, int(d), float(pin), float(B.c[-1]), float(q)))


def bracket_runner(B, L, S, levels, live_from_fill=True):
    """one position at a time; levels(i, d) -> (stop, target) fixed at the signal bar."""
    o, h, l, c, n = B.o, B.h, B.l, B.c, B.n
    sig = np.flatnonzero(L | S)
    out, k, free = [], 0, 0
    while k < len(sig):
        s = int(sig[k])
        if s < free:
            k = int(np.searchsorted(sig, free)); continue
        if s + 1 >= n:
            break
        d = 1 if L[s] else -1
        stop, tgt = levels(s, d)
        f = s + 1
        j, ex = f, None
        while j < n:
            if j > f or live_from_fill:
                r = C.intrabar(d, o[j], h[j], l[j], stop, tgt)
                if r:
                    ex = (j, r[0], True); break
            j += 1
        if ex is None:
            _rec_open(out, B, f, d, o[f], 1.0)
            break
        _rec(out, B, f, ex[0], d, o[f], ex[1], 1.0, ex[2])
        free = ex[0]
        k = int(np.searchsorted(sig, free))
    return out


# ── squeeze family (NQ Scaling Engine and its descendants) ───────────────────
def _sq_core(B):
    if not hasattr(B, "_sq"):
        basis, ub, lb, sq, rel = C.squeeze(B)
        B._sq = dict(basis=basis, ub=ub, lb=lb, sq=sq, rel=rel, ema200=C.ema(B.c, 200), atr=C.atr(B.h, B.l, B.c, 14),
                     xup=C.crossover(B.c, ub), xdn=C.crossunder(B.c, lb), ema9=C.ema(B.c, 9))
        B._sq["sq6"] = C.shift(C.rsum(sq.astype(float), 6)) > 0
        B._sq["h1e50"] = C.htf_prev(B, 60, lambda o, h, l, c: C.ema(c, 50))
        p, m, a = C.dmi(B.h, B.l, B.c, 14, 14)
        B._sq.update(dip=p, dim=m, adx=a)
    return B._sq


def squeeze_trend(B):
    """pine/nq_squeeze_trend_5m: squeeze ON within 6 bars + BB break + EMA200 + 1h EMA50, 09:35-15:30 NY, 1.5 ATR stop, 3R."""
    Q = _sq_core(B)
    sess = B.in_sess(575, 931)
    fired = Q["rel"] & Q["sq6"]
    L = np.nan_to_num(fired & Q["xup"] & (B.c > Q["ema200"]) & (B.c > Q["h1e50"]) & sess).astype(bool)
    S = np.nan_to_num(fired & Q["xdn"] & (B.c < Q["ema200"]) & (B.c < Q["h1e50"]) & sess).astype(bool) & ~L
    a = Q["atr"]
    return bracket_runner(B, L, S, lambda i, d: (B.c[i] - d * 1.5 * a[i], B.c[i] + d * 4.5 * a[i]), True)


def scaling_engine(B):
    """pine/nq_scaling_5m (original): released + BB cross + EMA200, stop 1.5 ATR / 3R, bracket from the bar after the fill,
    adds (2 per 6 base -> 1/3 unit) after 12 bars on an EMA9 cross-up (longs only, as written), pyramiding 5."""
    Q = _sq_core(B)
    o, h, l, c, n, a = B.o, B.h, B.l, B.c, B.n, Q["atr"]
    L = np.nan_to_num(Q["rel"] & Q["xup"] & (c > Q["ema200"])).astype(bool)
    S = np.nan_to_num(Q["rel"] & Q["xdn"] & (c < Q["ema200"])).astype(bool) & ~L
    x9 = np.nan_to_num(C.crossover(c, Q["ema9"])).astype(bool)
    out, i = [], 0
    sig = np.flatnonzero(L | S)
    k = 0
    while k < len(sig):
        s = int(sig[k])
        if s + 1 >= n:
            break
        d = 1 if L[s] else -1
        stop, tgt = c[s] - d * 1.5 * a[s], c[s] + d * 4.5 * a[s]
        f = s + 1
        legs = [(f, 1.0)]                 # (fill bar, qty)
        bars_in, pend_add = 0, False
        j, ex = f, None
        while j < n:
            if pend_add:
                legs.append((j, 1 / 3)); pend_add = False
            if j > f:
                r = C.intrabar(d, o[j], h[j], l[j], stop, tgt)
                if r:
                    ex = (j, r[0], True); break
            bars_in += 1
            if d == 1 and bars_in > 12 and x9[j] and c[j] > Q["ema200"][j] and len(legs) < 5 and j + 1 < n:
                pend_add = True; bars_in = 0
            j += 1
        if ex is None:
            ex = (n - 1, c[-1], False)
        for fb, q in legs:
            _rec(out, B, fb, ex[0], d, o[fb], ex[1], q, ex[2])
        k = int(np.searchsorted(sig, ex[0]))
    return out


def scaling_v34(B):
    """pine/nq_scaling_v34_2contracts: same entries, 2 legs from the bar after the fill: leg 1 at 1R, leg 2 at 3R with the
    stop at entry while the last bar's high reached 1R (not sticky, as written)."""
    Q = _sq_core(B)
    o, h, l, c, n, a = B.o, B.h, B.l, B.c, B.n, Q["atr"]
    L = np.nan_to_num(Q["rel"] & Q["xup"] & (c > Q["ema200"])).astype(bool)
    S = np.nan_to_num(Q["rel"] & Q["xdn"] & (c < Q["ema200"])).astype(bool) & ~L
    sig = np.flatnonzero(L | S)
    out, k = [], 0
    while k < len(sig):
        s = int(sig[k])
        if s + 1 >= n:
            break
        d = 1 if L[s] else -1
        R = 1.5 * a[s]; ep = c[s]
        sl, t1, t2 = ep - d * R, ep + d * R, ep + d * 3 * R
        f = s + 1
        open1 = open2 = True
        st2 = sl
        j = f + 1
        # stop for leg 2 on bar f+1 comes from the fill bar's close
        st2 = ep if (h[f] >= t1 if d == 1 else l[f] <= t1) else sl
        last = f
        while j < n and (open1 or open2):
            if open1:
                r = C.intrabar(d, o[j], h[j], l[j], sl, t1)
                if r:
                    _rec(out, B, f, j, d, o[f], r[0], 0.5, True); open1 = False
            if open2:
                r = C.intrabar(d, o[j], h[j], l[j], st2, t2)
                if r:
                    _rec(out, B, f, j, d, o[f], r[0], 0.5, True); open2 = False
            st2 = ep if (h[j] >= t1 if d == 1 else l[j] <= t1) else sl
            last = j
            j += 1
        if open1:
            _rec(out, B, f, n - 1, d, o[f], c[-1], 0.5, False)
        if open2:
            _rec(out, B, f, n - 1, d, o[f], c[-1], 0.5, False)
        k = int(np.searchsorted(sig, last))
    return out


def scaling_v39_v40(B, mkt, v40):
    """pine/nq_scaling_v39_loss_shield (v40=False) / v40_trend_only (v40=True).
    Legs sent WITH the entry: 75% at 1R, 25% at 3R; breakeven + 4 ticks once the peak reaches +0.5R; after +1R the
    25% leg trails 1 ATR from the peak; daily shield: 2 losing trades or -$1,500 (per contract) -> no new trades that CME day."""
    Q = _sq_core(B)
    o, h, l, c, n, a = B.o, B.h, B.l, B.c, B.n, Q["atr"]
    adx_min = 20 if v40 else 25
    trend = Q["adx"] >= adx_min
    L = Q["rel"] & Q["xup"] & (c > Q["ema200"]) & (Q["dip"] > Q["dim"]) & trend
    S = Q["rel"] & Q["xdn"] & (c < Q["ema200"]) & (Q["dim"] > Q["dip"]) & trend
    if v40:
        L &= Q["sq6"] & (c > Q["h1e50"]); S &= Q["sq6"] & (c < Q["h1e50"])
    L = np.nan_to_num(L).astype(bool); S = np.nan_to_num(S).astype(bool) & ~L
    pv = C.MKT[mkt]["pv"]; cost = C.COST_USD[mkt]
    buf = 4 * C.TICK
    out = []
    day, d_loss, d_pnl = None, 0, 0.0
    i = 0
    while i < n - 1:
        if B.fut_day[i] != day:
            day, d_loss, d_pnl = B.fut_day[i], 0, 0.0
        if not (L[i] or S[i]) or d_loss >= 2 or d_pnl <= -1500:
            i += 1; continue
        d = 1 if L[i] else -1
        R = 1.5 * a[i]; ep = c[i]
        sl, t1, t2 = ep - d * R, ep + d * R, ep + d * 3 * R
        f = i + 1; fill = o[f]
        st1 = st2 = sl
        peak = ep
        open1 = open2 = True
        pnl = 0.0
        j = f
        while j < n and (open1 or open2):
            if open1:
                r = C.intrabar(d, o[j], h[j], l[j], st1, t1)
                if r:
                    _rec(out, B, f, j, d, fill, r[0], 0.75, True); open1 = False; pnl += 0.75 * (d * (r[0] - fill) * pv - cost)
            if open2:
                r = C.intrabar(d, o[j], h[j], l[j], st2, t2)
                if r:
                    _rec(out, B, f, j, d, fill, r[0], 0.25, True); open2 = False; pnl += 0.25 * (d * (r[0] - fill) * pv - cost)
            if not (open1 or open2):
                break
            peak = max(peak, h[j]) if d == 1 else min(peak, l[j])
            be = fill + d * buf
            be_on = (peak >= ep + 0.5 * R) if d == 1 else (peak <= ep - 0.5 * R)
            base = (max(sl, be) if d == 1 else min(sl, be)) if be_on else sl
            st1 = base
            st2 = base
            if (peak >= t1) if d == 1 else (peak <= t1):
                tr = peak - d * a[j]
                st2 = max(base, be, tr) if d == 1 else min(base, be, tr)
            j += 1
        if open1 or open2:
            q = (0.75 if open1 else 0) + (0.25 if open2 else 0)
            _rec(out, B, f, n - 1, d, fill, c[-1], q, False)
            break
        # the shield counts the whole trade on the CME day it closed
        if B.fut_day[j] != day:
            day, d_loss, d_pnl = B.fut_day[j], 0, 0.0
        d_pnl += pnl
        if pnl < 0:
            d_loss += 1
        i = j            # flat at the close of the exit bar -> a signal on this bar is allowed
    return out


def trend_rider(B):
    """pine/nq_trend_rider_5m_strategy (defaults)."""
    o, h, l, c, n = B.o, B.h, B.l, B.c, B.n
    eF, eM, eS = C.ema(c, 9), C.ema(c, 21), C.ema(c, 50)
    a = C.atr(h, l, c, 14)
    dp, dm, adx = C.dmi(h, l, c, 14, 14)
    adxUp = adx > C.shift(adx, 3)
    er = C.eff_ratio(c, 20)
    ch = C.chop(h, l, c, 14)
    r7 = C.rsi(c, 7)
    _, ub, lb, sq, _ = C.squeeze(B)
    htf = C.htf_prev(B, 60, lambda o_, h_, l_, c_: C.ema(c_, 50))
    htfUp, htfDn = c > htf, c < htf
    stUp = (eF > eM) & (eM > eS); stDn = (eF < eM) & (eM < eS)
    side = (np.nan_to_num(ch > 55).astype(int) + np.nan_to_num((adx < 18) & ~adxUp).astype(int) + np.nan_to_num(er < 0.20).astype(int)
            + np.nan_to_num(~stUp & ~stDn & (np.abs(eM - eS) < 0.5 * a)).astype(int) + np.nan_to_num(sq).astype(int)) >= 2
    bull = 25 * stUp + 20 * htfUp + 15 * (dp > dm) + 15 * (adx >= 20) + 10 * adxUp + 15 * (er >= 0.30)
    bear = 25 * stDn + 20 * htfDn + 15 * (dm > dp) + 15 * (adx >= 20) + 10 * adxUp + 15 * (er >= 0.30)
    strongUp = ~side & (bull >= 70) & (bull > bear)
    strongDn = ~side & (bear >= 70) & (bear > bull)
    inS = B.in_sess(575, 931)
    eod = (B.ny_mod >= 15 * 60 + 50) & (B.ny_mod < 17 * 60)
    bbUp, bbDn = C.crossover(c, ub), C.crossunder(c, lb)
    donUp = c > C.shift(C.highest(h, 20)); donDn = c < C.shift(C.lowest(l, 20))
    cFU, cFD = C.crossover(c, eF), C.crossunder(c, eF)
    xU, xD = C.crossover(eF, eM), C.crossunder(eF, eM)
    breakL, breakS = bbUp | donUp, bbDn | donDn
    pullL = (C.lowest(l, 3) <= eM + 0.2 * a) & cFU & (c > eM)
    pullS = (C.highest(h, 3) >= eM - 0.2 * a) & cFD & (c < eM)
    earlyL = xU & adxUp & (dp > dm) & htfUp & (er >= 0.30) & ~side
    earlyS = xD & adxUp & (dm > dp) & htfDn & (er >= 0.30) & ~side
    nlL, nlS = c - eM <= 2.5 * a, eM - c <= 2.5 * a
    baseL = np.nan_to_num(inS & ~eod & nlL & ((strongUp & (breakL | pullL)) | earlyL)).astype(bool)
    baseS = np.nan_to_num(inS & ~eod & nlS & ((strongDn & (breakS | pullS)) | earlyS)).astype(bool)
    both = baseL & baseS
    baseL = np.where(both, bull >= bear, baseL); baseS = np.where(both, ~(bull >= bear), baseS)
    rng = h - l; upW = h - np.maximum(o, c); dnW = np.minimum(o, c) - l
    exhL = np.nan_to_num((r7 >= 82) & (upW >= 0.5 * rng) & (rng >= a)).astype(bool)
    exhS = np.nan_to_num((r7 <= 18) & (dnW >= 0.5 * rng) & (rng >= a)).astype(bool)
    out = []
    pos, fill_bar, fill_px, entry_px, risk, init_stop, hs, ls, ebar = 0, -1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1
    stop = None
    pend = 0           # order for the next open: +1/-1 entry (reverse allowed), 2 = close only
    pend_new = None
    trades_today, cur_day, side_run = 0, None, 0
    for j in range(n):
        # 1) fills at the open
        if pend != 0:
            if pos != 0:
                _rec(out, B, fill_bar, j, pos, fill_px, o[j], 1.0, False); pos = 0
            if pend in (1, -1):
                pos, fill_bar, fill_px = pend, j, o[j]
                entry_px, risk, init_stop, hs, ls, ebar, stop = pend_new
            pend, pend_new = 0, None
        # 2) intrabar stop
        if pos != 0 and stop is not None:
            r = C.intrabar(pos, o[j], h[j], l[j], stop, None)
            if r:
                _rec(out, B, fill_bar, j, pos, fill_px, r[0], 1.0, True); pos = 0; stop = None
        # 3) script on the close
        if B.ny_day[j] != cur_day:
            cur_day, trades_today = B.ny_day[j], 0
        side_run = side_run + 1 if side[j] else 0
        lS = baseL[j] and trades_today < 4
        sS = baseS[j] and trades_today < 4
        close_now = False
        if pos == 1:
            close_now = eod[j] or side_run >= 3 or (j - ebar >= 2 and c[j] < eM[j] and eF[j] < eM[j]) or exhL[j] or sS
        elif pos == -1:
            close_now = eod[j] or side_run >= 3 or (j - ebar >= 2 and c[j] > eM[j] and eF[j] > eM[j]) or exhS[j] or lS
        goL = lS and pos <= 0
        goS = sS and pos >= 0
        if j + 1 >= n:
            break
        if goL or goS:
            d = 1 if goL else -1
            R = 1.5 * a[j]
            pend = d
            pend_new = (c[j], R, c[j] - d * R, h[j], l[j], j, c[j] - d * R)
            trades_today += 1
        elif close_now:
            pend = 2
        # 4) stop for the next bar (re-sent every bar while the position stays open)
        if pos != 0 and not close_now and not (goL or goS):
            if pos == 1:
                hs = max(hs, h[j]); g = (hs - entry_px) / risk
                sl = init_stop
                if g >= 1.0:
                    sl = max(sl, entry_px + 0.1 * risk)
                if g >= 1.5:
                    sl = max(sl, hs - 2.5 * a[j])
            else:
                ls = min(ls, l[j]); g = (entry_px - ls) / risk
                sl = init_stop
                if g >= 1.0:
                    sl = min(sl, entry_px - 0.1 * risk)
                if g >= 1.5:
                    sl = min(sl, ls + 2.5 * a[j])
            stop = sl
    if pos != 0:
        _rec(out, B, fill_bar, n - 1, pos, fill_px, c[-1], 1.0, False)
    return out


# ── Math Matrix family + Mean Reversion (S&P scripts) ───────────────────────
def math_matrix_es(B):
    """pine/es_math_matrix_strategy: HMA55 + CMO14 ±30 cross, 0930-1600 exchange time (Chicago), SL 2.2 / TP 3.5 ATR,
    bracket from the bar after the fill, no session exit."""
    c = B.c
    hm = C.hma(c, 55); cm = C.cmo(c, 14); a = C.atr(B.h, B.l, c, 14)
    sess = B.in_sess(570, 960, tz_shift=-60)
    L = np.nan_to_num((c > hm) & C.crossover(cm, np.full(B.n, -30.0)) & sess).astype(bool)
    S = np.nan_to_num((c < hm) & C.crossunder(cm, np.full(B.n, 30.0)) & sess).astype(bool) & ~L
    return bracket_runner(B, L, S, lambda i, d: (c[i] - d * 2.2 * a[i], c[i] + d * 3.5 * a[i]), live_from_fill=False)


def math_matrix_auto(B):
    """pine/math_matrix_auto: HMA21 + ta.cmo14 ±20, NY 0930-1600, SL 1.5 / TP 3.0 ATR sent with the entry."""
    c = B.c
    hm = C.hma(c, 21); cm = C.cmo(c, 14); a = C.atr(B.h, B.l, c, 14)
    sess = B.in_sess(570, 960)
    L = np.nan_to_num((c > hm) & C.crossover(cm, np.full(B.n, -20.0)) & sess & ~np.isnan(a)).astype(bool)
    S = np.nan_to_num((c < hm) & C.crossunder(cm, np.full(B.n, 20.0)) & sess & ~np.isnan(a)).astype(bool) & ~L
    return bracket_runner(B, L, S, lambda i, d: (c[i] - d * 1.5 * a[i], c[i] + d * 3.0 * a[i]), True)


def mean_reversion(B):
    """pine/mean_reversion: BB20 2.65σ + RSI8 20/70, 0945-1545 exchange time (Chicago), target = middle band at the signal,
    stop 1.5 ATR(14). (The script calls ta.atr inside the if-block, which leaves its first 13 trades per side with NO stop;
    here ATR is computed on every bar so every trade has its stop.)"""
    c = B.c
    basis = C.sma(c, 20); dev = 2.65 * C.stdev(c, 20)
    r8 = C.rsi(c, 8); a = C.atr(B.h, B.l, c, 14)
    sess = B.in_sess(585, 945, tz_shift=-60)
    L = np.nan_to_num((c < basis - dev) & (r8 < 20) & sess).astype(bool)
    S = np.nan_to_num((c > basis + dev) & (r8 > 70) & sess).astype(bool) & ~L
    return bracket_runner(B, L, S, lambda i, d: (c[i] - d * 1.5 * a[i], basis[i]), True)


# ── SuperTrend ribbon family (1-minute) ─────────────────────────────────────
def _events_to_trades(B, ev):
    """ev: list of (bar, target position) decided on the bar close -> fills at the next open; stops already in ev as
    ('stop', bar, price)."""
    out, pos, fb, fp = [], 0, -1, 0.0
    o, n = B.o, B.n
    for e in ev:
        if e[0] == "stop":
            _, j, px = e
            if pos != 0:
                _rec(out, B, fb, j, pos, fp, px, 1.0, True); pos = 0
            continue
        i, tgt = e
        if i + 1 >= n:
            break
        if pos != 0 and tgt != pos:
            _rec(out, B, fb, i + 1, pos, fp, o[i + 1], 1.0, False); pos = 0
        if tgt != 0 and pos == 0:
            pos, fb, fp = tgt, i + 1, o[i + 1]
    if pos != 0:
        _rec_open(out, B, fb, pos, fp, 1.0)
    return out


def st_ribbon(B, strict):
    """strict=False: pine/st_ribbon_v33_pct (SuperTrend 10x3, RSI7 81/19 exhaustion CLOSE, RE-BUY/RE-SELL, flips reverse).
    strict=True:  pine/st_ribbon_strict (SuperTrend 30x6, entries only with the 15-min SuperTrend(10,3), 0.25% stop)."""
    h, l, c, o, n = B.h, B.l, B.c, B.o, B.n
    if strict:
        dirn, _ = C.supertrend(h, l, c, 30, 6.0)
        d15 = C.htf_prev(B, 15, lambda o_, h_, l_, c_: C.supertrend(h_, l_, c_, 10, 3.0)[0].astype(float))
        okL, okS = d15 == 1, d15 == -1
    else:
        dirn, _ = C.supertrend(h, l, c, 10, 3.0)
        okL = okS = np.ones(n, bool)
    r7 = C.rsi(c, 7)
    peakEx = np.nan_to_num((r7 >= 81) & (c < h)).astype(bool)
    botEx = np.nan_to_num((r7 <= 19) & (c > l)).astype(bool)
    stp = 0.25 if strict else 0.0
    ev = []
    pos, peakHigh, troughLow, bsc = 0, np.nan, np.nan, 0
    lastEntry, entryBar, stopped = 0.0, -1, False
    dl = dirn.tolist()
    for i in range(1, n):
        if pos in (2, -2):
            bsc += 1
        if stp > 0 and not stopped and entryBar >= 0 and i > entryBar and lastEntry:
            if pos == 1 and l[i] <= lastEntry * (1 - stp / 100):
                stopped = True; ev.append(("stop", i, min(o[i], lastEntry * (1 - stp / 100))))
            elif pos == -1 and h[i] >= lastEntry * (1 + stp / 100):
                stopped = True; ev.append(("stop", i, max(o[i], lastEntry * (1 + stp / 100))))
        buy = dl[i] == 1 and dl[i - 1] == -1
        sell = dl[i] == -1 and dl[i - 1] == 1
        bull = dl[i] == 1
        if buy:
            if okL[i]:
                ev.append((i, 1)); pos = 1; peakHigh = np.nan; lastEntry = c[i]; stopped = False; entryBar = i
            else:
                if pos == -1:
                    ev.append((i, 0))
                pos = 0
            bsc = 0
        elif sell:
            if okS[i]:
                ev.append((i, -1)); pos = -1; troughLow = np.nan; lastEntry = c[i]; stopped = False; entryBar = i
            else:
                if pos == 1:
                    ev.append((i, 0))
                pos = 0
            bsc = 0
        elif pos == 1 and peakEx[i]:
            ev.append((i, 0)); pos = 2; bsc = 0; peakHigh = h[i]
        elif pos == -1 and botEx[i]:
            ev.append((i, 0)); pos = -2; bsc = 0; troughLow = l[i]
        elif pos == 2 and bull and c[i] > peakHigh and bsc > 1 and okL[i]:
            ev.append((i, 1)); pos = 1; bsc = 0; lastEntry = c[i]; stopped = False; entryBar = i
        elif pos == -2 and (not bull) and c[i] < troughLow and bsc > 1 and okS[i]:
            ev.append((i, -1)); pos = -1; bsc = 0; lastEntry = c[i]; stopped = False; entryBar = i
    return _events_to_trades(B, ev)


def v1_ribbon(B, B1, tuned_5m):
    """pine/v1_strategy (1-min) and v1_strategy_5m: the full V3.4 Peak + Patterns port (ml/st5m_backtest.py)."""
    import sys
    sys.path.insert(0, C.ML)
    import st5m_backtest as V
    P = dict(V.BASE, **(V.TUNED_5M if tuned_5m else {}))
    raw = (B1.t, B1.o, B1.h, B1.l, B1.c)
    F = V.features(B.t, B.o, B.h, B.l, B.c, P, raw, B.mins)
    tr = V.run(B.t, B.o, B.h, B.l, B.c, F, P)
    return [(int(B.t[a]), OPEN if how == "open" else int(B.t[b]), int(s), float(e), float(x), 1.0) for a, b, s, e, x, how in tr]


# ── NQ Trend-Day Pyramid (1-minute) ─────────────────────────────────────────
def trend_pyramid(B, mkt):
    """pine/nq_trend_pyramid_indicator: noise-area breakout at half-hour closes 10:00-15:00 NY with the session average and
    EMA200, 1 unit + 1 unit every +0.05% (max 9), stop = last add - 0.05%, flat 15:55, 3 attempts, day limit 15 pts/unit."""
    o, h, l, c, n = B.o, B.h, B.l, B.c, B.n
    mod, day = B.ny_mod, B.ny_day
    e200 = C.ema(c, 200)
    # noise: |close / 9:30 open - 1| at each half-hour close 10:00..16:00, averaged over the previous 14 sessions
    slot_val = {}                       # day -> 13 values
    ropen = {}
    for i in np.flatnonzero(mod == 570):
        ropen[int(day[i])] = o[i]
    endm = (mod + 1) % 1440            # minute at the bar's close
    sel = np.flatnonzero((endm >= 600) & (endm <= 960) & ((endm - 600) % 30 == 0))
    for i in sel:
        dd = int(day[i])
        if dd in ropen:
            slot_val.setdefault(dd, [np.nan] * 13)[(endm[i] - 600) // 30] = abs(c[i] / ropen[dd] - 1)
    days = sorted(slot_val)
    sig = {}
    for k, dd in enumerate(days):
        if k >= 14:
            prev = np.array([slot_val[x] for x in days[k - 14:k]])
            with np.errstate(all="ignore"):
                sig[dd] = np.nanmean(prev, axis=0)
    out = []
    pos = nF = 0
    fills = []
    stopPx = nxt = step = None
    pend = 0
    curDay = None; rthC = pdC = dOpen = np.nan; twS = 0.0; twN = 0
    dayPts = 0.0; att = 0; lastExit = -1
    costPts = C.COST_USD[mkt] / C.MKT[mkt]["pv"]   # cost in points per contract (for the day limit; $ costs are applied in stats)
    for i in range(n):
        dd = int(day[i]); m = mod[i]
        if dd != curDay:
            if curDay is not None and rthC == rthC:
                pdC = rthC
            curDay = dd; rthC = np.nan; dOpen = np.nan; twS = 0.0; twN = 0
            dayPts = 0.0; att = 0
        inR = 570 <= m < 960
        if inR:
            if dOpen != dOpen:
                dOpen = o[i]
            rthC = c[i]; twS += (h[i] + l[i] + c[i]) / 3; twN += 1
        if pend != 0 and pos == 0:
            pos = pend; e = o[i]; fills = [(i, e)]; step = 0.0005 * e
            stopPx = e - pos * step; nxt = e + pos * step; pend = 0
        if pos != 0:
            ex = None
            if m >= 955:
                ex = (c[i], True)
            elif (l[i] <= stopPx) if pos == 1 else (h[i] >= stopPx):
                ex = ((min(o[i], stopPx) if pos == 1 else max(o[i], stopPx)), True)
            else:
                while len(fills) < 9 and ((h[i] >= nxt) if pos == 1 else (l[i] <= nxt)):
                    fills.append((i, nxt)); stopPx = nxt - pos * step; nxt += pos * step
                    if (c[i] <= stopPx) if pos == 1 else (c[i] >= stopPx):
                        break
            if ex is not None:
                pts = sum(pos * (ex[0] - fp) - costPts for _, fp in fills)
                dayPts += pts
                for fb, fp in fills:
                    _rec(out, B, fb, i, pos, fp, ex[0], 1.0, True)
                pos = 0; fills = []; lastExit = i
        endm_i = (m + 1) % 1440
        half = (m + 1) % 30 == 0 and 599 <= m < 900
        if half and pos == 0 and pend == 0 and i != lastExit and dd in sig and dOpen == dOpen and pdC == pdC and i + 1 < n:
            sg = sig[dd][(endm_i - 600) // 30] if 600 <= endm_i <= 960 else np.nan
            if sg == sg:
                ub = max(dOpen, pdC) * (1 + sg); lb = min(dOpen, pdC) * (1 - sg)
                brk = 1 if c[i] > ub else (-1 if c[i] < lb else 0)
                sa = twS / twN if (twN > 0 and inR) else np.nan
                ok = brk != 0 and sa == sa and brk * (c[i] - sa) > 0 and brk * (c[i] - e200[i]) > 0
                if ok and dayPts > -15 and att < 3:
                    pend = brk; att += 1
    return out


# ── AI scripts ──────────────────────────────────────────────────────────────
def bigmove_from_scores(B, z, mkt):
    """pine/nq_bigmove_5m: walk-forward NQ-trained detectors; entry when max(pL, pS) >= the quarter's top-1% threshold,
    8:30-15:30 NY rows, next open, +3 ATR target / -1 ATR stop / exit at the close of the 12th bar, no overlapping trades."""
    t = z[f"{mkt}_t"]; pL = z[f"{mkt}_pL"]; pS = z[f"{mkt}_pS"]; thr = z[f"{mkt}_thr"]
    idx = np.searchsorted(B.t, t); ok = (idx < B.n) & (B.t[np.minimum(idx, B.n - 1)] == t)
    conf = np.fmax(pL, pS)
    a = C.atr(B.h, B.l, B.c, 14)
    o, h, l, c, n = B.o, B.h, B.l, B.c, B.n
    out, busy = [], -1
    for k in np.flatnonzero(ok & (conf >= thr) & np.isfinite(thr)):
        i = int(idx[k])
        if i < busy or i + 13 >= n or not np.isfinite(a[i]):
            continue
        d = 1 if pL[k] >= pS[k] else -1
        e = o[i + 1]; stop = e - d * a[i]; tgt = e + d * 3 * a[i]
        ex = None
        for j in range(i + 1, i + 13):
            r = C.intrabar(d, o[j], h[j], l[j], stop, tgt)
            if r:
                ex = (j, r[0], True); break
        if ex is None:
            ex = (i + 12, c[i + 12], True)
        _rec(out, B, i + 1, ex[0], d, e, ex[1], 1.0, ex[2])
        busy = i + 12
    return out


def ai1m_from_scores(B, z, mkt):
    """pine/nq_ai_1m strategy defaults: top 1% (|p-0.5| >= quarter threshold), with the EMA200 trend, CLOSE when the
    forecast in the trade's direction drops below the hold level (q50) or after 60 bars, 0.25% stop sent with the entry,
    daily rules per CME day (18:00 NY): stop after +$200 or -$600 per contract."""
    t = z[f"{mkt}_t"]; s = z[f"{mkt}_s"]; thr = z[f"{mkt}_thr"]; hold = z[f"{mkt}_hold"]
    idx = np.searchsorted(B.t, t); ok = (idx < B.n) & (B.t[np.minimum(idx, B.n - 1)] == t)
    S = np.full(B.n, np.nan); TH = np.full(B.n, np.nan); HO = np.full(B.n, np.nan)
    S[idx[ok]] = s[ok]; TH[idx[ok]] = thr[ok]; HO[idx[ok]] = hold[ok]
    o, h, l, c, n = B.o, B.h, B.l, B.c, B.n
    e200 = C.ema(c, 200)
    pv, cost = C.MKT[mkt]["pv"], C.COST_USD[mkt]
    cand = np.flatnonzero(np.isfinite(S) & (np.abs(S) >= TH))
    out, busy, day, dp = [], -1, None, 0.0
    for i in cand:
        i = int(i)
        if B.fut_day[i] != day:
            day, dp = B.fut_day[i], 0.0
        if i <= busy or i + 62 >= n or dp >= 200 or dp <= -600:
            continue
        d = 1 if S[i] > 0 else -1
        if d * (c[i] - e200[i]) <= 0:
            continue
        f = i + 1; e = o[f]; stop = c[i] * (1 - d * 0.0025); lvl = HO[i]
        ex = None
        for j in range(f, min(f + 60, n)):
            r = C.intrabar(d, o[j], h[j], l[j], stop, None)
            if r:
                ex = (j, r[0], True); break
            sj = S[j]
            if j - i >= 60 or not (d * sj >= lvl):
                ex = (j + 1, o[j + 1], False); break
        if ex is None:
            ex = (min(f + 60, n - 1), o[min(f + 60, n - 1)], False)
        _rec(out, B, f, ex[0], d, e, ex[1], 1.0, ex[2])
        dp += d * (ex[1] - e) * pv - cost
        busy = ex[0] - (0 if ex[2] else 1)
    return out


def crypto_forecast(Bh, tf, mkt, btc_feats):
    """pine/ai_forecast_{1h,4h}: the crypto-trained trees (never saw NQ/ES) on index bars; BTC context from Binance BTCUSDT.
    1h: entry top 2% (q98), CLOSE when the directional score < q70 or after 24 bars. 4h: entry q90, hold while >= q70.
    Volume inputs are missing for the CFD data (NaN, the trees' missing-value branch)."""
    import pickle
    import sys
    sys.path.insert(0, C.ML)
    import os
    M = pickle.load(open(os.path.join(C.ML, f"final_{tf}.pkl"), "rb"))
    X = _crypto_X(Bh, M["names"], btc_feats)
    score = np.full(Bh.n, M["base"])
    for tree in M["trees"]:
        score += _eval_tree(tree, X)
    ch = M["choice"]; thr = M["thr"]
    te, th = thr[ch["entry_q"]], thr[ch["hold_q"]]
    mh = ch["maxhold"]
    o, c, n = Bh.o, Bh.c, Bh.n
    out, i = [], 0
    while i < n - 1:
        if abs(score[i]) >= te:
            d = 1 if score[i] > 0 else -1
            f = i + 1
            j = f
            while j < n - 1 and d * score[j] >= th and not (mh and j - i >= mh):
                j += 1
            xb = min(j + 1, n - 1)
            _rec(out, Bh, f, xb, d, o[f], o[xb], 1.0, False)
            i = j              # exit decided on bar j's close; an opposite entry on that same close is allowed
            continue
        i += 1
    return out, score


def _eval_tree(tree, X):
    n = len(X)
    node = np.zeros(n, np.int64)
    res = np.zeros(n)
    active = np.ones(n, bool)
    for _ in range(12):
        if not active.any():
            break
        ids = np.flatnonzero(active)
        nd = node[ids]
        leaf = np.array([tree[k]["leaf"] for k in range(len(tree))])
        isl = leaf[nd]
        if isl.any():
            res[ids[isl]] = np.array([tree[k]["v"] for k in range(len(tree))])[nd[isl]]
            active[ids[isl]] = False
        ids = ids[~isl]; nd = nd[~isl]
        if not len(ids):
            break
        f = np.array([tree[k]["f"] for k in range(len(tree))])[nd]
        thr = np.array([tree[k]["thr"] for k in range(len(tree))])[nd]
        ml = np.array([tree[k]["ml"] for k in range(len(tree))])[nd]
        L = np.array([tree[k]["l"] for k in range(len(tree))])[nd]
        R = np.array([tree[k]["r"] for k in range(len(tree))])[nd]
        x = X[ids, f]
        go_left = np.where(np.isnan(x), ml, x <= thr)
        node[ids] = np.where(go_left, L, R)
    return res


def _crypto_X(Bh, names, btc):
    """features.build() recomputed on the index bars (same formulas), plus the BTC context columns."""
    import sys
    sys.path.insert(0, C.ML)
    import features as FT
    k = np.column_stack([Bh.t, Bh.o, Bh.h, Bh.l, Bh.c, np.zeros(Bh.n), np.zeros(Bh.n), np.zeros(Bh.n), np.zeros(Bh.n)])
    orig = FT.load
    FT.load = lambda sym, tf: (k, np.array([[0.0, 0.0]]))
    try:
        t, o, c, A, F = FT.build("IDX", Bh.tf, btc)
    finally:
        FT.load = orig
    for vn in ("rvol", "vol_rank", "obv_slope", "vol_price_corr"):
        F[vn] = np.full(Bh.n, np.nan)
    return np.column_stack([np.asarray(F[str(nm)], float) for nm in names])
