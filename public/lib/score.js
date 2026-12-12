// Risk engine (CLAUDE.md §7). Pure ES module: no DOM, no fetch. Works in browser and Node.
// Thresholds are version-0 hypotheses, not calibrated values.
export const CONFIG = {
  gust: [40, 50, 60],
  ice: [0.10, 0.25, 0.50],
  snow: [6, 10, null],
  thunderBump: { pct: 40, minGust: 35 },
  flood: { watch: 1.0, high: 2.0 },
  heatIndexF: 95, windChillF: 10,
  alertFloor: {
    "Tornado Warning": 3, "Extreme Wind Warning": 3,
    "Severe Thunderstorm Warning": 2, "High Wind Warning": 2, "Ice Storm Warning": 2,
    "Winter Storm Warning": 1, "Wind Advisory": 1, "Severe Thunderstorm Watch": 1, "Tornado Watch": 1
  }
};

export const TIERS = [
  { name: "Low", glyph: "●", line: "No storm threat to the grid in the next 3 days." },
  { name: "Elevated", glyph: "▲", line: "Some outages possible. Charge devices tonight." },
  { name: "High", glyph: "◆", line: "Outages likely in parts of the city. Get ready now." },
  { name: "Severe", glyph: "■", line: "Widespread, long outages possible. Act today." }
];

const TZ = "America/Detroit";
const HOUR = 3600e3;
const num = v => (typeof v === "number" && isFinite(v) ? v : null);
const max = a => { const v = a.filter(x => x != null); return v.length ? Math.max(...v) : null; };
const min = a => { const v = a.filter(x => x != null); return v.length ? Math.min(...v) : null; };
const sum = a => a.reduce((s, x) => s + (x || 0), 0);
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;

const dtf = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit"
});
function parts(ms) {
  const o = {};
  for (const p of dtf.formatToParts(new Date(ms))) o[p.type] = p.value;
  return o;
}
// ISO string in America/Detroit with offset, e.g. 2026-07-23T14:00:00-04:00
export function toLocalISO(ms) {
  const p = parts(ms);
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const offMin = Math.round((asUTC - Math.floor(ms / 1000) * 1000) / 60000);
  const sign = offMin < 0 ? "-" : "+";
  const a = Math.abs(offMin);
  const off = `${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${off}`;
}
// Floor ms to the local Detroit hour, then down to 00/06/12/18.
function blockFloor(ms) {
  const p = parts(ms);
  const hourStart = Math.floor(ms / HOUR) * HOUR; // Detroit offsets are whole hours
  return hourStart - (+p.hour % 6) * HOUR;
}

function tierFromThresholds(v, th) {
  if (v == null) return 0;
  let t = 0;
  th.forEach((x, i) => { if (x != null && v >= x) t = i + 1; });
  return t;
}

