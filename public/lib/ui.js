// Small DOM + formatting helpers.
export const TZ = "America/Detroit";
export const TIER = [
  { name: "Low", glyph: "●", line: "No storm threat to the grid in the next 3 days." },
  { name: "Elevated", glyph: "▲", line: "Some outages possible. Charge devices tonight." },
  { name: "High", glyph: "◆", line: "Outages likely in parts of the city. Get ready now." },
  { name: "Severe", glyph: "■", line: "Widespread, long outages possible. Act today." }
];
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const F = (o) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...o });
export const fmtDay = d => F({ weekday: "short" }).format(new Date(d));
export const fmtHour = d => F({ hour: "numeric" }).format(new Date(d));
export const fmtDT = d => F({ weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(d));
export const fmtDate = d => F({ month: "short", day: "numeric", year: "numeric" }).format(new Date(d));
export const fmtLong = ymd => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }).format(new Date(ymd + "T12:00:00Z"));
export const dayKey = d => F({ year: "numeric", month: "numeric", day: "numeric" }).format(new Date(d));
export const fmtWindow = (s, e) => `${fmtDay(s)} ${fmtHour(s)} – ${dayKey(s) === dayKey(e) ? "" : fmtDay(e) + " "}${fmtHour(e)}`;
export const hms = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const p = n => String(n).padStart(2, "0"); return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
export const hm = ms => hms(ms).slice(0, -3);
export function ago(iso) {
  const m = (Date.now() - new Date(iso)) / 6e4;
  if (!isFinite(m)) return "";
  if (m < 2) return "just now"; if (m < 90) return `${Math.round(m)} min ago`;
  if (m < 2880) return `${Math.round(m / 60)} h ago`; return `${Math.round(m / 1440)} d ago`;
}
export const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "source"; } };
export function sourceChip(url, when) {
  return h("a", { class: "src", href: url, target: "_blank", rel: "noopener" }, domain(url) + (when ? ` · ${when}` : ""));
}
export function haversine(a, b, c, d) {
  const R = 3958.8, r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const tierBadge = t => h("span", { class: `tier t${t}` }, h("span", { "aria-hidden": "true" }, TIER[t].glyph), " ", TIER[t].name);
export const chip = (label, on, fn) => {
  const b = h("button", { type: "button", class: "chip", "aria-pressed": String(!!on) }, label);
  b.addEventListener("click", () => { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); fn(v); });
  return b;
};
export const skeleton = (n = 3) => h("div", { class: "skel", "aria-hidden": "true" }, Array.from({ length: n }, () => h("div")));
export function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = h("div", { id: "toast", role: "status", "aria-live": "polite" }); document.body.append(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 4000);
}
export const card = (cls, title, ...kids) => h("section", { class: "card " + cls }, title && h("h2", null, title), ...kids);
export const errBox = (msg, retry) => h("div", { class: "err", role: "alert" }, msg, " ", retry && h("button", { class: "btn", onclick: retry }, "Retry"));
