"""Port of the user's TradingView strategy "SuperTrend ATR Ribbon Cloud [XR Ultimate Pro V3.4 Peak + Patterns] Strategy"
(the version pasted 2026-10-02: trend proof 5 checks, sideways filter, peak exits, Bart / double patterns, RE-BUY/RE-SELL,
no reversal trades, no order flow) run on 5-minute Nasdaq-100 bars, 2017 -> Sep 2026.

Pine semantics reproduced bar by bar: signals on bar close, orders fill at the next bar's open (TradingView default),
strategy.entry reverses an opposite position, pyramiding off, stop loss off (script default 0).
Costs = the script's own: $2.50 commission per contract per side + 1 tick slippage per side
  -> NQ ($20/pt): $15 per round trip;  MNQ ($2/pt): $6 per round trip.
Pre-declared variants and selection rule (written before running, see DECISIONS.md):
  winner = best research-period (2017 -> Mar 2026) profit factor among variants profitable in >= 6/10 years;
  the locked exam (Apr -> Sep 2026) is reported for the winner and for the user's two proof-2 variants only.
"""
import json
import os
import sys
import time

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view as swv

HERE = os.path.dirname(os.path.abspath(__file__))
CUT = 1775001600000  # 2026-04-01 UTC: start of the locked exam period
TICK = 0.25
COST = {"NQ": (20.0, 2 * 2.5 + 2 * TICK * 20.0), "MNQ": (2.0, 2 * 2.5 + 2 * TICK * 2.0)}  # $/pt, $ per round trip


# ── data ─────────────────────────────────────────────────────

def resample(t, o, h, l, c, minutes):
    key = t // (minutes * 60_000)
    idx = np.flatnonzero(np.r_[True, key[1:] != key[:-1]])
    end = np.r_[idx[1:] - 1, len(t) - 1]
    return key[idx] * minutes * 60_000, o[idx], np.maximum.reduceat(h, idx), np.minimum.reduceat(l, idx), c[end]


def load(minutes):
    k = np.load(os.path.join(HERE, "data", "NSXUSD_1m.npz"))["k"]
    t = k[:, 0].astype(np.int64)
    o, h, l, c = (k[:, j].astype(float) for j in (1, 2, 3, 4))
    return t, o, h, l, c


# ── Pine building blocks ─────────────────────────────────────

def rma(x, n):
    """ta.rma: SMA seed on the first n valid values, then Wilder smoothing. NaNs before the seed."""
    out = np.full(len(x), np.nan)
    v = np.flatnonzero(~np.isnan(x))
    if len(v) < n:
        return out
    s = v[0]
    out[s + n - 1] = np.mean(x[s:s + n])
    a = 1.0 / n
    prev = out[s + n - 1]
    for i in range(s + n, len(x)):
        xi = x[i]
        prev = prev if np.isnan(xi) else prev + a * (xi - prev)
        out[i] = prev
    return out


def ema(x, n):
    out = np.empty(len(x))
    a = 2.0 / (n + 1)
    out[0] = x[0]
    for i in range(1, len(x)):
        out[i] = a * x[i] + (1 - a) * out[i - 1]
    return out


def true_range(h, l, c):
    pc = np.r_[np.nan, c[:-1]]
    tr = np.maximum(h - l, np.maximum(np.abs(h - pc), np.abs(l - pc)))
    tr[0] = h[0] - l[0]
    return tr


def supertrend(h, l, c, n, mult):
    """The script's superTrend(): returns dir (+1/-1) and the ATR used."""
    atr = rma(true_range(h, l, c), n)
    src = (h + l) / 2
    up = src - mult * atr
    dn = src + mult * atr
    N = len(c)
    out = np.ones(N, np.int8)
    upT = dnT = np.nan
    d = 1
    for i in range(N):
        if np.isnan(atr[i]):
            out[i] = d
            continue
        upPrev = up[i] if np.isnan(upT) else upT
        dnPrev = dn[i] if np.isnan(dnT) else dnT
        upT = max(up[i], upPrev) if c[i] > upPrev else up[i]
        dnT = min(dn[i], dnPrev) if c[i] < dnPrev else dn[i]
        d = 1 if (d == -1 and c[i] > dnPrev) else (-1 if (d == 1 and c[i] < upPrev) else d)
        out[i] = d
    return out, atr


