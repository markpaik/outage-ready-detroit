import * as Score from "/lib/score.js";
import { getForecast, loadReplay } from "/lib/nws.js";
import { miniMap } from "/lib/minimap.js";
import { api, isOffline, getJSON } from "/lib/api.js";
import * as R from "/lib/receipt.js";
import { setState } from "/app.js";
import { h, TIER, fmtDay, fmtHour, fmtDT, fmtWindow, dayKey, hms, hm, ago, sourceChip, haversine, tierBadge, chip, skeleton, toast, card, errBox, fmtLong } from "/lib/ui.js";

const QS = [["medical_device", "Someone uses powered medical equipment"], ["fridge_meds", "Medicine that needs a fridge"], ["kids_or_older", "Kids or older adults at home"], ["sump_pump", "Sump pump"], ["no_car", "No car"]];
const MED = "Use oxygen or other powered medical equipment? Call your equipment provider and doctor now about backup power. Trouble breathing? Call 911.";
const SAFETY = ["Life-threatening emergency? Call 911.", "Downed wire? Stay 25 feet away. Call 911 and DTE.", "Never run a generator, grill or camp stove indoors or in a garage. Carbon monoxide kills.", "Keep the fridge closed: food stays safe about 4 hours; a full freezer about 48 hours.", MED];
const DISC = "Your receipt stays on this device. It's your record, not an official one. Not legal advice. MPSC Customer Assistance 800-292-9555.";
const OFFLINE = "AI help is offline right now. The rest of the app still works.";
const OFFLINE_CREDIT = OFFLINE + " Questions about a credit? Call MPSC Customer Assistance at 800-292-9555. Your receipts are saved and printable.";
let offlinePlan = false;
const offlineNode = (t = OFFLINE) => h("div", { class: "note" }, t, answers.medical_device && t === OFFLINE && h("p", null, MED));
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

let timers = [], unsub = null, tok = 0, zips = null, pulse = null, rules = null;
let answers = ls("answers", {}), lang = ls("lang", "en"), C = {}, cards = {};

export async function render(el, st) {
  timers.forEach(clearInterval); timers = []; unsub && unsub(); const my = ++tok;
  zips = zips || await getJSON("/data/zips.json", []);
  if (st.replayDate && st.lat == null && zips.length) { const z = zips.find(x => x.zip === "48205") || zips[0]; setState({ zip: z.zip, lat: z.lat, lon: z.lon }, true); }
  const form = h("form", { class: "addr", role: "search" },
    h("input", { type: "text", id: "q", "aria-label": "Street address or ZIP code", placeholder: "Street address or ZIP, Detroit", autocomplete: "street-address", value: st.zip || "" }),
    h("button", { class: "btn primary", type: "submit" }, "Check"),
    h("button", { class: "btn ghost", type: "button", onclick: locate }, "Locate"));
  const msg = h("p", { class: "muted", id: "amsg", "aria-live": "polite" }, st.zip ? "Showing ZIP " + st.zip : "");
  const names = ["mini", "alerts", "head", "strip", "flood", "heat", "plan", "help", "updates", "power", "after", "area"];
  const order = { mini: 0, alerts: 1, head: 2, strip: 3, flood: 4, heat: 5, plan: 6, help: 8, updates: 9, power: 7, after: 10, area: 11 };
  cards = {}; for (const n of names) { cards[n] = h("div", { style: `order:${order[n]}`, hidden: ["alerts", "flood", "heat", "updates"].includes(n) }); }
  el.append(form, msg, h("div", { class: "cards" },
    h("div", { class: "col" }, cards.head, cards.strip, cards.plan, cards.power, cards.after),
    h("div", { class: "col" }, cards.mini, cards.alerts, cards.flood, cards.heat, cards.help, cards.updates, cards.area)));
  C = { st, msg };
  form.addEventListener("submit", async e => {
    e.preventDefault(); const q = form.q.value.trim(); if (!q) { msg.textContent = "Enter a street address or ZIP."; return; }
    msg.textContent = "Looking up…";
    try {
      let loc;
      if (/^\d{5}$/.test(q)) { const z = zips.find(x => x.zip === q); if (!z) throw new Error("That ZIP isn't in our Detroit data yet. Try a street address."); loc = { lat: z.lat, lon: z.lon, zip: z.zip }; }
      else loc = await api("/api/geocode?q=" + encodeURIComponent(q), { timeout: 15000 });
      if (loc.matched) { const parts = String(loc.matched).split(",").map(x => x.trim()); const city = parts.length >= 3 ? parts[parts.length - 3] : ""; if (city) setCity(city.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())); }
      msg.textContent = "Showing " + (loc.matched ? String(loc.matched).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/, Mi, /, ", MI ").replace(/, Mi\b/, ", MI") : (loc.zip || q));
      setState({ lat: loc.lat, lon: loc.lon, zip: loc.zip || null }, true); C.st = st; load(++tok); buildHelp();
    } catch (err) { msg.textContent = err.message; ++tok; cards.strip.replaceChildren(); cards.plan.replaceChildren(); cards.head.replaceChildren(); }
  });
  buildStatic(my);
  load(my);
}