export function scoreHours(hours, alerts = [], now = new Date()) {
  hours = (hours || []).filter(h => h && h.time).map(h => ({ ...h, _ms: Date.parse(h.time) }))
    .filter(h => !isNaN(h._ms)).sort((a, b) => a._ms - b._ms);
  alerts = (alerts || []).filter(Boolean);
  const alertWin = alerts.map(a => ({
    a,
    s: a.onset ? Date.parse(a.onset) : -Infinity,
    e: a.ends ? Date.parse(a.ends) : Infinity
  }));

  const t0 = blockFloor(now instanceof Date ? now.getTime() : +now);
  const blocks = [];
  for (let i = 0; i < 12; i++) {
    const s = t0 + i * 6 * HOUR, e = s + 6 * HOUR;
    const hs = hours.filter(h => h._ms >= s && h._ms < e);
    const gust = max(hs.map(h => num(h.gust_mph)));
    const wind = max(hs.map(h => num(h.wind_mph)));
    const precip = sum(hs.map(h => num(h.precip_in)));
    const snow = sum(hs.map(h => num(h.snow_in)));
    const ice = sum(hs.map(h => num(h.ice_in)));
    const thunder = max(hs.map(h => num(h.thunder_pct)));

    const cands = []; // {tier, text}
    const gt = tierFromThresholds(gust, CONFIG.gust);
    if (gt > 0) cands.push({ tier: gt, text: `Gusts to ${Math.round(gust)} mph` });
    const it = tierFromThresholds(ice, CONFIG.ice);
    if (it > 0) cands.push({ tier: it, text: `${r2(ice)} in of ice` });
    const st = tierFromThresholds(snow, CONFIG.snow);
    if (st > 0) cands.push({ tier: st, text: `${r1(snow)} in of snow` });
    let tier = Math.max(gt, it, st);
    const tb = CONFIG.thunderBump;
    if (thunder != null && gust != null && thunder >= tb.pct && gust >= tb.minGust) {
      tier = Math.min(3, tier + 1);
      cands.push({ tier, text: `Thunderstorms likely (${Math.round(thunder)}%)` });
    }
    for (const { a, s: as, e: ae } of alertWin) {
      const f = CONFIG.alertFloor[a.event];
      if (f != null && as < e && ae > s) {
        if (f > tier) tier = f;
        cands.push({ tier: f, text: a.event });
      }
    }
    const drivers = tier === 0 ? [] : cands.sort((x, y) => y.tier - x.tier).slice(0, 2).map(c => c.text);
    blocks.push({
      start: toLocalISO(s), end: toLocalISO(e), tier, drivers,
      gust, precip: r2(precip), ice: r2(ice), snow: r1(snow), thunder,
      _wind: wind
    });
  }
  blocks.forEach(b => delete b._wind);

  let worst = blocks[0];
  for (const b of blocks) if (b.tier > worst.tier) worst = b;
  const worstOut = { tier: worst.tier, start: worst.start, end: worst.end, drivers: worst.drivers };

  // Flood: rolling 24 h precip over hourly series
  let total = 0, wstart = null;
  const pr = hours.map(h => num(h.precip_in) || 0);
  let run = 0;
  for (let i = 0; i < hours.length; i++) {
    run += pr[i];
    if (i >= 24) run -= pr[i - 24];
    if (run > total) { total = run; wstart = hours[Math.max(0, i - 23)].time; }
  }
  let level = total >= CONFIG.flood.high ? 2 : total >= CONFIG.flood.watch ? 1 : 0;
  for (const a of alerts) {
    if (a.event === "Flash Flood Warning" || a.event === "Flood Warning") level = Math.max(level, 2);
    else if (a.event === "Flood Watch") level = Math.max(level, 1);
  }
  const hi = max(hours.map(h => num(h.heat_index_f)));
  const wc = min(hours.map(h => num(h.wind_chill_f)));
  return {
    blocks, worst: worstOut,
    flood: { level, total_in: r2(total), window_start: wstart },
    heat: { flag: hi != null && hi >= CONFIG.heatIndexF, max_f: hi },
    cold: { flag: wc != null && wc <= CONFIG.windChillF, min_f: wc },
    alerts: alerts.map(a => ({ event: a.event, headline: a.headline ?? null, onset: a.onset ?? null, ends: a.ends ?? null }))
  };
}

// Replay: now = first hour of the file.
export function scoreReplay(replay) {
  const hours = replay.hours || [];
  const now = hours.length ? new Date(hours[0].time) : new Date();
  return scoreHours(hours, replay.alerts || [], now);
}

function fmtLabel(ms) {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
  return d.replace(":00", "").replace(",", "");
}

// T6a: first block with tier >= 2, else >= 1, else null.
export function prepWindow(result, now = new Date()) {
  if (!result || !result.blocks) return null;
  const b = result.blocks.find(x => x.tier >= 2) || result.blocks.find(x => x.tier >= 1);
  if (!b) return null;
  const dl = Date.parse(b.start);
  const hours_until = Math.max(0, (dl - (now instanceof Date ? now.getTime() : +now)) / HOUR);
  return { deadline: b.start, hours_until, tier: b.tier, label: `${fmtLabel(dl)} (${TIERS[b.tier].name})` };
}