def rsi(c, n):
    d = np.diff(c, prepend=c[0])
    up = rma(np.maximum(d, 0), n)
    dn = rma(np.maximum(-d, 0), n)
    with np.errstate(divide="ignore", invalid="ignore"):
        r = 100 - 100 / (1 + up / dn)
    r[(dn == 0) & ~np.isnan(dn)] = 100.0
    return r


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


def rolling(x, n, fn):
    out = np.full(len(x), np.nan)
    if len(x) >= n:
        out[n - 1:] = fn(swv(x, n), axis=1)
    return out


def shift(x, k, fill=np.nan):
    out = np.full(len(x), fill, dtype=float)
    if k < len(x):
        out[k:] = x[:len(x) - k]
    return out


def pivots(x, L, high=True):
    """ta.pivothigh/pivotlow(x, L, L): value at bar i (confirmed) when x[i-L] beats the L bars on each side."""
    out = np.full(len(x), np.nan)
    if len(x) < 2 * L + 1:
        return out
    w = swv(x, 2 * L + 1)
    ctr = w[:, L]
    if high:
        ok = (ctr > w[:, :L].max(axis=1)) & (ctr >= w[:, L + 1:].max(axis=1))
    else:
        ok = (ctr < w[:, :L].min(axis=1)) & (ctr <= w[:, L + 1:].min(axis=1))
    out[2 * L:][ok] = ctr[ok]
    return out


def barssince(cond):
    out = np.full(len(cond), 10**9)
    last = -10**9
    for i in range(len(cond)):
        if cond[i]:
            last = i
        out[i] = i - last if last >= 0 else 10**9
    return out


# ── strategy ─────────────────────────────────────────────────

BASE = dict(atrLen=10, atrMult=3.0, rsiLen=7, rsiOB=81.0, rsiOS=19.0, bosBars=30, dispATR=0.8, dispBars=5, emaLen=50, htf=5,
            adxMin=20.0, noChase=3.0, chopLen=14, chopMax=61.8, swAdx=20.0, rngLen=20, rngATR=3.0, needChop=2,
            wickPct=0.5, wickATR=1.0, giveArm=1.0, giveATR=1.5, pvLen=5, bartRun=10, bartRunATR=3.0, bartFlat=6,
            bartFlatATR=1.5, dblTol=0.5, dblGap=60, minProof=3,
            useProof=True, pfBos=True, pfDisp=True, pfEma=True, pfHtf=True, pfAdx=True, useChop=True, holdTrend=True,
            showReEnt=True, showExit=True, useDiv=True, useWick=True, useSweep=True, usePatEx=True, useGive=True,
            useBart=True, useDbl=True, plain=False)
TUNED_5M = dict(rsiOB=80.0, rsiOS=20.0, bosBars=12, dispBars=3, htf=15, rngLen=12, pvLen=3, bartRun=6, bartFlat=4, dblGap=36)