function locate() {
  const msg = C.msg;
  if (!navigator.geolocation) { msg.textContent = "Location isn't available. Type an address or ZIP."; return; }
  msg.textContent = "Locating…";
  navigator.geolocation.getCurrentPosition(p => {
    const { latitude: lat, longitude: lon } = p.coords;
    const z = (zips || []).map(z => [haversine(lat, lon, z.lat, z.lon), z]).sort((a, b) => a[0] - b[0])[0];
    msg.textContent = "Using your location"; setState({ lat, lon, zip: z ? z[1].zip : null }, true); load(++tok); buildHelp();
  }, () => { msg.textContent = "Couldn't get your location. Type an address or ZIP."; }, { timeout: 10000 });
}

async function load(my) {
  const st = C.st;
  const hc = cards.head; hc.replaceChildren(card("", null, skeleton(4)));
  cards.strip.replaceChildren(); cards.plan.replaceChildren();
  if (!st.replayDate && st.lat == null) { hc.replaceChildren(card("", "Welcome", h("p", { class: "muted" }, "Before: a countdown. During: your phone is your meter. After: your receipt."), h("p", null, "Type a Detroit address or ZIP above to see your 3-day outage outlook."), h("p", { class: "muted" }, "Or ", h("button", { type: "button", class: "link", onclick: () => setState({ replayDate: "2026-03-13" }) }, "tap Replay"), " to see how the app would have looked before a past storm."))); paintArea(); return; }
  try {
    let hours, alerts, now, updated = null;
    if (st.replayDate) { const rep = await loadReplay(st.replayDate); hours = rep.hours; alerts = rep.alerts || []; C.lead = rep.lead; C.hours = hours; C.result = Score.scoreHours(hours, alerts, now = new Date(hours[0].time)); }
    else {
      const z = (zips || []).find(x => x.zip === st.zip);
      const f = await getForecast({ lat: st.lat, lon: st.lon, gridUrl: z && z.grid_url }); updated = f.updated;
      C.hours = f.hours; C.result = Score.scoreHours(f.hours, f.alerts, now = new Date());
    }
    if (my !== tok) return;
    C.now = now; C.updated = updated; C.prep = C.result.worst.tier > 0 ? Score.prepWindow(C.result, now) : null;
    paintRisk(); buildPlan(); paintArea(); paintMini();
  } catch (e) {
    if (my !== tok) return;
    hc.replaceChildren(card("", null, errBox("Couldn't reach the Weather Service. " + e.message, () => load(++tok))));
  }
}

function buildStatic() {
  buildHelp(); buildPower(); buildAfter();
}

