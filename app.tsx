import {
  readState,
  rank,
  bucket,
  comparable,
  coverage,
  events,
} from "./insights.mjs";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import * as ec from "echarts";
import "./style.css";
const tabs = [
  "市场总览",
  "方向研判",
  "Gamma 地图",
  "波动预警",
  "成交持仓",
  "关键点位",
  "背离雷达",
  "历史检验",
  "数据中心",
];
const labels: any = {
  chg: "指数日涨跌 (%)",
  od5: "5 日方向线",
  od1: "1 日方向线",
  od3: "3 日方向线",
  od20: "20 日方向线",
  pcr: "成交量 PCR",
  oi: "持仓量 PCR",
  iv30: "30 日 IV (%)",
  iv7: "7 日 IV (%)",
  iv60: "60 日 IV (%)",
  iv90: "90 日 IV (%)",
  s25: "25Δ 偏斜 (百分点)",
  s10: "10Δ 偏斜 (百分点)",
  g: "Gamma 规模 (亿元)",
  rv5: "5 日 RV (%)",
  rv10: "10 日 RV (%)",
  rv20: "20 日 RV (%)",
  rv60: "60 日 RV (%)",
  gap: "IV30 − RV20 (百分点)",
  c: "认购成交 (张)",
  p: "认沽成交 (张)",
  co: "认购持仓 (张)",
  po: "认沽持仓 (张)",
};
const f = (v: any, n = 2) =>
  Number.isFinite(v)
    ? v.toLocaleString("en-US", {
        minimumFractionDigits: n,
        maximumFractionDigits: n,
      })
    : "—";
const signed = (v, n = 2) => (v == null ? "—" : (v > 0 ? "+" : "") + f(v, n));
const pct = (v) => (v == null ? "—" : signed(v) + "%");
const dir = (v) =>
  v == null
    ? "样本不足"
    : v >= 60
      ? "明显偏多"
      : v >= 20
        ? "偏多"
        : v <= -60
          ? "明显偏空"
          : v <= -20
            ? "偏空"
            : "中性";
const color = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
const mean = (a) => (a.length ? a.reduce((s, n) => s + n, 0) / a.length : null);
function quant(a, q) {
  let b = [...a].sort((a, b) => a - b);
  if (!b.length) return null;
  const idx = (b.length - 1) * q,
    lo = Math.floor(idx);
  return b[lo] + (idx - lo) * (b[Math.ceil(idx)] - b[lo]);
}
function csv(name, rows) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function Table({ heads, rows, click = null, active = -1 }: any) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              className={
                (active === i ? "selected " : "") + (click ? "click" : "")
              }
              onClick={() => click?.(i)}
            >
              {r.map((a, j) => (
                <td key={j}>{a ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>这个时段暂无可用记录。</p>}
    </div>
  );
}
function Plot({
  x,
  lines,
  bars = false,
  dual = false,
  limit = false,
  title,
}: any) {
  const ref = useRef(null),
    chart = useRef<any>(null);
  useEffect(() => {
    let c = ec.init(ref.current);
    chart.current = c;
    let obs = new ResizeObserver(() => c.resize());
    obs.observe(ref.current);
    c.setOption({
      animation: false,
      color: ["#2558b0", "#dc8328", "#008c84", "#9974b1"],
      grid: { left: 8, right: 10, top: 38, bottom: 48, containLabel: true },
      legend: {
        left: 5,
        top: 0,
        icon: "roundRect",
        itemHeight: 4,
        itemWidth: 16,
        textStyle: { color: "#526582", fontSize: 11 },
      },
      tooltip: {
        trigger: "axis",
        confine: true,
        axisPointer: { type: "cross" },
        valueFormatter: (v) => f(v, 2),
      },
      xAxis: {
        type: "category",
        data: x,
        boundaryGap: bars,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: "#71839e", hideOverlap: true, fontSize: 10 },
      },
      yAxis: Array.from({ length: dual ? 2 : 1 }, (_, i) => ({
        type: "value",
        scale: !bars,
        splitNumber: 4,
        axisLabel: { color: i ? "#b36a20" : "#61738c", fontSize: 10 },
        splitLine: {
          show: !i,
          lineStyle: { color: "#e7edf4", type: "dashed" },
        },
        ...(limit && i ? { min: -100, max: 100 } : {}),
      })),
      dataZoom: [
        { type: "inside" },
        {
          type: "slider",
          height: 16,
          bottom: 5,
          showDetail: false,
          borderColor: "transparent",
          fillerColor: "#275caa14",
          brushSelect: false,
        },
      ],
      series: lines.map(([name, data], i) => ({
        name,
        data,
        type: bars ? "bar" : "line",
        showSymbol: data.filter((n) => n != null).length < 5,
        symbolSize: 6,
        connectNulls: false,
        lineStyle: { width: 2 },
        yAxisIndex: dual && i ? 1 : 0,
        markLine:
          limit && i
            ? {
                silent: true,
                symbol: "none",
                label: { show: false },
                data: [{ yAxis: 0 }],
              }
            : undefined,
        areaStyle:
          i || bars
            ? undefined
            : {
                color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "#4079c920" },
                  { offset: 1, color: "#4079c901" },
                ]),
              },
      })),
    });
    return () => {
      obs.disconnect();
      c.dispose();
    };
  }, [JSON.stringify([x, lines, bars, dual, limit])]);
  return (
    <>
      <div className="plot" ref={ref} />
      <div className="tools">
        <button
          onClick={() => {
            let a = document.createElement("a");
            a.download = title + ".png";
            a.href = chart.current.getDataURL({
              pixelRatio: 3,
              backgroundColor: "#fff",
            });
            a.click();
          }}
        >
          导出 PNG
        </button>
        <button
          onClick={() =>
            csv(title, [
              ["日期或行权价", ...lines.map((l) => l[0])],
              ...x.map((t, i) => [t, ...lines.map((l) => l[1][i])]),
            ])
          }
        >
          下载 CSV
        </button>
        <button onClick={() => ref.current.requestFullscreen?.()}>全屏</button>
      </div>
    </>
  );
}
function diagnostics(a, h = 5) {
  const pairs = [];
  for (let i = 0; i + h < a.length; i++) {
    const v = a[i]["od" + h];
    if (v == null || !a[i + 1].open) continue;
    pairs.push([v, 100 * (a[i + h].x / a[i + 1].open - 1), i]);
  }
  const x = mean(pairs.map((v) => v[0])),
    y = mean(pairs.map((v) => v[1]));
  let xx = 0,
    yy = 0,
    xy = 0,
    hit = 0,
    n = 0,
    end = -1;
  for (let [v, r, i] of pairs) {
    xx += (v - x) ** 2;
    yy += (r - y) ** 2;
    xy += (v - x) * (r - y);
    if (i >= end && Math.abs(v) >= 20) {
      n++;
      end = i + h;
      if (v * r > 0) hit++;
    }
  }
  return {
    ic: pairs.length >= 30 && xx * yy ? xy / Math.sqrt(xx * yy) : null,
    hit: n ? (hit / n) * 100 : null,
    n,
    count: pairs.length,
  };
}
function Quality({ a }) {
  let results = [1, 3, 5, 20].map((h) => [h, diagnostics(a, h)]);
  return (
    <section>
      <h2>方向线有多准</h2>
      <p>
        IC
        衡量方向评分与之后指数收益的相关性。接近零表示线性关系弱，负值表示样本中方向相反。
      </p>
      <Table
        heads={["周期", "有效预测", "IC", "去重事件", "方向命中率"]}
        rows={results.map(([h, r]: any) => [
          h + " 日",
          r.count,
          f(r.ic, 3),
          r.n,
          r.n ? f(r.hit, 1) + "%" : "—",
        ])}
      />
      <p className="note">
        IC 使用全部已实现的预测。命中率仅统计绝对评分至少 20
        的信号，持有期间不重复计入。未扣费，历史结果不保证未来表现。
      </p>
    </section>
  );
}
function Styles({ keys, markets, series, as }) {
  const [pair, toggle] = useState("1,5");
  const [i, j] = pair.split(",").map(Number);
  const get = (t) => series[markets[keys[t]][1]].filter((o) => o.d <= as);
  const aa = get(i),
    bb = get(j),
    map = new Map(bb.map((o) => [o.d, o])),
    data = aa
      .slice(-120)
      .map((t) => [t, map.get(t.d)])
      .filter((r) => r[1]);
  const name = (t) => markets[keys[t]][0];
  const first = data[0],
    last = data.at(-1);
  const path = (q, k) => 100 * (q[k].x / first[k].x - 1);
  let dev = last ? path(last, 0) - path(last, 1) : null;
  return (
    <section>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2>
          风格比较 · {last?.[0].d} · {data.length} 个共同交易日
        </h2>
        <select value={pair} onChange={(e) => toggle(e.target.value)}>
          {["0,1", "1,5", "1,2", "2,3", "4,5"].map((p) => {
            let [u, v] = p.split(",");
            return (
              <option key={p} value={p}>
                {name(u)} / {name(v)}
              </option>
            );
          })}
        </select>
      </div>
      {last && (
        <>
          <Plot
            title="风格比较"
            x={data.map((q) => q[0].d)}
            lines={[
              [name(i) + " 累计收益 (%)", data.map((q) => path(q, 0))],
              [name(j) + " 累计收益 (%)", data.map((q) => path(q, 1))],
            ]}
          />
          <Table
            heads={["指数", "方向分", "IV 分位", "偏斜分位", "成交 PCR 分位"]}
            rows={[i, j].map((t, l) => [
              name(t),
              signed(last[l].od5, 1),
              f(
                rank(
                  get(t),
                  get(t).findIndex((x) => x.d === last[l].d),
                  "iv30",
                ),
                1,
              ),
              f(
                rank(
                  get(t),
                  get(t).findIndex((x) => x.d === last[l].d),
                  "s25",
                ),
                1,
              ),
              f(
                rank(
                  get(t),
                  get(t).findIndex((x) => x.d === last[l].d),
                  "pcr",
                ),
                1,
              ),
            ])}
          />
          <p className="note">
            {name(i)} 相比 {name(j)} 区间收益差 {signed(dev)}{" "}
            个百分点。分位按各品种此前最多 250 日有效样本计算，不做跨标的绝对 IV
            排名。
          </p>
        </>
      )}
    </section>
  );
}

