import { PLAN, AFTER, PULSE, RECEIPT } from "./prompts";

export interface Env { ASSETS: Fetcher; KV: KVNamespace; ANTHROPIC_API_KEY?: string; TAVILY_API_KEY?: string; ADMIN_TOKEN?: string; MODEL: string; FAST_MODEL: string; TAVILY_DAILY_CAP: string; CONTACT: string; }

const json = (d: unknown, status = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", ...h } });
const err = (status: number, error: string, message: string) => json({ error, message }, status);
class HttpErr extends Error { constructor(public status: number, public code: string, msg: string) { super(msg); } }
const missing = (name: string) => new HttpErr(503, "missing_secret", `${name} is not configured on the server.`);
const today = () => new Date().toISOString().slice(0, 10);
const UA = (env: Env) => `OutageReadyDetroit (${env.CONTACT})`;

// ---------- Claude (§8.1) ----------
// Parse model output as JSON: whole (fence-stripped) text first, then each balanced {...} span in order.
function parseModelJSON(s: string): any {
  const t = s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(t); } catch { /* scan below */ }
  for (let a = t.indexOf("{"); a >= 0; a = t.indexOf("{", a + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let i = a; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) { try { return JSON.parse(t.slice(a, i + 1)); } catch { break; } }
    }
  }
  throw new Error("no JSON object");
}

// One shared deadline for the whole chain, below the browser's 40 s timeout.
async function claudeRaw(env: Env, model: string, system: string, user: string, max_tokens: number, deadline: number): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw missing("ANTHROPIC_API_KEY");
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = deadline - Date.now();
    if (left < 3000) break;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), Math.min(25000, left));
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ac.signal,
        headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        // Haiku 5.5 thinks by default and thinking tokens count against max_tokens; off at low effort for short JSON.
        body: JSON.stringify({ model, max_tokens, system, messages: [{ role: "user", content: user }], thinking: { type: "disabled" }, output_config: { effort: "low" } }),
      });
      if ((r.status === 429 || r.status >= 500) && attempt === 0) { await new Promise((res) => setTimeout(res, 1500)); continue; }
      if (!r.ok) throw new HttpErr(502, "claude_error", `Claude API returned ${r.status}.`);
      const d: any = await r.json();
      const blk = (d?.content ?? []).find((c: any) => c?.type === "text");
      return String(blk?.text ?? "");
    } catch (e) {
      if (e instanceof HttpErr) throw e;
      if (attempt === 0) { await new Promise((res) => setTimeout(res, 1500)); continue; }
    } finally { clearTimeout(t); }
  }
  throw new HttpErr(504, "claude_timeout", "Claude API did not respond in time.");
}

// Returns parsed JSON; retries once with "Return only valid JSON." if time allows.
async function claudeJSON(env: Env, model: string, system: string, user: string, max_tokens: number): Promise<any> {
  const deadline = Date.now() + 35000;
  let text = await claudeRaw(env, model, system, user, max_tokens, deadline);
  try { return parseModelJSON(text); } catch { /* retry */ }
  text = await claudeRaw(env, model, system, user + "\n\nReturn only valid JSON.", max_tokens, deadline);
  try { return parseModelJSON(text); } catch { throw new HttpErr(502, "bad_json", "Claude returned something we could not read. Try again."); }
}

// ---------- Tavily + budget (§8.2) ----------
const getUsed = async (env: Env) => parseInt((await env.KV.get(`budget:${today()}`)) || "0", 10) || 0;
const cap = (env: Env) => parseInt(env.TAVILY_DAILY_CAP || "250", 10);

