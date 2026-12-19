from history import *


def run(d):
    url = (
        "https://query.sse.com.cn/commonQuery.do?isPagination=false&trade_date="
        + d.replace("-", "")
        + "&sqlId=SSE_ZQPZ_YSP_GGQQZSXT_YSHQ_QQFXZB_DATE_L&contractSymbol="
    )
    try:
        a = get(url, "https://www.sse.com.cn/", 30).json()["result"]
        rows = defaultdict(list)
        for x in a:
            code = x["CONTRACT_ID"]
            if code[11] == "M" and x["TRADE_DATE"] == d:
                try:
                    rows[code[:6]].append(
                        [
                            code[7:11],
                            code[6],
                            float(code[12:]) / 1000,
                            float(x["DELTA_VALUE"]),
                            float(x["IMPLC_VOLATLTY"]),
                        ]
                    )
                except:
                    pass
        if rows:
            save(ROOT / ("surf" + d), rows)
    except Exception as e:
        print(d, str(e)[:60], flush=True)


from collections import defaultdict

if __name__ == "__main__":
    with cf.ThreadPoolExecutor(4) as e:
        list(
            e.map(
                run,
                sorted(json.loads((ROOT / "sh000016").read_text()), reverse=True)[:270],
            )
        )