// ---- headline / strip / flags
function paintRisk() {
  const r = C.result, w = r.worst, t = w.tier, st = C.st;
  const calm = t === 0 && !r.flood.level && !r.heat.flag && !r.cold.flag && !r.alerts.length;
  const why = t === 0 ? (calm ? TIER[0].line : "No wind or ice threat to the grid. See the flags below.") : (w.drivers.join(" · ") || TIER[t].line);
  const cd = h("p", { class: "count", "aria-live": "off" }), bar = h("div", { class: "bar", hidden: true }, h("i")), bt = h("p", { class: "small" });
  const staleH = C.updated ? (Date.now() - new Date(C.updated)) / 36e5 : 0;
  cards.head.replaceChildren(h("section", { class: `card head t${t}` },
    h("div", { class: "lbl" }, h("span", { "aria-hidden": "true" }, TIER[t].glyph), " ", TIER[t].name),
    C.prep && cd, C.prep && bar, C.prep && bt,
    h("p", { class: "why" }, (t > 0 ? fmtWindow(w.start, w.end) + " · " : "") + why),
    t > 0 && h("p", { class: "muted" }, TIER[t].line),
    staleH > 2 && h("p", { class: "stale" }, `Updated ${Math.round(staleH)} h ago`),
    h("p", { class: "small" }, st.replayDate ? "Risk tiers are rough estimates." : "Risk tiers are rough estimates, not predictions.")));
  if (C.prep) {
    const tick = () => {
      const hrs = st.replayDate ? C.prep.hours_until : (Date.parse(C.prep.deadline) - Date.now()) / 36e5;
      const n = Math.round(hrs);
      cd.textContent = hrs < 0.1 ? "Get ready now" : hrs < 1 ? "You have under 1 hour to get ready" : `You have about ${n} hour${n === 1 ? "" : "s"} to get ready`;
    };
    tick(); timers.push(setInterval(tick, 60000));
  }
  C.prog = () => {
    const bx = cards.plan.querySelectorAll(".check input"), done = [...bx].filter(b => b.checked).length;
    bar.hidden = !bx.length; bar.firstChild.style.width = bx.length ? done / bx.length * 100 + "%" : 0;
    bt.textContent = bx.length ? `Checklist: ${done} of ${bx.length} done` : "";
  };
  // strip
  const strip = h("div", { class: "strip", role: "group", "aria-label": "72-hour risk, six-hour blocks" });
  const days = h("div", { class: "days", "aria-hidden": "true" }), pop = h("div", { class: "pop", hidden: true, role: "region", "aria-live": "polite" });
  let open = -1;
  r.blocks.forEach((b, i) => {
    const lab = `${fmtDay(b.start)} ${fmtHour(b.start)} to ${fmtHour(b.end)}: ${TIER[b.tier].name}${b.drivers.length ? " — " + b.drivers.join(", ") : ""}`;
    const btn = h("button", { type: "button", class: `t${b.tier}`, "aria-label": lab, "aria-expanded": "false" }, h("span", { class: "g", "aria-hidden": "true" }, TIER[b.tier].glyph));
    btn.addEventListener("click", () => {
      strip.querySelectorAll("button").forEach(x => x.setAttribute("aria-expanded", "false"));
      if (open === i) { open = -1; pop.hidden = true; return; }
      open = i; btn.setAttribute("aria-expanded", "true"); pop.hidden = false;
      const num = [b.gust != null && `Gust ${Math.round(b.gust)} mph`, b.precip > 0 && `Rain ${(+b.precip).toFixed(1)} in`, b.ice > 0 && `Ice ${(+b.ice).toFixed(2)} in`, b.snow > 0 && `Snow ${(+b.snow).toFixed(1)} in`, b.thunder > 0 && `Thunder ${Math.round(b.thunder)}%`].filter(Boolean).join(" · ");
      pop.replaceChildren(h("div", null, h("strong", null, fmtWindow(b.start, b.end)), " ", tierBadge(b.tier), h("p", null, b.drivers.join(" · ") || "No storm drivers in this block."), num && h("p", { class: "muted" }, num)));
    });
    btn.addEventListener("keydown", e => {
      if (e.key === "Escape" && open > -1) { const bs0 = strip.querySelectorAll("button"); strip.querySelectorAll("button").forEach(x => x.setAttribute("aria-expanded", "false")); const o = open; open = -1; pop.hidden = true; bs0[o].focus(); return; }
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key], bs = strip.querySelectorAll("button");
      if (e.key === "Home" || e.key === "End") { e.preventDefault(); bs[e.key === "Home" ? 0 : bs.length - 1].focus(); return; }
      if (!k) return;
      e.preventDefault(); bs[Math.min(11, Math.max(0, i + k))].focus();
    });
    strip.append(btn);
    days.append(h("span", null, i === 0 || dayKey(b.start) !== dayKey(r.blocks[i - 1].start) ? fmtDay(b.start) : ""));
  });
  const sc = h("section", { class: "card" }, h("h2", null, "Next 72 hours"), !st.replayDate && h("p", { class: "nowl" }, "▼ now"), traceNode(), strip, days, pop, h("p", { class: "small" }, "Line: hourly peak gust. Shading: gusts above the 40, 50 and 60 mph thresholds. Blocks also count ice, snow, thunder and alerts."));
  cards.strip.replaceChildren(calm ? h("section", { class: "card" }, h("details", null, h("summary", null, "All clear for 3 days"), h("div", { style: "margin-top:12px" }, strip, days, pop))) : sc);
  // flags
  const show = (k, node) => { cards[k].hidden = !node; node ? cards[k].replaceChildren(node) : cards[k].replaceChildren(); };
  show("alerts", r.alerts.length && card("", "Weather alerts", h("ul", { class: "list" }, r.alerts.map(a => h("li", null, h("strong", null, a.event), a.headline && h("div", { class: "muted" }, a.headline), a.ends && h("div", { class: "small" }, "Until " + fmtDT(a.ends)))))));
  show("flood", r.flood.level >= 1 && card("", r.flood.level >= 2 ? "💧 High basement-flood risk" : "💧 Watch your basement",
    h("p", null, `About ${(+r.flood.total_in).toFixed(1)} in of rain could fall in 24 hours.`), h("ul", null, h("li", null, "Move things off the basement floor."), h("li", null, "Clear storm drains and gutters near your home."), h("li", null, "Sump pump? Know what you will do if the power goes out."))));
  show("heat", (r.heat.flag || r.cold.flag) && card("", r.heat.flag ? "🌡 Heat danger if power goes out" : "❄ Cold danger if power goes out",
    h("p", null, r.heat.flag ? `Heat index up to ${Math.round(r.heat.max_f)}°F.` : `Wind chill down to ${Math.round(r.cold.min_f)}°F.`),
    h("p", { class: "muted" }, r.heat.flag ? "Plan a cool place to go and check on neighbors." : "Plan a warm place to go. Layer up and check on neighbors.")));
}