def features(t, o, h, l, c, P, raw1m, chart_min):
    """Everything that doesn't depend on the bar-by-bar state."""
    F = {}
    F["dir"], F["atr"] = supertrend(h, l, c, P["atrLen"], P["atrMult"])
    F["rsi"] = rsi(c, P["rsiLen"])
    F["ph"] = pivots(h, P["pvLen"], True)
    F["pl"] = pivots(l, P["pvLen"], False)
    bf, br = P["bartFlat"], P["bartRun"]
    F["flatHi"] = shift(rolling(h, bf, np.max), 1)
    F["flatLo"] = shift(rolling(l, bf, np.min), 1)
    F["runLo"] = shift(rolling(l, br, np.min), bf + 1)
    F["runHi"] = shift(rolling(h, br, np.max), bf + 1)
    F["runEnd"] = shift(c, bf + 1)
    F["hiN"] = rolling(h, 10, np.max)
    F["loN"] = rolling(l, 10, np.min)
    F["ema"] = ema(c, P["emaLen"])
    F["diP"], F["diM"], F["adx"] = dmi(h, l, c)
    atr = F["atr"]
    F["bullDispBs"] = barssince(c - o >= P["dispATR"] * atr)
    F["bearDispBs"] = barssince(o - c >= P["dispATR"] * atr)
    tr = true_range(h, l, c)
    n = P["chopLen"]
    with np.errstate(divide="ignore", invalid="ignore"):
        rngc = np.maximum(rolling(h, n, np.max) - rolling(l, n, np.min), TICK)
        F["chop"] = 100 * np.log10(rolling(tr, n, np.sum) / rngc) / np.log10(n)
    F["rngW"] = rolling(h, P["rngLen"], np.max) - rolling(l, P["rngLen"], np.min)
    # higher-timeframe SuperTrend dir of the last COMPLETED HTF bar (request.security(..., dd_[1], lookahead_on))
    htf = P["htf"]
    if htf == chart_min:
        F["dirHtf"] = np.r_[0, F["dir"][:-1]].astype(np.int8)
    else:
        T1, O1, H1, L1, C1 = raw1m
        th, _, hh, lh, ch = resample(T1, O1, H1, L1, C1, htf)
        dh, _ = supertrend(hh, lh, ch, P["atrLen"], P["atrMult"])
        closeT = th + htf * 60_000
        j = np.searchsorted(closeT, t, side="right") - 1
        F["dirHtf"] = np.where(j >= 0, dh[np.maximum(j, 0)], 0).astype(np.int8)
    return F


