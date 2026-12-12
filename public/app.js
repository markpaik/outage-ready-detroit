import { h, fmtLong } from "/lib/ui.js";
import { getJSON } from "/lib/api.js";

const KEY = "loc";
const S = { replayDate: null, zip: null, lat: null, lon: null, theme: localStorage.getItem("theme") || null, params: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
let storms = [], gen = 0;
export const getState = () => S;
// setState(patch, quiet): re-renders the view when replay or location changed, unless quiet.
export function setState(patch, quiet) {
  const re = ("replayDate" in patch && patch.replayDate !== S.replayDate) || ["lat", "lon", "zip"].some(k => k in patch && patch[k] !== S[k]);
  Object.assign(S, patch);
  localStorage.setItem(KEY, JSON.stringify({ zip: S.zip, lat: S.lat == null ? null : Math.round(S.lat * 100) / 100, lon: S.lon == null ? null : Math.round(S.lon * 100) / 100, replayDate: S.replayDate }));
  if ("theme" in patch) { patch.theme ? localStorage.setItem("theme", patch.theme) : localStorage.removeItem("theme"); applyTheme(); }
  chrome();
  if (re && !quiet) route();
}
const $ = s => document.querySelector(s);
const applyTheme = () => { S.theme ? document.documentElement.dataset.theme = S.theme : delete document.documentElement.dataset.theme; };
const routeName = () => { const r = (location.hash.match(/^#\/(\w+)/) || [])[1]; return ["address", "map", "history"].includes(r) ? r : "address"; };

function chrome() {
  const rep = !!S.replayDate;
  document.querySelectorAll("#mode button").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.m === "replay") === rep)));
  const sel = $("#storms"); sel.hidden = !rep; if (rep) sel.value = S.replayDate;
  const rb = $("#ribbon"); rb.hidden = !rep;
  if (rep) {
    const st = storms.find(s => s.date === S.replayDate);
    rb.replaceChildren(`Replay · ${fmtLong(S.replayDate)} · ${st && st.lead === "hindcast" ? "hindcast" : "forecast as of 1 day before"} · `,
      h("button", { type: "button", class: "link", onclick: () => setState({ replayDate: null }) }, "Exit replay"));
  }
  const r = routeName();
  document.querySelectorAll("[data-r]").forEach(a => a.dataset.r === r ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.body.classList.toggle("is-replay", rep);
}

async function route() {
  const my = ++gen, name = routeName(), el = $("#view");
  chrome();
  el.replaceChildren(h("p", { class: "pad" }, "Loading…"));
  try {
    const m = await import(`/views/${name}.js`);
    if (my !== gen) return;
    el.replaceChildren(); el.className = "view-" + name;
    await m.render(el, S);
  } catch (e) {
    if (my !== gen) return;
    console.error(e);
    el.replaceChildren(h("div", { class: "pad" }, h("div", { class: "card" }, h("h2", null, "This view isn't ready yet"), h("p", null, `The ${name} view could not load.`), h("a", { href: "#/address" }, "Back to My address"))));
  }
}

storms = await getJSON("/data/storms.json", []);
const sel = $("#storms");
for (const s of storms) sel.append(h("option", { value: s.date }, fmtLong(s.date) + (s.calm ? " (calm check)" : s.customers_out ? ` · ${s.customers_out.toLocaleString()} out` : "")));
$("#mode").addEventListener("click", e => {
  const m = e.target.dataset && e.target.dataset.m; if (!m) return;
  if (m === "live") setState({ replayDate: null });
  else setState({ replayDate: S.replayDate || (storms.find(s => s.date === "2026-03-13") || storms[0] || {}).date || "2026-03-13" });
});
sel.addEventListener("change", () => setState({ replayDate: sel.value }));
$("#theme").addEventListener("click", () => {
  const dark = S.theme ? S.theme === "dark" : !matchMedia("(prefers-color-scheme: light)").matches;
  setState({ theme: dark ? "light" : "dark" });
});
addEventListener("hashchange", route);
const off = () => ($("#offline").hidden = navigator.onLine);
addEventListener("online", off); addEventListener("offline", off); off();
// Deep links for demo scenarios: /?replay=2026-03-13&zip=48205#/address  (replay=live exits replay)
{
  const q = new URLSearchParams(location.search);
  const patch = {};
  if (q.has("replay")) patch.replayDate = /^\d{4}-\d{2}-\d{2}$/.test(q.get("replay")) ? q.get("replay") : null;
  if (/^\d{5}$/.test(q.get("zip") || "")) {
    const z = (await getJSON("/data/zips.json", [])).find(x => x.zip === q.get("zip"));
    if (z) Object.assign(patch, { zip: z.zip, lat: z.lat, lon: z.lon });
  }
  if (Object.keys(patch).length) { setState(patch, true); history.replaceState(null, "", location.pathname + location.hash); }
}
applyTheme(); route();

// Simulation site: permanent banner, noindex, page title.
import("/lib/nws.js").then(({ SIM }) => {
  if (!SIM) return;
  document.title = "SIMULATION · " + document.title;
  const m = document.createElement("meta"); m.name = "robots"; m.content = "noindex,nofollow"; document.head.append(m);
  const b = document.createElement("div"); b.className = "sim-banner"; b.setAttribute("role", "note");
  b.innerHTML = "<strong>Simulated storm.</strong> Not a real forecast or warning. This demo replays the March 13, 2026 wind storm as if it arrives in about 30 hours. For real conditions see weather.gov and DTE.";
  document.body.prepend(b); document.body.classList.add("is-sim");
});
