import { setState } from "/app.js";
import * as Score from "/lib/score.js";
import { loadReplay } from "/lib/nws.js";

const GLYPH = ["●", "▲", "◆", "■"];
const NAMES = ["Low", "Elevated", "High", "Severe"];
const tName = (t) => Score.TIERS?.[t]?.name || NAMES[t];
const tGlyph = (t) => Score.TIERS?.[t]?.glyph || GLYPH[t];

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
function loadCss() {
  if (!document.querySelector("link[data-hv]")) document.head.append(h("link", { rel: "stylesheet", href: "/views/history.css", "data-hv": "1" }));
}
const fmtDate = (d) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" }).format(new Date(`${d}T12:00:00Z`));
const leadLabel = (l) => (!l ? "—" : /hind/i.test(l) ? "Hindcast" : /^1/.test(l) ? "1-day forecast" : `${l} forecast`);
const num = (v, d = 0) => (v == null || !isFinite(v) ? null : v.toFixed(d));

async function analyze(date) {
  try {
    const rp = await loadReplay(date);
    const hrs = rp.hours || [];
    const r = Score.scoreReplay ? Score.scoreReplay(rp) : Score.scoreHours(hrs, [], new Date(hrs[0].time));
    const gusts = hrs.map((x) => x.gust_mph).filter((v) => v != null);
    const rain = hrs.reduce((s, x) => s + (x.precip_in || 0), 0);
    return { ok: true, tier: r.worst.tier, gust: gusts.length ? Math.max(...gusts) : null, rain, lead: rp.lead };
  } catch (e) { return { ok: false }; }
}

