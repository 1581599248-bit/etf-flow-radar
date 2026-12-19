import requests, os, csv, json, io, zipfile, time, datetime as dt, concurrent.futures as cf
from pathlib import Path
from zoneinfo import ZoneInfo

now = lambda: dt.datetime.now(ZoneInfo("Asia/Shanghai"))
ROOT = Path(os.getenv("CACHE_DIR", "cache"))
ROOT.mkdir(exist_ok=True)
markets = {
    "sh000016": ["上证50", "HO", "510050"],
    "sh000300": ["沪深300", "IO", "510300", "159919"],
    "sz399006": ["创业板指", "159915"],
    "sh000688": ["科创50", "588000", "588080"],
    "sh000905": ["中证500", "510500", "159922"],
    "sh000852": ["中证1000", "MO"],
}
under = {p: k for k, v in markets.items() for p in v[1:]}


def get(url, ref="https://finance.sina.com.cn/", timeout=17):
    for j in range(2):
        try:
            r = requests.get(
                url,
                headers={"Referer": ref, "User-Agent": "Mozilla/5.0"},
                timeout=timeout,
            )
            r.raise_for_status()
            return r
        except requests.RequestException:
            if j:
                raise
            time.sleep(1)


def save(path, obj):
    import threading

    tmp = path.with_suffix("." + str(threading.get_ident()) + ".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False))
    tmp.replace(path)


def prices(k):
    day = now().date()
    url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={k},day,{day-dt.timedelta(days=1990)},{day},1580,qfq"
    a = get(url).json()["data"][k]["day"]
    out = {
        d[0]: [float(d[2]), float(d[1]), float(d[3]), float(d[4])]
        for d in a
        if float(d[2]) > 0
    }
    if len(out) > 500:
        save(ROOT / k, out)
    print(k, len(out), min(out), max(out), flush=True)


def daily(key):
    ex, d = key
    path = ROOT / (ex + d)
    if path.exists():
        return
    try:
        if ex == "sh":
            url = (
                "https://query.sse.com.cn/commonQuery.do?isPagination=false&sqlId=COMMON_SSE_ZQPZ_YSP_QQ_SJTJ_MRTJ_CX&tradeDate="
                + d.replace("-", "")
            )
            a = get(url, "https://www.sse.com.cn/").json()["result"]
            rows = {
                x["SECURITY_CODE"]: [
                    x[f]
                    for f in (
                        "CALL_VOLUME",
                        "PUT_VOLUME",
                        "LEAVES_CALL_QTY",
                        "LEAVES_PUT_QTY",
                    )
                ]
                for x in a
                if x["TRADE_DATE"] == d
            }
        else:
            url = (
                "http://www.szse.cn/api/report/ShowReport/data?SHOWTYPE=JSON&CATALOGID=ysprdzb&TABKEY=tab1&txtQueryDate="
                + d
            )
            try:
                a = get(
                    url.replace("http:", "https:"),
                    "https://www.szse.cn/market/option/day/index.html",
                    7,
                ).json()[0]["data"]
            except Exception:
                a = get(
                    url, "https://www.szse.cn/market/option/day/index.html", 10
                ).json()[0]["data"]
            for x in a:
                n = lambda key: int(str(x[key]).replace(",", ""))
                if n("rccjl") + n("rpcjl") != n("cjl") or n("wpcrchys") + n(
                    "wpcrphys"
                ) != n("wpchyzs"):
                    raise ValueError("exchange totals mismatch")
            rows = {
                x["bddm"]: [x[f] for f in ("rccjl", "rpcjl", "wpcrchys", "wpcrphys")]
                for x in a
            }
        if rows:
            save(
                path,
                {
                    k: [int(str(a).replace(",", "")) for a in v]
                    for k, v in rows.items()
                    if k in under
                },
            )
    except Exception as e:
        print(ex, d, str(e)[:50], flush=True)
    time.sleep(0.35)


if __name__ == "__main__":
    with cf.ThreadPoolExecutor(5) as e:
        list(e.map(prices, markets))
        days = sorted(json.loads((ROOT / "sh000016").read_text()), reverse=True)
        list(e.map(daily, [(ex, d) for d in days for ex in ("sh", "sz")]))
