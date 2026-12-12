import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CONFIG, TIERS, scoreHours, scoreReplay, prepWindow } from "../public/lib/score.js";

const T0 = Date.parse("2026-07-22T04:00:00Z"); // 00:00 EDT
const mk = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => {
  const iso = new Date(T0 + i * 3600e3).toISOString();
  return { time: iso, gust_mph: 10, wind_mph: 5, precip_in: 0, snow_in: 0, ice_in: 0, thunder_pct: 0, temp_f: 70, heat_index_f: null, wind_chill_f: null, ...f(i) };
});
const now = new Date(T0 + 3600e3 * 2); // 02:00 local -> floors to 00:00

test("exports", () => {
  assert.equal(TIERS.length, 4);
  assert.equal(TIERS[2].glyph, "◆");
  assert.deepEqual(CONFIG.gust, [40, 50, 60]);
});
test("12 blocks starting at floor of local hour", () => {
  const r = scoreHours(mk(72), [], now);
  assert.equal(r.blocks.length, 12);
  assert.equal(r.blocks[0].start, "2026-07-22T00:00:00-04:00");
  assert.equal(r.blocks[1].start, "2026-07-22T06:00:00-04:00");
  assert.equal(r.worst.tier, 0);
});
test("gust 62 -> Severe", () => {
  const r = scoreHours(mk(72, i => (i === 8 ? { gust_mph: 62 } : {})), [], now);
  assert.equal(r.worst.tier, 3);
  assert.deepEqual(r.worst.drivers, ["Gusts to 62 mph"]);
});
test("ice 0.3 -> High", () => {
  const r = scoreHours(mk(72, i => (i === 8 ? { ice_in: 0.3 } : {})), [], now);
  assert.equal(r.worst.tier, 2);
  assert.match(r.worst.drivers[0], /0\.3 in of ice/);
});
test("snow thresholds", () => {
  const r = scoreHours(mk(72, i => (i < 6 ? { snow_in: 1.1 } : {})), [], now);
  assert.equal(r.blocks[0].tier, 1);
});
test("thunder bump", () => {
  const r = scoreHours(mk(72, i => (i === 8 ? { gust_mph: 45, thunder_pct: 60 } : {})), [], now);
  assert.equal(r.worst.tier, 2);
  assert.ok(r.worst.drivers.includes("Thunderstorms likely (60%)"));
});
test("Tornado Warning -> Severe", () => {
  const al = [{ event: "Tornado Warning", headline: "x", onset: "2026-07-22T07:00:00-04:00", ends: "2026-07-22T08:00:00-04:00" }];
  const r = scoreHours(mk(72), al, now);
  assert.equal(r.blocks[1].tier, 3);
  assert.equal(r.blocks[0].tier, 0);
  assert.equal(r.worst.tier, 3);
  assert.deepEqual(r.worst.drivers, ["Tornado Warning"]);
});
test("null fields do not throw", () => {
  const hrs = mk(72, () => ({ gust_mph: null, wind_mph: null, precip_in: null, snow_in: null, ice_in: null, thunder_pct: null, temp_f: null }));
  const r = scoreHours(hrs, [], now);
  assert.equal(r.worst.tier, 0);
  assert.equal(r.flood.level, 0);
  assert.doesNotThrow(() => scoreHours([], undefined, now));
  assert.doesNotThrow(() => scoreHours(null, null, now));
});
test("flood, heat, cold flags", () => {
  const r = scoreHours(mk(72, i => (i < 24 ? { precip_in: 0.1 } : {})), [], now);
  assert.equal(r.flood.level, 2);
  assert.equal(r.flood.total_in, 2.4);
  const h = scoreHours(mk(72, i => (i === 3 ? { heat_index_f: 99, wind_chill_f: 5 } : {})), [], now);
  assert.equal(h.heat.flag, true);
  assert.equal(h.cold.flag, true);
  const w = scoreHours(mk(72), [{ event: "Flood Watch" }], now);
  assert.equal(w.flood.level, 1);
});
test("prepWindow", () => {
  const r = scoreHours(mk(72, i => (i === 20 ? { gust_mph: 55 } : {})), [], now);
  const p = prepWindow(r, now);
  assert.equal(p.tier, 2);
  assert.equal(p.deadline, "2026-07-22T18:00:00-04:00");
  assert.equal(p.hours_until, 16);
  assert.equal(prepWindow(scoreHours(mk(72), [], now), now), null);
  const e = scoreHours(mk(72, i => (i === 20 ? { gust_mph: 42 } : {})), [], now);
  assert.equal(prepWindow(e, now).tier, 1);
});

const rp = d => new URL(`../public/data/replay/${d}.json`, import.meta.url);
// Demo storm: 2026-03-13 (synoptic wind) is the one big-outage day the 1-day forecast flags High.
test("March 13 replay >= High and prep deadline before worst", t => {
  if (!existsSync(rp("2026-03-13"))) return t.skip("replay file missing");
  const j = JSON.parse(readFileSync(rp("2026-03-13")));
  const r = scoreReplay(j);
  assert.ok(r.worst.tier >= 2, `worst tier ${r.worst.tier}`);
  const p = prepWindow(r, new Date(j.hours[0].time));
  assert.ok(p && Date.parse(p.deadline) <= Date.parse(r.worst.start));
});
// July 23 (492k out) is a documented miss: the forecast showed ~15-27 mph gusts, no rain (docs/BACKTEST.md).
test("July 23 replay is a documented miss (Low)", t => {
  if (!existsSync(rp("2026-07-23"))) return t.skip("replay file missing");
  assert.equal(scoreReplay(JSON.parse(readFileSync(rp("2026-07-23")))).worst.tier, 0);
});
const storms = existsSync(new URL("../public/data/storms.json", import.meta.url))
  ? JSON.parse(readFileSync(new URL("../public/data/storms.json", import.meta.url))) : [];
for (const d of storms.filter(x => x.calm).map(x => x.date)) {
  test(`calm day ${d} -> Low`, t => {
    if (!existsSync(rp(d))) return t.skip("replay file missing");
    const r = scoreReplay(JSON.parse(readFileSync(rp(d))));
    assert.equal(r.worst.tier, 0, JSON.stringify(r.worst));
  });
}