async function tavily(env: Env, path: "search" | "extract", body: object, cost: number): Promise<any> {
  if (!env.TAVILY_API_KEY) throw missing("TAVILY_API_KEY");
  const used = await getUsed(env);
  if (used + cost > cap(env)) return { skipped: "budget" };
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 25000);
  try {
    const r = await fetch(`https://api.tavily.com/${path}`, {
      method: "POST", signal: ac.signal,
      headers: { Authorization: `Bearer ${env.TAVILY_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { error: `tavily_${r.status}` };
    await env.KV.put(`budget:${today()}`, String(used + cost));
    return await r.json();
  } catch { return { error: "tavily_unreachable" }; } finally { clearTimeout(t); }
}
const tSearch = (env: Env, query: string, o: Record<string, unknown> = {}) =>
  tavily(env, "search", { query, search_depth: "basic", max_results: 5, ...o }, 1);

// ---------- Geocode (T3) ----------
async function geocode(env: Env, q: string): Promise<Response> {
  if (!q || q.length > 200) return err(400, "bad_request", "Enter a street address or ZIP.");
  if (/^\s*\d{5}\s*$/.test(q)) return err(400, "zip_only", "Looks like a ZIP code. Look it up in /data/zips.json instead.");
  const qq = /detroit|,\s*mi\b|michigan|\b\d{5}\b/i.test(q) ? q : `${q}, Detroit, MI`;
  const u = "https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress?benchmark=Public_AR_Current&vintage=Current_Current&format=json&address=" + encodeURIComponent(qq);
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 12000);
  let d: any;
  try {
    const r = await fetch(u, { signal: ac.signal, headers: { "user-agent": UA(env) } });
    if (!r.ok) return err(502, "geocode_failed", "The address lookup service had a problem. Try again.");
    d = await r.json();
  } catch { return err(504, "geocode_timeout", "The address lookup service did not respond. Try again."); } finally { clearTimeout(t); }
  const m = d?.result?.addressMatches?.[0];
  if (!m) return err(404, "no_match", "We could not find that address. Check the spelling or try a ZIP code.");
  const matched = String(m.matchedAddress || "");
  const zip = m.addressComponents?.zip || (matched.match(/(\d{5})(?:-\d{4})?\s*$/)?.[1] ?? "");
  const tract = m.geographies?.["Census Tracts"]?.[0];
  const county = m.geographies?.Counties?.[0];
  const state = tract?.STATE || county?.STATE || "";
  const cty = tract?.COUNTY || county?.COUNTY || "";
  const isMI = state ? state === "26" : /,\s*MI\b/i.test(matched);
  if (!isMI || (cty && cty !== "163")) return err(422, "out_of_area", "This app covers Detroit for now.");
  return json({ lat: m.coordinates?.y, lon: m.coordinates?.x, zip, tract: tract?.GEOID ?? null, matched });
}

// ---------- NWS proxy ----------
async function nws(env: Env, path: string): Promise<Response> {
  if (!/^\/(points|gridpoints|alerts)\//.test(path) || path.includes("..") || path.includes("//") || path.includes("\\"))
    return err(400, "bad_path", "Path must start with /points/, /gridpoints/, or /alerts/.");
  let r: Response;
  try { r = await fetch("https://api.weather.gov" + path, { headers: { "user-agent": UA(env), accept: "application/geo+json" }, signal: AbortSignal.timeout(15000) }); }
  catch { return err(504, "nws_timeout", "The Weather Service did not respond. Try again."); }
  return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json" } });
}

// ---------- Plan (T4) ----------
const sortKeys = (v: any): any => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function readBody(req: Request): Promise<any> {
  const t = await req.text();
  if (t.length > 8000) throw new HttpErr(413, "too_large", "Request body is too large.");
  let b: any;
  try { b = JSON.parse(t); } catch { throw new HttpErr(400, "bad_request", "Request body must be JSON."); }
  if (!b || typeof b !== "object" || Array.isArray(b) || typeof b.zip !== "string" || !/^\d{5}$/.test(b.zip))
    throw new HttpErr(400, "bad_request", "Body must be a JSON object with a 5-digit zip.");
  return b;
}
async function plan(req: Request, env: Env): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) throw missing("ANTHROPIC_API_KEY");
  const body = await readBody(req);
  if (body.prep && typeof body.prep.hours_until === "number") body.prep.hours_until = Math.round(body.prep.hours_until); // stable cache key
  const hash = await sha256(JSON.stringify(sortKeys(body)));
  const hit = await env.KV.get(`plan:${hash}`);
  if (hit) return new Response(hit, { headers: { "content-type": "application/json", "x-cache": "hit", "x-plan-hash": hash } });
  const out = await claudeJSON(env, env.MODEL, PLAN, JSON.stringify(body), 2500);
  const text = JSON.stringify(out);
  try { await env.KV.put(`plan:${hash}`, text, { expirationTtl: 21600 }); } catch { /* KV write limit: still return the plan */ }
  return new Response(text, { headers: { "content-type": "application/json", "x-cache": "miss", "x-plan-hash": hash } });
}

// ---------- Rules (T6, T6b) ----------
async function refreshRules(env: Env): Promise<any> {
  const urls = ["https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history"];
  const ex = await tavily(env, "extract", { urls, extract_depth: "basic" }, 1);
  const s1 = await tSearch(env, "outage credit eligibility", { include_domains: ["dteenergy.com", "michigan.gov"] });
  const s2 = await tSearch(env, "Attorney General Power Outage Credit Feedback and Inquiry Form", { include_domains: ["michigan.gov"] });
  const page = ex?.results?.[0];
  let text = page?.raw_content ? String(page.raw_content) : "";
  for (const r of s1?.results ?? []) if (text.length < 6000) text += `\n\n[${r.title}] (${r.url})\n${r.content ?? ""}`;
  text = text.slice(0, 6000);
  const sources = [...(page ? [{ title: page.title || "MPSC customer outage history", url: page.url || urls[0] }] : []),
    ...(s1?.results ?? []).map((r: any) => ({ title: r.title, url: r.url }))];
  const form = (s2?.results ?? []).find((r: any) => /attorney|ag|credit|inquiry|outage/i.test(`${r.title} ${r.url}`)) ?? s2?.results?.[0];
  const errors = [ex, s1, s2].filter((x) => x?.error || x?.skipped).map((x) => x.error || x.skipped);
  if (!text && !sources.length) return { stored: false, errors };
  const value = { text, sources, ag_form_url: form?.url ?? null, as_of: today(), retrieved_at: new Date().toISOString() };
  await env.KV.put("rules:latest", JSON.stringify(value));
  return { stored: true, chars: text.length, sources: sources.length, ag_form_url: value.ag_form_url, errors };
}
const getRules = async (env: Env) => { const v = await env.KV.get("rules:latest"); return v ? JSON.parse(v) : null; };

async function after(req: Request, env: Env): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) throw missing("ANTHROPIC_API_KEY");
  const body = await readBody(req);
  const rules = await getRules(env);
  const out = await claudeJSON(env, env.MODEL, AFTER, JSON.stringify({ ...body, rules: rules ?? "RULES NOT LOADED", today: today() }), 2500);
  return json(out);
}
async function receiptCheck(req: Request, env: Env): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) throw missing("ANTHROPIC_API_KEY");
  const body = await readBody(req);
  const rules = await getRules(env);
  // Send Detroit local times so the explanation and drafted inquiry never show UTC.
  const loc = (v: any) => { const d = new Date(v); return isNaN(+d) ? v : d.toLocaleString("en-US", { timeZone: "America/Detroit", dateStyle: "medium", timeStyle: "short" }); };
  if (Array.isArray(body.receipts)) body.receipts = body.receipts.slice(0, 50).map((r: any) => ({ start: loc(r?.start), end: loc(r?.end), hours: r?.hours, time_zone: "America/Detroit (Eastern)" }));
  const out = await claudeJSON(env, env.MODEL, RECEIPT, JSON.stringify({ ...body, rules: rules ?? "RULES NOT LOADED", ag_form_url: rules?.ag_form_url ?? null, today: today() }), 2500);
  return json(out);
}

// ---------- Pulse (T5) ----------
async function refreshPulse(env: Env): Promise<any> {
  const news = ["dteenergy.com", "freep.com", "detroitnews.com", "clickondetroit.com", "wxyz.com", "fox2detroit.com", "wdet.org", "outliermedia.org", "bridgedetroit.com", "michiganpublic.org"];
  const [a, b, c] = [
    await tSearch(env, "warming centers cooling centers resilience centers open in Detroit today", { include_domains: ["detroitmi.gov", "michigan.gov"] }),
    await tSearch(env, "DTE outage restoration update Detroit", { topic: "news", time_range: "day", include_domains: news }),
    await tSearch(env, "Detroit storm road closures flooding", { topic: "news", time_range: "day", include_domains: ["detroitmi.gov", "michigan.gov", ...news.slice(1)] }),
  ];
  const retrieved_at = new Date().toISOString();
  const errs = [a, b, c].filter((x) => x?.error || x?.skipped).map((x) => x.error || x.skipped);
  const res = (x: any) => (x?.results ?? []).map((r: any) => ({ title: r.title, url: r.url, content: String(r.content ?? "").slice(0, 400), published: r.published_date ?? "" }));
  const raw = { a: res(a), b: res(b), c: res(c) };
  let out: any;
  let note: string | undefined;
  if (!raw.a.length && !raw.b.length && !raw.c.length) {
    if (errs.length && errs.every((e: any) => e === "budget")) {
      const prev = await env.KV.get("pulse:latest");
      if (prev) { const v = JSON.parse(prev); if (!v.budget_skipped) await env.KV.put("pulse:latest", JSON.stringify({ ...v, budget_skipped: true })); }
    }
    return { stored: false, errors: errs };
  }
  try {
    out = await claudeJSON(env, env.FAST_MODEL, PULSE, JSON.stringify({ today: today(), help_search: raw.a, utility_news: raw.b, closures_news: raw.c }), 2500);
  } catch (e: any) {
    // Fallback: no structuring; keep raw titles with sources.
    note = `unstructured (${e?.code || "error"})`;
    const rel = /outage|power|storm|flood|closur|road|cooling|warming|center|resilien|DTE|weather|wind|shelter/i;
    const local = /Detroit|DTE|Wayne County|Michigan|metro Detroit/i;
    const keep = (arr: any[]) => arr.filter((r: any) => rel.test(`${r.title} ${r.content}`) && (local.test(String(r.title)) || /dteenergy\.com|detroitmi\.gov/i.test(String(r.url))) && !/facebook|instagram|x\.com|twitter|tiktok|reddit/i.test(r.url));
    raw.a = keep(raw.a); raw.b = keep(raw.b); raw.c = keep(raw.c);
    out = {
      help_sites: [], // headlines are not places; only Claude-structured results carry real sites
      updates: raw.b.map((r: any) => ({ text: r.title, source_url: r.url, published: r.published })),
      closures: raw.c.map((r: any) => ({ text: r.title, source_url: r.url })),
    };
  }
  const stamp = (arr: any[] = []) => arr.map((x) => ({ ...x, retrieved_at }));
  const value = { help_sites: stamp(out.help_sites), updates: stamp(out.updates), closures: stamp(out.closures), updated_at: retrieved_at, ...(note ? { note } : {}) };
  await env.KV.put("pulse:latest", JSON.stringify(value));
  return { stored: true, note, counts: { help_sites: value.help_sites.length, updates: value.updates.length, closures: value.closures.length }, errors: errs };
}

async function wayneAlertActive(env: Env): Promise<boolean> {
  try {
    const r = await fetch("https://api.weather.gov/alerts/active?zone=MIC163", { headers: { "user-agent": UA(env) }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return false;
    const d: any = await r.json();
    return (d?.features?.length ?? 0) > 0;
  } catch { return false; }
}

async function scheduled(env: Env) {
  if (!env.TAVILY_API_KEY) return;
  const now = Date.now();
  const p = await env.KV.get("pulse:latest");
  const upd = p ? Date.parse(JSON.parse(p).updated_at) : 0;
  const age = (now - upd) / 60000;
  if (age >= 120 || (age >= 30 && (await wayneAlertActive(env)))) await refreshPulse(env);
  const r = await env.KV.get("rules:latest");
  if (!r || Date.parse(JSON.parse(r).retrieved_at) < now - 86400000 + 60000) await refreshRules(env);
}

// ---------- Storm history backfill ----------
const STORM_DATES = ["2026-03-13", "2026-05-18", "2026-07-04", "2026-07-23", "2026-09-03", "2026-09-04"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
async function backfillStorms(env: Env): Promise<any> {
  const news = ["dteenergy.com", "freep.com", "detroitnews.com", "clickondetroit.com", "wxyz.com", "fox2detroit.com", "wdet.org", "outliermedia.org", "bridgedetroit.com", "michiganpublic.org", "michigan.gov"];
  const out: Record<string, string> = {};
  for (const date of STORM_DATES) {
    if (await env.KV.get(`storm:${date}`)) { out[date] = "exists"; continue; }
    const [y, m, d] = date.split("-").map(Number);
    const r = await tSearch(env, `DTE power outage Detroit storm ${MONTHS[m - 1]} ${d}, ${y}`, { include_answer: "basic", include_domains: news });
    let answer = typeof r?.answer === "string" ? r.answer.trim() : "";
    if (answer.length > 500) { const cut = answer.slice(0, 500); const i = cut.lastIndexOf(". "); answer = i > 150 ? cut.slice(0, i + 1) : cut.trimEnd() + "…"; }
    if (r?.error || r?.skipped || !answer) { out[date] = r?.error || r?.skipped || "no_answer"; continue; }
    const sources = (r.results ?? []).slice(0, 3).map((x: any) => ({ title: String(x.title ?? ""), url: String(x.url ?? "") }));
    await env.KV.put(`storm:${date}`, JSON.stringify({ date, answer, sources, retrieved_at: new Date().toISOString() }));
    out[date] = "stored";
  }
  return { results: out, used: await getUsed(env), cap: cap(env) };
}
async function getStorms(env: Env): Promise<Response> {
  const o: Record<string, unknown> = {};
  for (const d of STORM_DATES) { const v = await env.KV.get(`storm:${d}`); if (v) o[d] = JSON.parse(v); }
  return json(o);
}

// ---------- Router ----------
const adminOk = (req: Request, env: Env) => !!env.ADMIN_TOKEN && req.headers.get("x-admin") === env.ADMIN_TOKEN;

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname, m = req.method;
  if (p === "/api/health") return json({ ok: true, time: new Date().toISOString() });
  if (p === "/api/geocode" && m === "GET") return geocode(env, url.searchParams.get("q") || "");
  if (p === "/api/nws" && m === "GET") return nws(env, url.searchParams.get("path") || "");
  if (p === "/api/budget" && m === "GET") return json({ date: today(), used: await getUsed(env), cap: cap(env) });
  if (p === "/api/rules" && m === "GET") return new Response((await env.KV.get("rules:latest")) ?? '{"empty":true}', { headers: { "content-type": "application/json" } });
  if (p === "/api/pulse" && m === "GET") return new Response((await env.KV.get("pulse:latest")) ?? '{"empty":true}', { headers: { "content-type": "application/json" } });
  if (p === "/api/plan" && m === "POST") return plan(req, env);
  if (p === "/api/after" && m === "POST") return after(req, env);
  if (p === "/api/receipt-check" && m === "POST") return receiptCheck(req, env);
  if ((p === "/api/pulse/refresh" || p === "/api/rules/refresh") && m === "POST") {
    if (!adminOk(req, env)) return err(401, "unauthorized", "Admin token required.");
    if (!env.TAVILY_API_KEY) throw missing("TAVILY_API_KEY");
    return json(p === "/api/pulse/refresh" ? await refreshPulse(env) : await refreshRules(env));
  }
  if (p === "/api/storms" && m === "GET") return getStorms(env);
  if (p === "/api/storms/backfill" && m === "POST") {
    if (!adminOk(req, env)) return err(401, "unauthorized", "Admin token required.");
    if (!env.TAVILY_API_KEY) throw missing("TAVILY_API_KEY");
    return json(await backfillStorms(env));
  }
  return err(404, "not_found", "Unknown API route");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try { return await route(req, env, url); }
    catch (e) {
      if (e instanceof HttpErr) return err(e.status, e.code, e.message);
      return err(500, "server_error", "Something went wrong.");
    }
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) { ctx.waitUntil(scheduled(env).catch(() => {})); },
};
