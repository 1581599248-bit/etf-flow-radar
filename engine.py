"""Spot Greeks from a parity-implied forward with fixed carry."""

from math import exp, log, sqrt, erfc, pi, isfinite
from statistics import median
from collections import defaultdict
from datetime import date
import os

R = float(os.getenv("RATE", "0.015"))
N = lambda x: erfc(-x / sqrt(2)) / 2


def value(f, k, t, v, c, r=R):
    w = v * sqrt(t)
    d = log(f / k) / w + w / 2
    return exp(-r * t) * c * (f * N(c * d) - k * N(c * (d - w)))


def greek(s, f, k, t, mid, c, r=R):
    if not (
        0 < s
        and 0 < f
        and 0 < k
        and t > 0
        and value(f, k, t, 0.001, c, r) < mid < value(f, k, t, 4, c, r)
    ):
        return
    lo, hi = 0.001, 4
    for _ in range(28):
        v = (hi + lo) / 2
        if value(f, k, t, v, c, r) > mid:
            hi = v
        else:
            lo = v
    w = v * sqrt(t)
    d = log(f / k) / w + w / 2
    b = f / s * exp(-r * t)
    density = exp(-d * d / 2) / sqrt(2 * pi)
    delta = b * c * N(c * d)
    gamma = b * density / (s * w)
    q = r - log(f / s) / t
    theta = (r * mid - (r - q) * s * delta - 0.5 * s * s * v * v * gamma) / 365
    return [
        v,
        delta,
        gamma,
        b * s * density * sqrt(t) * 0.01,
        theta,
        (s * delta - mid) * t * 0.01,
    ]


def interp(a, x):
    a = sorted(a)
    for (l, y), (h, z) in zip(a, a[1:]):
        if l <= x <= h and l < h:
            return y + (z - y) * (x - l) / (h - l)


def features(s, day, raw, is_etf, settled=False):
    # rows: id,expiry,side,strike,bid,ask,OI,volume,timestamp,adjustment,last
    unit = 10000 if is_etf else 100
    groups = defaultdict(list)
    out = []
    terms = []
    excluded = 0
    for row in raw:
        if row[1] <= day:
            continue
        if row[9] != "M":
            excluded += 1
            continue
        groups[row[1]].append(row)
    for expiry, rows in sorted(groups.items()):
        days = (date.fromisoformat(expiry) - date.fromisoformat(day)).days
        t = days / 365
        pairs = defaultdict(dict)
        mids = {}
        for code, _, cp, k, b, a, oi, vol, ts, adj, last in rows:
            if (ts and ts[:10] != day) or not (
                0 < b <= a and (a - b) / (a + b) <= 0.15
            ):
                continue
            mids[code] = pairs[k][cp] = (a + b) / 2
        fs = [
            k + exp(R * t) * (p["C"] - p["P"])
            for k, p in sorted(pairs.items(), key=lambda a: abs(a[0] - s))
            if len(p) == 2
        ][:5]
        f = median(fs) if len(fs) >= 2 else None
        if f and abs(f / s - 1) > 0.12:
            f = None
        surf = {"C": [], "P": []}
        atm = []
        gs = 0
        valid = 0
        nom = 0
        for code, _, cp, k, b, a, oi, vol, ts, adj, last in rows:
            g = (
                greek(s, f, k, t, mids[code], 1 if cp == "C" else -1)
                if code in mids and f
                else None
            )
            gx = None
            if g:
                iv, de, ga, *_ = g
                gx = ga * oi * unit * s * s * 1e-10
                gs += gx
                valid += 1
                if vol != None:
                    nom += abs(de) * vol * unit * s / 1e8
                if (cp == "C" and k >= f) or (cp == "P" and k < f):
                    atm.append((k, iv))
                    surf[cp].append((abs(de), iv))
            out.append(
                [
                    code,
                    expiry,
                    cp,
                    k,
                    oi,
                    vol,
                    *([round(x, 7) for x in g] if g else [None] * 6),
                    round(gx, 5) if g else None,
                    ts,
                    last,
                ]
            )
        term = dict(
            exp=expiry,
            n=days,
            f=f,
            g=gs if valid else None,
            valid=valid,
            count=len(rows),
            nom=nom if valid and all(x[7] != None for x in rows) else None,
        )
        if f:
            iv = interp(atm, f)
            if iv:
                term["iv"] = iv * 100
            for delta in [25, 10]:
                call, put = [interp(surf[side], delta / 100) for side in "CP"]
                if call and put:
                    term["s" + str(delta)] = (put - call) * 100
            ks = [k for k in pairs if len(pairs[k]) == 2]
            if ks:
                k = min(ks, key=lambda x: abs(x - f))
                term["straddle"] = sum(pairs[k].values())
        terms.append(term)
    res = {}
    for n in [7, 30, 60, 90]:
        for key in ["iv", "s25", "s10"]:
            if key != "iv" and n != 30:
                continue
            vals = [
                (v["n"], v[key] ** 2 * v["n"] if key == "iv" else v[key])
                for v in terms
                if key in v
            ]
            y = interp(vals, n)
            if y != None:
                res["iv" + str(n) if key == "iv" else key] = round(
                    sqrt(y / n) if key == "iv" else y, 4
                )
    if any(v["valid"] for v in terms):
        res["g"] = round(sum(v["g"] or 0 for v in terms), 4)
    return dict(
        spot=s,
        date=day,
        excluded=excluded,
        terms=terms,
        rows=out,
        metrics=res,
        settled=settled,
    )