def run(t, o, h, l, c, F, P):
    """Bar-by-bar port of the script. Returns closed trades (entry bar, exit bar, side, entry px, exit px, how)."""
    N = len(c)
    dirv, atrv, rsiv = F["dir"], F["atr"], F["rsi"]
    phv, plv = F["ph"], F["pl"]
    L = P["pvLen"]
    trades = []
    pos_real, ent_px, ent_bar = 0, 0.0, -1  # actual strategy position (fills at next open)

    def fill(i, target, how):
        nonlocal pos_real, ent_px, ent_bar
        if i + 1 >= N:
            return
        px = o[i + 1]
        if pos_real != 0 and target != pos_real:
            trades.append((ent_bar, i + 1, pos_real, ent_px, px, how))
            pos_real = 0
        if target != 0 and pos_real == 0:
            pos_real, ent_px, ent_bar = target, px, i + 1

    if P["plain"]:
        for i in range(1, N):
            if dirv[i] != dirv[i - 1]:
                fill(i, int(dirv[i]), "flip")
        return trades

    lastPH = prevPH = lastPL = prevPL = np.nan
    lastPHbar = prevPHbar = lastPLbar = prevPLbar = -1
    lastPHrsi = lastPLrsi = np.nan
    lastPH_prev = lastPL_prev = np.nan
    structDir = 0
    lastBartBar = -100000
    dtArmed = dbArmed = False
    dtNeck = dtTop = dbNeck = dbBot = np.nan
    dtBar = dbBar = -1
    bosUpBar = bosDnBar = -1
    flipPx = np.nan
    internalPos = 0
    peakHigh = troughLow = np.nan
    barsSinceClose = 0
    entryPx = tradeHi = tradeLo = np.nan

    proofOn = sum(P[k] for k in ("pfBos", "pfDisp", "pfEma", "pfHtf", "pfAdx"))
    needProof = min(P["minProof"], proofOn)
    for i in range(N):
        a = atrv[i]
        hi, lo, cl, op = h[i], l[i], c[i], o[i]
        buySig = i > 0 and dirv[i] == 1 and dirv[i - 1] == -1
        sellSig = i > 0 and dirv[i] == -1 and dirv[i - 1] == 1
        isBull = dirv[i] == 1
        r = rsiv[i]
        peakEx = P["showExit"] and r >= P["rsiOB"] and cl < hi
        botEx = P["showExit"] and r <= P["rsiOS"] and cl > lo

        # swings + structure
        lastPH_prev, lastPL_prev = lastPH, lastPL
        if not np.isnan(phv[i]):
            prevPH, prevPHbar = lastPH, lastPHbar
            lastPH, lastPHbar = phv[i], i - L
            lastPHrsi = rsiv[i - L]
        if not np.isnan(plv[i]):
            prevPL, prevPLbar = lastPL, lastPLbar
            lastPL, lastPLbar = plv[i], i - L
            lastPLrsi = rsiv[i - L]
        if not np.isnan(prevPH) and not np.isnan(prevPL):
            structDir = 1 if (lastPH > prevPH and lastPL > prevPL) else (-1 if (lastPH < prevPH and lastPL < prevPL) else 0)
        if cl > lastPH and structDir == -1:
            structDir = 0
        if cl < lastPL and structDir == 1:
            structDir = 0

        # Bart Simpson
        isFlat = F["flatHi"][i] - F["flatLo"][i] <= P["bartFlatATR"] * a
        rl, rh, re, flo, fhi = F["runLo"][i], F["runHi"][i], F["runEnd"][i], F["flatLo"][i], F["flatHi"][i]
        bartUpRun = re - rl >= P["bartRunATR"] * a and flo >= rl + 0.6 * (re - rl)
        bartDnRun = rh - re >= P["bartRunATR"] * a and fhi <= rh - 0.6 * (rh - re)
        bartTop = P["useBart"] and isFlat and bartUpRun and cl < flo and i - lastBartBar > P["bartFlat"]
        bartBot = P["useBart"] and isFlat and bartDnRun and cl > fhi and i - lastBartBar > P["bartFlat"]

        # double top / bottom
        dblTop = dblBot = False
        if P["useDbl"] and not np.isnan(phv[i]) and not np.isnan(prevPH):
            gapH = lastPHbar - prevPHbar
            if abs(lastPH - prevPH) <= P["dblTol"] * a and L <= gapH <= P["dblGap"]:
                dtNeck = l[prevPHbar:i - L + 1].min()
                dtTop = max(lastPH, prevPH)
                dtArmed, dtBar = True, i
        if P["useDbl"] and not np.isnan(plv[i]) and not np.isnan(prevPL):
            gapL = lastPLbar - prevPLbar
            if abs(lastPL - prevPL) <= P["dblTol"] * a and L <= gapL <= P["dblGap"]:
                dbNeck = h[prevPLbar:i - L + 1].max()
                dbBot = min(lastPL, prevPL)
                dbArmed, dbBar = True, i
        if dtArmed:
            if hi > dtTop + P["dblTol"] * a or i - dtBar > P["dblGap"]:
                dtArmed = False
            elif cl < dtNeck:
                dblTop, dtArmed = True, False
        if dbArmed:
            if lo < dbBot - P["dblTol"] * a or i - dbBar > P["dblGap"]:
                dbArmed = False
            elif cl > dbNeck:
                dblBot, dbArmed = True, False
        bearPat = bartTop or dblTop
        bullPat = bartBot or dblBot

        # peak detectors
        rngb = hi - lo
        upW = hi - max(op, cl)
        dnW = min(op, cl) - lo
        blowTop = P["useWick"] and rngb >= P["wickATR"] * a and upW >= P["wickPct"] * rngb and hi >= F["hiN"][i]
        blowBot = P["useWick"] and rngb >= P["wickATR"] * a and dnW >= P["wickPct"] * rngb and lo <= F["loN"][i]
        divTop = P["useDiv"] and not np.isnan(lastPH) and hi > lastPH and r < lastPHrsi and cl < op
        divBot = P["useDiv"] and not np.isnan(lastPL) and lo < lastPL and r > lastPLrsi and cl > op
        sweepTop = P["useSweep"] and not np.isnan(lastPH) and hi > lastPH and cl < lastPH
        sweepBot = P["useSweep"] and not np.isnan(lastPL) and lo < lastPL and cl > lastPL

        # trend proof
        # ta.crossover(close, lastPH): needs both the current and previous swing level (na compares false in Pine)
        if i > 0 and not np.isnan(lastPH_prev) and cl > lastPH and c[i - 1] <= lastPH_prev:
            bosUpBar = i
        if i > 0 and not np.isnan(lastPL_prev) and cl < lastPL and c[i - 1] >= lastPL_prev:
            bosDnBar = i
        bullBos = bosUpBar >= 0 and (bosDnBar < 0 or bosUpBar > bosDnBar) and i - bosUpBar <= P["bosBars"]
        bearBos = bosDnBar >= 0 and (bosUpBar < 0 or bosDnBar > bosUpBar) and i - bosDnBar <= P["bosBars"]
        bullDisp = F["bullDispBs"][i] < P["dispBars"]
        bearDisp = F["bearDispBs"][i] < P["dispBars"]
        adxV = F["adx"][i]
        adxUp = adxV >= P["adxMin"] or (i >= 3 and adxV > F["adx"][i - 3])
        e = F["ema"][i]
        dP, dM = F["diP"][i], F["diM"][i]
        dh = F["dirHtf"][i]
        # int(): numpy bools add as logical OR, not as a count
        bullScore = int(P["pfBos"] and bullBos) + int(P["pfDisp"] and bullDisp) + int(P["pfEma"] and cl > e) + int(P["pfHtf"] and dh == 1) + int(P["pfAdx"] and dP > dM and adxUp)
        bearScore = int(P["pfBos"] and bearBos) + int(P["pfDisp"] and bearDisp) + int(P["pfEma"] and cl < e) + int(P["pfHtf"] and dh == -1) + int(P["pfAdx"] and dM > dP and adxUp)
        bullProof = (not P["useProof"]) or proofOn == 0 or bullScore >= needProof
        bearProof = (not P["useProof"]) or proofOn == 0 or bearScore >= needProof

        # sideways
        swCount = int(F["chop"][i] > P["chopMax"]) + int(adxV < P["swAdx"] and i >= 3 and adxV <= F["adx"][i - 3]) + int(F["rngW"][i] < P["rngATR"] * a)
        sideways = P["useChop"] and swCount >= P["needChop"]
        bullOk = bullProof and not sideways
        bearOk = bearProof and not sideways

        if buySig or sellSig:
            flipPx = cl
        bullNear = P["noChase"] == 0 or np.isnan(flipPx) or cl - flipPx <= P["noChase"] * a
        bearNear = P["noChase"] == 0 or np.isnan(flipPx) or flipPx - cl <= P["noChase"] * a

        # state machine
        longEntry = shortEntry = longClose = shortClose = reBuy = reSell = False
        if internalPos in (2, -2):
            barsSinceClose += 1
        if internalPos == 1:
            tradeHi = hi if np.isnan(tradeHi) else max(tradeHi, hi)
        if internalPos == -1:
            tradeLo = lo if np.isnan(tradeLo) else min(tradeLo, lo)
        giveLong = P["useGive"] and internalPos == 1 and tradeHi - entryPx >= P["giveArm"] * a and cl <= tradeHi - P["giveATR"] * a
        giveShort = P["useGive"] and internalPos == -1 and entryPx - tradeLo >= P["giveArm"] * a and cl >= tradeLo + P["giveATR"] * a
        holdL = P["holdTrend"] and bullProof
        holdS = P["holdTrend"] and bearProof
        if holdL:
            whyL = P["usePatEx"] and bearPat
        else:
            whyL = peakEx or divTop or blowTop or sweepTop or (P["usePatEx"] and bearPat) or giveLong
        if holdS:
            whyS = P["usePatEx"] and bullPat
        else:
            whyS = botEx or divBot or blowBot or sweepBot or (P["usePatEx"] and bullPat) or giveShort

        if buySig:
            if internalPos == -1 and not bullOk:
                shortClose = True
            barsSinceClose = 0
            peakHigh = np.nan
            if bullOk:
                longEntry = True
                internalPos, entryPx, tradeHi = 1, cl, hi
            else:
                internalPos = 0
        elif sellSig:
            if internalPos == 1 and not bearOk:
                longClose = True
            barsSinceClose = 0
            troughLow = np.nan
            if bearOk:
                shortEntry = True
                internalPos, entryPx, tradeLo = -1, cl, lo
            else:
                internalPos = 0
        elif internalPos == 1 and whyL:
            longClose = True
            internalPos, barsSinceClose, peakHigh = 2, 0, hi
        elif internalPos == -1 and whyS:
            shortClose = True
            internalPos, barsSinceClose, troughLow = -2, 0, lo
        elif internalPos == 0 and isBull and bullOk and bullNear:
            longEntry = True
            internalPos, barsSinceClose, entryPx, tradeHi = 1, 0, cl, hi
        elif internalPos == 0 and not isBull and bearOk and bearNear:
            shortEntry = True
            internalPos, barsSinceClose, entryPx, tradeLo = -1, 0, cl, lo
        elif P["showReEnt"] and internalPos == 2 and isBull and cl > peakHigh and barsSinceClose > 1 and bullOk:
            reBuy = True
            internalPos, barsSinceClose, entryPx, tradeHi = 1, 0, cl, hi
        elif P["showReEnt"] and internalPos == -2 and not isBull and cl < troughLow and barsSinceClose > 1 and bearOk:
            reSell = True
            internalPos, barsSinceClose, entryPx, tradeLo = -1, 0, cl, lo

        if bartTop or bartBot:
            lastBartBar = i

        # orders (strategy.entry reverses; strategy.close flattens), filled at the next bar's open
        if longEntry or reBuy:
            fill(i, 1, "entry")
        elif shortEntry or reSell:
            fill(i, -1, "entry")
        elif longClose and pos_real == 1:
            fill(i, 0, "close")
        elif shortClose and pos_real == -1:
            fill(i, 0, "close")
    if pos_real != 0:                       # live use: the position still open at the last bar
        trades.append((ent_bar, N - 1, pos_real, ent_px, c[-1], "open"))
    return trades


