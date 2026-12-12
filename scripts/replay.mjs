// Usage: node scripts/replay.mjs [date ...]  (default: all storms.json dates)
import fs from "node:fs";
const root = new URL("../", import.meta.url).pathname;
const LAT = 42.2124, LON = -83.3534;
const V = ["wind_gusts_10m","wind_speed_10m","precipitation","snowfall","temperature_2m","apparent_temperature"];
const U = "timezone=America%2FDetroit&wind_speed_unit=mph&precipitation_unit=inch&temperature_unit=fahrenheit";
const day = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(r.status + " " + u); return r.json(); };
const nz = (x) => (x == null ? null : x);
const max = (a) => Math.max(...a.filter((x) => x != null));
const sum = (a) => a.reduce((s, x) => s + (x || 0), 0);

function fetchers(s, e) {
  const q = `latitude=${LAT}&longitude=${LON}&start_date=${s}&end_date=${e}&${U}`;
  return {
    "1 day": () => get(`https://previous-runs-api.open-meteo.com/v1/forecast?${q}&hourly=${V.map((v) => v + "_previous_day1").join(",")}`),
    hindcast: () => get(`https://historical-forecast-api.open-meteo.com/v1/forecast?${q}&hourly=${V.join(",")}`),
    era5: () => get(`https://archive-api.open-meteo.com/v1/archive?${q}&hourly=${V.join(",")}`),
  };
}
function rows(j, suf) {
  const h = j.hourly, g = (v) => h[v + suf];
  return h.time.map((t, i) => {
    const temp = g("temperature_2m")[i], app = g("apparent_temperature")[i];
    return {
      time: t + ":00" + offset(t),
      gust_mph: nz(g("wind_gusts_10m")[i]), wind_mph: nz(g("wind_speed_10m")[i]),
      precip_in: nz(g("precipitation")[i]), snow_in: nz(g("snowfall")[i]), ice_in: null,
      thunder_pct: null, temp_f: nz(temp),
      heat_index_f: temp != null && app != null && temp >= 80 ? app : null,
      wind_chill_f: temp != null && app != null && temp <= 50 ? app : null,
    };
  });
}
// America/Detroit offset: EDT Mar second Sun - Nov first Sun (good enough for 2026 dates; checked by Intl)
function offset(t) {
  const d = new Date(t + ":00Z");
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", timeZoneName: "shortOffset" }).formatToParts(d).find((x) => x.type === "timeZoneName").value;
  const m = p.match(/GMT([+-]\d+)/); return m ? (m[1][0] + String(Math.abs(+m[1])).padStart(2, "0") + ":00") : "-05:00";
}
const dates = process.argv.slice(2).length ? process.argv.slice(2) : JSON.parse(fs.readFileSync(root + "public/data/storms.json")).map((s) => s.date);
fs.mkdirSync(root + "public/data/replay", { recursive: true });
const report = [];
for (const date of dates) {
  const f = fetchers(day(date, -1), day(date, 1));
  const res = {};
  for (const [k, fn] of Object.entries(f)) {
    try { res[k] = await fn(); } catch (e) { try { res[k] = await fn(); } catch (e2) { res[k] = null; } }
  }
  const stat = (k) => { const j = res[k]; if (!j?.hourly) return null; const suf = k === "1 day" ? "_previous_day1" : ""; const gu = j.hourly["wind_gusts_10m" + suf]; const pr = j.hourly["precipitation" + suf]; if (!gu || gu.every((x) => x == null)) return null; return { gust: max(gu), precip: +sum(pr).toFixed(2), n: gu.filter((x) => x != null).length }; };
  const st = { "1 day": stat("1 day"), hindcast: stat("hindcast"), era5: stat("era5") };
  const lead = st["1 day"] && st["1 day"].n >= 48 ? "1 day" : st.hindcast ? "hindcast" : null;
  if (lead) {
    const j = res[lead];
    fs.writeFileSync(`${root}public/data/replay/${date}.json`, JSON.stringify({ date, lead, source: lead === "1 day" ? "Open-Meteo Previous Runs API (day-1 lead)" : "Open-Meteo Historical Forecast API", location: { lat: LAT, lon: LON }, hours: rows(j, lead === "1 day" ? "_previous_day1" : "") }));
  }
  report.push({ date, lead, ...Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v ? `${v.gust.toFixed(0)}mph/${v.precip}in` : "n/a"])) });
}
console.table(report);
fs.writeFileSync(root + "scripts/.cache/replay_report.json", JSON.stringify(report, null, 1));
