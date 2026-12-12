export interface Env { ASSETS: Fetcher; KV: KVNamespace; ANTHROPIC_API_KEY?: string; TAVILY_API_KEY?: string; ADMIN_TOKEN?: string; MODEL: string; FAST_MODEL: string; TAVILY_DAILY_CAP: string; CONTACT: string; }
const json = (d: unknown, status = 200, h: Record<string,string> = {}) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", ...h } });
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/health") return json({ ok: true, time: new Date().toISOString() });
    if (url.pathname.startsWith("/api/")) return json({ error: "not_found", message: "Unknown API route" }, 404);
    return env.ASSETS.fetch(req);
  },
  async scheduled(_e: ScheduledEvent, _env: Env) {},
};