function Validation({ a, metric, flag = "" }) {
  const [h, setH] = useState(5);
  let z = a.at(-1),
    v = z?.[metric],
    score = metric.startsWith("od");
  if (!flag && v == null)
    return (
      <section>
        当前指标缺少有效数据，未生成条件统计。可选择成交量 PCR 等指标。
      </section>
    );
  const band = bucket(rank(a, a.length - 1, metric));
  if (!flag && !score && !band)
    return (
      <section>
        <h2>条件收益检验</h2>此前可比值不足 30 个，无法进行分位回测。
      </section>
    );
  let triggers = a.map((b, i) => {
    if (flag) return events(a, i)[flag];
    if (b[metric] == null) return false;
    if (score) return dir(b[metric]) === dir(v);
    return bucket(rank(a, i, metric)) === band;
  });
  function runs(n, filtered = true) {
    let end = -1,
      r = [];
    for (let i = 0; i + n < a.length; i++) {
      if (i < end || (filtered && !triggers[i])) continue;
      if (flag && events(a, i)[flag] == null) continue;
      if (
        !filtered &&
        !flag &&
        (score ? a[i][metric] == null : rank(a, i, metric) == null)
      )
        continue;
      const entry = a[i + 1].open;
      if (!entry) continue;
      const path = a
        .slice(i + 1, i + n + 1)
        .map((b) => 100 * (b.x / entry - 1));
      r.push({
        i,
        d: a[i].d,
        r: path.at(-1),
        max: Math.max(...path, 0),
        min: Math.min(...path, 0),
      });
      end = i + n;
    }
    return r;
  }
  const cases = runs(h),
    headers = [
      "持有期",
      "去重样本",
      "上涨比例",
      "95% 区间",
      "平均收益",
      "中位收益",
      "基准次数",
      "基准均值",
      "超额",
      "最差路径",
    ];
  const rows = [1, 3, 5, 10, 20].map((n) => {
    let r = runs(n),
      u = r.map((b) => b.r),
      m = mean(u),
      ref = runs(n, false),
      base = mean(ref.map((b) => b.r));
    const N = u.length,
      w = u.filter((v) => v > 0).length / N,
      z = 1.96,
      j = 1 + (z * z) / N,
      mid = (w + (z * z) / (2 * N)) / j,
      half = (z * Math.sqrt((w * (1 - w)) / N + (z * z) / (4 * N * N))) / j;
    return [
      n + " 日",
      u.length,
      N < 30 ? "样本不足" : N ? f(100 * w, 1) + "%" : "—",
      N >= 30
        ? f(100 * (mid - half), 1) + "–" + f(100 * (mid + half), 1) + "%"
        : "—",
      pct(m),
      pct(quant(u, 0.5)),
      ref.length,
      pct(base),
      pct(m == null || base == null ? null : m - base),
      pct(
        quant(
          r.map((b) => b.min),
          0,
        ),
      ),
    ];
  });
  let sample = cases.filter((b) => b.i >= 20 && b.i + 20 < a.length),
    axis = Array.from({ length: 41 }, (_, i) => i - 20);
  return (
    <section>
      <h2>条件收益检验</h2>
      <p>
        {flag ||
          labels[metric] +
            (score
              ? " · " + dir(v)
              : " · 当日" + band + "组（前 250 日有效值的 20、80 百分位分组）")}
        。本表不筛选现货趋势，与总览的相似行情分开统计。少于 30
        次不展示上涨比例。从下一交易日开盘到第 N
        日收盘，按持有期去重。信号和基准分别按相同持有期去重，基准仅限能计算该指标或事件的日期，未扣费。
      </p>
      <Table heads={headers} rows={rows} />
      <p className="note">
        {cases.length < 30
          ? "去重样本偏少，统计结果仅供观察。"
          : "历史表现不代表未来收益。"}
        上涨比例区间按 Wilson 法估计，未校正序列相关。最差路径按每日收盘计算。
      </p>
      <div className="flex items-center justify-between">
        <h3>历史路径及样本</h3>
        <select value={h} onChange={(e) => setH(+e.target.value)}>
          {[1, 3, 5, 10, 20].map((n) => (
            <option key={n} value={n}>
              {n} 日去重
            </option>
          ))}
        </select>
      </div>
      {sample.length > 0 && (
        <>
          <p>
            信号日收盘归一至 100，仅计前后各有 20 日的 {sample.length} 个事件。
          </p>
          <Plot
            title="历史路径"
            x={axis.map((i) => "T" + signed(i, 0))}
            lines={[
              [0.5, "中位数"],
              [0.25, "25%"],
              [0.75, "75%"],
            ].map(([q, l]) => [
              l,
              axis.map((j) =>
                quant(
                  sample.map((b) => (100 * a[b.i + j].x) / a[b.i].x),
                  q,
                ),
              ),
            ])}
          />
        </>
      )}
      <details>
        <summary>查看每次信号及收益</summary>
        <Table
          heads={["信号日", "收益", "最大有利", "最大不利"]}
          rows={cases
            .reverse()
            .map((b) => [b.d, pct(b.r), pct(b.max), pct(b.min)])}
        />
      </details>
    </section>
  );
}
function Scenario({ z, t, rows, idx }) {
  const [bump, tune] = useState(0);
  if (!z.settled || !t.f || !t.valid) return null;
  const x = Array.from({ length: 41 }, (_, i) => 1 + (i - 20) * 0.005);
  const curve = (u, volShift) => {
    let s = z.spot * u,
      F = t.f * u,
      T = t.n / 365;
    return rows.reduce((v, r) => {
      if (!r[6]) return v;
      const w = Math.max(0.001, r[6] + volShift / 100) * Math.sqrt(T);
      const d = Math.log(F / r[3]) / w + w / 2;
      return (
        v +
        (((F / s) * Math.exp(-0.015 * T - (d * d) / 2)) /
          Math.sqrt(2 * Math.PI) /
          (s * w)) *
          r[4] *
          100 *
          s *
          s *
          1e-10
      );
    }, 0);
  };
  return (
    <details>
      <summary>价格情景 · Gamma 如何变化</summary>
      <p>
        固定持仓、剩余期限及远期比率，逐行权价保持原波动率或平移波动率，重新计算
        GEX。仅含本到期月，未假设做市商方向。
      </p>
      <select value={bump} onChange={(e) => tune(+e.target.value)}>
        {[-3, -1, 0, 1, 3].map((v) => (
          <option key={v} value={v}>
            IV {signed(v, 0)} 个百分点
          </option>
        ))}
      </select>
      <Plot
        title="Gamma 情景"
        x={x.map((u) => (idx * u).toFixed(0))}
        lines={[
          [bump ? "基准 (亿)" : "Gamma 规模 (亿)", x.map((u) => curve(u, 0))],
          ...(bump ? [["情景 (亿)", x.map((u) => curve(u, bump))]] : []),
        ]}
      />
      <p>
        净多 Gamma
        的动态对冲可能抑制波动，净空时则可能放大波动。公开持仓无法识别实际情景。
      </p>
    </details>
  );
}

