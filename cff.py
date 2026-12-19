from history import *
import re, gzip


def cff_month(m):
    days = [
        d
        for d in json.loads((ROOT / "sh000016").read_text())
        if d.startswith(m) and not (ROOT / ("cf" + d + ".gz")).exists()
    ]
    if not days:
        return

    def write(d, content):
        data = content.decode("gb18030").splitlines()
        if "合约代码" not in data[0]:
            raise ValueError()
        rows = [
            r
            for r in csv.reader(data[1:])
            if len(r) >= 10
            and re.fullmatch("(IO|HO|MO)\\d{4}-[CP]-[0-9.]+", r[0].strip())
        ]
        if rows:
            (ROOT / ("cf" + d + ".gz")).write_bytes(
                gzip.compress(json.dumps(rows).encode())
            )

    key = m.replace("-", "")
    if m < str(now().date())[:7]:
        try:
            z = zipfile.ZipFile(
                io.BytesIO(
                    get(
                        f"http://www.cffex.com.cn/sj/historysj/{key}/zip/{key}.zip",
                        timeout=50,
                    ).content
                )
            )
            for d in days:
                name = d.replace("-", "") + "_1.csv"
                if name in z.namelist():
                    write(d, z.read(name))
            print(m, len(z.namelist()), flush=True)
            return
        except Exception as e:
            print(m, str(e)[:75], flush=True)
            return
    for d in reversed(days):
        try:
            write(
                d,
                get(
                    f"http://www.cffex.com.cn/sj/hqsj/rtj/{key}/{d[-2:]}/{key}{d[-2:]}_1.csv"
                ).content,
            )
        except Exception as e:
            print(d, str(e)[:65])


if __name__ == "__main__":
    with cf.ThreadPoolExecutor(4) as e:
        list(
            e.map(
                cff_month,
                sorted(
                    set(d[:7] for d in json.loads((ROOT / "sh000016").read_text())),
                    reverse=True,
                ),
            )
        )
