import test from "node:test";
import assert from "node:assert/strict";
import { rank, bucket, readState, comparable } from "./insights.mjs";
const series = Array.from({ length: 100 }, (_, i) => ({
  d: i,
  x: i + 100,
  open: 99 + i,
  oi: i,
}));
test("ranks use only earlier valid observations", () => {
  assert.equal(rank(series, 29, "oi"), null);
  assert.equal(rank(series, 30, "oi"), 100);
  assert.equal(rank(series, 50, "iv30"), null);
  assert.equal(bucket(20), "中段");
  assert.equal(bucket(80), "高位");
  assert.deepEqual(readState(series, 51), readState(series.slice(0, 52)));
});
test("next close pivot excludes outgoing day", () => {
  const s = readState(series);
  assert.equal(s.ma, 189.5);
  assert.equal(s.pivot, 190);
  assert.equal(s.hi, 198);
  assert.equal(s.trend, 1);
  assert.equal(s.trigger, "突破前高");
});
test("returns use next open, complete paths and no overlap", () => {
  const r = comparable(series, 5);
  assert.equal(r.count, 13);
  assert.equal(r.n, 13);
  assert.equal(r.matches[0].date, 30);
  assert.equal(r.matches.at(-1).date, 90);
  assert.ok(Math.abs(r.matches[0].ret - 500 / 130) < 1e-9);
  assert.equal(r.up, 100);
  assert.equal(comparable(series, 5, "iv"), null);
  assert.equal(comparable(series.slice(0, 31), 5).n, 0);
});
import { coverage, events } from "./insights.mjs";
test("flat ranks and missing flag inputs are not extremes", () => {
  assert.equal(
    rank(
      series.map((r) => ({ ...r, oi: 1 })),
      80,
      "oi",
    ),
    50,
  );
  assert.deepEqual(events(series, 70), {});
  assert.equal(readState(series).momentum, 195);
});
test("IV intervals are complete, disjoint and anchored on signal close", () => {
  const a = series.map((b) => ({ ...b, iv30: 1 }));
  assert.equal(coverage(a, 5).n, 19);
  assert.equal(coverage(a, 5).above, 19);
  assert.equal(coverage(series, 5).inside, null);
});
test("pullbacks and rebounds do not share a match pool", () => {
  const a = Array.from({ length: 400 }, (_, i) => ({
    d: i,
    oi: 1,
    x: 100 + Math.sin(i / 5),
    open: 100,
  }));
  while (readState(a).trend !== 0 && a.length > 300) a.pop();
  const r = comparable(a, 1);
  assert.equal(readState(a).trend, 0);
  assert.ok(r.n > 0);
  for (const m of r.matches)
    assert.equal(readState(a, m.date).label, readState(a).label);
});
