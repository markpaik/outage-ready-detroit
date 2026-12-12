import test from "node:test";
import assert from "node:assert/strict";
import { parseDuration, expandValidTime, parseGridData } from "../public/lib/nws.js";

test("parseDuration", () => {
  assert.equal(parseDuration("PT1H"), 1);
  assert.equal(parseDuration("PT6H"), 6);
  assert.equal(parseDuration("P1DT6H"), 30);
  assert.equal(parseDuration("P2D"), 48);
});
test("expandValidTime: instant vs amount", () => {
  const a = expandValidTime("2026-12-12T18:00:00+00:00/PT3H", 6, true);
  assert.equal(a.length, 3);
  assert.equal(a[0].value, 2);
  assert.equal(a[2].ms - a[0].ms, 2 * 3600e3);
  const b = expandValidTime("2026-12-12T18:00:00+00:00/PT3H", 6, false);
  assert.deepEqual(b.map(x => x.value), [6, 6, 6]);
});
test("parseGridData conversions and split", () => {
  const json = { properties: {
    windGust: { uom: "wmoUnit:km_h-1", values: [{ validTime: "2026-12-12T18:00:00+00:00/PT2H", value: 100 }] },
    quantitativePrecipitation: { uom: "wmoUnit:mm", values: [{ validTime: "2026-12-12T18:00:00+00:00/PT6H", value: 25.4 * 6 }] },
    temperature: { uom: "wmoUnit:degC", values: [{ validTime: "2026-12-12T18:00:00+00:00/PT1H", value: 100 }, { validTime: "2026-12-12T19:00:00+00:00/PT1H", value: null }] },
    probabilityOfThunder: { uom: "wmoUnit:percent", values: [{ validTime: "2026-12-12T18:00:00+00:00/PT1H", value: 40 }] }
  } };
  const h = parseGridData(json, new Date("2026-12-12T18:30:00Z"));
  assert.equal(h.length, 72);
  assert.equal(h[0].time, "2026-12-12T13:00:00-05:00");
  assert.ok(Math.abs(h[0].gust_mph - 62.1371) < 1e-3);
  assert.ok(Math.abs(h[1].gust_mph - 62.1371) < 1e-3);
  assert.equal(h[2].gust_mph, null);
  assert.ok(Math.abs(h[0].precip_in - 1) < 1e-9);
  assert.ok(Math.abs(h[5].precip_in - 1) < 1e-9);
  assert.equal(h[6].precip_in, null);
  assert.equal(h[0].temp_f, 212);
  assert.equal(h[1].temp_f, null);
  assert.equal(h[0].thunder_pct, 40);
  assert.equal(h[0].ice_in, null);
});
test("parseGridData handles empty input", () => {
  assert.equal(parseGridData({}, new Date()).length, 72);
  assert.equal(parseGridData(null, new Date()).length, 72);
});
