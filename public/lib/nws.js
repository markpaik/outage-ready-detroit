// NWS client + gridData parser (CLAUDE.md §7.2). Browser module; parser is pure and Node-testable.
const API = "https://api.weather.gov";
const TTL = 20 * 60 * 1000;
const TZ = "America/Detroit";
const HOUR = 3600e3;

export function parseDuration(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(d || "");
  if (!m) return 1;
  const h = (+m[1] || 0) * 24 + (+m[2] || 0) + (+m[3] || 0) / 60;
  return Math.max(1, Math.ceil(h));
}

// -> [{ms, value}] one entry per hour covered by each value
export function expandValidTime(validTime, value, amount = false) {
  const [start, dur] = String(validTime).split("/");
  const t0 = Date.parse(start);
  if (isNaN(t0)) return [];
  const n = parseDuration(dur);
  const v = value == null ? null : (amount ? value / n : value);
  return Array.from({ length: n }, (_, i) => ({ ms: t0 + i * HOUR, value: v }));
}

const conv = {
  "wmoUnit:km_h-1": v => v * 0.621371,
  "wmoUnit:mm": v => v / 25.4,
  "wmoUnit:degC": v => v * 9 / 5 + 32,
  "wmoUnit:percent": v => v
};
const FIELDS = [
  ["gust_mph", "windGust", false], ["wind_mph", "windSpeed", false],
  ["precip_in", "quantitativePrecipitation", true], ["snow_in", "snowfallAmount", true],
  ["ice_in", "iceAccumulation", true], ["thunder_pct", "probabilityOfThunder", false],
  ["temp_f", "temperature", false], ["heat_index_f", "heatIndex", false], ["wind_chill_f", "windChill", false]
];

const dtf = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
function localISO(ms) {
  const o = {};
  for (const p of dtf.formatToParts(new Date(ms))) o[p.type] = p.value;
  const asUTC = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second);
  const off = Math.round((asUTC - ms) / 60000);
  const a = Math.abs(off);
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}:${o.second}${off < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

// json = gridpoint response ({properties:{...}}); returns 72 hourly rows from the current hour.
export function parseGridData(json, now = new Date()) {
  const props = (json && json.properties) || {};
  const maps = {};
  for (const [key, prop, amount] of FIELDS) {
    const p = props[prop];
    const m = new Map();
    if (p && Array.isArray(p.values)) {
      const f = conv[p.uom] || (v => v);
      for (const { validTime, value } of p.values) {
        if (!validTime) continue;
        const v = typeof value === "number" ? f(value) : null;
        for (const e of expandValidTime(validTime, v, amount)) m.set(e.ms, e.value);
      }
    }
    maps[key] = m;
  }
  const start = Math.floor((now instanceof Date ? now.getTime() : +now) / HOUR) * HOUR;
  const hours = [];
  for (let i = 0; i < 72; i++) {
    const ms = start + i * HOUR;
    const row = { time: localISO(ms) };
    for (const [key] of FIELDS) row[key] = maps[key].has(ms) ? maps[key].get(ms) : null;
    hours.push(row);
  }
  return hours;
}

function cacheGet(key) {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const { t, v } = JSON.parse(raw);
    return Date.now() - t < TTL ? v : null;
  } catch { return null; }
}
function cacheSet(key, v) {
  try { if (typeof sessionStorage !== "undefined") sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch {}
}

async function fetchJson(url, ms = 10000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: "application/geo+json" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

// Try api.weather.gov directly, fall back to the Worker proxy.
let directFailed = false; // after one CORS/network failure, go straight to the proxy
async function nwsGet(path) {
  if (directFailed) return fetchJson(`/api/nws?path=${encodeURIComponent(path)}`, 15000);
  try { return await fetchJson(API + path); }
  catch (e1) {
    directFailed = true;
    try { return await fetchJson(`/api/nws?path=${encodeURIComponent(path)}`); }
    catch (e2) { throw new Error(`NWS request failed for ${path}: ${e1.message}; proxy: ${e2.message}`); }
  }
}

const toPath = u => (u.startsWith("http") ? new URL(u).pathname : u);

// Simulation site (hostname contains "sim", or sessionStorage sim=1 for local testing):
// the real 2026-03-13 forecast, time-shifted so the storm arrives ~30 h from now. Clearly labeled in the UI.
export const SIM = typeof location !== "undefined" && (/(^|[.-])sim([.-]|$)/.test(location.hostname) || (typeof sessionStorage !== "undefined" && sessionStorage.getItem("sim") === "1"));
async function simForecast(lat, lon) {
  const rp = await loadReplay("2026-03-13");
  const start = new Date(); start.setMinutes(0, 0, 0);
  const shift = start.getTime() - Date.parse(rp.hours[0].time);
  // Illustrative spatial spread (simulation only): east-side and riverfront ZIPs a little windier.
  const k = lon == null ? 1 : 1 + Math.max(-0.08, Math.min(0.08, (+lon + 83.1) * 0.35));
  const hours = rp.hours.map(h => ({ ...h, time: new Date(Date.parse(h.time) + shift).toISOString(), gust_mph: h.gust_mph == null ? null : Math.round(h.gust_mph * k * 10) / 10, wind_mph: h.wind_mph == null ? null : Math.round(h.wind_mph * k * 10) / 10 }));
  const t = (hh) => new Date(start.getTime() + hh * 36e5).toISOString();
  const alerts = [{ event: "High Wind Watch", headline: "SIMULATED High Wind Watch: gusts to 60 mph possible (not a real alert)", onset: t(26), ends: t(48) }];
  return { hours, alerts, gridUrl: null, updated: start.toISOString(), simulated: true };
}

export async function getForecast({ lat, lon, gridUrl } = {}) {
  if (SIM) return simForecast(lat, lon);
  const key = `nws:${gridUrl || (+lat).toFixed(2) + "," + (+lon).toFixed(2)}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  let gp;
  if (gridUrl) gp = toPath(gridUrl);
  else {
    if (lat == null || lon == null) throw new Error("getForecast needs lat/lon or gridUrl");
    const pt = await nwsGet(`/points/${(+lat).toFixed(4)},${(+lon).toFixed(4)}`);
    gp = toPath(pt.properties.forecastGridData);
  }
  const point = lat != null && lon != null ? `${(+lat).toFixed(4)},${(+lon).toFixed(4)}` : null;
  const [grid, al] = await Promise.all([
    nwsGet(gp),
    point ? nwsGet(`/alerts/active?point=${point}`).catch(() => ({ features: [] })) : Promise.resolve({ features: [] })
  ]);
  const alerts = (al.features || []).map(f => f.properties || {}).map(p => ({
    event: p.event, headline: p.headline || null,
    onset: p.onset || p.effective || null, ends: p.ends || p.expires || null
  }));
  const out = { hours: parseGridData(grid), alerts, gridUrl: API + gp, updated: (grid.properties && grid.properties.updateTime) || new Date().toISOString() };
  cacheSet(key, out);
  return out;
}

export async function loadReplay(date) {
  const r = await fetch(`/data/replay/${encodeURIComponent(date)}.json`);
  if (!r.ok) throw new Error(`Replay ${date} not found (HTTP ${r.status})`);
  const j = await r.json();
  return { hours: j.hours || [], lead: j.lead, date: j.date || date, alerts: j.alerts || [] };
}