// ---- 72-hour trace
function traceNode() {
  if (!document.getElementById("trace-css")) document.head.append(h("link", { id: "trace-css", rel: "stylesheet", href: "/styles/trace.css" }));
  const r = C.result, bl = r.blocks, t0 = Date.parse(bl[0].start), t1 = Date.parse(bl[11].end);
  const hs = (C.hours || []).map(x => ({ t: Date.parse(x.time), g: x.gust_mph, w: x.wind_mph, p: +x.precip_in || 0, time: x.time })).filter(x => x.t >= t0 && x.t < t1 && x.g != null && !isNaN(x.g));
  if (hs.length < 2) return null;
  const W = Math.max(280, (cards.strip.clientWidth || 640) - 34), H = 174, T = 16, PH = 120, RT = T + PH + 10;
  const mx = Math.max(...hs.map(x => x.g)), ymax = Math.max(70, Math.ceil(mx / 10) * 10);
  const X = t => (t - t0) / (t1 - t0) * W, Y = v => T + PH * (1 - v / ymax), f = n => +n.toFixed(1);
  const pk = hs.reduce((a, b) => b.g > a.g ? b : a), pkx = X(pk.t), pky = Y(pk.g);
  const gp = hs.map(x => f(X(x.t)) + "," + f(Y(x.g))).join(" "), wp = hs.filter(x => x.w != null).map(x => f(X(x.t)) + "," + f(Y(x.w))).join(" ");
  const area = `M${f(X(hs[0].t))},${f(Y(0))} L` + gp.replace(/ /g, " L") + ` L${f(X(hs[hs.length - 1].t))},${f(Y(0))} Z`;
  const bands = [[40, 50, "--rk-1"], [50, 60, "--rk-2"], [60, ymax, "--rk-3"]];
  const dayH = x => `${fmtDay(x)} ${fmtHour(x)}`;
  let o = `<defs>${bands.map((b, i) => `<clipPath id="tb${i}"><rect x="0" y="${f(Y(b[1]))}" width="${W}" height="${f(Y(b[0]) - Y(b[1]))}"/></clipPath>`).join("")}</defs>`;
  bands.forEach((b, i) => o += `<path d="${area}" clip-path="url(#tb${i})" style="fill:var(${b[2]})"/>`);
  o += `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--border)" stroke-width="1"/>`;
  hs.forEach((x, i) => { if (i && dayKey(x.time) !== dayKey(hs[i - 1].time)) o += `<line x1="${f(X(x.t))}" x2="${f(X(x.t))}" y1="${T}" y2="${Y(0)}" style="stroke:var(--border)" stroke-width="1"/>`; });
  [[40, "40 mph ▲ Elevated"], [50, "50 ◆ High"], [60, "60 ■ Severe"]].forEach(([v, l]) => o += `<line x1="0" x2="${W}" y1="${f(Y(v))}" y2="${f(Y(v))}" style="stroke:var(--border-strong)" stroke-width="1"/><text class="halo" x="2" y="${f(Y(v) - 3)}" font-size="10.5" style="fill:var(--text-3)">${l}</text>`);
  if (wp) o += `<polyline points="${wp}" fill="none" stroke-width="1" style="stroke:var(--text-3)"/>`;
  o += `<polyline points="${gp}" fill="none" stroke-width="1.75" stroke-linejoin="round" style="stroke:var(--text)"/>`;
  if (C.prep) {
    const dx = X(Date.parse(C.prep.deadline));
    if (dx >= 0 && dx <= W) o += `<line x1="${f(dx)}" x2="${f(dx)}" y1="${T}" y2="${Y(0)}" stroke-width="1.5" style="stroke:var(--brand)"/><text class="halo" x="${f(dx > 130 ? dx - 5 : dx + 5)}" y="${T + 10}" text-anchor="${dx > 130 ? "end" : "start"}" font-size="11" font-weight="600" style="fill:var(--brand)">Be ready by ${dayH(C.prep.deadline)}</text>`;
  }
  o += `<circle cx="${f(pkx)}" cy="${f(pky)}" r="3" style="fill:var(--text)"/><text class="halo" x="${f(pkx)}" y="${f(pky - 7)}" text-anchor="${pkx > W - 70 ? "end" : pkx < 70 ? "start" : "middle"}" font-size="12" font-weight="700" style="fill:var(--text)">peak ${Math.round(pk.g)} mph · ${dayH(pk.time)}</text>`;
  const rain = hs.reduce((a, x) => a + x.p, 0), bw = Math.max(1, W / 72 - 1);
  hs.forEach(x => { if (x.p > 0) { const bh = Math.min(1, x.p / 0.5) * 22; o += `<rect x="${f(X(x.t))}" y="${f(RT + 22 - bh)}" width="${f(bw)}" height="${f(bh)}" style="fill:var(--water)"/>`; } });
  o += `<text x="2" y="${RT + 32}" font-size="10" style="fill:var(--text-3)">${rain > 0 ? "Rain " + rain.toFixed(1) + " in" : "No rain"}</text>`;
  const aria = `Hourly peak gust for the next 72 hours. Peak ${Math.round(pk.g)} mph ${dayH(pk.time)}. Thresholds at 40, 50 and 60 mph.` + (C.prep ? ` Be ready by ${dayH(C.prep.deadline)}.` : "");
  return h("div", { class: "trace", html: `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${aria}">${o}</svg>` });
}

