import { setState } from "/app.js";
import * as Score from "/lib/score.js";
import { getForecast, loadReplay } from "/lib/nws.js";

const ML_JS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";
const ML_CSS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
const STYLE = "https://tiles.openfreemap.org/styles/positron"; // OpenFreeMap has no dark style; positron in both themes
const GLYPH = ["●", "▲", "◆", "■"];
const TZ = "America/Detroit";
const LAYERS = [["risk", "Risk"], ["need", "Help needed"], ["sites", "Help sites"]];
const DEF = ["#3DD68C", "#F7C948", "#FF8A3D", "#FF5C75"];

let cur = null; // current view session, cleaned on next render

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
function css(name, fb) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb; }
function tierName(t) { return (Score.TIERS?.[t]?.name) || ["Low", "Elevated", "High", "Severe"][t]; }
function tierGlyph(t) { return Score.TIERS?.[t]?.glyph || GLYPH[t]; }
function tierChip(t) {
  return h("span", { class: `tier-chip t${t}` }, tierGlyph(t), " ", tierName(t));
}
async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}
function loadCss() {
  if (!document.querySelector("link[data-mv]")) document.head.append(h("link", { rel: "stylesheet", href: "/views/map.css", "data-mv": "1" }));
}
function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((res, rej) => {
    if (!document.querySelector("link[data-mlcss]")) document.head.append(h("link", { rel: "stylesheet", href: ML_CSS, "data-mlcss": "1" }));
    const s = h("script", { src: ML_JS });
    s.onload = () => (window.maplibregl ? res(window.maplibregl) : rej(new Error("MapLibre missing")));
    s.onerror = () => rej(new Error("Could not load the map library"));
    document.head.append(s);
  });
}
const fmtBlock = (b) => {
  const s = new Date(b.start), e = new Date(b.end);
  const a = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric" }).format(s);
  const z = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric" }).format(e);
  return `${a}–${z}`;
};
const dayOf = (b) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(new Date(b.start));

function parseHash() {
  const q = (location.hash.split("?")[1]) || "";
  const p = new URLSearchParams(q);
  return { layer: p.get("layer"), t: p.get("t"), zip: p.get("zip") };
}

