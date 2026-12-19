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
  assert.equal(r.count, 65);
  assert.equal(r.n, 13);
  assert.equal(r.matches[0].date, 30);
  assert.equal(r.matches.at(-1).date, 90);
  assert.ok(Math.abs(r.matches[0].ret - 500 / 130) < 1e-9);
  assert.equal(r.up, 100);
  assert.equal(comparable(series, 5, "iv"), null);
  assert.equal(comparable(series.slice(0, 31), 5).n, 0);
});
