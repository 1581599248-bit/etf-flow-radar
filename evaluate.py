"""Descriptive out-of-sample diagnostics. No PnL claims."""

from build import *
import numpy as np


def rank(x):
    from collections import defaultdict

    ranks = defaultdict(list)
    for i, k in enumerate(sorted(x)):
        ranks[k].append(i)
    m = {k: sum(t) / len(t) for k, t in ranks.items()}
    return [m[k] for k in x]


def check(a, h):
    raw = []
    distinct = []
    end = -1
    for i, z in enumerate(a[:-h]):
        key = "od" + str(h)
        if key not in z:
            continue
        r = 100 * (a[i + h]["x"] / a[i + 1]["open"] - 1)
        raw.append((z[key], r))
        if i >= end and abs(z[key]) >= 20:
            distinct.append((z[key], r))
            end = i + h
    if len(raw) < 30:
        return ["—"] * 6
    f, y = zip(*raw)
    ic = np.corrcoef(f, y)[0, 1]
    ric = np.corrcoef(rank(f), rank(y))[0, 1]
    return [
        len(raw),
        f"{ic:.3f}",
        f"{ric:.3f}",
        len(distinct),
        f"{np.mean([s*r>0 for s,r in distinct])*100:.1f}%" if distinct else "—",
        f"{np.mean(np.array(y)>0)*100:.1f}%",
    ]


if __name__ == "__main__":
    d = unpack(Path("market.b64").read_text())["series"]
    print(
        """# 数据覆盖与方向检验

数据更新至 """
        + max(r["d"] for r in d["IO"])
        + """。下表中统计日为交易所成交、持仓均有效的交易日。IV 和评分分别计算，覆盖并不相同。

|指数|期权|起始日|统计日|30 日 IV|5 日方向线|
|---|---|---|---:|---:|---:|"""
    )
    for p, a in d.items():
        t = [r for r in a if "pcr" in r]
        print(
            "|"
            + "|".join(
                map(
                    str,
                    [
                        markets[under[p]][0],
                        p,
                        t[0]["d"],
                        len(t),
                        sum("iv30" in x for x in a),
                        sum("od5" in x for x in a),
                    ],
                )
            )
            + "|"
        )
    print("""
## 滚动样本外表现

IC 为评分与未来收益的相关系数。Rank IC 为两者秩相关系数。收益从信号次日开盘算至第 N 个交易日收盘。全部预测有重叠，方向命中率只统计绝对分值至少 20 且持有窗口去重的事件。基准为所有可评分日的上涨比例，样本口径不同，不用于直接计算超额。未扣交易成本，未处理多重检验，不代表可交易回报。

|合约|持有日|预测数|IC|Rank IC|去重事件|方向命中率|基准上涨比例|
|---|---:|---:|---:|---:|---:|---:|---:|""")
    for p, a in d.items():
        for h in (1, 3, 5, 20):
            print("|" + "|".join(map(str, [p, h, *check(a, h)])) + "|")
    print("""
若 IC 为负或接近零，历史排序未显示稳定正向预测价值。不要将方向线解读为下单信号。""")