def stats(trades, t, mask_fn, contract):
    pt, cost = COST[contract]
    tr = [x for x in trades if mask_fn(t[x[0]])]
    if not tr:
        return {"n": 0}
    pts = np.array([x[2] * (x[4] - x[3]) for x in tr])
    usd = pts * pt - cost
    years = (t[tr[-1][0]] - t[tr[0][0]]) / (365.25 * 86_400_000)
    days = len({int(t[x[0]] // 86_400_000) for x in tr})
    eq = np.cumsum(usd)
    yr = np.array([time.gmtime(t[x[0]] / 1000).tm_year for x in tr])
    by = {int(y): round(float(usd[yr == y].sum())) for y in np.unique(yr)}
    hold = np.mean([(t[min(x[1], len(t) - 1)] - t[x[0]]) / 60_000 for x in tr])
    return {
        "n": len(usd), "per_day": round(len(usd) / max(days, 1), 2), "win": round(float((usd > 0).mean()), 3),
        "pf": round(float(usd[usd > 0].sum() / max(-usd[usd <= 0].sum(), 1e-9)), 3),
        "pf_gross": round(float(pts[pts > 0].sum() / max(-pts[pts <= 0].sum(), 1e-9)), 3),
        "avg": round(float(usd.mean()), 2), "total": round(float(usd.sum())), "per_year": round(float(usd.sum() / max(years, 0.25))),
        "maxdd": round(float((np.maximum.accumulate(eq) - eq).max())), "hold_min": round(float(hold)),
        "pos_years": int(sum(v > 0 for v in by.values())), "n_years": len(by), "by_year": by,
    }


VARIANTS = [
    ("A  5-min file (your 5m strategy)", dict(TUNED_5M)),
    ("B  5-min file, proof 2 OFF", dict(TUNED_5M, pfDisp=False)),
    ("C  original 1-min settings on 5-min", dict()),
    ("D  original 1-min settings, proof 2 OFF", dict(pfDisp=False)),
    ("E  5-min, proof 2 OFF, sideways filter OFF", dict(TUNED_5M, pfDisp=False, useChop=False)),
    ("F  5-min, proof 2 OFF, 2 proofs needed", dict(TUNED_5M, pfDisp=False, minProof=2)),
    ("G  5-min, proof 2 OFF, 4 proofs needed", dict(TUNED_5M, pfDisp=False, minProof=4)),
    ("H  5-min, proof 2 OFF, hold-for-long-run OFF", dict(TUNED_5M, pfDisp=False, holdTrend=False)),
    ("I  plain SuperTrend 10x3 (baseline)", dict(plain=True)),
]


if __name__ == "__main__":
    t0 = time.time()
    raw = load(1)
    T, O, H, L_, C = resample(*raw, 5)
    print(f"5-min bars: {len(C):,} ({time.strftime('%Y-%m-%d', time.gmtime(T[0] / 1000))} -> {time.strftime('%Y-%m-%d', time.gmtime(T[-1] / 1000))})", flush=True)
    feat_cache = {}
    out = {}
    research = lambda ts: ts < CUT
    for name, over in VARIANTS:
        P = dict(BASE, **over)
        fkey = tuple(sorted((k, v) for k, v in P.items() if k in ("atrLen", "atrMult", "rsiLen", "pvLen", "bartFlat", "bartRun", "emaLen", "dispATR", "chopLen", "rngLen", "htf")))
        if fkey not in feat_cache:
            feat_cache[fkey] = features(T, O, H, L_, C, P, raw, 5)
        trades = run(T, O, H, L_, C, feat_cache[fkey], P)
        r = {c: stats(trades, T, research, c) for c in ("NQ", "MNQ")}
        out[name] = {"research": r, "trades": [(int(a), int(b), int(s), float(e), float(x)) for a, b, s, e, x, _ in trades]}
        s = r["NQ"]
        print(f"{name:<46} | {s['n']:5d} tr ({s['per_day']:4.1f}/day, hold {s['hold_min']:4d} min) win {100 * s['win']:3.0f}% "
              f"PF {s['pf']:.2f} (gross {s['pf_gross']:.2f}) | NQ ${s['per_year']:+9,}/yr DD ${s['maxdd']:8,} yrs+ {s['pos_years']}/{s['n_years']} "
              f"| MNQ PF {r['MNQ']['pf']:.2f} ${r['MNQ']['per_year']:+7,}/yr | {time.time() - t0:.0f}s", flush=True)
    json.dump({k: {"research": v["research"]} for k, v in out.items()}, open(os.path.join(HERE, "st5m_results.json"), "w"), indent=1)
    import pickle
    pickle.dump({"T": T, "variants": {k: v["trades"] for k, v in out.items()}}, open(os.path.join(HERE, "st5m_trades.pkl"), "wb"))
    print(f"done in {time.time() - t0:.0f}s", flush=True)
