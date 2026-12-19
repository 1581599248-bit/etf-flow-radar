from history import *
import re, calendar


def hq(syms):
    text = get(
        "https://hq.sinajs.cn/list=" + ",".join(syms),
        "https://stock.finance.sina.com.cn/",
    ).content.decode("gb18030", "replace")
    return {
        k: v.split(",") for k, v in re.findall(r'hq_str_(\w+)="([^"]+)"', text) if v
    }


def spots():
    syms = list(markets) + [
        ("sz" if k.startswith("1") else "sh") + k for k in under if k.isdigit()
    ]
    out = {
        k if k in markets else k[2:]: [float(v[3]), v[30], v[31], float(v[2])]
        for k, v in hq(syms).items()
        if len(v) > 31 and float(v[3]) > 0
    }
    if out:
        save(ROOT / "spot", out)
    return out


def months(p, d):
    a = []
    for i in range(13):
        y, m = divmod(d.year * 12 + d.month - 1 + i, 12)
        m += 1
        if len(a) >= (2 if p.isdigit() else 3) and m % 3:
            continue
        cal = calendar.Calendar().monthdatescalendar(y, m)
        t = [
            r[2 if p.isdigit() else 4]
            for r in cal
            if r[2 if p.isdigit() else 4].month == m
        ][3 if p.isdigit() else 2]
        if t >= d - dt.timedelta(days=6):
            a.append(f"{y%100:02}{m:02}")
    return a[: 5 if p.isdigit() else 7]


def chain(job):
    p, m = job
    try:
        rows = []
        if p.isdigit():
            ids = sorted(
                set(
                    x
                    for g in hq(["OP_UP_" + p + m, "OP_DOWN_" + p + m]).values()
                    for x in g
                    if re.fullmatch("CON_OP_[0-9]+", x)
                )
            )
            for i in range(0, len(ids), 55):
                for code, v in hq(ids[i : i + 55]).items():
                    if (
                        len(v) < 47
                        or v[36] != p
                        or v[45] not in ["C", "P"]
                        or v[46][2:7].replace("-", "") != m
                    ):
                        continue
                    rows.append(
                        [
                            code[7:],
                            v[46],
                            v[45],
                            float(v[7]),
                            float(v[1]),
                            float(v[3]),
                            int(v[5]),
                            int(v[41]),
                            v[32],
                            v[43],
                            float(v[2]),
                        ]
                    )
        else:
            a = get(
                "https://stock.finance.sina.com.cn/futures/api/openapi.php/OptionService.getOptionData?type=futures&product="
                + p.lower()
                + "&exchange=cffex&pinzhong="
                + p.lower()
                + m
            ).json()["result"]["data"]
            assert a["info"]["relate"] == under[p]
            for v in a["up"] + a["down"]:
                code = v[-1].upper()
                if code.startswith(p + m):
                    rows.append(
                        [
                            code,
                            a["info"]["expire_date"],
                            code[6],
                            float(code[7:]),
                            float(v[1]) if v[1] != "-" else 0,
                            float(v[3]) if v[3] != "-" else 0,
                            int(v[5]),
                            None,
                            None,
                            "M",
                            float(v[2]) if v[2] != "-" else None,
                        ]
                    )
        if rows:
            save(ROOT / ("chain" + p + m), rows)
        return p, m, len(rows)
    except Exception as e:
        return p, m, str(e)[:60]


def collect(front=False):
    s = spots()
    print(s, flush=True)
    jobs = [
        (p, m) for p in under for m in months(p, now().date())[: (2 if front else 7)]
    ]
    with cf.ThreadPoolExecutor(5) as e:
        for r in e.map(chain, jobs):
            print(r, flush=True)


if __name__ == "__main__":
    collect()