// ---- plan
const hash = s => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return (x >>> 0).toString(36); };
function buildPlan(auto) {
  const r = C.result, st = C.st, out = h("div", { "aria-live": "polite" });
  const ctx = `${st.zip}|${st.replayDate}|${lang}`, last = ls("plan:last", null);
  const langSeg = h("div", { class: "seg", role: "group", "aria-label": "Plan language" }, ...["en", "es"].map(l => h("button", { type: "button", "aria-pressed": String(lang === l), onclick: () => { const had = !!C.plan; lang = l; localStorage.setItem("lang", JSON.stringify(l)); buildPlan(had); } }, l === "en" ? "English" : "Español")));
  const btn = h("button", { class: "btn primary", type: "button", onclick: () => make() }, "Make my plan");
  async function make() {
    if (!/^\d{5}$/.test(st.zip || "")) { out.replaceChildren(h("div", { class: "note" }, "Enter a Detroit address or ZIP first.")); return; }
    btn.disabled = true; out.replaceChildren(skeleton(5));
    const w = r.worst, dl = C.prep ? new Date(C.prep.deadline) : null;
    const body = { zip: st.zip, lang, answers: Object.fromEntries(QS.map(([k]) => [k, !!answers[k]])),
      risk: { worst_tier: TIER[w.tier].name, worst_window: w.tier ? fmtWindow(w.start, w.end) : null, drivers: w.drivers, flood_level: r.flood.level, heat: r.heat.flag, cold: r.cold.flag, alerts: r.alerts.map(a => a.event) },
      prep: C.prep ? { deadline_local: `${fmtDay(dl)} ${fmtHour(dl)}`, hours_until: Math.round(C.prep.hours_until) } : null };
    try { offlinePlan = false; C.plan = await api("/api/plan", { method: "POST", body, timeout: 40000 }); localStorage.setItem("plan:last", JSON.stringify({ ctx, plan: C.plan })); showPlan(); }
    catch (e) { offlinePlan = isOffline(e); out.replaceChildren(offlinePlan ? offlineNode() : errBox(e.message, make)); }
    btn.disabled = false;
  }
  function showPlan() {
    const p = C.plan, key = "checks:" + hash(JSON.stringify(p)), sv = ls(key, {});
    out.replaceChildren(h("div", { lang }, p.headline && h("h3", null, p.headline), h("p", { class: "muted" }, p.explanation),
      (p.groups || []).map((g, gi) => h("div", { class: "group" }, g.when && h("h3", null, g.when), (g.items || []).map((it, ii) => {
        const id = `${gi}.${ii}`, cb = h("input", { type: "checkbox", id: "c" + id });
        cb.checked = !!sv[id]; cb.addEventListener("change", () => { sv[id] = cb.checked; localStorage.setItem(key, JSON.stringify(sv)); C.prog(); });
        return h("label", { class: "check" + (it.priority === "high" ? " hi" : ""), for: "c" + id }, cb, h("span", null, it.text));
      })))));
    C.prog();
  }
  cards.plan.replaceChildren(card("", "My plan", h("p", { class: "muted" }, "Optional: tell us about your household."),
    h("div", { class: "row" }, QS.map(([k, l]) => chip(l, answers[k], v => { answers[k] = v; localStorage.setItem("answers", JSON.stringify(answers)); }))),
    h("div", { class: "row", style: "margin-top:12px" }, btn, langSeg), h("p", { class: "small", lang: "es" }, "Español: el plan escrito por la IA estará en español."), out, h("p", { class: "small" }, "Plans are written by AI from the risk above. Not official guidance.")));
  if (last && last.ctx === ctx) { C.plan = last.plan; showPlan(); } else { C.plan = null; if (offlinePlan) out.replaceChildren(offlineNode()); }
  if (auto && !C.plan) make();
  C.prog();
}

