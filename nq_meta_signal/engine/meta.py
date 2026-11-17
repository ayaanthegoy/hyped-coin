"""Model A meta-model: the same inputs, in the same order, as the tested model (scratchpad combo/combine.py)."""
import json
import os

import numpy as np

import common as C
import strats as S

FIVE = 300_000
MODELS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models")


def strategy_features(B5, trades, mkt="NQ"):
    """per 5-min close: state (net side), fresh entry side, bars since entry, last closed result, hit rate of last 10."""
    X = B5.close_t
    n = len(X)
    pos = np.zeros(n + 1)
    fresh = np.zeros(n)
    for (ti, to, s, p0, p1, q) in trades:
        a = np.searchsorted(X, ti, "left"); b = np.searchsorted(X, to, "left")
        if a < b:
            pos[a] += s * q; pos[b] -= s * q
        if a < n and X[a] - ti < FIVE:
            fresh[a] += s * q
    state = np.sign(np.round(np.cumsum(pos)[:n], 6))
    since = np.full(n, 999.0)
    last = -10**9
    fr = np.flatnonzero(fresh != 0)
    k = 0
    for i in range(n):
        while k < len(fr) and fr[k] <= i:
            last = fr[k]; k += 1
        since[i] = min(i - last, 999)
    res = {}
    for (ti, to, s, p0, p1, q) in trades:
        r = res.setdefault((ti, s), [to, 0.0])
        r[0] = max(r[0], to); r[1] += q * (s * (p1 - p0) * C.MKT[mkt]["pv"] - C.COST_USD[mkt])
    done = sorted(res.values())
    lastres = np.zeros(n); hit = np.full(n, np.nan)
    hist, j, cur_last, cur_hit = [], 0, 0.0, np.nan
    for i in range(n):
        while j < len(done) and done[j][0] <= X[i]:
            hist.append(done[j][1] > 0); j += 1
            cur_last = 1.0 if hist[-1] else -1.0
            cur_hit = float(np.mean(hist[-10:]))
        lastres[i] = cur_last; hit[i] = cur_hit
    return state, np.sign(fresh), since, lastres, hit


def context(B5):
    c = B5.c
    a = C.atr(B5.h, B5.l, c, 14)
    e200 = C.ema(c, 200)
    ctx = {
        "ny_min": B5.ny_mod.astype(float), "dow": B5.ny_dow.astype(float), "atr_pct": a / c,
        "d_ema200": (c - e200) / a, "ret12": (c - C.shift(c, 12)) / a, "ret78": (c - C.shift(c, 78)) / a,
        "rsi14": C.rsi(c, 14),
    }
    return ctx, a


def matrix(F, names, ctx):
    cols, fn = [], []
    vote = np.zeros(len(next(iter(ctx.values()))))
    for nm in names:
        st, fr, since, lr, hit = F[nm]
        cols += [st, fr, np.minimum(since, 200), lr, hit]
        fn += [f"{nm}:{x}" for x in ("pos", "fresh", "since", "last", "hit10")]
        vote = vote + st
    cols += [vote, np.abs(vote)]; fn += ["vote", "|vote|"]
    for k, v in ctx.items():
        cols.append(v); fn.append(k)
    return np.column_stack(cols).astype(np.float64), fn


def eval_trees(M, Xs):
    """sum of exported tree outputs (+ base). Node = [is_leaf, value, feature, threshold, missing_left, left, right]."""
    s = np.full(len(Xs), M["base"], dtype=float)
    rows = np.arange(len(Xs))
    for tree in M["trees"]:
        T = np.asarray(tree, dtype=float)
        node = np.zeros(len(Xs), int)
        for _ in range(32):
            leaf = T[node, 0] == 1
            if leaf.all():
                break
            f = T[node, 2].astype(int); th = T[node, 3]; ml = T[node, 4] == 1
            x = Xs[rows, f]
            left = np.where(np.isnan(x), ml, x <= th)
            node = np.where(leaf, node, np.where(left, T[node, 5], T[node, 6]).astype(int))
        s += T[node, 1]
    return s


def load_models():
    meta = json.load(open(os.path.join(MODELS, "meta_A.json")))
    crypto = {tf: json.load(open(os.path.join(MODELS, f"crypto_{tf}.json"))) for tf in ("1h", "4h")}
    return meta, crypto


def crypto_trades(Bh, tf, M, btc):
    """pine/ai_forecast_{1h,4h} logic (same as strats.crypto_forecast) with the JSON trees."""
    X = S._crypto_X(Bh, M["names"], btc)
    score = eval_trees(M, X)
    ch = M["choice"]
    te, th = M["thr"][str(ch["entry_q"])], M["thr"][str(ch["hold_q"])]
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
            if j == n - 1 and d * score[j] >= th and not (mh and j - i >= mh):
                S._rec_open(out, Bh, f, d, o[f], 1.0)          # still holding at the last bar
                break
            xb = min(j + 1, n - 1)
            S._rec(out, Bh, f, xb, d, o[f], o[xb], 1.0, False)
            i = j
            continue
        i += 1
    return out


def all_trades(B1, B5, Bh, B4, btc1h, btc4h, crypto):
    """the 7 Model A scripts on the given bars -> {name: trades}"""
    T = {
        "v1_ribbon_1m": S.v1_ribbon(B1, B1, False),
        "st_ribbon_v33": S.st_ribbon(B1, False),
        "math_matrix_es": S.math_matrix_es(B5),
        "math_matrix_auto": S.math_matrix_auto(B5),
        "mean_reversion": S.mean_reversion(B5),
        "ai_forecast_1h": crypto_trades(Bh, "1h", crypto["1h"], btc1h),
        "ai_forecast_4h": crypto_trades(B4, "4h", crypto["4h"], btc4h),
    }
    return {k: sorted(v, key=lambda x: x[0]) for k, v in T.items()}


def scores(meta, X):
    pL = 1 / (1 + np.exp(-eval_trees(meta["long"], X)))
    pS = 1 / (1 + np.exp(-eval_trees(meta["short"], X)))
    return pL, pS