export async function render(el, state) {
  loadCss();
  const root = h("div", { class: "hist" }, h("h1", {}, "Past storms"), h("p", { class: "muted", role: "status" }, "Loading storm history…"));
  el.replaceChildren(root);
  let storms = [];
  try {
    const r = await fetch("/data/storms.json", { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(r.status);
    storms = await r.json();
  } catch {
    root.replaceChildren(h("h1", {}, "Past storms"), h("p", { class: "err" }, "Storm history isn't available yet. Reload to retry."));
    return;
  }
  storms = [...storms].sort((a, b) => b.date.localeCompare(a.date));
  const rows = await Promise.all(storms.map(async (s) => ({ s, a: await analyze(s.date) })));
  const real = rows.filter((x) => !x.s.calm), calm = rows.filter((x) => x.s.calm);
  const rl = real.filter((x) => x.a.ok), cl = calm.filter((x) => x.a.ok);
  const flagged = rl.filter((x) => x.a.tier >= 2).length;
  const stayedLow = cl.filter((x) => x.a.tier === 0).length;
  let sum = `Flagged High or Severe before ${flagged} of ${rl.length} storms`;
  if (cl.length || calm.length) sum += `. Calm-day sanity check: ${stayedLow} of ${cl.length} stayed Low (expected at these thresholds, not proof of accuracy)`;
  sum += ".";
  const missing = rows.length - rl.length - cl.length;
  if (missing) sum += ` (${missing} replay${missing > 1 ? "s" : ""} not available yet.)`;

  let notes = {};
  try {
    const r = await fetch("/api/storms", { signal: AbortSignal.timeout(8000) });
    if (r.ok) { const j = await r.json(); if (j && typeof j === "object") notes = j; }
  } catch { /* no extra content */ }
  const dom = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };
  const tidy = (t) => (/[.!?…]$/.test(t.trim()) ? t.trim() : t.slice(0, Math.max(t.lastIndexOf(". ") + 1, 0) || undefined).trim() + (t.lastIndexOf(". ") > 100 ? "" : "…"));
  // Show real headlines + links from Tavily search, not generated summary text (answers had date errors).
  const whatHappened = (n) => {
    const seen = new Set();
    const src = ((n && n.sources) || []).filter((x) => /^https?:/.test(x.url) && dom(x.url) && x.title && !seen.has(x.title) && seen.add(x.title)
      && !/customer outage history/i.test(x.title) && !/\/20(1\d|2[0-5])\//.test(x.url))
      .map((x) => ({ ...x, url: x.url.split("?")[0] }));
    if (!src.length) return null;
    return h("details", { class: "what" },
      h("summary", {}, "News coverage"),
      h("p", { class: "wlabel" }, "Local news found by Tavily search. Headlines link to the original articles."),
      h("ul", { class: "wlist" }, src.map((x) => h("li", {},
        h("a", { href: x.url, target: "_blank", rel: "noopener" }, x.title), " ", h("span", { class: "muted" }, dom(x.url))))),
      n.retrieved_at ? h("p", { class: "muted wret" }, `retrieved ${fmtDate(String(n.retrieved_at).slice(0, 10))}`) : null);
  };

  const go = (date, hash) => { setState({ replayDate: date }, true); location.hash = hash; };
  const tbody = h("tbody", {}, rows.flatMap(({ s, a }) => {
    const src = s.source || "";
    const wh = whatHappened(notes[s.date]);
    const main = h("tr", { class: s.calm ? "calm" : "" },
      h("th", { scope: "row", style: "text-align:left;font-weight:600;white-space:nowrap" }, fmtDate(s.date), s.calm ? h("span", { class: "muted" }, " (calm day)") : ""),
      h("td", {}, s.customers_out != null ? s.customers_out.toLocaleString("en-US") : "—"),
      h("td", {}, a.ok ? h("span", { class: `tier t${a.tier}` }, `${tGlyph(a.tier)} ${tName(a.tier)}`) : h("span", { class: "muted" }, "Replay not available")),
      h("td", {}, a.ok ? (num(a.gust) != null ? `${num(a.gust)} mph` : "—") : "—"),
      h("td", {}, a.ok ? `${num(a.rain, 1)} in` : "—"),
      h("td", {}, a.ok ? leadLabel(a.lead) : "—"),
      h("td", {}, /^https?:/.test(src) ? h("a", { href: src, target: "_blank", rel: "noopener" }, "Source") : (/^docs\//.test(src) ? h("a", { href: "https://github.com/markpaik/outage-ready-detroit/blob/main/" + src, target: "_blank", rel: "noopener" }, src) : (src || "—"))),
      h("td", {}, a.ok ? h("div", { class: "acts" },
        h("button", { class: "p", type: "button", "aria-label": `Replay ${fmtDate(s.date)} in My address`, onclick: () => go(s.date, "#/address") }, "Replay"),
        h("button", { type: "button", "aria-label": `Show ${fmtDate(s.date)} on map`, onclick: () => go(s.date, "#/map") }, "Map")) : ""));
    return wh ? [main, h("tr", { class: "note" }, h("td", { colspan: "8" }, wh))] : [main];
  }));
  const table = h("table", {},
    h("caption", { style: "position:absolute;left:-9999px" }, "Past storms and what the app would have shown"),
    h("thead", {}, h("tr", {}, ["Date", "Customers out", "What the app would have shown", "Peak gust", "Rain total", "Lead", "Source", ""].map((c) => h("th", { scope: "col" }, c)))),
    tbody);
  root.replaceChildren(
    h("h1", {}, "Past storms"),
    h("p", { class: "summary" }, sum),
    h("p", { class: "muted" }, "Version-0 thresholds, not calibrated; small sample. Most missed storms were thunderstorms whose gusts a day-ahead airport forecast didn't show. ",
      h("a", { href: "https://github.com/markpaik/outage-ready-detroit/blob/main/docs/BACKTEST.md", target: "_blank", rel: "noopener" }, "Read the backtest")),
    h("div", { class: "wrap" }, table),
    h("p", { class: "foot" }, "Outage counts are DTE initial reports to the MPSC. Weather from Open-Meteo at Detroit Metro Airport. History is city-wide, not neighborhood-level.")
  );
}