// ---- help nearby + city updates
async function buildHelp() {
  const c = card("", "Help nearby", skeleton(3)); cards.help.replaceChildren(c);
  const [seed, pl] = await Promise.all([getJSON("/data/help_seed.json", []), pulse ? pulse : (pulse = api("/api/pulse", { timeout: 10000 }).catch(() => null))]);
  const st = C.st, loc = st.lat != null;
  const items = seed.map(s => ({ ...s, d: loc ? haversine(st.lat, st.lon, s.lat, s.lon) : null })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
  const live = ((pl && pl.help_sites) || []).filter(s => s && s.name && (String(s.address || "").trim() || String(s.name).length <= 60)).slice(0, 2).map(s => ({ ...s, live: true, source_url: s.source_url, when: s.retrieved_at || pl.updated_at }));
  const top = [...items.slice(0, 5), ...live];
  const tc = a => String(a || "").replace(/,?\s*Detroit,?\s*MI.*$/i, "").toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  const li = x => h("li", null, x.d != null && h("span", { class: "small" }, `${x.d.toFixed(1)} mi · `), h("strong", null, x.name), x.live && [" ", h("span", { class: "badge" }, "Mentioned today")],
    h("div", { class: "muted" }, [tc(x.address), x.hours || (/call before/i.test(x.note || "") ? "" : x.note)].filter(Boolean).join(" · ")),
    x.source_url && sourceChip(x.source_url, x.when ? ago(x.when) : ""));
  c.replaceChildren(h("div", null, h("h2", null, "Help nearby"), top.length ? h("ul", { class: "list" }, top.map(li)) : h("p", { class: "muted" }, "No saved places yet."),
    !loc && h("p", { class: "small" }, "Enter an address to sort by distance."), pl && pl.budget_skipped && h("p", { class: "small" }, "Live updates paused — showing saved places."), h("p", { class: "small" }, "Call before you go.")));
  const seen = new Set(), ups = [...((pl && pl.updates) || []), ...((pl && pl.closures) || []).map(x => ({ ...x, closure: true }))].filter(u => { const k = String(u.text || "").toLowerCase().slice(0, 30); if (seen.has(k)) return false; seen.add(k); return true; });
  if (ups.length) { cards.updates.hidden = false; cards.updates.replaceChildren(card("", "Local news" + (st.replayDate ? " (live today, not part of the replay)" : ""), h("ul", { class: "list" }, ups.map(u => { const ra = u.retrieved_at || pl.updated_at; return h("li", null, u.text, " ", u.source_url && sourceChip(u.source_url, u.published ? ago(u.published) : ra ? "retrieved " + ago(ra) : "")); })))); }
}

// ---- power-out card (Outage watch)
function buildPower() {
  const dyn = h("div"), body = h("div", null, dyn);
  const when = h("input", { type: "datetime-local", id: "when", "aria-label": "Time (optional)", style: "min-height:44px" });
  const zip = () => C.st.zip || "";
  function paint() {
    const p = R.pending(), kids = [];
    kids.push(h("ul", { class: "safety" }, SAFETY.map(s => h("li", null, s))), h("a", { class: "btn primary", href: "https://outage.dteenergy.com/", target: "_blank", rel: "noopener" }, "Report your outage to DTE"), h("p", { class: "small" }, "or call ", h("a", { href: "tel:8004774747" }, "800-477-4747")), h("p", { class: "small" }, "Check on neighbors, especially older adults."));
    kids.push(h("h3", null, "Outage watch"));
    if (R.supported()) {
      const on = R.isArmed();
      kids.push(h("p", { class: "muted" }, "Keep this page open on a plugged-in laptop or Android phone. We'll log when the power goes out and comes back."),
        h("div", { class: "row" }, h("button", { class: "chip", role: "switch", "aria-checked": String(on), "aria-pressed": String(on), onclick: async () => { try { on ? R.disarm() : await R.arm(zip()); } catch (e) { toast(e.message); } } }, on ? "Outage watch: on" : "Outage watch: off"),
          h("button", { class: "chip", "aria-pressed": "false", onclick: async e => { const b = e.currentTarget, v = b.getAttribute("aria-pressed") !== "true"; try { await R.keepAwake(v); b.setAttribute("aria-pressed", String(v)); if (v) toast("Screen stays awake. This uses more battery."); } catch (x) { toast(x.message); } } }, "Keep screen awake")),
        on && !p && h("p", null, h("span", { class: "dot" }), "Watching · plugged in"));
    } else kids.push(h("p", { class: "muted" }, "On this device, tap the buttons when your power goes out and comes back."));
    if (p && !p.end) { const t = h("div", { class: "timer", role: "timer" }, hms(Date.now() - new Date(p.start))); timers.push(setInterval(() => t.textContent = hms(Date.now() - new Date(p.start)), 1000)); kids.push(h("p", { class: "small" }, "Power out for"), t); }
    if (p && p.end) kids.push(h("div", { class: "note", role: "alertdialog", "aria-label": "Was this a power outage?" }, h("strong", null, "Was this a power outage?"), h("p", null, `${fmtDT(p.start)} to ${fmtDT(p.end)}`), h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => R.confirmPending(true) }, "Yes"), h("button", { class: "btn", onclick: () => R.confirmPending(false) }, "No, I unplugged it"))));
    else kids.push(h("p", { class: "small", style: "margin-top:12px" }, h("label", { for: "when" }, "Time (optional): ")), when, h("div", { class: "row", style: "margin-top:8px" },
      !p && h("button", { class: "btn", onclick: () => { R.startOutage(zip(), "manual", when.value || undefined); when.value = ""; } }, "My power just went out"),
      p && !p.end && h("button", { class: "btn primary", onclick: () => { try { R.endOutage(when.value || undefined); } catch (e) { toast(e.message); } when.value = ""; } }, "My power is back")));
    dyn.replaceChildren(...kids.filter(Boolean));
  }
  paint();
  cards.power.replaceChildren(h("section", { class: "card" }, h("details", { class: "fold", open: !!R.pending() }, h("summary", null, "My power is out"), body)));
  C.paintPower = paint;
}

