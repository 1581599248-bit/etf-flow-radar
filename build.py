from history import *
from engine import features
from collections import defaultdict
import gzip, base64, calendar


def read(p):
    return json.loads(p.read_text()) if p.exists() else {}


def expiry(m, dates):
    y, n = 2000 + int(m[:2]), int(m[2:])
    d = dt.date(y, n, 15)
    d += dt.timedelta(days=(4 - d.weekday()) % 7)
    return next(
        (
            str(d + dt.timedelta(days=j))
            for j in range(10)
            if str(d + dt.timedelta(days=j)) in dates
        ),
        str(d),
    )


def cffdata(d, prices, dates):
    groups = defaultdict(list)
    count = defaultdict(lambda: [0] * 4)
    ex = {}
    for x in json.loads(gzip.decompress((ROOT / ("cf" + d + ".gz")).read_bytes())):
        code = x[0].strip()
        p, m, cp = code[:2], code[2:6], code[7]
        i = int(cp == "P")
        try:
            v = int(float(x[4]))
            oi = int(float(x[6]))
            mid = float(x[9])
        except ValueError:
            continue
        count[p][i] += v
        count[p][i + 2] += oi
        if m not in ex:
            ex[m] = expiry(m, dates)
        groups[p].append(
            [
                code,
                ex[m],
                cp,
                float(code[9:]),
                mid,
                mid,
                oi,
                v,
                d,
                "M",
                float(x[8]) if x[8] != "null" else None,
            ]
        )
    return {
        p: [count[p], features(prices[under[p]][d][0], d, v, False, True)]
        for p, v in groups.items()
        if d in prices[under[p]]
    }


def compress(o):
    return base64.b64encode(
        gzip.compress(
            json.dumps(
                o, separators=(",", ":"), ensure_ascii=False, allow_nan=False
            ).encode(),
            6,
        )
    ).decode()


def unpack(x):
    return json.loads(gzip.decompress(base64.b64decode(x)))


def etfdata(p, spot):
    s, d, t, _ = spot[p]
    raw = [r for a in ROOT.glob("chain" + p + "*") for r in read(a) if r[8][:10] == d]
    return features(s, d, raw, True)


def generate():
    px = {k: read(ROOT / k) for k in markets}
    dates = set(px["sh000016"])
    latest = max(dates)
    spot = read(ROOT / "spot")
    for d in sorted(dates, reverse=True):
        path = ROOT / ("sum" + d)
        if not (ROOT / ("cf" + d + ".gz")).exists() or (path.exists() and d != latest):
            continue
        raw = cffdata(d, px, dates)
        save(path, {p: [r, obj["metrics"]] for p, (r, obj) in raw.items()})
        if d == latest:
            for p, (r, obj) in raw.items():
                save(ROOT / ("snapshot" + p), obj)
    for p in under:
        if p.isdigit() and p in spot:
            save(ROOT / ("snapshot" + p), etfdata(p, spot))


def assemble():
    px = {k: read(ROOT / k) for k in markets}
    data = {p: {} for p in under}
    dates = sorted(px["sh000016"])
    for d in dates:
        for e in ("sh", "sz"):
            for p, r in read(ROOT / (e + d)).items():
                data[p][d] = [r, {}]
        for p, v in read(ROOT / ("sum" + d)).items():
            data[p][d] = v
    snaps = {p: read(ROOT / ("snapshot" + p)) for p in under}
    for p, z in snaps.items():
        if z and z["date"] in data[p]:
            data[p][z["date"]][1].update(z["metrics"])
        print(p, len(data[p]), len(z.get("rows", [])), z.get("metrics"))
    return dict(prices=px, history=data, snap=snaps)


if __name__ == "__main__":
    generate()
    save(Path("bundle.json"), assemble())
