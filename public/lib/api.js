// Thin fetch wrapper for the Worker API. Errors carry .status and .code.
export async function api(path, { method = "GET", body, timeout = 25000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(path, {
      method, signal: ctl.signal,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let j = null;
    try { j = await r.json(); } catch {}
    if (!r.ok) {
      const e = new Error((j && j.message) || `Request failed (${r.status})`);
      e.status = r.status; e.code = j && j.error; throw e;
    }
    return j;
  } catch (e) {
    if (e.name === "AbortError") { const x = new Error("The request timed out. Try again."); x.code = "timeout"; throw x; }
    if (!e.status) { e.code = e.code || "network"; e.message = e.message === "Failed to fetch" ? "Couldn't reach the server. Check your connection." : e.message; }
    throw e;
  } finally { clearTimeout(t); }
}
export const isOffline = e => e && (e.code === "missing_secret" || e.status === 503);
export const getJSON = async (p, fb = null) => { try { const r = await fetch(p); return r.ok ? await r.json() : fb; } catch { return fb; } };