function Distribution({ rows, ks, point, index }) {
  const levels = ks
    .map((k) => ({
      k,
      value: rows
        .filter((r) => r[3] === k)
        .reduce((n, r) => n + (r[point ? 4 : 12] || 0), 0),
    }))
    .sort((a, b) => b.value - a.value);
  const sum = levels.reduce((s, r) => s + r.value, 0);
  if (!sum) return null;
  const top = levels[0],
    around = (d) =>
      levels.find(
        (q) =>
          q.value > 0 &&
          (q.k - index) * d > 0 &&
          Math.abs(q.k / index - 1) <= 0.05,
      );
  const lo = around(-1),
    hi = around(1);
  return (
    <p className="note">
      所选到期月{point ? "持仓" : "Gamma"}最集中在 {f(top.k, 0)}{" "}
      点，占本期限有效合计的 {f((100 * top.value) / sum, 1)}%。现价上下 5% 内，
      {lo ? "下方最集中在 " + f(lo.k, 0) + " 点" : "下方暂无有效档位"}，
      {hi ? "上方最集中在 " + f(hi.k, 0) + " 点" : "上方暂无有效档位"}
      。观察收盘能否越过密集区。
    </p>
  );
}
function Chain({ z, point, index, name }) {
  const [exp, set] = useState("");
  if (!z?.rows?.length)
    return (
      <section>
        该日期没有可核实的逐合约快照。可查看日度统计或返回最新日期。
      </section>
    );
  let t = z.terms.find((x) => x.exp === exp) || z.terms[0],
    rows = z.rows.filter((r) => r[1] === t.exp),
    ks = [...new Set<number>(rows.map((r) => r[3]))].sort((a, b) => a - b);
  let sums = (side, col) =>
    ks.map((k) => {
      let v = rows.filter((r) => r[3] === k && r[2] === side && r[col] != null);
      return v.length ? v.reduce((s, r) => s + r[col], 0) : null;
    });
  let calls = sums("C", 4),
    puts = sums("P", 4),
    cost = ks.map((k) =>
      rows.reduce(
        (s, r) => s + r[4] * Math.max(0, (k - r[3]) * (r[2] === "C" ? 1 : -1)),
        0,
      ),
    );
  let peak = ks[cost.indexOf(Math.min(...cost))],
    ref = (k) => (index * k) / z.spot;
  return (
    <section>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2>
          {point ? "持仓分布" : "Gamma 分布"} · {name}
        </h2>
        <select value={t.exp} onChange={(e) => set(e.target.value)}>
          {z.terms.map((x) => (
            <option key={x.exp}>{x.exp}</option>
          ))}
        </select>
      </div>
      <p>
        {z.date}　{z.settled ? "中金所结算价" : "新浪期权买卖中价"}　标的{" "}
        {f(z.spot, 3)}　有效定价 {t.valid}/{t.count}　全部期限剔除调整合约{" "}
        {z.excluded} 份
      </p>
      {z.intraday && <p className="warn">盘中持仓未结算，仅作观察。</p>}
      {!z.intraday && z.reported !== z.vendor && (
        <p className="warn">
          持仓待核 · 交易所 {f(z.reported, 0)} 张，行情源 {f(z.vendor, 0)}{" "}
          张。以下为行情源分布，仅作核对，不推导交易点位。
        </p>
      )}
      <Plot
        title={name + "结构"}
        x={ks}
        bars
        lines={
          point
            ? [
                ["认购持仓 (张)", calls],
                ["认沽持仓 (张)", puts],
              ]
            : [
                ["认购 GEX (亿元)", sums("C", 12)],
                ["认沽 GEX (亿元)", sums("P", 12)],
              ]
        }
      />
      <p className="note">
        {z.intraday
          ? "盘中合约缺少已核验的结算数据。"
          : z.reported !== z.vendor
            ? "持仓不一致，暂不输出关键位和对冲规模判断。"
            : point
              ? "标准合约到期内在价值总和最低的行权价为 " +
                f(peak, 3) +
                "。持仓密集区仅供观察，不能确认支撑或压力。"
              : "两侧均按多头 Gamma 计量，代表标的变化 1% 时的对冲名义额变化规模。持仓方向未知，不计算净 Gamma 和翻转点。"}
      </p>
      {z.settled && (
        <Distribution rows={rows} ks={ks} point={point} index={index} />
      )}
      {!z.intraday && z.reported === z.vendor && (
        <Table
          heads={["方向", "行权价", "指数参考值", "距现价", "持仓量 (张)"]}
          rows={["认购", "认沽"].flatMap((side, i) =>
            ks
              .map((k, j) => [
                side,
                f(k, 3),
                f(ref(k)),
                pct((k / z.spot - 1) * 100),
                [calls, puts][i][j],
              ])
              .sort((a, b) => +b[4] - +a[4])
              .slice(0, 3),
          )}
        />
      )}
      <p>
        {z.settled
          ? "按认购和认沽分别列出持仓前三档。"
          : "ETF 行权价以元计，不能直接当成指数点位。"}
      </p>
      {!point && <Scenario z={z} t={t} rows={rows} idx={index} />}
      <details>
        <summary>期限结构与平值跨式成本</summary>
        <Table
          heads={[
            "到期日",
            "剩余天数",
            "平值 IV %",
            "偏斜 25Δ",
            "跨式成本",
            "绝对 Delta 成交额 (亿)",
          ]}
          rows={z.terms.map((v) => [
            v.exp,
            v.n,
            f(v.iv),
            signed(v.s25),
            f(v.straddle, 4),
            f(v.nom),
          ])}
        />
        <p>
          跨式成本按最接近平价远期的行权价取认购与认沽之和。Delta
          成交额按可定价合约估算，无主动买卖方向。
        </p>
      </details>
      <details>
        <summary>合约明细 · 单击展开</summary>
        <Table
          heads={[
            "合约",
            "行权价",
            "持仓",
            "成交",
            "IV %",
            "Delta",
            "Gamma",
            "Vega",
            "Theta",
            "Rho",
            "GEX 亿",
          ]}
          rows={rows.map((r) => [
            r[0],
            r[3],
            r[4],
            r[5],
            r[6] != null ? f(r[6] * 100) : "—",
            ...r.slice(7, 13).map((v) => f(v, 5)),
          ])}
        />
      </details>
    </section>
  );
}
function Intraday({ p }) {
  const [z, set] = useState<any>({});
  useEffect(() => {
    let ok = true;
    const get = () =>
      fetch("/api/chain/" + p + "?intraday=true")
        .then((r) => r.json())
        .then((v) => {
          if (ok) set(v);
        })
        .catch(() => set({}));
    get();
    let t = setInterval(get, 15000);
    return () => {
      ok = false;
      clearInterval(t);
    };
  }, [p]);
  if (!z.rows)
    return (
      <p className="warn">等候盘中期权链。下方为收盘研究，未替代为实时数据。</p>
    );
  return (
    <section>
      <h2>
        盘中观察 · {p}{" "}
        <small>
          抓取 {z.retrieved.slice(11, 19)}　
          {z.quote
            ? "最新合约时间 " + z.quote.slice(11)
            : "行情源未提供逐笔时间"}
        </small>
      </h2>
      <p>
        30 日 IV {f(z.metrics.iv30)}%　25Δ 偏斜 {signed(z.metrics.s25)}{" "}
        个百分点　有效定价 {z.terms.reduce((s, v) => s + v.valid, 0)} 份
      </p>
      {z.tape.length > 1 && (
        <Plot
          title="盘中波动"
          x={z.tape.map((r) => r[0])}
          lines={[
            ["指数", z.tape.map((r) => r[1])],
            ["IV30 (%)", z.tape.map((r) => r[2])],
          ]}
          dual
        />
      )}
      <details>
        <summary>盘中合约与成交参考</summary>
        <Chain point={false} name={p} index={z.reference} z={z} />
      </details>
    </section>
  );
}
function outlook(b, s) {
  if (s.trend == null) return "不足 21 个收盘价，无法比较前期区间。";
  const pos = b.x > s.ma ? "上方" : b.x < s.ma ? "下方" : "附近";
  const action =
    s.label === "横盘"
      ? "方向尚未确认。"
      : s.trigger === "突破前高"
        ? "已越过前高，若收回 " + f(s.hi) + " 下方，突破失效。"
        : s.trigger === "跌破前低"
          ? "已跌破前低，若收复 " + f(s.lo) + "，破位信号失效。"
          : s.trend === 1
            ? "若跌回均线下方或近 5 日涨幅消失，上行条件失效。"
            : s.trend === -1
              ? "若收复均线或近 5 日跌幅消失，下行条件解除。"
              : b.x > s.ma
                ? "先看能否守住均线，近 5 日收益转正才与中期趋势一致。"
                : "反弹尚未收复均线，先看能否收在 " + f(s.ma) + " 以上。";
  return (
    "近 5 日" +
    pct(s.ret) +
    "，收盘在 20 日均线 " +
    f(s.ma) +
    " " +
    pos +
    "。" +
    action
  );
}
function pricing(b, s) {
  let lines = [];
  if (s.ivRank != null)
    lines.push(
      "30 日隐波 " +
        f(b.iv30) +
        "%，" +
        (s.ivRank < 1
          ? "处于近 250 日有效样本最低 1% 区间"
          : "处于近 250 日有效样本的第 " + f(s.ivRank, 1) + " 百分位") +
        (s.ivDelta != null
          ? "，5 日变化 " + signed(s.ivDelta) + " 个百分点"
          : "") +
        "。",
    );
  else if (b.iv30 != null)
    lines.push("30 日隐波 " + f(b.iv30) + "%，历史定价不足 30 期，暂不排位。");
  if (b.s25 != null)
    lines.push(
      "25Δ 认沽隐波比认购" +
        (b.s25 >= 0 ? "高" : "低") +
        " " +
        f(Math.abs(b.s25)) +
        " 个波动率点。",
    );
  else if (s.oiRank != null)
    lines.push(
      "持仓 PCR 在第 " +
        f(s.oiRank, 0) +
        " 百分位，" +
        (s.oiRank >= 80
          ? "认沽相对持仓较高。"
          : s.oiRank < 20
            ? "认沽相对持仓较低。"
            : "两侧相对持仓处于常见范围。"),
    );
  if (s.skewDelta != null && Math.abs(s.skewDelta) >= 1)
    lines.push(
      "近 5 日认沽与认购的隐波差" +
        (s.skewDelta > 0 ? "上升" : "下降") +
        f(Math.abs(s.skewDelta)) +
        " 点。",
    );
  if (!lines.length && s.pcrRank != null)
    lines.push(
      "成交 PCR 为 " +
        f(b.pcr) +
        "，处于历史" +
        bucket(s.pcrRank) +
        "。成交量无法区分主动买卖。",
    );
  if (!lines.length) return "当日缺少可比期权报价。只显示现货条件。";
  return lines.join("");
}
function summary(b, s) {
  if (s.trend == null) return s.label;
  const risk =
    s.skewRank >= 80 && s.skewDelta > 0
      ? "下跌保护相对走贵"
      : s.ivRank >= 80
        ? "隐含波动处于高位"
        : s.ivRank != null && s.ivRank < 20
          ? "隐含波动处于低位"
          : s.ivDelta > 2
            ? "波动预期升温"
            : s.ivDelta != null && s.ivDelta < -2
              ? "波动预期回落"
              : b.s25 != null
                ? b.s25 > 0
                  ? "认沽溢价"
                  : "认购溢价"
                : s.oiRank != null
                  ? "持仓 PCR " + bucket(s.oiRank)
                  : s.pcrRank != null
                    ? "成交 PCR " + bucket(s.pcrRank)
                    : "期权证据不足";
  return (s.trigger || s.label) + " · " + risk;
}
function Brief({ a, p, name, move }) {
  const [h, period] = useState(5),
    [feat, feature] = useState("oi");
  const b = a.at(-1),
    s = readState(a);
  const result = React.useMemo(() => comparable(a, h, feat), [a, h, feat]);
  if (!b || s.trend == null) return <section>{outlook(b, s)}</section>;
  const width =
    b.iv30 == null ? null : ((b.x * b.iv30) / 100) * Math.sqrt(h / 252);
  const pivot = s.pivot;
  const upper = Math.max(pivot, s.momentum),
    lower = Math.min(pivot, s.momentum);
  const cover = coverage(a, h);
  const obs = a
    .slice(-251, -1)
    .filter(
      (r) => r[{ oi: "oi", pcr: "pcr", iv: "iv30", skew: "s25" }[feat]] != null,
    ).length;

  const watch =
    s.skewRank >= 80 && s.skewDelta > 0
      ? s.trend === 1
        ? "指数走强，但下跌保护同步走贵，留意突破后回落。"
        : "下跌保护走贵，观察前低能否守住。"
      : s.ivRank >= 80
        ? "期权定价反映较大波动，方向看收盘能否突破区间。"
        : s.ivRank != null && s.ivRank < 20
          ? "波动定价偏低，若突破区间，观察隐波是否同步抬升。"
          : "期权端缺少明确方向，先用收盘价确认趋势。";
  const trend = s.label;
  return (
    <section className="brief">
      <div className="briefTop">
        <div>
          <small>
            {name}　/　{p}　·　{b.d} 收盘
          </small>
          <h2>{summary(b, s)}</h2>
        </div>
        <div className="dur">
          {[1, 3, 5, 20].map((n) => (
            <button key={n} aria-pressed={h === n} onClick={() => period(n)}>
              {n}日
            </button>
          ))}
        </div>
      </div>
      <div className="parts">
        <div>
          <b>现货方向</b>
          <p>{outlook(b, s)}</p>
        </div>
        <div>
          <b>期权信号</b>
          <p>{pricing(b, s)}</p>
        </div>
        <div>
          <b>{h} 日波动参考</b>
          {width != null ? (
            <>
              <strong>
                {f(b.x - width, 0)} — {f(b.x + width, 0)}
              </strong>
              <p>
                按 30 日隐波折算约 ±{f((width / b.x) * 100)}%。
                {p.length > 2 ? "ETF 口径含跟踪误差。" : "不代表必达点位。"}
              </p>
            </>
          ) : (
            <p>没有 30 日隐波，无法估计区间。</p>
          )}
        </div>
      </div>
      <p className="note">
        <b>下一交易日</b>　{watch}
      </p>
      <div className="gates">
        {[
          [upper, "上行条件", "高于"],
          [lower, "下行条件", "低于"],
        ].map(([value, title, op]) => (
          <div key={title}>
            <small>
              {title} · 收盘{op}
            </small>
            <strong>{f(value)}</strong>
            <span>距今收 {pct(100 * (Number(value) / b.x - 1))}</span>
          </div>
        ))}
      </div>
      <details>
        <summary>如何判断方向与波动范围</summary>
        <p>
          明日收盘与 {f(pivot)} 比较决定能否站上 20 日均线，与 {f(s.momentum)}{" "}
          比较决定近 5
          日涨跌。两项同时满足才标记上行或下行，中间区域为分化或横盘。点位取两位小数，按原值计算。
        </p>
        <p>
          区间按当日收盘和年化隐波 × √({h}/252) 估算。
          {b.iv30 == null
            ? "缺少当日隐波。"
            : cover.n < 30
              ? "近 501 个交易日内仅 " +
                cover.n +
                " 个可检验区间，暂不展示覆盖率。"
              : "近 501 个交易日内有 " +
                cover.n +
                " 个不重叠区间，第 " +
                h +
                " 日收盘落在范围内占 " +
                f(cover.inside, 1) +
                "%，高于上沿 " +
                cover.above +
                " 次，低于下沿 " +
                cover.below +
                " 次。"}
          仅检验到期末收盘，不含期间触及。
        </p>
      </details>
      <div className="levels">
        <span>
          前 20 日收盘低点 <b>{f(s.lo)}</b>
        </span>
        <span>
          均线 <b>{f(s.ma)}</b>
        </span>
        <span>
          收盘 <b>{f(b.x)}</b>
        </span>
        <span>
          前 20 日收盘高点 <b>{f(s.hi)}</b>
        </span>
      </div>
      <div className="match">
        <div className="flex flex-wrap items-center gap-2">
          <b>相似行情</b>
          <select
            aria-label="相似行情条件"
            value={feat}
            onChange={(e) => feature(e.target.value)}
          >
            {[
              ["oi", "持仓 PCR"],
              ["pcr", "成交 PCR"],
              ["iv", "30 日隐波"],
              ["skew", "25Δ 偏斜"],
            ].map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <small>
            {trend} {result && " · " + result.band} · 前 250 日内有效 {obs} 天
          </small>
        </div>
        {result?.n && result.n < 30 ? (
          <p>
            仅 {result.n} 次相似行情，未达 30 次展示门槛。展开可核对逐次收益。
          </p>
        ) : result?.n ? (
          <>
            <p>
              过去 <b>{result.n}</b> 次，随后 {h} 日上涨比例{" "}
              <b>{f(result.up, 1)}%</b>，平均收益{" "}
              <b className={color(result.mean)}>{pct(result.mean)}</b>
              ，中位数 {pct(result.median)}。同趋势基准 {result.count} 次，均值{" "}
              {pct(result.base)}。
              {result.n < 30
                ? "不足 30 次，证据有限。"
                : Math.abs(result.edge) < 0.1
                  ? "与基准相近，历史区分度低。"
                  : "相对基准" +
                    (result.edge > 0 ? "高" : "低") +
                    f(Math.abs(result.edge)) +
                    " 个百分点，尚未做显著性检验。"}
              {result.n >= 10 && (
                <>
                  按每日收盘衡量，最差一次持有期间相对入场价为{" "}
                  <b>{pct(Math.min(...result.matches.map((t) => t.low)))}</b>。
                </>
              )}
            </p>
          </>
        ) : (
          <p>
            {!result
              ? "当日指标缺失或此前有效值不足 30 个，无法分组。"
              : "该分组尚无持有期完整的历史样本。"}
            可切换比较条件。
          </p>
        )}
        <details>
          <summary>查看匹配规则与历史日期</summary>
          <p>
            现货按价格与 20 日均线、过去 5
            日收益分为上行、下行、强势回调、弱势反弹及横盘。期权指标用各历史时点此前
            250 日内至少 30 个有效值分为低位（低于第 20 百分位）、中段、高位（第
            80 百分位及以上）。同组从次日开盘至第 {h}{" "}
            日收盘，按持有期去重，同趋势基准要求该指标分位可算，不限分组，独立按相同持有期去重，两组可能包含相同日期。未扣费。波动参考按年化
            IV × √({h}/252) 折算，假设波动率恒定。
          </p>
          {result?.n > 0 && (
            <Table
              heads={[
                "信号日",
                "收益",
                "最大浮亏（含入场）",
                "最大浮盈（含入场）",
              ]}
              rows={[...result.matches]
                .reverse()
                .map((r) => [r.date, pct(r.ret), pct(r.low), pct(r.high)])}
            />
          )}
        </details>
      </div>
    </section>
  );
}

function App() {
  const [db, load] = useState<any>(null),
    [status, update] = useState<any>({}),
    [id, pick] = useState(0),
    [tab, nav] = useState(0),
    [p, choose] = useState("HO"),
    [wanted, change] = useState("oi"),
    [date, asof] = useState(""),
    [span, range] = useState(60),
    [start, from] = useState(""),
    [chain, set] = useState<any>({}),
    [flag, signal] = useState(""),
    [err, error] = useState("");
  useEffect(() => {
    async function sync() {
      try {
        const x = await fetch("/api/market").then((r) => r.json());
        load(x);
        error("");
      } catch {
        error("数据接口连接中断，暂缓解读。");
      }
    }
    sync();
    let timer = setInterval(sync, 180000);
    function check() {
      fetch("/api/status")
        .then((r) => r.json())
        .then(update)
        .catch(() => update({ error: "连接中断" }));
    }
    check();
    let id = setInterval(check, 5000);
    return () => {
      clearInterval(timer);
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    let ok = true;
    set({});
    if (!db || ![2, 5].includes(tab)) return;
    const day = db.series[p].filter((r) => !date || r.d <= date).at(-1)?.d;
    if (!day) return;
    fetch("/api/chain/" + p + "?d=" + day)
      .then((r) => r.json())
      .then((a) => {
        if (ok) set(a);
      })
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, [p, date, db, tab]);
  if (!db) return <main>{err || "正在同步六大指数…"}</main>;
  let { markets, series } = db,
    keys = Object.keys(markets),
    k = keys[id],
    [name, ...codes] = markets[k],
    all = series[p],
    a = all.filter((b) => !date || b.d <= date),
    b = a.at(-1),
    as = b?.d;
  const select = (i) => {
    pick(i);
    choose(markets[keys[i]][1]);
    signal("");
  };
  const move = (i) => {
    nav(i);
    signal("");
    change(["oi", "od5", "g", "iv30", "pcr", "oi", "s25", "oi", "pcr"][i]);
  };
  const state = readState(a);
  const checks = events(a, a.length - 1);
  const fired = Object.keys(checks).filter((k) => checks[k]);
  const replay = (i) => {
    if (all[i]) {
      asof(all[i].d);
      signal("");
    }
  };

  const preferred = wanted;
  const eligible = (m) =>
    b?.[m] != null && a.slice(-60).filter((r) => r[m] != null).length >= 2;
  const metric = eligible(preferred)
    ? preferred
    : ["oi", "pcr", "iv30", "rv20", "rv5", "chg"].find(eligible) || "chg";
  const states = keys.map((j) => {
    const rows = series[markets[j][1]].filter((t) => t.d <= as);
    return readState(rows.at(-1)?.d === as ? rows : []);
  });
  const leaders = states
    .map((s, i) => ({ ...s, i }))
    .filter((t) => t.ret != null)
    .sort((a, b) => b.ret - a.ret);
  let show = span ? a.slice(-span) : a.filter((q) => !start || q.d >= start),
    od = metric.startsWith("od"),
    cmp = keys.map((j) => series[markets[j][1]].find((r) => r.d === as) || {}),
    live = !date && status.active,
    sp = status.spot?.[k],
    fresh =
      live &&
      sp &&
      Math.abs(
        Date.parse(status.clock) - Date.parse(sp[1] + "T" + sp[2] + "+08:00"),
      ) < 60000;
  let last = all.at(-1).d,
    lag =
      !date &&
      (Date.parse(status.clock) - Date.parse(last + "T15:00:00+08:00") >
        3 * 86400000 ||
        live);
  const delta5 =
    a.at(-6)?.[metric] != null && b?.[metric] != null
      ? b[metric] - a.at(-6)[metric]
      : null;
  const pos = rank(a, a.length - 1, metric);
  const diag = diagnostics(a, od ? +metric.slice(2) : 5);
  const msg = !b
    ? "暂无交易日"
    : b[metric] == null
      ? "当日有效数据不足，暂停该指标解读。曲线缺口保留为空。"
      : od
        ? "研究评分 " +
          signed(b[metric], 1) +
          "，历史 IC " +
          f(diag.ic, 3) +
          "。" +
          (diag.ic == null
            ? "预测样本不足。"
            : diag.ic <= 0
              ? "未观察到正向预测关系，不宜据此判断涨跌。"
              : "样本表现尚未通过稳定性检验，分值不代表概率。")
        : metric === "g"
          ? "标的变动 1% 对应约 " +
            f(b.g) +
            " 亿元的标准合约 Gamma 规模。无法由此判断涨跌。"
          : metric.startsWith("s")
            ? "同期限认沽 IV " +
              (b[metric] < 0 ? "低于" : "高于") +
              "认购 " +
              f(Math.abs(b[metric])) +
              " 个百分点。偏斜反映相对定价。"
            : metric === "pcr" || metric === "oi"
              ? "每 100 张认购对应约 " +
                f(100 * b[metric], 0) +
                " 张认沽" +
                (metric === "oi" ? "持仓" : "成交") +
                "，无法单独确认主动交易方向。"
              : metric.startsWith("iv")
                ? "年化隐含波动率 " +
                  f(b[metric]) +
                  "%，反映期权定价中的波动幅度，方向仍需独立判断。"
                : metric === "gap"
                  ? "隐含与过去实现波动率相差 " +
                    signed(b.gap) +
                    " 个百分点，属于历史对照。"
                  : labels[metric] +
                    " 为 " +
                    f(b[metric]) +
                    "，请结合历史区间观察。";
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg width="34" height="34" viewBox="0 0 36 36">
              <rect width="36" height="36" rx="9" fill="#2457a7" />
              <circle cx="18" cy="18" r="11" stroke="#88c5ff" fill="none" />
              <path
                d="M6 22L14 16L19 20L29 9"
                stroke="white"
                strokeWidth="2"
                fill="none"
              />
              <circle cx="28" cy="10" r="2.5" fill="white" />
            </svg>
            <div>
              <strong>A股期权雷达</strong>
              <small>OPTIONS RADAR</small>
            </div>
          </div>
          <div className="right">
            <em>
              ●　
              {date
                ? "历史回放"
                : fresh
                  ? "盘中快照"
                  : live
                    ? "等待新报价"
                    : "收盘数据"}
            </em>
            <small>
              北京时间　{status.clock?.slice(0, 19).replace("T", " ")}
            </small>
          </div>
        </div>
      </header>
      <main>
        <small>指数收盘 · {as}　点击切换分析标的</small>
        <div className="indices">
          {keys.map((key, i) => {
            let r = cmp[i];
            return (
              <button
                className={id === i ? "chosen" : ""}
                key={key}
                onClick={() => select(i)}
              >
                <strong>{markets[key][0]}</strong>
                <span>{f(r.x)}</span>
                <b className={color(r.chg)}>{pct(r.chg)}</b>
              </button>
            );
          })}
        </div>
        <nav>
          {tabs.map((t, i) => (
            <button
              className={tab === i ? "on" : ""}
              key={t}
              onClick={() => move(i)}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap justify-between gap-2 items-center bar">
          <div className="flex items-center flex-wrap gap-2">
            <h1>{name}</h1>
            <span className="symbol">
              {k.slice(2)}.{k.slice(0, 2).toUpperCase()}
            </span>
            {codes.map((c) => (
              <button
                className={c === p ? "chip on" : "chip"}
                key={c}
                onClick={() => {
                  choose(c);
                  signal("");
                }}
              >
                {c} {c.length === 2 ? "股指" : "ETF"}期权
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              className="link"
              disabled={a.length < 2}
              onClick={() => replay(a.length - 2)}
            >
              前一日
            </button>
            <input
              aria-label="回放日期"
              type="date"
              value={date || last}
              min={all[0].d}
              max={last}
              onChange={(e) => {
                asof(e.target.value);
                signal("");
              }}
            />
            <button
              className="link"
              disabled={a.length >= all.length}
              onClick={() => replay(a.length)}
            >
              后一日
            </button>
            <button
              className="link"
              onClick={() => {
                asof("");
                signal("");
              }}
            >
              最新
            </button>
          </div>
        </div>
        {err && <p className="warn">{err}</p>}
        {fresh && (
          <p className="note">
            盘中指数 {f(sp[0])}　报价 {sp[2]}　下方研究使用收盘数据。
          </p>
        )}
        {fresh && <Intraday key={p} p={p} />}
        {(lag || status.error) && (
          <p className="warn">
            日度数据截至 {as}，不作为实时信号。
            {status.error && "采集异常 " + status.error}
          </p>
        )}
        {!b ? (
          <section>所选日期暂无数据</section>
        ) : (
          <>
            {tab === 0 ? (
              <Brief a={a} p={p} name={name} move={move} />
            ) : (
              <div className="compact">
                <strong>
                  {as}　{summary(b, state)}
                </strong>
                <button className="link" onClick={() => move(0)}>
                  返回总览
                </button>
              </div>
            )}
            {tab === 0 && (
              <details className="help">
                <summary>读懂这页 · 指标解释与数据完整度</summary>
                <p>
                  现货看趋势，隐波看幅度，偏斜看下跌保护相对价格。PCR
                  是认沽与认购之比，持仓和成交都无法区分主动买卖。Gamma
                  衡量标的价格变化时 Delta
                  的变化，持仓规模无法揭示做市商净方向。
                </p>
                <p>
                  近 60 个交易日内各品种有效天数。点选代码切换，股指期权与 ETF
                  期权分别计算。表内分位按此前最多 250
                  个交易日计算，同值按中间排名。
                </p>
                <Table
                  heads={[
                    "品种",
                    "持仓比",
                    "成交比",
                    "隐波",
                    "偏斜",
                    "最近持仓日",
                  ]}
                  rows={codes.map((c) => {
                    const z = series[c].filter((r) => r.d <= as);
                    return [
                      <button className="link" onClick={() => choose(c)}>
                        {c}
                      </button>,
                      ...["oi", "pcr", "iv30", "s25"].map(
                        (m) => z.slice(-60).filter((r) => r[m] != null).length,
                      ),
                      z.filter((r) => r.oi != null).at(-1)?.d || "—",
                    ];
                  })}
                />
              </details>
            )}
            {tab === 0 && (
              <div className="stats">
                {[
                  ["现货趋势", state.label, "5 日 " + pct(state.ret), "trend"],
                  [
                    "30 日隐含波动率",
                    b.iv30 != null ? f(b.iv30) + "%" : "—",
                    state.ivRank == null
                      ? b.iv30 == null
                        ? "缺当日数据"
                        : "历史不足 30 天"
                      : "历史分位 " + f(state.ivRank, 1) + "%",
                    "iv30",
                  ],
                  b.s25 != null
                    ? ["25Δ 偏斜", signed(b.s25), "单位　百分点", "s25"]
                    : ["20 日实际波动", f(b.rv20) + "%", "历史年化", "rv20"],
                  ["持仓量 PCR", f(b.oi, 3), "认沽 / 认购", "oi"],
                  b.g != null
                    ? ["Gamma 规模", f(b.g), "亿元 / 变动 1%", "g"]
                    : ["成交量 PCR", f(b.pcr, 3), "认沽 / 认购", "pcr"],
                ].map(([title, v, h, m]) => (
                  <button
                    key={title}
                    onClick={() => {
                      if (m === "trend") {
                        move(1);
                        return;
                      }
                      change(m);
                      requestAnimationFrame(() =>
                        document
                          .querySelector("#chart")
                          ?.scrollIntoView({ block: "start" }),
                      );
                    }}
                  >
                    <small>{title}</small>
                    <strong>{v}</strong>
                    <small>{h}</small>
                  </button>
                ))}
              </div>
            )}
            {tab === 0 && (
              <section>
                <h2>
                  六大指数对照 <small>日度 · {as} · 各指数主品种</small>
                </h2>
                <Table
                  active={id}
                  click={select}
                  heads={[
                    "指数",
                    "期权",
                    "现货趋势",
                    "近 5 日",
                    "波动定价",
                    "持仓 PCR 分位",
                    "30 日 IV",
                    "偏斜 Δ25",
                    "成交 PCR",
                    "持仓 PCR",
                    "20 日 RV",
                  ]}
                  rows={cmp.map((r, i) => [
                    markets[keys[i]][0],
                    markets[keys[i]][1],
                    <b className={color(states[i].trend)}>{states[i].label}</b>,
                    <span className={color(states[i].ret)}>
                      {pct(states[i].ret)}
                    </span>,
                    bucket(states[i].ivRank) ||
                      (r.iv30 == null ? "缺报价" : "历史不足"),
                    states[i].oiRank != null
                      ? f(states[i].oiRank, 0) + "%"
                      : "—",
                    f(r.iv30),
                    signed(r.s25),
                    f(r.pcr),
                    f(r.oi),
                    f(r.rv20),
                  ])}
                />
                <p className="note">
                  {leaders.length === 6 ? (
                    <>
                      近 5 日，{markets[keys[leaders[0].i]][0]}表现最强（
                      {pct(leaders[0].ret)}），{markets[keys[leaders[5].i]][0]}
                      最弱（{pct(leaders[5].ret)}）。
                      {states.filter((q) => q.trend === 1).length}{" "}
                      个指数同时满足站上均线和近 5 日上涨。
                    </>
                  ) : (
                    "所选时点无法完整比较六个指数。"
                  )}
                </p>
              </section>
            )}
            {[2, 5].includes(tab) && (
              <Chain
                key={p + as}
                z={chain.date === as ? chain : {}}
                point={tab === 5}
                index={b.x}
                name={p}
              />
            )}
            {tab === 6 && (
              <section>
                <h2>背离判断 · {as}</h2>
                <p className="note">
                  {fired.join("、") ||
                    (Object.keys(checks).length
                      ? "可检验项目未触发背离。"
                      : "没有可检验的项目。")}
                  {" 已检验 " + Object.keys(checks).length + "/4 项。"}
                  {state.skewDelta == null
                    ? " 缺少完整的 5 日偏斜变化，未检验保护成本背离。"
                    : " 近 5 日偏斜变化 " +
                      signed(state.skewDelta) +
                      " 个百分点。"}
                </p>
                <h3>历史异常记录</h3>
                <p>
                  偏斜升逾 1 点且处于高位并伴随上涨，或偏斜降逾 1
                  点并伴随下跌。横盘升波要求涨跌幅绝对值低于 1%、隐波上升超 3
                  点。方向背离要求涨超 1%、评分下降超 20 分。观察过去 5
                  日价格、偏斜、隐波和方向评分的分化。选取事件后查看历史表现。
                </p>
                <Table
                  heads={["日期", "异常类型", "指数", "偏斜", "方向分"]}
                  rows={a
                    .map((t, i) => {
                      const e = events(a, i);
                      return {
                        ...t,
                        flags: Object.keys(e).filter((k) => e[k]),
                      };
                    })
                    .filter((t) => t.flags.length)
                    .reverse()
                    .slice(0, 60)
                    .map((r) => [
                      r.d,
                      r.flags.map((item) => (
                        <button
                          key={item}
                          className="link"
                          onClick={() => signal(item)}
                        >
                          {item}
                        </button>
                      )),
                      f(r.x),
                      f(r.s25),
                      f(r.od5),
                    ])}
                />
              </section>
            )}
            {tab !== 8 && (
              <section>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2>
                    <span id="chart">指数与期权指标</span>{" "}
                    <small>
                      {p} · {as}
                    </small>
                  </h2>
                  <select
                    aria-label="图表指标"
                    value={metric}
                    onChange={(e) => {
                      change(e.target.value);
                      signal("");
                    }}
                  >
                    {Object.keys(labels).map((m) => (
                      <option key={m} value={m} disabled={!eligible(m)}>
                        {labels[m]}
                        {eligible(m) ? "" : " · 暂无连续观测"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="period">
                  {[5, 20, 60, 120, 250, 750, 1250, 0].map((n) => (
                    <button
                      className={span === n ? "on" : ""}
                      key={n}
                      onClick={() => {
                        range(n);
                        from("");
                      }}
                    >
                      {n ? n + "日" : "全部"}
                    </button>
                  ))}
                  <input
                    type="date"
                    aria-label="起始日期"
                    max={as}
                    value={start}
                    onChange={(e) => {
                      from(e.target.value);
                      range(0);
                    }}
                  />
                </div>
                <Plot
                  title={name + "_" + p + "_" + metric}
                  x={show.map((r) => r.d)}
                  lines={[
                    [name + " (点)", show.map((r) => r.x)],
                    [labels[metric], show.map((r) => r[metric] ?? null)],
                  ]}
                  dual
                  limit={od}
                />
                {metric !== wanted && (
                  <small>
                    {wanted === "g" && p.length > 2
                      ? "ETF 持仓尚未核平"
                      : labels[wanted] + " 近 60 日有效观测不足或当日缺失"}
                    ，图中改看{labels[metric]}。
                  </small>
                )}
                <p className="note">
                  {delta5 != null && (
                    <>
                      近 5 日变化 {signed(delta5, 3)}
                      {pos != null
                        ? "，当前处于第 " + f(pos, 0) + " 百分位"
                        : ""}
                      。{" "}
                    </>
                  )}
                  {msg}
                </p>
                <details>
                  <summary>数据与计算口径</summary>
                  <p>
                    指数来自腾讯日线。股指期权来自中金所结算文件，ETF
                    成交持仓来自沪深交易所。ETF
                    当日期权采用新浪买卖中价，历史上交所风险指标按 50Δ
                    插值估算平值，合约调整另行剔除。历史日线仅供盘后复盘。
                  </p>
                  <p>
                    方向线用成交与持仓 PCR 对数标准分及持仓比 5 日变化，按 20
                    日滚动重估岭回归，训练窗最长 500 日，至少 125
                    个有效标签。输出经 tanh
                    映射。中间缺口不补零。波动率按年化展示，固定期限按总方差插值，偏斜为认沽减认购。
                  </p>
                  <p>
                    使用期权平价中位数估算远期，固定无风险利率假设{" "}
                    {f(status.rate * 100)}%，日历日 / 365。Vega 与 Rho 按 1
                    个百分点，Theta
                    按日。仅计可定价的标准合约。未接入逐笔方向，主动 Delta
                    流与做市商净敞口不可用。
                  </p>
                </details>
              </section>
            )}
            {tab === 0 && <Styles {...{ keys, markets, series, as }} />}
            {[1, 7].includes(tab) && <Quality a={a} />}
            {tab === 1 && b.contrib && (
              <section>
                <h2>5 日方向线贡献 · 映射前</h2>
                <Table
                  heads={["成交 PCR", "持仓 PCR", "持仓比变化"]}
                  rows={[b.contrib.map((t) => signed(t))]}
                />
                <p>以上为标准化因子的线性贡献，合计后再非线性映射至 ±100。</p>
              </section>
            )}
            {[3, 5].includes(tab) && (
              <section>
                <h2>波动与空间</h2>
                <Table
                  heads={["期限", "IV %", "下沿参考", "上沿参考"]}
                  rows={[7, 30, 60, 90].map((n) => {
                    let v = b["iv" + n],
                      w = (v / 100) * Math.sqrt(n / 365);
                    return [
                      n + " 自然日",
                      f(v),
                      f(b.x * (1 - w)),
                      f(b.x * (1 + w)),
                    ];
                  })}
                />
                <p>
                  以指数点位乘对应期限隐波和时间平方根估算。ETF
                  口径含跟踪误差，区间不保证覆盖实际价格。
                </p>
              </section>
            )}
            {[1, 3, 4, 6, 7].includes(tab) && (flag || metric === wanted) ? (
              <Validation a={a} metric={metric} flag={tab === 6 ? flag : ""} />
            ) : [1, 3, 4, 6, 7].includes(tab) ? (
              <section>
                原指标缺少可比数据，未用替代曲线进行检验。可手动选择其他指标。
              </section>
            ) : null}
            {tab === 8 && (
              <section>
                <h2>数据覆盖与状态</h2>
                <p>
                  后台检查{" "}
                  {status.time?.slice(0, 19).replace("T", " ") || "等待采集"}
                  　存储 {status.db}　{status.error || "下表按实际可用记录统计"}
                </p>
                <Table
                  heads={[
                    "指数",
                    "品种",
                    "首条统计",
                    "末条统计",
                    "成交持仓天数",
                    "区间缺日",
                    "IV30 天数",
                    "方向线天数",
                  ]}
                  rows={Object.keys(series).map((c) => {
                    let q = series[c].filter((t) => t.d <= as),
                      r = q.filter((t) => t.oi != null);
                    return [
                      markets[keys.find((k) => markets[k].includes(c))][0],
                      c,
                      r[0]?.d,
                      r.at(-1)?.d,
                      r.length,
                      r.length ? q.length - q.indexOf(r[0]) - r.length : "—",
                      q.filter((t) => t.iv30 != null).length,
                      q.filter((t) => t.od5 != null).length,
                    ];
                  })}
                />
                <p>
                  区间缺日从该品种首条统计至所选日期按指数交易日计。股指期权和
                  ETF 期权不互相补值。盘中报价超过 60 秒不标为新鲜。
                </p>
                <details>
                  <summary>当前品种缺失日期</summary>
                  <p>
                    {a
                      .slice(
                        Math.max(
                          0,
                          a.findIndex((t) => t.oi != null),
                        ),
                      )
                      .filter((t) => t.oi == null)
                      .map((t) => t.d)
                      .join("、") || "区间内无缺日"}
                  </p>
                </details>
              </section>
            )}
          </>
        )}
        <footer>
          OPTIONS RADAR　/　研究版 · 采用北京时间　　历史检验不构成交易建议
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