// ---- after the storm + receipts
async function buildAfter() {
  const sit = { hours_without_power: 12, food_lost: false, medical: false, damage: false };
  const res = h("div", { "aria-live": "polite" }), rcpt = h("div", { id: "rcpt" }), chk = h("div", { "aria-live": "polite" });
  const hrs = h("input", { type: "number", min: 0, max: 720, value: 12, class: "stepper", id: "hrs", "aria-label": "Hours without power", onchange: e => sit.hours_without_power = +e.target.value || 0 });
  const go = h("button", { class: "btn primary", type: "button" }, "What may I be owed?");
  go.addEventListener("click", async () => {
    if (!/^\d{5}$/.test(C.st.zip || "")) { res.replaceChildren(h("div", { class: "note" }, "Enter a Detroit address or ZIP first.")); return; }
    go.disabled = true; res.replaceChildren(skeleton(4));
    try {
      const a = await api("/api/after", { method: "POST", body: { zip: C.st.zip, lang, situation: sit }, timeout: 40000 });
      res.replaceChildren(h("div", null, a.may_be_owed && a.may_be_owed.length > 0 && [h("h3", null, "You may be owed"), h("ul", null, a.may_be_owed.map(m => h("li", null, h("strong", null, m.item), " — ", m.why, " ", m.source_url && sourceChip(m.source_url))))],
        a.steps && [h("h3", null, "Next steps"), h("ul", null, a.steps.map(s => h("li", null, s.text || s)))],
        a.draft_message && [h("h3", null, "Draft message"), h("div", { class: "draft" }, a.draft_message), copyBtn(a.draft_message)],
        (a.sources || []).map(s => [sourceChip(s.url), " "]), h("p", { class: "small" }, `As of ${a.as_of || "today"} · Not legal advice · MPSC Customer Assistance 800-292-9555.`)));
    } catch (e) { res.replaceChildren(isOffline(e) ? offlineNode(OFFLINE_CREDIT) : errBox(e.message)); }
    go.disabled = false;
  });
  let ag = null; api("/api/rules", { timeout: 8000 }).then(r => { ag = r && r.ag_form_url; paint(); }).catch(() => {});
  function paint() {
    const list = R.loadReceipts(), sm = R.summary(list), dur = x => { const m = Math.round(x * 60); return m < 1 ? "<1 min" : `${Math.floor(m / 60)} h ${m % 60} min`; }, hrsOf = r => dur(R.hoursOf(r));
    const hdr = h("p", { class: "only-print" }, `Outage receipt · ZIP ${C.st.zip || "—"} · Resident-kept record, not an official utility record.`);
    const printBtn = h("button", { class: "btn no-print", onclick: () => { hdr.textContent = `Outage receipt · ZIP ${C.st.zip || "—"} · Resident-kept record, not an official utility record.`; rcpt.classList.add("printing"); const done = () => { rcpt.classList.remove("printing"); removeEventListener("afterprint", done); }; addEventListener("afterprint", done); print(); } }, "Print");
    rcpt.replaceChildren(h("div", null, h("h3", null, "Your outage receipts"),
      hdr,
      list.length ? [list.map(r => h("div", { class: "receipt" }, h("div", null, h("strong", null, fmtDT(r.start).split(",").slice(0, 2).join(",")), r.sample && " · Sample (demo)"), h("div", null, hrsOf(r)), h("div", { class: "muted" }, `Out ${fmtDT(r.start)} to Back ${fmtDT(r.end)}`), h("button", { class: "btn ghost no-print", "aria-label": "Delete receipt", onclick: () => R.remove(r.id) }, "Delete"))),
        h("p", null, `Outages in the last 12 months: ${sm.count_12mo} · Longest: ${dur(sm.longest_hours)}`),
        h("div", { class: "row no-print" }, printBtn, h("button", { class: "btn", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([R.toCSV(list)], { type: "text/csv" })), download: "outage-receipts.csv" }); a.click(); } }, "Download CSV"), h("button", { class: "btn primary", onclick: () => check(list, sm) }, "Check my credit"))]
        : h("p", { class: "muted" }, "No receipts yet. Use Outage watch or the buttons in \"My power is out\"."),
      h("div", { class: "row no-print", style: "margin-top:8px" }, C.st.replayDate && h("button", { class: "link", onclick: () => { const w = C.result.worst; R.addSample(C.st.zip || "", w.start); } }, "Load a sample receipt"), ag && h("a", { class: "btn", href: ag, target: "_blank", rel: "noopener" }, "Ask the Attorney General's office")),
      h("p", { class: "small" }, DISC)));
  }
  async function check(list, sm) {
    if (!/^\d{5}$/.test(C.st.zip || "")) { chk.replaceChildren(h("div", { class: "note" }, "Enter a Detroit address or ZIP first.")); return; }
    chk.replaceChildren(skeleton(4));
    const body = { zip: C.st.zip, lang, receipts: list.map(r => ({ start: r.start, end: r.end, hours: +R.hoursOf(r).toFixed(2) })), count_12mo: sm.count_12mo, longest_hours: +sm.longest_hours.toFixed(2), storm_context: { replay_date: C.st.replayDate, alerts_during: C.result ? C.result.alerts.map(a => a.event) : [] } };
    try {
      const v = await api("/api/receipt-check", { method: "POST", body, timeout: 40000 });
      chk.replaceChildren(h("div", { class: "note" }, h("span", { class: "verdict" }, { likely: "Likely", unlikely: "Unlikely" }[v.verdict] || "Unclear"), v.rule_matched && h("p", { class: "muted" }, "Rule: " + v.rule_matched), h("p", null, v.explanation),
        v.what_to_do && h("ul", null, v.what_to_do.map(x => h("li", null, x))), v.draft_inquiry && [h("h3", null, "Draft inquiry"), h("div", { class: "draft" }, v.draft_inquiry), copyBtn(v.draft_inquiry)],
        (v.sources || []).map(s => [sourceChip(s.url), " "]), h("p", { class: "small" }, `As of ${v.as_of || "today"} · Not legal advice · MPSC Customer Assistance 800-292-9555.`)));
    } catch (e) { chk.replaceChildren(isOffline(e) ? offlineNode(OFFLINE_CREDIT) : errBox(e.message, () => check(list, sm))); }
  }
  paint();
  unsub = R.subscribe(() => { paint(); C.paintPower && C.paintPower(); });
  const chips = h("div", { class: "row" }, ...[["food_lost", "Lost food"], ["medical", "Medical needs affected"], ["damage", "Home damage"]].map(([k, l]) => chip(l, false, v => sit[k] = v)));
  cards.after.replaceChildren(card("", "After the storm", h("p", { class: "muted" }, "Tell us what happened and we'll check current MPSC and DTE rules."),
    h("label", { for: "hrs" }, "Hours without power: "), hrs, h("div", { style: "margin:8px 0" }, chips), go, res, rcpt, chk));
}
const copyBtn = t => h("button", { class: "btn", type: "button", onclick: () => navigator.clipboard.writeText(t).then(() => toast("Copied"), () => toast("Couldn't copy")) }, "Copy");