async function scoreAll(zips, replayDate, onProgress) {
  const out = new Map(); // zip -> result|null
  if (replayDate) {
    const rp = await loadReplay(replayDate);
    const now = new Date(rp.hours[0].time);
    const r = Score.scoreReplay ? Score.scoreReplay(rp) : Score.scoreHours(rp.hours, [], now);
    for (const z of zips) out.set(z.zip, r);
    onProgress(zips.length, zips.length);
    return { out, lead: rp.lead, errors: 0 };
  }
  const groups = new Map();
  for (const z of zips) {
    const k = z.grid_url || `pt:${z.lat},${z.lon}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(z);
  }
  const queue = [...groups.values()];
  let done = 0, errors = 0;
  async function worker() {
    while (queue.length) {
      if (cur?.dead) return;
      const g = queue.shift();
      let r = null;
      try {
        const f = await getForecast({ lat: g[0].lat, lon: g[0].lon, gridUrl: g[0].grid_url || undefined });
        r = Score.scoreHours(f.hours, f.alerts || []);
      } catch (e) { errors++; }
      for (const z of g) out.set(z.zip, r);
      done += g.length;
      onProgress(done, zips.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, worker));
  return { out, errors };
}

export async function render(el, state) {
  if (cur) cur.cleanup();
  loadCss();
  const sess = { dead: false, timer: null, map: null, cleanup() { this.dead = true; clearInterval(this.timer); try { this.map?.remove(); } catch {} } };
  cur = sess;
  const replayDate = state?.replayDate || null;
  const hp = parseHash();
  const S = {
    layer: LAYERS.some((l) => l[0] === hp.layer) ? hp.layer : "risk",
    t: Math.min(11, Math.max(0, parseInt(hp.t ?? "0", 10) || 0)),
    zip: hp.zip || null, list: false, results: new Map(), zips: [], playing: false,
  };

  // ---- DOM ----
  const canvas = h("div", { class: "mv-canvas", role: "application", "aria-label": "Map of storm risk by ZIP code. A list view is available." });
  const layerBtns = LAYERS.map(([k, label]) => h("button", { class: "mv-seg", type: "button", "aria-pressed": "false", "data-k": k, onclick: () => { S.layer = k; update(); } }, label));
  const layersBox = h("div", { class: "glass mv-layers", role: "group", "aria-label": "Map layer" }, layerBtns);
  const listBtn = h("button", { class: "mv-seg", type: "button", "aria-pressed": "false", onclick: () => { S.list = !S.list; update(); } }, "List view");
  const toggleBox = h("div", { class: "glass mv-toggle" }, listBtn);
  const legend = h("details", { class: "glass mv-legend" });
  if (innerWidth >= 500) legend.open = true;
  const progress = h("div", { class: "glass mv-progress", role: "status", "aria-live": "polite" }, "Loading ZIPs…");
  const label = h("span", { class: "mv-label", "aria-live": "polite" }, "—");
  const playBtn = h("button", { class: "mv-play", type: "button", "aria-label": "Play through the next 72 hours", onclick: togglePlay }, "▶");
  const range = h("input", { class: "mv-range", type: "range", min: "0", max: "11", step: "1", value: String(S.t), "aria-label": "Time block, 6 hours each", oninput: () => { S.t = +range.value; update(); } });
  const ticks = h("div", { class: "mv-ticks", "aria-hidden": "true" });
  const scrubNote = h("div", { class: "mv-scrubnote", hidden: true }, "Time slider applies to Risk");
  const scrub = h("div", { class: "glass mv-scrub" }, h("div", { class: "top" }, playBtn, range, label), ticks, scrubNote);
  const panel = h("aside", { class: "mv-panel", hidden: true, "aria-label": "ZIP details", "data-snap": "half" });
  const listBox = h("div", { class: "mv-list", hidden: true });
  const root = h("div", { class: "map-view" }, canvas, listBox, layersBox, toggleBox, progress, legend, scrub, panel);
  el.replaceChildren(root);

  function togglePlay() {
    S.playing = !S.playing;
    clearInterval(sess.timer);
    playBtn.textContent = S.playing ? "⏸" : "▶";
    if (S.playing) {
      if (S.t >= 11) S.t = 0;
      update();
      sess.timer = setInterval(() => { if (S.t >= 11) { S.playing = false; clearInterval(sess.timer); playBtn.textContent = "▶"; } else S.t++; update(); }, 1100);
    }
  }

  function closePanel() {
    const z = S.zip; S.zip = null; panel.hidden = true; update();
    const btn = z && [...listBox.querySelectorAll(".mv-zipbtn")].find((b) => b.textContent === z);
    (S.list && btn ? btn : canvas).focus?.();
  }
  const onKey = (e) => { if (e.key === "Escape" && S.zip) closePanel(); };
  document.addEventListener("keydown", onKey);
  const oc = sess.cleanup; sess.cleanup = function () { document.removeEventListener("keydown", onKey); oc.call(this); };
  canvas.tabIndex = -1;

  // ---- data helpers ----
  const zipBy = (z) => S.zips.find((x) => x.zip === z);
  const res = (z) => S.results.get(z);
  const tierAt = (z, t) => res(z)?.blocks?.[t]?.tier ?? null;
  const worstOf = (z) => {
    const r = res(z); if (!r) return null;
    const bs = r.blocks || [];
    let best = -1, i = 0;
    bs.forEach((b, k) => { if (b.tier > best) { best = b.tier; i = k; } });
    return best < 0 ? null : { tier: best, idx: i, block: bs[i] };
  };
  let rates = [];
  const pct = (v) => (v == null || rates.length < 2 ? (v == null ? 1 : 0.5) : rates.filter((x) => x <= v).length / rates.length);
  const priority = (z) => { const w = worstOf(z.zip); return w ? (w.tier / 3) * pct(z.empower_rate) : -1; };
  const fmtRate = (v) => (v == null ? "—" : `${(v * (v <= 1 ? 100 : 1)).toFixed(1)}%`);

  // ---- map ----
  let map = null, geo = null, sites = null;
  function pushData() {
    if (!map || !geo) return;
    const qs = [...rates].sort((a, b) => a - b);
    for (const f of geo.features) {
      const z = String(f.properties.zip);
      const zz = zipBy(z);
      f.properties.tier = tierAt(z, S.t) ?? -1;
      const rt = zz?.empower_rate;
      f.properties.need = rt == null || !qs.length ? -1 : Math.min(4, Math.floor((qs.filter((x) => x <= rt).length - 1) / qs.length * 5));
      f.properties.sel = z === S.zip ? 1 : 0;
    }
    map.getSource("zips")?.setData(geo);
  }
  function paint() {
    if (!map || !map.getLayer("z-fill")) return;
    const tc = [0, 1, 2, 3].map((i) => css(`--tier-${i}`, DEF[i]));
    const pc = [1, 2, 3, 4, 5].map((i) => css(`--plum-${i}`, "#9B78D1"));
    const base = S.layer === "need"
      ? ["match", ["get", "need"], 0, pc[0], 1, pc[1], 2, pc[2], 3, pc[3], 4, pc[4], "#7C889E"]
      : S.layer === "sites" ? css("--text-3", "#888")
      : ["match", ["get", "tier"], 0, tc[0], 1, tc[1], 2, tc[2], 3, tc[3], "#7C889E"];
    const op = S.layer === "sites"
      ? ["case", ["==", ["get", "sel"], 1], 0.25, 0.04] // sites: neutral base so the dots carry the layer
      : ["case", ["==", ["get", "sel"], 1], 0.85, ["==", ["get", "tier"], -1], 0.2, 0.55];
    const opNeed = ["case", ["==", ["get", "sel"], 1], 0.85, ["==", ["get", "need"], -1], 0.2, 0.6];
    const o = S.layer === "need" ? opNeed : op;
    map.setPaintProperty("z-fill", "fill-color", base);
    map.setPaintProperty("z-fill", "fill-opacity", o);
    map.setPaintProperty("z-circ", "circle-color", base);
    map.setPaintProperty("z-circ", "circle-opacity", o);
    map.setLayoutProperty("sites", "visibility", S.layer === "sites" ? "visible" : "none");
    map.setLayoutProperty("sites-halo", "visibility", S.layer === "sites" ? "visible" : "none");
    map.setPaintProperty("z-line", "line-color", css("--text-2", "#555"));
  }

  async function initMap() {
    let ml;
    try { ml = await loadMapLibre(); } catch (e) { mapError(e.message + ". The list view still works."); return; }
    if (sess.dead) return;
    try {
      map = sess.map = new ml.Map({ container: canvas, style: STYLE, center: [-83.10, 42.35], zoom: innerWidth < 500 ? 9.8 : 10.6, attributionControl: { compact: false } });
    } catch (e) { mapError("This browser could not start the map. The list view still works."); return; }
    map.addControl(new ml.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("error", (ev) => { if (ev?.error && /style|tiles/i.test(String(ev.error.message))) mapError("Map tiles did not load. The list view still works."); });
    map.on("load", () => {
      if (sess.dead) return;
      map.addSource("zips", { type: "geojson", data: geo || { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "z-fill", type: "fill", source: "zips", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#888", "fill-opacity": 0.5 } });
      map.addLayer({ id: "z-circ", type: "circle", source: "zips", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 16, "circle-color": "#888", "circle-stroke-width": 1, "circle-stroke-color": "#fff" } });
      map.addLayer({ id: "z-line", type: "line", source: "zips", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": "#555", "line-width": 0.8 } });
      map.addLayer({ id: "z-hover", type: "line", source: "zips", filter: ["==", ["get", "zip"], ""], paint: { "line-color": css("--text", "#000"), "line-width": 2 } });
      map.addLayer({ id: "z-sel", type: "line", source: "zips", filter: ["==", ["get", "sel"], 1], paint: { "line-color": css("--brand", "#6F82FF"), "line-width": 3 } });
      map.addSource("sites", { type: "geojson", data: sites || { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "sites-halo", type: "circle", source: "sites", layout: { visibility: "none" }, paint: { "circle-radius": 11, "circle-color": "#fff" } });
      map.addLayer({ id: "sites", type: "circle", source: "sites", layout: { visibility: "none" }, paint: { "circle-radius": 7, "circle-color": css("--brand-strong", "#3D4FE0") } });
      const hit = ["z-fill", "z-circ"];
      map.on("mousemove", hit, (e) => { map.getCanvas().style.cursor = "pointer"; map.setFilter("z-hover", ["==", ["get", "zip"], String(e.features[0].properties.zip)]); });
      map.on("mouseleave", hit, () => { map.getCanvas().style.cursor = ""; map.setFilter("z-hover", ["==", ["get", "zip"], ""]); });
      map.on("click", hit, (e) => { if (S.layer !== "sites") selectZip(String(e.features[0].properties.zip)); });
      map.on("click", "sites", (e) => {
        const p = e.features[0].properties;
        const c = h("div", {}, h("strong", {}, p.name || "Help site"), h("br"), p.address || "", p.note ? h("div", {}, p.note) : null,
          /^https?:/.test(p.source_url || "") ? h("a", { href: p.source_url, target: "_blank", rel: "noopener" }, "Source") : null);
        new ml.Popup({ maxWidth: "260px" }).setLngLat(e.lngLat).setDOMContent(c).addTo(map);
      });
      paint(); pushData(); fitIfPolys();
    });
  }
  function fitIfPolys() { /* keep default Detroit view per spec */ }
  function mapError(msg) {
    root.append(h("div", { class: "glass mv-error", role: "alert" }, msg, " ", h("button", { class: "mv-btn sec", type: "button", onclick: () => { S.list = true; update(); } }, "Open list view")));
  }

  // ---- panel / list ----
  function selectZip(z) { S.zip = z; S.list = S.list; update(); openPanel(); }
  function openPanel() {
    const z = zipBy(S.zip);
    if (!z) { panel.hidden = true; return; }
    const r = res(z.zip), b = r?.blocks?.[S.t], w = worstOf(z.zip);
    const snaps = ["peek", "half", "full"];
    panel.hidden = false;
    panel.replaceChildren(
      h("button", { class: "mv-handle", type: "button", "aria-label": "Resize panel", onclick: () => { panel.dataset.snap = snaps[(snaps.indexOf(panel.dataset.snap) + 1) % 3]; } }),
      h("button", { class: "mv-x", type: "button", "aria-label": "Close panel", onclick: closePanel }, "×"),
      h("h2", {}, `ZIP ${z.zip}`),
      h("p", { class: "sub" }, z.name || ""),
      h("button", { class: "mv-btn", type: "button", onclick: () => { setState({ zip: z.zip, lat: z.lat, lon: z.lon }, true); location.hash = "#/address"; } }, "Open in My address"),
      r ? h("dl", {},
        h("div", {}, h("dt", {}, `Tier ${b ? fmtBlock(b) : "now"}`), h("dd", {}, tierChip(b?.tier ?? 0))),
        h("div", {}, h("dt", {}, "Worst in 72 hours"), h("dd", {}, w ? tierChip(w.tier) : "—", w ? ` ${fmtBlock(w.block)}` : "")),
        h("div", {}, h("dt", {}, "Drivers"), h("dd", {}, (b?.drivers?.length ? b.drivers : w?.block?.drivers || []).length
          ? h("ul", {}, (b?.drivers?.length ? b.drivers : w.block.drivers).map((d) => h("li", {}, d))) : "No storm drivers in this block.")),
        h("div", {}, h("dt", {}, "Electricity-dependent residents (emPOWER)"), h("dd", {}, z.empower === "suppressed" ? "Suppressed (small numbers)" : fmtRate(z.empower_rate))))
        : h("p", {}, S.results.has(z.zip) ? "Forecast not available for this ZIP right now." : "Scoring…"),
      h("p", { class: "sub", style: "margin-top:12px" }, "Unofficial estimate. Check weather.gov and DTE.")
    );
    if (!panel.dataset.snap) panel.dataset.snap = "half";
  }
  function renderList() {
    const tr = (z) => worstOf(z.zip)?.tier ?? -1;
    const rows = [...S.zips].sort((a, b) => tr(b) - tr(a) || (a.empower_rate == null) - (b.empower_rate == null) || (b.empower_rate ?? 0) - (a.empower_rate ?? 0) || a.zip.localeCompare(b.zip));
    const t = h("table", {},
      h("caption", {}, (replayDate ? `Replay ${replayDate}. ` : "") + "Ranked by highest risk in the next 72 hours, then by share of residents on electricity-dependent equipment."),
      h("thead", {}, h("tr", {}, ["ZIP", "Worst tier", "When", "Electricity-dependent rate"].map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, rows.map((z) => {
        const w = worstOf(z.zip);
        return h("tr", {}, h("td", {}, h("button", { class: "mv-zipbtn", type: "button", "aria-label": `ZIP ${z.zip}, open details`, onclick: () => { selectZip(z.zip); } }, z.zip), z.name ? ` ${z.name}` : ""),
          h("td", {}, w ? tierChip(w.tier) : "—"), h("td", {}, w ? fmtBlock(w.block) : "—"), h("td", {}, z.empower_rate == null ? "no data" : fmtRate(z.empower_rate)));
      })));
    listBox.replaceChildren(t, h("p", { class: "mv-note" }, "Unofficial tool. Not a utility or government warning."));
  }

  // ---- update (single render path) ----
  function update() {
    layerBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === S.layer)));
    listBtn.setAttribute("aria-pressed", String(S.list));
    listBtn.textContent = S.list ? "Map view" : "List view";
    range.value = String(S.t);
    const blk = [...S.results.values()].find(Boolean)?.blocks?.[S.t];
    label.textContent = blk ? fmtBlock(blk) : "Loading…";
    range.setAttribute("aria-valuetext", label.textContent);
    const noT = S.layer !== "risk";
    for (const e of [range, playBtn]) { e.disabled = noT; e.setAttribute("aria-disabled", String(noT)); }
    scrub.classList.toggle("off", noT); scrubNote.hidden = !noT;
    if (noT && S.playing) togglePlay();
    listBox.hidden = !S.list;
    legend.hidden = scrub.hidden = layersBox.hidden = S.list;
    if (S.list) renderList();
    // legend
    const lg = [];
    if (S.layer === "need") {
      const mn = rates.length ? Math.min(...rates) : null, mx = rates.length ? Math.max(...rates) : null;
      lg.push(h("summary", {}, "Help needed"), h("div", { class: "row" }, h("span", {}, "Share of Medicare beneficiaries using electricity-dependent equipment (HHS emPOWER, Nov 2026)")),
        h("div", { class: "row" }, h("span", {}, `Light to dark: ${fmtRate(mn)} to ${fmtRate(mx)}`)),
        h("div", { class: "row" }, h("a", { href: "https://empowerprogram.hhs.gov/", target: "_blank", rel: "noopener" }, "About emPOWER data (opens in a new tab)")));
    } else if (S.layer === "sites") {
      lg.push(h("summary", {}, "Help sites"), h("div", { class: "row" }, h("span", { "aria-hidden": "true", style: "display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--text);box-shadow:0 0 0 2px var(--bg);margin-right:8px" }), h("span", {}, "Warming, cooling and charging places. Tap a dot for details; call first to confirm hours.")));
    } else {
      lg.push(h("summary", {}, "Risk for this time block"), h("div", { class: "row" }, [0, 1, 2, 3].map((i) =>
        h("span", {}, h("span", { style: `color:${css(`--tier-${i}`, DEF[i])}`, "aria-hidden": "true" }, tierGlyph(i)), ` ${tierName(i)}`))));
    }
    if (replayDate) lg.push(h("div", { class: "row" }, h("span", {}, "Replay uses airport weather for all ZIPs.")));
    legend.replaceChildren(...lg);
    // ticks
    const bl = [...S.results.values()].find(Boolean)?.blocks || [];
    ticks.replaceChildren(...Array.from({ length: 12 }, (_, i) => {
      const d = bl[i] ? dayOf(bl[i]) : "";
      return h("span", { class: i && bl[i - 1] && dayOf(bl[i - 1]) === d ? "mute" : "" }, i === 0 || (bl[i - 1] && dayOf(bl[i - 1]) !== d) ? d : "");
    }));
    if (S.zip) openPanel();
    paint(); pushData();
    // URL hash (no router re-trigger)
    const p = new URLSearchParams({ layer: S.layer, t: String(S.t) });
    if (S.zip) p.set("zip", S.zip);
    if (location.hash.startsWith("#/map")) history.replaceState(null, "", `#/map?${p}`);
  }

  // ---- load ----
  update();
  let zips = [];
  try { zips = await getJSON("/data/zips.json"); } catch (e) { progress.textContent = "ZIP list not available yet."; }
  if (sess.dead) return;
  S.zips = zips.map((z) => ({ ...z, zip: String(z.zip) }));
  rates = S.zips.map((z) => z.empower_rate).filter((v) => v != null);
  // geometry: polygons if available, else centroid circles
  try {
    geo = await getJSON("/data/zips.geojson");
    geo.features.forEach((f) => { f.properties = { ...f.properties, zip: String(f.properties.zip) }; });
  } catch {
    geo = { type: "FeatureCollection", features: S.zips.filter((z) => z.lat != null).map((z) => ({ type: "Feature", properties: { zip: z.zip }, geometry: { type: "Point", coordinates: [z.lon, z.lat] } })) };
  }
  // help sites: seed + pulse items that carry coordinates
  const sf = [];
  try {
    for (const s of await getJSON("/data/help_seed.json")) if (s.lat != null) sf.push({ type: "Feature", properties: { name: s.name, address: s.address, note: s.note, source_url: s.source_url }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } });
  } catch {}
  try {
    const pulse = await getJSON("/api/pulse");
    for (const s of pulse.items || pulse.places || []) if (s.lat != null && s.lon != null) sf.push({ type: "Feature", properties: { name: s.name || s.title, address: s.address || "", note: s.note || "", source_url: s.source_url || s.url || "" }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } });
  } catch {}
  sites = { type: "FeatureCollection", features: sf };
  initMap();
  update();
  if (!S.zips.length) return;
  progress.textContent = `Scoring 0 of ${S.zips.length} ZIPs…`;
  try {
    const r = await scoreAll(S.zips, replayDate, (d, n) => { if (!sess.dead) progress.textContent = `Scoring ${d} of ${n} ZIPs…`; });
    if (sess.dead) return;
    S.results = r.out;
    if (replayDate && hp.t == null) {
      const bs = [...r.out.values()].find(Boolean)?.blocks || [];
      let best = -1, bi = 0;
      bs.forEach((b, k) => { if (b.tier > best) { best = b.tier; bi = k; } });
      S.t = Math.min(11, bi);
    }
    const failed = [...r.out.values()].filter((v) => !v).length;
    progress.textContent = failed ? `Forecast unavailable for ${failed} of ${S.zips.length} ZIPs (shown gray).` : "";
    if (!failed) progress.hidden = true;
  } catch (e) {
    S.results = new Map(S.zips.map((z) => [z.zip, null]));
    progress.textContent = replayDate ? `Replay for ${replayDate} could not be loaded.` : "Could not score ZIPs. Retry by reloading.";
  }
  update();
}
