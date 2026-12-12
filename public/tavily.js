// Live panels: same-origin reads only. The page never calls Tavily.
const $ = (s) => document.querySelector(s);
const el = (t, props, ...kids) => {
  const n = document.createElement(t);
  for (const [k, v] of Object.entries(props || {})) v != null && (k === "class" ? (n.className = v) : n.setAttribute(k, v));
  for (const k of kids.flat()) k != null && k !== false && n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};
const ago = (iso) => {
  const t = Date.parse(iso); if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? "retrieved just now" : m < 60 ? `retrieved ${m} min ago` : m < 2880 ? `retrieved ${Math.round(m / 60)} h ago` : `retrieved ${Math.round(m / 1440)} days ago`;
};
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "source"; } };
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const link = (u, label) => { const h = safeUrl(u); return h ? el("a", { class: "chip", href: h, target: "_blank", rel: "noopener" }, label || host(u)) : null; };
async function get(path) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(path, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const fail = (box, what) => box.replaceChildren(el("p", { class: "err" }, `Could not load ${what} right now. The app itself still works; try reloading in a minute.`));

function item(it) {
  return el("li", null, it.text || it.name || "(untitled)", it.address ? ` — ${it.address}` : "", it.hours ? `, ${it.hours}` : "", " ",
    it.source_url && link(it.source_url), it.retrieved_at && el("span", { class: "small" }, ` ${ago(it.retrieved_at)}`));
}
function group(title, arr) {
  return el("div", null, el("h4", null, `${title} (${arr.length})`),
    arr.length ? el("ul", null, arr.slice(0, 6).map(item)) : el("p", { class: "empty" }, "None right now: only recent, Detroit-related items from the listed sources are kept."));
}
async function pulse() {
  const box = $("#live-pulse");
  try {
    const d = await get("/api/pulse");
    if (d.empty) return box.replaceChildren(el("p", { class: "empty" }, "No pulse has been stored yet. The scheduled refresh will fill it."));
    box.replaceChildren(
      el("p", { class: "small" }, "Last refresh: ", ago(d.updated_at) || "time unknown", d.note ? ` · mode: ${d.note} (structuring did not run for this refresh, so raw headlines with sources are shown)` : " · structured by Claude Haiku"),
      group("Help sites", d.help_sites || []), group("City and utility updates", d.updates || []), group("Closures", d.closures || []));
  } catch { fail(box, "the pulse"); }
}
async function rules() {
  const box = $("#live-rules");
  try {
    const d = await get("/api/rules");
    if (d.empty) return box.replaceChildren(el("p", { class: "empty" }, "No rules have been stored yet. The daily extract will fill it."));
    const txt = String(d.text || "").replace(/\s+/g, " ").trim();
    box.replaceChildren(
      el("p", null, el("strong", null, "As of "), d.as_of || "unknown", " · ", ago(d.retrieved_at) || ""),
      el("p", { class: "small" }, "First 300 characters of the extracted text (the full text goes to Claude, not to this page):"),
      el("blockquote", { class: "small" }, txt.slice(0, 300) + (txt.length > 300 ? "…" : "")),
      el("p", null, el("strong", null, "Sources: "), (d.sources || []).slice(0, 8).map((s) => link(s.url, s.title ? s.title.slice(0, 60) : host(s.url)))),
      el("p", null, el("strong", null, "Attorney General inquiry form: "), d.ag_form_url ? link(d.ag_form_url, host(d.ag_form_url)) : "not found in the latest search"));
  } catch { fail(box, "the rules"); }
}
async function budget() {
  const box = $("#live-budget");
  try {
    const d = await get("/api/budget");
    const pct = Math.min(100, Math.round((d.used / d.cap) * 100));
    const m = el("div", { class: "meter", role: "meter", "aria-valuemin": 0, "aria-valuemax": d.cap, "aria-valuenow": d.used, "aria-label": "Tavily credits used today" }, el("span", { style: `width:${pct}%` }));
    box.replaceChildren(el("p", null, el("strong", null, `${d.used} of ${d.cap}`), ` Tavily credits used on ${d.date} (hard cap).`), m);
  } catch { fail(box, "the budget"); }
}
pulse(); rules(); budget();
