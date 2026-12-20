// Each observation uses values available through that close only.
const avg = (xs) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
export function rank(a, i, m) {
  const v = a[i]?.[m];
  if (!Number.isFinite(v)) return null;
  let n = 0,
    k = 0;
  for (let j = Math.max(0, i - 250); j < i; j++) {
    const y = a[j][m];
    if (Number.isFinite(y)) {
      n++;
      k += y === v ? 0.5 : +(y < v);
    }
  }
  return n >= 30 ? (100 * k) / n : null;
}
export const bucket = (v) =>
  v == null ? null : v < 20 ? "低位" : v >= 80 ? "高位" : "中段";
export function readState(a, i = a.length - 1) {
  const b = a[i];
  if (!b || i < 20) return { label: "窗口不足", trend: null };
  const close = a.slice(i - 20, i).map((r) => r.x);
  const ma = avg([...close.slice(1), b.x]),
    prev = avg(close),
    ret = (b.x / a[i - 5].x - 1) * 100;
  const trend = b.x > ma && ret > 0 ? 1 : b.x < ma && ret < 0 ? -1 : 0;
  const label =
    ret === 0 || b.x === ma
      ? "横盘"
      : trend === 1
        ? "上行"
        : trend === -1
          ? "下行"
          : b.x > ma
            ? "强势回调"
            : b.x < ma
              ? "弱势反弹"
              : "横盘";
  const ivRank = rank(a, i, "iv30"),
    skewRank = rank(a, i, "s25"),
    oiRank = rank(a, i, "oi"),
    pcrRank = rank(a, i, "pcr");
  const hi = Math.max(...close),
    lo = Math.min(...close);
  const delta = (m) =>
    b[m] != null && a[i - 5][m] != null ? b[m] - a[i - 5][m] : null;
  return {
    label,
    trend,
    ma,
    pivot: avg([...close.slice(2), b.x]),
    momentum: a[i - 4].x,
    prev,
    ret,
    hi,
    lo,
    ivRank,
    skewRank,
    oiRank,
    pcrRank,
    ivDelta: delta("iv30"),
    skewDelta: delta("s25"),
    oiDelta: delta("oi"),
    pcrDelta: delta("pcr"),
    trigger: b.x > hi ? "突破前高" : b.x < lo ? "跌破前低" : null,
  };
}
export function comparable(a, h = 5, feature = "oi") {
  const states = a.map((_, i) => readState(a, i));
  const curr = states.at(-1),
    field = feature + "Rank";
  const band = bucket(curr?.[field]);
  if (!band || curr?.trend == null) return null;
  let next = 0,
    baseNext = 0,
    baseline = [],
    matches = [],
    paths = [];
  for (let i = 20; i + h < a.length; i++) {
    const s = states[i];
    if (s.label !== curr.label || s[field] == null || !(a[i + 1].open > 0))
      continue;
    const path = a
      .slice(i + 1, i + h + 1)
      .map((t) => 100 * (t.x / a[i + 1].open - 1));
    const ret = path.at(-1);
    if (i >= baseNext) {
      baseline.push(ret);
      baseNext = i + h;
    }
    if (i < next || bucket(s[field]) !== band) continue;
    matches.push({
      date: a[i].d,
      ret,
      low: Math.min(0, ...path),
      high: Math.max(0, ...path),
    });
    paths.push(ret);
    next = i + h;
  }
  const mean = avg(paths),
    base = avg(baseline);
  return {
    median: paths.length
      ? ([...paths].sort((a, b) => a - b)[Math.floor((paths.length - 1) / 2)] +
          [...paths].sort((a, b) => a - b)[Math.floor(paths.length / 2)]) /
        2
      : null,
    band,
    mean,
    base,
    edge: mean == null ? null : mean - base,
    n: paths.length,
    count: baseline.length,
    up: paths.length
      ? (100 * paths.filter((x) => x > 0).length) / paths.length
      : null,
    matches,
  };
}

// Historical coverage of close-to-close IV bands, distinct from tradable next-open returns.
export function coverage(a, h) {
  let n = 0,
    above = 0,
    below = 0;
  for (let i = Math.max(0, a.length - 501); i + h < a.length;) {
    const b = a[i];
    if (!(b.iv30 > 0 && b.x > 0 && a[i + h].x > 0)) {
      i++;
      continue;
    }
    const move = a[i + h].x / b.x - 1,
      width = (b.iv30 / 100) * Math.sqrt(h / 252);
    if (move > width) above++;
    if (move < -width) below++;
    n++;
    i += h;
  }
  return {
    n,
    above,
    below,
    inside: n ? (100 * (n - above - below)) / n : null,
  };
}
export function events(a, i) {
  if (i < 5) return {};
  const b = a[i],
    u = a[i - 5],
    r = b.x / u.x - 1,
    v = {};
  if (b.s25 != null && u.s25 != null) {
    const q = rank(a, i, "s25");
    if (q != null)
      v["上涨伴随保护溢价扩大"] = r > 0 && b.s25 - u.s25 > 1 && q >= 80;
    v["下跌伴随偏斜回落"] = r < 0 && b.s25 - u.s25 < -1;
  }
  if (b.iv30 != null && u.iv30 != null)
    v["横盘升波"] = Math.abs(r) < 0.01 && b.iv30 - u.iv30 > 3;
  if (b.od5 != null && u.od5 != null)
    v["上涨伴随方向线走弱"] = r > 0.01 && b.od5 - u.od5 < -20;
  return v;
}
