from build import *
from engine import interp


def surface(d, rows):
    out = {}
    a = defaultdict(lambda: defaultdict(list))
    for m, cp, k, de, iv in rows:
        if 0 < abs(de) < 1 and 0.001 < iv < 3:
            a[m][cp].append((abs(de), iv))
    for m, grid in a.items():
        y, mo = 2000 + int(m[:2]), int(m[2:])
        t = dt.date(y, mo, 22)
        t += dt.timedelta(days=(2 - t.weekday()) % 7)
        n = (t - dt.date.fromisoformat(d)).days
        if n <= 0:
            continue
        term = {}
        for x in [10, 25, 50]:
            c, p = [interp(grid[j], x / 100) for j in "CP"]
            if c and p:
                term["s" + str(x) if x != 50 else "iv30"] = 100 * (
                    p - c if x != 50 else (p + c) / 2
                )
        out[n] = term
    result = {}
    for key in ["iv30", "s25", "s10"]:
        q = interp(
            [
                (n, r[key] ** 2 * n if key == "iv30" else r[key])
                for n, r in out.items()
                if key in r
            ],
            30,
        )
        if q != None:
            result[key] = round((q / 30) ** 0.5 if key == "iv30" else q, 4)
    return result


def pack():
    data = assemble()
    for path in ROOT.glob("surf*"):
        d = path.name[4:]
        for p, g in read(path).items():
            if p in under and d in data["history"][p] and d != data["snap"][p]["date"]:
                data["history"][p][d][1].update(surface(d, g))
    # Store the display snapshot and inputs for the research curves only.
    for px in data["prices"].values():
        for d, a in px.items():
            px[d] = a[:2]
    for obj in data["snap"].values():
        for row in obj["rows"]:
            row[-1] = None
    for p, z in data["snap"].items():
        if not p.isdigit():
            continue
        raw = [
            r
            for path in ROOT.glob("chain" + p + "*")
            for r in read(path)
            if r[8][:10] == z["date"]
        ]
        if not z["date"] in data["history"][p]:
            continue
        r, m = data["history"][p][z["date"]]
        z["reported"] = sum(r[2:])
        z["vendor"] = sum(row[6] for row in raw)
        if z["vendor"] != z["reported"]:
            m.pop("g", None)
    save(Path("bundle.json"), data)
    from research import series

    result = {
        p: series(data["prices"][k], data["history"][p]) for p, k in under.items()
    }
    Path("market.b64").write_text(compress({"markets": markets, "series": result}))
    Path("seed.b64").write_text(compress(data))


if __name__ == "__main__":
    pack()