// ---- your area
function paintArea() {
  const z = (zips || []).find(x => x.zip === C.st.zip), r = z && z.empower_rate;
  cards.area.replaceChildren(card("", "Your area", C.st.zip ? h("p", null, `ZIP ${C.st.zip}${z && z.name ? " · " + z.name : ""}`) : h("p", { class: "muted" }, "No ZIP yet."),
    r != null && h("p", null, `Electricity-dependent residents (emPOWER): ${(r <= 1 ? r * 100 : r).toFixed(1)}% of Medicare beneficiaries.`),
    h("p", null, h("a", { href: "#/history" }, "See past storms"))));
}

function paintMini() {
  const st = C.st; if (!cards.mini || st.lat == null) return;
  const tier = C.result && C.result.worst ? C.result.worst.tier : 0;
  const box = h("div", { class: "mm", role: "img", "aria-label": `Map of ZIP ${st.zip || ""} with nearby help sites` });
  cards.mini.replaceChildren(h("section", { class: "card mini" }, box, h("p", { class: "small" }, `Your ZIP ${st.zip || ""} shaded by risk · dots are help sites`)));
  miniMap(box, { lat: st.lat, lon: st.lon, zip: st.zip, tier }).catch(() => cards.mini.replaceChildren());
}
// Brand follows the city you look up ("Outage Ready <City>").
export function setCity(city) {
  const c = (city || "Detroit").trim(); const el = document.querySelector(".lg-d");
  if (el) el.textContent = " " + c;
  const a = document.querySelector("a.logo"); if (a) a.setAttribute("aria-label", "Outage Ready " + c);
  try { localStorage.setItem("city", c); } catch {}
}
try { const c = localStorage.getItem("city"); if (c) queueMicrotask(() => setCity(c)); } catch {}
