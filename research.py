import numpy as np
import math


def series(prices, history, cut="9999"):
    keys = sorted(d for d in prices if d <= cut)
    n = len(keys)
    if not n:
        return []
    x = np.array([prices[k][0] for k in keys])
    ret = np.diff(np.log(x))
    out = []
    a = np.full((n, 2), np.nan)
    for i, d in enumerate(keys):
        b = {"d": d, "x": x[i], "open": prices[d][1]}
        for L in (5, 10, 20, 60):
            if i >= L:
                b["rv" + str(L)] = round(
                    float(np.std(ret[i - L : i], ddof=1)) * math.sqrt(252) * 100, 3
                )
        if i:
            b["chg"] = round((x[i] / x[i - 1] - 1) * 100, 3)
        if d in history:
            (c, p, co, po), m = history[d]
            b.update(m)
            b.update(c=c, p=p, co=co, po=po)
            if c and co and p and po:
                b.update(pcr=round(p / c, 5), oi=round(po / co, 5))
                a[i] = [math.log(p / c), math.log(po / co)]
            if "iv30" in m and "rv20" in b:
                b["gap"] = round(m["iv30"] - b["rv20"], 3)
        out.append(b)
    feats = np.full((n, 3), np.nan)
    for i in range(20, n):
        if not np.isfinite(a[i - 5 : i + 1]).all():
            continue
        w = a[max(0, i - 60) : i]
        w = w[np.isfinite(w[:, 0])]
        if len(w) < 20:
            continue
        z = np.maximum(w.std(0), 0.01)
        feats[i] = np.clip(
            [*((a[i] - w.mean(0)) / z), (a[i, 1] - a[i - 5, 1]) / z[1]], -3, 3
        )
        for key in ("s25", "iv30", "pcr", "oi", "g", "rv20"):
            vals = [q[key] for q in out[max(0, i - 250) : i] if key in q]
            if key in out[i] and len(vals) >= 30:
                out[i][key + "Pct"] = round(
                    100 * sum(v < out[i][key] for v in vals) / len(vals)
                )
    for h in [1, 3, 5, 20]:
        y = np.full(n, np.nan)
        if n > h:
            y[:-h] = x[h:] / [out[j]["open"] for j in range(1, n - h + 1)] - 1
        valid = (
            np.isfinite(feats[:, 0])
            & np.isfinite(y)
            & (np.array([b["open"] for b in out]) > 0)
        )
        beta = None
        for i in range(n):
            if i % 20 == 0:
                ix = np.where(
                    valid & (np.arange(n) < i - h) & (np.arange(n) >= i - h - 500)
                )[0]
                if len(ix) < 125:
                    continue
                f = feats[ix]
                r = y[ix]
                sd = max(0.003, r.std())
                beta = (
                    np.linalg.solve(f.T @ f + 50 * np.eye(3), f.T @ (r - r.mean())) / sd
                )
            if beta is None or not np.isfinite(feats[i]).all():
                continue
            c = feats[i] * beta
            out[i]["od" + str(h)] = round(100 * math.tanh(float(c.sum()) * 2.5), 1)
            if h == 5:
                out[i]["contrib"] = [round(float(t) * 250, 1) for t in c]
    for i, b in enumerate(out):
        if i < 5:
            continue
        u = out[i - 5]
        trend = b["x"] / u["x"] - 1
        flags = []
        if "s25" in u and "s25" in b:
            if trend > 0 and b["s25"] - u["s25"] > 1 and b.get("s25Pct", 0) >= 80:
                flags.append("上涨伴随保护溢价扩大")
            if trend < 0 and b["s25"] - u["s25"] < -1:
                flags.append("下跌伴随偏斜回落")
        if (
            "iv30" in u
            and "iv30" in b
            and abs(trend) < 0.01
            and b["iv30"] > u["iv30"] + 3
        ):
            flags.append("横盘升波")
        if "od5" in b and "od5" in u and trend > 0.01 and b["od5"] < u["od5"] - 20:
            flags.append("上涨伴随方向线走弱")
        if flags:
            b["flags"] = flags
    return out
