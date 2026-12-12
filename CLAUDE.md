# CLAUDE.md — Outage Ready Detroit (2-hour build)

You are building **Outage Ready Detroit** for the Claude Community × Tavily Build Day, Detroit, Track 3 "Ready for Anything."
This file is the single source of truth. You will be run **in a loop**: every iteration starts fresh, reads this file and `PROGRESS.md`, does ONE task, verifies it, deploys if the task says so, records what happened, and stops.

The product PRD and front-end PRD are in `docs/PRD.md` and `docs/FRONTEND_PRD.md` for reference and rationale; everything you need to build is in this file, and this file wins if they disagree. Commit `docs/` with the code.

---

## 0. Loop protocol (read first, every iteration)

1. Run `date -u +%Y-%m-%dT%H:%M:%SZ`. If `PROGRESS.md` does not exist, you are on iteration 1: create `PROGRESS.md` from the template in §15, write the start time, then do task T0.
2. Read `PROGRESS.md` and `TASKS.md`. Compute minutes elapsed since the start time.
3. Pick the **first unchecked P0 task** whose dependencies are checked. Never start a P1 task while any P0 task is unchecked. Never start a new feature after minute 112 (see §0.4).
4. Do only that task. Stay inside its time box. If you hit the box with the task working but rough, mark it done and note the rough edges. If it is blocked for more than 10 minutes, mark it `SKIPPED (reason)` and move on next iteration.
5. Run the task's **Verify** steps. Fix failures before marking done.
6. If the task says **Deploy**, run `npx wrangler deploy` and open/curl the live URL to confirm.
7. Update `TASKS.md` (check the box), append to `PROGRESS.md` (what changed, verify result, live URL, next task, known issues), run the secret scan in §12, then `git add -A && git commit -m "<task id>: <summary>" && git push`. The repo is **public**: if the scan finds anything, fix it before committing.
8. Stop. Do not start the next task in the same iteration unless the current one took under 3 minutes.

### 0.0 Human setup (do before starting the loop, ~5 minutes)
1. Node 20+ and git installed; `gh auth login` done (GitHub CLI, the account the public repo goes under).
2. `npx wrangler login` done (free Cloudflare account), or `CLOUDFLARE_API_TOKEN` exported.
3. Anthropic API key and Tavily API key ready. Put them in `.dev.vars` for local dev (`ANTHROPIC_API_KEY=...`, `TAVILY_API_KEY=...`, `ADMIN_TOKEN=<any random string>`); T0 pushes them to Worker secrets with `wrangler secret put`.
4. Start Claude Code in an empty folder containing only this `CLAUDE.md`.

### 0.1 Rules that never bend
- The deployed site must work at the end of **every** iteration. Never leave `main` broken.
- Secrets (`ANTHROPIC_API_KEY`, `TAVILY_API_KEY`, `ADMIN_TOKEN`) live only in Worker secrets (and, for local dev, in `.dev.vars`, which is git-ignored). Never in `public/`, never in git, never logged. **The GitHub repo is public**, so every commit is published the moment it's pushed.
- Only free services, except Claude and Tavily (see §3). Do not add any paid API, database, auth provider, analytics or font service that needs a key.
- No framework, no bundler, no build step for the front end. Vanilla ES modules in `public/`. CDN libraries only from `cdn.jsdelivr.net` or `unpkg.com`.
- Claude and the UI never invent numbers, places, phone numbers or rules. Every number comes from data or a tool; every Tavily fact shows its source link and time retrieved.
- Do not store or log street addresses. Only ZIP and tract may stay in the page state or URL.

### 0.2 When stuck
- A dependency or download fails twice → use the fallback written in the task; do not keep retrying.
- An API shape differs from this file → trust the real response, adapt, and note it in `PROGRESS.md`.
- Wrangler not authenticated → stop and write `BLOCKED: human must run npx wrangler login or set CLOUDFLARE_API_TOKEN` at the top of `PROGRESS.md`.

### 0.3 Time boxes (120 minutes total)
| Task | Box | Cumulative |
|---|---|---|
| T0 Scaffold + deploy + public repo | 10 | 10 |
| T1 Data prep | 17 | 27 |
| T2 Risk engine + tests | 7 | 34 |
| T3 View 1 core (geocode, NWS, headline, strip, alerts, flags) | 16 | 50 |
| T4 Claude plan + explanation | 11 | 61 |
| T5 Tavily pulse + Help nearby | 9 | 70 |
| T6 Power-out + After cards | 7 | 77 |
| T6a Prep-window countdown | 6 | 83 |
| T6b Outage receipt | 12 | 95 |
| T7 View 2 map | 9 | 104 |
| T8 View 3 storms + replay | 8 | 112 |
| T9 Ship: polish, a11y pass, deploy, demo check | 8 | 120 |

### 0.4 Freeze rules
- Minute 70: if T3–T4 are not done, T7 shrinks to "risk layer + list view only" and T8 shrinks to "July 23 replay only." T6a and T6b keep their places: they are the differentiators.
- Minute 112: feature freeze. Only bug fixes, copy fixes and deploys.
- Minute 117: final `wrangler deploy` and push, confirm live URL on mobile width, stop.

---

## 1. Mission and demo story

Type an address → get everything a Detroit household needs for the next storm: **before** (a countdown — "You have 9 hours to get ready" — outage risk for 72 hours, basement-flood flag, heat/cold danger, a personal checklist timed to the countdown), **during** (your plugged-in phone or laptop becomes your outage meter; what to do; where to go), **after** (your **outage receipt**: how long you were out, whether a credit should appear on your bill under today's rules, and a drafted inquiry if it doesn't). A **map** shows the whole city. A **history** view replays past storms.

Tagline: **Before: a countdown. During: your phone is your meter. After: your receipt.**

Demo (4 minutes) — build toward this:
1. Hook: "On July 23, 2026, 492,000 DTE customers lost power."
2. View 1 in **Replay: July 23, 2026** mode, eastside address → headline High/Severe with drivers → **"You have N hours to get ready"** → household questions → Claude's plan, timed to the countdown → Spanish.
3. Help nearby (Tavily, sources and times).
4. **Arm Outage watch, then unplug the laptop on stage** → receipt starts ticking. Plug back in → "Was this a power outage?" → Yes → receipt. Tap **Check my credit** → Claude explains, from today's MPSC/DTE rules (Tavily), whether a credit should appear, and drafts an inquiry.
5. View 2 map: scrub the 72-hour slider; electricity-dependent layer; ranked ZIP table.
6. View 3: storm table vs what happened, calm days staying Low.
7. Close: free services, national data, any US county.

---

## 2. Adversarial review — decisions already made (do not relitigate)

The plan was red-teamed for a 2-hour build. These decisions are final:

| # | Risk found | Decision |
|---|---|---|
| 1 | Full PRD (3 rich views) is ~2 days of work | Build a thin, polished vertical slice. P0 list in §4 is the scope. Everything else is P1. |
| 2 | Free Workers allow **10 ms CPU per request**; NWS gridpoint JSON is large | **Forecast fetching and scoring run in the browser** (`public/lib/nws.js`, `public/lib/score.js`). The Worker only handles secrets (Claude, Tavily), geocoding, and a pass-through NWS proxy fallback that streams without parsing. |
| 3 | KV free tier: **1,000 writes/day** | KV holds only: `pulse:latest`, `rules:latest`, `plan:<hash>` (bounded), `budget:<date>`. Expected < 300 writes/day. Never write per visitor without a cache key cap. |
| 4 | Workers Cache API may not persist on `*.workers.dev` | Do not depend on `caches.default`. Use KV (bounded) and browser `localStorage`/`sessionStorage`. |
| 5 | No free live outage feed; no neighborhood outage history | No "current outages" layer. Link to DTE's outage map. Say history is county-level. |
| 6 | Open-Meteo "Historical Forecast" API stitches the first hours of each run (≈ observed) and would overstate skill | Replay uses Open-Meteo **Previous Runs API** (forecast at 1–2 day lead; data from Jan 2024). If unavailable, fall back to Historical Forecast API and label the replay **"Hindcast: based on the weather that happened."** |
| 7 | Demo day weather may be calm | Replay mode is the primary demo path and must be one click from every view. |
| 8 | Tavily results can be stale | Official domains first, source + retrieved time on every item, "Call before you go," Claude may only use places Tavily or our seed data returned. |
| 9 | Claude calls cost money and time (5–20 s) | One plan call per (ZIP, tier pattern, answers, language) cached in KV 6 h and in localStorage. Show skeletons while waiting. Max 900 output tokens. |
| 10 | Data downloads can stall | Every data-prep step has a 5-minute fallback (§6). The app must run with only `zips.json`, `storms.json`, `help_seed.json`, and one replay file. |
| 11 | "Everything helpful" overwhelms | Headline first. Cards appear only when relevant. Calm day ≈ 4 cards. |
| 12 | Vulnerability map can stigmatize | Label layer "Where help may be needed." ZIP-level only. Show sources. |
| 13 | After-storm guidance could be wrong or read as legal advice | Pull current credit rules from MPSC/DTE pages via Tavily Extract (daily), show the date, say "Not legal advice," give MPSC Customer Assistance 800-292-9555. |
| 14 | Address privacy | Geocode in the Worker; never log query strings; keep only ZIP and tract client-side. |

---

## 3. Services and limits

| Service | Use | Limit / rule |
|---|---|---|
| Cloudflare Workers (free) | API + static assets + cron | 100,000 req/day; 10 ms CPU/request; 50 subrequests/request; static assets free |
| Workers KV (free) | small JSON blobs | 100,000 reads/day; 1,000 writes/day; 1 write/sec to same key |
| NWS API `api.weather.gov` | forecast + alerts | free; send `User-Agent: OutageReadyDetroit (contact@example.com)` from the Worker; browser calls are fine |
| Census Geocoder | address → lat/lon, tract, ZIP | free, no key |
| OpenFreeMap | map tiles for MapLibre | free, no key; attribution required |
| Open-Meteo | replay weather (data prep only) | free non-commercial; attribution "Weather data by Open-Meteo.com" |
| HHS emPOWER, CDC SVI, Census ZCTA shapes | data prep | free downloads |
| Claude API | plan, explanation, ask, after, memo | hackathon credits; models via env vars |
| Tavily | pulse, rules extract, ask | **8,000 credits total. Hard cap 250/day in code.** |

---

## 4. Scope

### P0 (must ship)
- View 1 "My address": geocode; 72-hour tier strip (12 × 6 h blocks); headline; **prep-window countdown**; NWS alerts; flood flag; heat/cold flag; household questions → Claude plan timed to the countdown (English, Spanish toggle); Help nearby (Tavily pulse + seed); "My power is out" card with **Outage watch**; "After the storm" card with **outage receipts** and **Check my credit**; replay toggle.
- View 2 "Map": ZIP choropleth of risk with 72-hour slider; layers: Risk, Electricity-dependent residents (emPOWER), Help sites; ZIP side panel; ranked ZIP table (list view).
- View 3 "History": 2026 storm list; replay table (tier the app would have shown vs customers out); calm-day checks; one-click "Open this replay in View 1."
- Worker: `/api/geocode`, `/api/nws` (proxy fallback), `/api/plan`, `/api/after`, `/api/pulse`, `/api/ask` (P0 only if time; else P1), cron pulse refresh, Tavily budget guard.
- Deploy on Cloudflare; mobile-first; dark/light; keyboard accessible; not-official banner.

### P1 (only after all P0 is checked)
Block club storm brief · Read my plan aloud · Snap your basement (Claude vision) · ODIN live county outages check · Ask chat with Tavily tool · Claude planner memo · SVI layer and weight sliders · Air-quality card · EAGLE-I timeline chart · Neighborhood receipts (aggregate, k ≥ 5) · Arabic/Bengali · Command palette (⌘K) · Text alerts (do not build; paid).

---

## 5. Architecture and file tree

```
outage-ready/
  CLAUDE.md  TASKS.md  PROGRESS.md
  wrangler.jsonc
  package.json
  src/worker.ts              # routes, cron, Claude + Tavily clients, budget guard
  src/prompts.ts             # system prompts (§9)
  src/safety.ts              # fixed safety copy reused by After/Power-out
  public/
    index.html               # app shell, nav, view containers, not-official banner
    styles/tokens.css        # design tokens (§11.1) — dark + light
    styles/app.css           # layout + components
    app.js                   # router (#/address, #/map, #/history), state, replay mode
    lib/nws.js               # points → gridData → hourly → normalized schema
    lib/score.js             # risk engine (pure, shared by live + replay), no DOM
    lib/api.js               # fetch wrappers for /api/*
    lib/ui.js                # tiny DOM helpers, skeletons, toasts
    views/address.js  views/map.js  views/history.js
    data/zips.json           # Detroit ZIPs: zip, name, lat, lon, gridpoint url, empower, empower_rate, svi (nullable)
    data/zips.geojson        # simplified ZIP polygons (fallback: none → circles)
    data/storms.json         # 2026 MPSC storm list + calm days
    data/help_seed.json      # seed help sites (rec centers, libraries, hubs) with source URLs
    data/replay/<date>.json  # hourly weather in the normalized schema
  scripts/                   # data prep (Node, run once)
  tests/score.test.mjs       # node --test
```

`wrangler.jsonc` (adapt names; keep keys):
```jsonc
{
  "name": "outage-ready-detroit",
  "main": "src/worker.ts",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "./public", "binding": "ASSETS", "not_found_handling": "single-page-application" },
  "kv_namespaces": [{ "binding": "KV", "id": "<from wrangler kv namespace create KV>" }],
  "triggers": { "crons": ["*/30 * * * *"] },
  "vars": {
    "MODEL": "claude-sonnet-5-5",
    "FAST_MODEL": "claude-haiku-5-5",
    "TAVILY_DAILY_CAP": "250",
    "CONTACT": "contact@example.com"
  }
}
```
Routes under `/api/*` go to the Worker; everything else is static assets. In the Worker's `fetch`, return `env.ASSETS.fetch(request)` for non-API paths.

---

## 6. TASKS (copy this list into `TASKS.md` during T0)

Each task: **Goal · Steps · Verify · Deploy?** Dependencies in brackets.

### T0 — Scaffold and deploy (P0, 10 min) [—]
Steps:
1. `git init -b main`; `npm init -y`; `npm i -D wrangler typescript @cloudflare/workers-types`.
   Create `.gitignore` **before the first commit**:
   ```
   node_modules/
   .wrangler/
   .dev.vars
   .env*
   scripts/.cache/
   *.zip
   *.shp
   *.dbf
   *.shx
   *.prj
   *.xlsx
   .DS_Store
   ```
   Add `LICENSE` (MIT) and a short `README.md` (one-paragraph pitch, live URL placeholder, how to run locally, data sources and attribution from §10.5, "Unofficial tool" disclaimer, and a note that API keys are Worker secrets).
1b. **Public GitHub repo.** Run `gh auth status` to find the signed-in account. If not signed in, write `BLOCKED: human must run gh auth login` in `PROGRESS.md` and stop. Otherwise: run the §12 secret scan, make the first commit, then `gh repo create outage-ready-detroit --public --source=. --remote=origin --push --description "Storm and outage readiness for Detroit — Claude × Tavily Build Day"`. If the name is taken, add `-2026`. Record the repo URL at the top of `PROGRESS.md`.
2. Create the tree in §5 with placeholder files. `public/index.html` shows the app shell with the three nav items and the not-official banner (§10.4). Load `styles/tokens.css` and `styles/app.css`.
3. `npx wrangler kv namespace create KV` → paste id into `wrangler.jsonc`.
4. Ask the human to run (or confirm already set): `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler secret put TAVILY_API_KEY`. If you cannot run interactive commands, write the instruction in `PROGRESS.md` and continue; endpoints must return a clear 503 JSON error if a secret is missing.
5. Worker: `GET /api/health` → `{ok:true, time}`; everything else → assets.
6. Create `TASKS.md` from this section and `PROGRESS.md` from §15.
Verify: `npx wrangler deploy`; `curl -s <url>/api/health`; page loads with nav and banner; `gh repo view --json visibility,url` shows `PUBLIC`; `git ls-files | grep -E "\.dev\.vars|\.env"` prints nothing.
Deploy: yes. Record the live URL and repo URL at the top of `PROGRESS.md`, and put the live URL in the README and the repo's homepage (`gh repo edit --homepage <url>`).

### T1 — Data prep (P0, 17 min) [T0]
Write Node scripts in `scripts/` (ESM). Each step has a 5-minute fallback.
1. **Detroit ZIP list** (`scripts/zips.mjs`): use this list, mark the partial ones: 48201 48202 48203* 48204 48205 48206 48207 48208 48209 48210 48211 48212* 48213 48214 48215 48216 48217 48219 48221 48223 48224 48226 48227 48228 48234 48235 48238 48239* 48243 (* shared with a neighboring city). Add a display name (neighborhood shorthand optional; can be blank).
2. **Centroids**: from the Census Gazetteer ZCTA file (`2020_Gaz_zcta_national.zip` on census.gov) filter to the list. Fallback: geocode "Detroit, MI <zip>" via Census Geocoder one by one.
3. **Shapes**: `cb_2020_us_zcta520_500k` (Census cartographic boundary). `npx mapshaper <shp> -filter '<list>.includes(ZCTA5CE20)' -simplify 8% keep-shapes -o format=geojson precision=0.0001 public/data/zips.geojson`. Target < 400 KB. Fallback: skip; map draws circles at centroids.
4. **NWS gridpoints**: for each centroid call `https://api.weather.gov/points/{lat},{lon}` (with User-Agent), store `forecastGridData` URL and `forecastZone` in `zips.json`. Dedupe identical grid URLs (store once, reference by index if you like).
5. **emPOWER**: download `https://empowerprogram.hhs.gov/2026_HHSemPOWERMapHistoricalDataset.xlsx`, parse with `xlsx` (npm), take the latest month for each Detroit ZIP: total Medicare beneficiaries and electricity-dependent count; compute rate. Fallback: leave `empower: null`; the layer shows "data unavailable."
6. **SVI** (P1 inside T1; skip if minute > 25): CDC/ATSDR SVI 2022 ZCTA CSV from the SVI download page; take `RPL_THEMES` per ZIP. Fallback: `svi: null`.
7. **storms.json** — hand-enter from the MPSC customer outage history page (initial reports):
   ```json
   [
    {"date":"2026-03-13","customers_out":164000,"source":"https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history"},
    {"date":"2026-05-18","customers_out":50000,"source":"…same"},
    {"date":"2026-07-04","customers_out":387000,"source":"…same"},
    {"date":"2026-07-23","customers_out":492000,"source":"…same"},
    {"date":"2026-09-03","customers_out":107000,"source":"…same"},
    {"date":"2026-09-04","customers_out":238000,"source":"…same"}
   ]
   ```
   Add 3 calm days: pick 2026 dates at least 10 days from any storm above; confirm via the replay fetch that max gust < 30 mph and no precipitation > 0.5 in. Mark `"calm": true`.
8. **Replay weather** (`scripts/replay.mjs`): for each storm and calm day, fetch hourly data for Detroit Metro Airport (42.2124, -83.3534) from Open-Meteo **Previous Runs API** at a 1-day lead (see https://open-meteo.com/en/docs/previous-runs-api for exact variable naming; variables: wind gusts 10 m, wind speed 10 m, precipitation, snowfall, temperature 2 m, apparent temperature), units mph / inch / °F, window = storm date −1 day to +1 day, America/Detroit timezone. Normalize to the schema in §7.1 and write `public/data/replay/<date>.json` with `"lead":"1 day"`. Fallback: Historical Forecast API, `"lead":"hindcast"`. Do July 23 first; it alone is enough for the demo.
9. **help_seed.json** — seed sites with source URLs (verify addresses with the Census Geocoder in this script; store lat/lon; hours vary, so store none):
   - Adams Butzel Complex, 10500 Lyndon · Northwest Activities Center, 18100 Meyers · Heilmann Recreation Center, 19601 Crusade · Helen Moore Recreation Center, 11825 Dexter Ave · Crowell Recreation Center, 16630 Lahser · Coleman A. Young Recreation Center, 2751 Robert Bradby · Community Center at A.B. Ford Park, 100 Lenox St (also a resilience hub) · Williams Recreation Center, 8431 Rosa Parks · Kemeny Recreation Center, 2260 Fort St · Lasky Recreation Center, 13200 Fenelon · Patton Recreation Center, 2301 Woodmere · Eastside Community Network at The Stoudamire, Conner St (resilience hub; geocode or omit).
   - Source pages: City of Detroit cooling/respite center notices on detroitmi.gov (e.g. https://detroitmi.gov/node/107466) and https://detroitmi.gov/government/mayors-office/office-sustainability/resilience-and-adaptation/resilience-hubs-detroit. Each item: `{name, address, lat, lon, type: "rec_center"|"library"|"resilience_hub", source_url, note:"Hours vary — call before you go"}`.
   - Also add Detroit Public Library as a type with a link to its branch list (no per-branch rows needed).
Verify: `node -e` prints counts: zips ≥ 25 with grid URL, storms 6 + 3 calm, replay/2026-07-23.json exists with ≥ 48 hours, help_seed ≥ 8 with lat/lon. Commit data.
Deploy: yes (static data now live).

### T2 — Risk engine + tests (P0, 7 min) [T1]
Implement `public/lib/score.js` exactly per §7 as a pure ES module (no DOM, no fetch). Write `tests/score.test.mjs` with `node --test`:
- July 23 replay → worst tier ≥ High (if not, log the actual max gust and adjust thresholds in `CONFIG` only if the change is defensible; record it in PROGRESS).
- Each calm day → worst tier = Low.
- Unit cases: gust 62 mph → Severe; ice 0.3 in → High; Tornado Warning alert → Severe; null fields don't throw.
Verify: `node --test` passes. Deploy: no.

### T3 — View 1 core (P0, 16 min) [T2]
1. Worker `GET /api/geocode?q=` → Census Geocoder `https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress?address=<q>&benchmark=Public_AR_Current&vintage=Current_Current&format=json`. Return `{lat, lon, zip, tract, matched}` (zip from `addressComponents.zip` or the last 5 digits of `matchedAddress`). Reject non-Michigan or non-Wayne County results with a friendly message ("This app covers Detroit for now"). Do not log the query.
2. `public/lib/nws.js`: given lat/lon (or a stored grid URL), fetch `/points` → `forecastGridData` → parse into the §7.1 hourly schema; fetch `/alerts/active?point=lat,lon`. Browser-direct first; on network/CORS failure use `/api/nws?path=<encoded path under api.weather.gov>` (Worker streams the body; allowlist host; add User-Agent). Cache per grid URL in `sessionStorage` 20 min.
3. `views/address.js` renders (design per §11): address field (also ZIP accepted), headline card, 72-hour strip (12 blocks, tap/focus shows drivers), alerts list, flood flag card, heat/cold card, "Your area" mini-card (ZIP, emPOWER rate if present). Cards appear only when relevant (§11.6).
4. Replay toggle in the header: `Live | Replay ▾ (storm list)`. In replay, `nws.js` is bypassed and `data/replay/<date>.json` feeds `score.js`; a persistent amber-free **replay ribbon** says "Replay — July 23, 2026 · forecast as of 1 day before" (or "Hindcast").
Verify: live address "2 Woodward Ave, Detroit, MI" renders a strip; replay July 23 shows High/Severe; mobile width 375 px has no horizontal scroll.
Deploy: yes.

### T4 — Claude plan + explanation (P0, 11 min) [T3]
1. Worker `POST /api/plan` body `{zip, lang:"en"|"es", answers:{medical_device, fridge_meds, kids_or_older, sump_pump, no_car}, risk:{worst_tier, worst_window, drivers[], flood_level, heat, cold, alerts[]}}`.
2. Cache key = SHA-256 of the JSON body (sorted keys). Check KV `plan:<hash>` (TTL 6 h). If miss: call Claude `MODEL` with the PLAN prompt (§9.2), `max_tokens: 900`, expect strict JSON (§9.2 schema). If JSON parse fails, retry once with "Return only valid JSON." Then KV put with `expirationTtl: 21600`.
3. Client: household questions as 5 toggle chips (all optional); "Make my plan" button; skeleton while loading; render headline explanation + checklist grouped by time; checkbox state in `localStorage` per plan hash; EN/ES toggle re-requests with `lang`.
Verify: plan returns in < 20 s; second identical request returns from KV (log `cache:hit` header `x-cache`); no numbers appear that are not in `risk`.
Deploy: yes.

### T5 — Tavily pulse + Help nearby (P0, 9 min) [T4]
1. Worker Tavily client (§8) with budget guard.
2. `scheduled()` (cron every 30 min) → `refreshPulse(env)`: due if `now - pulse.updated_at ≥ 120 min`, or ≥ 30 min when any NWS alert is active for Wayne County (`/alerts/active?zone=MIC163` — verify zone code via the points response `county` field; fallback `area=MI` and filter by `areaDesc` containing "Wayne").
   Searches (basic, max_results 5): (a) warming/cooling/resilience centers open in Detroit today — `include_domains: ["detroitmi.gov","michigan.gov"]`; (b) DTE outage and restoration updates — `topic:"news", time_range:"day"`, include `dteenergy.com` plus local news domains (freep.com, detroitnews.com, clickondetroit.com, wxyz.com, fox2detroit.com, wdet.org, outliermedia.org, bridgedetroit.com, michiganpublic.org); (c) Detroit storm road closures and flooding — `topic:"news", time_range:"day"`.
   Then call Claude `FAST_MODEL` with the PULSE prompt (§9.4) to structure results into `{help_sites[], updates[], closures[]}`; every item keeps `source_url` and `retrieved_at`. Put KV `pulse:latest` (1 write).
3. `GET /api/pulse` → KV value (or `{empty:true}`); `POST /api/pulse/refresh` (dev only, requires header `x-admin: <ADMIN_TOKEN secret>`) to force one refresh for the demo.
4. Help nearby card: merge `help_seed.json` (always) + pulse `help_sites` (badge "Mentioned today" with source). Sort by distance (haversine). Show top 5: name, type icon, distance, source chip ("detroitmi.gov · 2 h ago"), "Call before you go." Updates and closures render as a compact "City updates" list (P0 if pulse has items).
Verify: force refresh once; `budget:<date>` shows ≤ 3 credits used; card renders seed even when pulse is empty.
Deploy: yes.

### T6 — Power-out + After cards (P0, 7 min) [T5]
1. Fixed safety copy in `src/safety.ts` and mirrored in the client (§10.3). "My power is out" card: report to DTE (link to DTE outage center), downed wires (stay 25 ft away, call 911 and DTE), generator outdoors only + CO warning, fridge 4-hour rule / freezer 48-hour full, medical devices (call provider/911 if life-sustaining), check on neighbors.
2. Daily (cron, once per UTC day) `refreshRules`: Tavily Extract (basic) on `https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history` plus one Tavily search `include_domains:["dteenergy.com","michigan.gov"]` for "outage credit eligibility"; store trimmed text (≤ 6,000 chars) + URLs + date in KV `rules:latest`.
3. `POST /api/after` `{zip, lang, situation:{hours_without_power, food_lost, medical, damage}}` → Claude `MODEL` with AFTER prompt (§9.3) + `rules:latest` → JSON `{may_be_owed[], steps[], draft_message, sources[], as_of}`. Not cached (rare).
4. After card: inputs as chips/stepper; result with sources and "Not legal advice · MPSC Customer Assistance 800-292-9555."
Verify: After returns with sources from `rules:latest`; with empty rules it still returns general steps and says rules could not be loaded.
Deploy: yes.

### T6a — Prep-window countdown (P0, 6 min) [T4]
1. In `score.js` add `prepWindow(result, now)`: the first block with tier ≥ 2 (else ≥ 1; else none) → `{deadline: block.start, hours_until, tier, label}`. In replay, `now` = the first hour of the replay file (so the replay opens about a day before the storm). Unit test: July 23 replay returns a deadline before the worst block.
2. Headline card sub-line: **"You have 9 hours to get ready"** (live-updating every minute, rounded: "about 9 hours", "under 1 hour", "Now"). If no deadline: no countdown line. Never show a countdown on Low.
3. Pass `prep: {deadline_local, hours_until}` into `/api/plan`; the PLAN prompt (§9.2) adds: "Time each group relative to the deadline, e.g. 'By 4 PM Thursday'. Put the most time-sensitive items first (charge devices, freeze water, refill prescriptions, move items off the basement floor)." Groups become "Now", "By <deadline − 6 h>", "Before <deadline>", "During", "After".
4. A slim progress bar under the countdown shows checklist items done vs total.
Verify: replay July 23 shows a countdown and a plan with clock-time group labels. Deploy: yes.

### T6b — Outage receipt (P0, 12 min) [T6]
The resident's own record of an outage, kept only on their device, checked against current credit rules.
1. `public/lib/receipt.js`:
   - **Outage watch** toggle in the "My power is out" card: "Keep this page open on a plugged-in laptop or Android phone. We'll log when the power goes out and comes back." Uses `navigator.getBattery()` and the `chargingchange` event (Chrome/Edge/Android). If unsupported (iPhone Safari, Firefox), hide the toggle and show "On this device, tap the buttons when your power goes out and comes back."
   - On charging → false while armed: create a pending receipt `{id, start, source:"device"}`; show a live timer. On charging → true: set `end`, then ask "Was this a power outage?" (Yes keeps it, No discards it — unplugging a laptop looks the same).
   - Manual buttons always available: "My power just went out" / "My power is back" (with an editable time).
   - Optional "Keep screen awake" using `navigator.wakeLock` when available; warn about battery use.
   - Storage: `localStorage` key `receipts` → `[{id, start, end, source, zip, confirmed}]`. Nothing is sent to the server except the summary in step 3. Times shown in America/Detroit.
2. After-the-storm card shows **Your outage receipts**: each with date, start, end, duration (h:mm); totals: outages in the last 12 months, longest outage. Buttons: Print (print CSS: one clean page), Download CSV, Delete.
3. **Check my credit** → `POST /api/receipt-check` body `{zip, lang, receipts:[{start, end, hours}], count_12mo, longest_hours, storm_context:{replay_date|null, alerts_during:[]}}`. Worker calls Claude `MODEL` with the RECEIPT prompt (§9.6) plus KV `rules:latest`. Returns `{verdict:"likely"|"unlikely"|"unclear", rule_matched, explanation, what_to_do[], draft_inquiry, sources[], as_of}`.
4. In `refreshRules` (T6) also run one Tavily search, `include_domains:["michigan.gov"]`, for the Attorney General's Power Outage Credit Feedback & Inquiry Form, and store its URL in `rules:latest.ag_form_url`. Show it as a button: "Ask the Attorney General's office" (opens in a new tab; the resident submits it themselves).
5. Replay demo helper: in replay mode only, a "Load a sample receipt" link creates one clearly labeled **Sample (demo)** receipt spanning the replay storm, so Check my credit can be shown without a real outage.
6. Copy: "Your receipt stays on this device. It's your record, not an official one. Not legal advice. MPSC Customer Assistance 800-292-9555."
Verify: on Chrome desktop, arm watch → unplug → timer starts → plug in → confirm → receipt saved; Check my credit returns a verdict citing `rules:latest` sources with a date; with empty rules it returns "unclear" and says rules couldn't be loaded. Deploy: yes.

### T7 — View 2 map (P0, 9 min) [T3]
1. MapLibre GL JS (CDN) with OpenFreeMap style (check https://openfreemap.org for style names; `positron` is a safe light base; use the dark style if one is listed, else positron in both themes). Center Detroit (42.35, -83.10), zoom 10.6. Attribution visible.
2. Load `zips.geojson` (or circles fallback). For each ZIP, score its grid (reuse `nws.js` + `score.js`; dedupe grid URLs; concurrency 6; progress text "Scoring 18 of 29 ZIPs…"). In replay mode every ZIP uses the same replay file (say so in the legend: "Replay uses airport weather for all ZIPs").
3. Layers (segmented control): **Risk** (fill by tier for the slider's block), **Electricity-dependent** (plum ramp by `empower_rate`, label "Where help may be needed"), **Help sites** (points from seed + pulse). Slider: 12 blocks, keyboard arrows, play button.
4. Click/Enter on a ZIP → side panel (bottom sheet < 768 px): tier now and worst in 72 h, drivers, emPOWER rate, "Open in My address." Map state in URL hash `#/map?layer=risk&t=5&zip=48205`.
5. List view toggle: ranked table of ZIPs by priority = `(worstTier/3) × (empower_rate percentile, or 1 if null)`; columns ZIP, worst tier, when, electricity-dependent rate.
Verify: slider changes fills; table is keyboard navigable; works at 375 px.
Deploy: yes.

### T8 — View 3 storms + replay (P0, 8 min) [T2]
1. Storm list (newest first): date, customers out (MPSC initial report), "What the app would have shown" = worst tier from `score.js` on `replay/<date>.json`, peak gust, rain total, lead label ("1-day forecast" or "Hindcast"), source link.
2. Calm days in the same table with customers out "—" and expected Low.
3. Summary line computed from the data: "Flagged High or Severe before N of 6 storms; stayed Low on N of 3 calm days." Never hard-code N.
4. Each row: "Replay in My address" (sets replay date and routes to View 1) and "Show on map."
5. Footnote: "Outage counts are DTE initial reports to the MPSC. Weather from Open-Meteo at Detroit Metro Airport. History is city-wide, not neighborhood-level."
Verify: summary numbers match the table. Deploy: yes.

### T9 — Ship (P0, 8 min) [all P0]
- Run the a11y checklist (§11.8) by reading the DOM and tabbing through; fix anything quick.
- Confirm: not-official banner on every view; secrets not in `public/`; `grep -ri "sk-ant\|tvly-" public/` is empty; no console errors on load; mobile 375 px.
- Write `DEMO.md` with the live URL, the exact clicks from §1, and the forced pulse refresh command (without the admin token value).
- Update `README.md`: live URL, screenshot-free feature list, architecture in 5 bullets, data sources and licenses, "How Tavily is used," "How Claude is used," limitations (version-0 thresholds, county-level history).
- Final deploy; final push; record live URL and repo URL.

### P1 tasks (only if all P0 checked, in this order)
P1-0a **Block club storm brief**: button on View 1 → `POST /api/brief {zip, lang, risk, prep, help_sites[]}` → Claude returns a one-page brief (tier, window, countdown deadline, 3 nearest open places with sources, "Check on neighbors who use oxygen or other powered medical equipment, have young kids or older adults, or have no car," DTE report link, 911 line). Render as a print-ready page with a QR code to the app (generate the QR client-side with a small CDN library) plus a "Copy as text message" button. Languages: en, es, ar (set `dir="rtl"`), bn.
P1-0b **Read my plan aloud**: `speechSynthesis` with the plan text; voice matched to `lang`; play/pause; hidden if unsupported.
P1-0c **Snap your basement**: file input (camera on phones) → `POST /api/snap` with a downscaled JPEG (≤ 1024 px, client-side canvas) → Claude vision → 5 specific prep items for what's visible (sump pump backup, items on the floor, drains, fridge packing). Don't store the image. Say "Photo is not saved."
P1-0d **ODIN check**: query ODIN's public county-level API for Wayne County (FIPS 26163) — see https://odin.ornl.gov/swagger-ui/index.html. If DTE data is present, add a "Customers out in Wayne County now" line to View 1 and View 2 with source and time; if absent, record that in PROGRESS and skip.
P1-a `/api/ask` with tool use (`tavily_search`, `get_context`) max 2 tool rounds, answer + sources; Ask card at bottom of View 1.
P1-b Claude planner memo on View 2 list view (`POST /api/memo` with top 10 ZIPs).
P1-c SVI layer + priority weight sliders.
P1-d Air-quality card (Open-Meteo air quality, browser-direct).
P1-e ⌘K command palette (address search, jump to view, toggle replay).
P1-f History backfill: one Tavily advanced search per storm → 3-sentence summary with sources, stored in KV `storm:<date>` (≈ 12 credits total).

---

## 7. Risk engine spec (`public/lib/score.js`)

### 7.1 Normalized hourly schema (both live NWS and replay produce this)
```js
{ time: "2026-07-23T14:00:00-04:00",   // ISO, local
  gust_mph: number|null, wind_mph: number|null,
  precip_in: number|null, snow_in: number|null, ice_in: number|null,
  thunder_pct: number|null,
  temp_f: number|null, heat_index_f: number|null, wind_chill_f: number|null }
```

### 7.2 Parsing NWS gridData (`nws.js`)
- Each property is `{ uom, values: [{ validTime: "2026-12-12T18:00:00+00:00/PT3H", value }] }`. Expand each value across every hour of its duration (ISO 8601 duration: `PT1H`, `PT6H`, `P1DT6H` …).
- Amount fields (`quantitativePrecipitation`, `snowfallAmount`, `iceAccumulation`) are totals over the interval → divide evenly per hour. Rate/instant fields (`windGust`, `windSpeed`, `temperature`, `heatIndex`, `windChill`, `probabilityOfThunder`) → repeat per hour.
- Units by `uom`: `wmoUnit:km_h-1` → mph × 0.621371; `wmoUnit:mm` → in ÷ 25.4; `wmoUnit:degC` → °F; `wmoUnit:percent` unchanged. Missing property → null.
- Keep the next 72 hours from now, local time (America/Detroit).

### 7.3 Blocks
12 blocks of 6 hours starting at the current local hour floored to 00/06/12/18. Per block: `max gust, max wind, sum precip, sum snow, sum ice, max thunder, max heat_index, min wind_chill`.

### 7.4 Tiers (0 Low, 1 Elevated, 2 High, 3 Severe) — all thresholds in one exported `CONFIG`
```js
export const CONFIG = {
  gust:   [40, 50, 60],      // mph → Elevated, High, Severe
  ice:    [0.10, 0.25, 0.50],// inches in block
  snow:   [6, 10, null],     // inches in block (wet snow on lines/trees)
  thunderBump: { pct: 40, minGust: 35 }, // +1 tier if both met (cap Severe)
  flood:  { watch: 1.0, high: 2.0 },     // inches in any 24 h window
  heatIndexF: 95, windChillF: 10,
  alertFloor: {
    "Tornado Warning": 3, "Extreme Wind Warning": 3,
    "Severe Thunderstorm Warning": 2, "High Wind Warning": 2, "Ice Storm Warning": 2,
    "Winter Storm Warning": 1, "Wind Advisory": 1, "Severe Thunderstorm Watch": 1, "Tornado Watch": 1
  }
};
```
These are version-0 hypotheses, not calibrated values. The UI must not present them as precise.
Block tier = max(gust tier, ice tier, snow tier) → thunder bump → floor by any active alert whose `onset..ends` overlaps the block.
Drivers: up to 2 short strings for the reasons that set the tier, e.g. `"Gusts to 55 mph"`, `"0.3 in of ice"`, `"Thunderstorms likely (60%)"`, `"Severe Thunderstorm Warning"`. Round mph to whole numbers, inches to 1 decimal (2 for ice).

### 7.5 Flags
- Flood: rolling 24 h precip max ≥ `flood.watch` → level 1 "Watch your basement"; ≥ `flood.high` → level 2 "High basement-flood risk"; any "Flood Watch"/"Flood Warning"/"Flash Flood Warning" alert → at least level 1/2 respectively.
- Heat: any heat_index ≥ 95 °F. Cold: any wind_chill ≤ 10 °F. These matter most if the power goes out.

### 7.6 Output
```js
{ blocks: [{start, end, tier, drivers:[], gust, precip, ice, snow, thunder}],
  worst: {tier, start, end, drivers}, flood: {level, total_in, window_start},
  heat: {flag, max_f}, cold: {flag, min_f}, alerts: [{event, headline, onset, ends}] }
```

---

## 8. Worker details

### 8.1 Claude client
`POST https://api.anthropic.com/v1/messages` with headers `x-api-key`, `anthropic-version: 2023-06-01`, `content-type: application/json`. Body `{model, max_tokens, system, messages}`. Parse `content[0].text`. Timeout 25 s (AbortController). On 429/5xx retry once after 1.5 s. Never send addresses—only ZIP and risk summary.

### 8.2 Tavily client
`POST https://api.tavily.com/search` header `Authorization: Bearer <TAVILY_API_KEY>`, body `{query, search_depth:"basic", topic, time_range, max_results:5, include_domains}`. `POST https://api.tavily.com/extract` body `{urls:[...], extract_depth:"basic"}`. Check https://docs.tavily.com if a field is rejected and adapt.
Budget guard (wrap every call): read KV `budget:<YYYY-MM-DD>` (int); credits = 1 per basic search, 2 per advanced, 1 per 5 successful basic extract URLs; if `used + cost > TAVILY_DAILY_CAP` → skip and return `{skipped:"budget"}`; else call and write back the new total. Expose `GET /api/budget` → `{date, used, cap}`.

### 8.3 Response conventions
JSON everywhere, `content-type: application/json`, errors `{error, message}` with proper status. CORS not needed (same origin). Add `x-cache: hit|miss` on `/api/plan`. Never echo the geocode query back in logs.

---

## 9. Prompts (`src/prompts.ts`)

### 9.1 Shared rules (prepend to every system prompt)
```
You write for Outage Ready Detroit, a free, unofficial preparedness tool for Detroit residents.
Rules:
- Use only numbers, places, times and rules given to you in the input or tool results. Never invent any.
- Plain language, about a 6th-grade reading level, warm and direct, like a neighbor who knows the grid. No jargon, no blame.
- Never say an outage will or will not happen. Describe the risk tier and what drives it.
- Safety first: for life-threatening situations say "Call 911." For downed wires: stay 25 feet away and call 911 and DTE.
- If information is missing, say what is missing in one short sentence.
- Output must be valid JSON matching the schema. No markdown, no commentary.
```

### 9.2 PLAN (model: MODEL)
System: shared rules + "Make a short, time-ordered plan for this household. Prioritize medical needs, then food and medicine, then heat/cold, then the home (sump pump, drains), then neighbors. 3–5 items per time group, each under 14 words. Spanish if lang is 'es' (natural Detroit-community Spanish, not literal)."
Schema:
```json
{"headline":"string (≤ 12 words)","explanation":"string (≤ 2 sentences, uses the drivers)",
 "groups":[{"when":"48 hours before"|"24 hours before"|"6 hours before"|"During"|"After","items":[{"text":"string","priority":"high"|"normal"}]}]}
```
If worst tier is Low and no flags: return only 2 groups ("Today", "If a storm is forecast") with 3 items each.

### 9.3 AFTER (model: MODEL)
System: shared rules + "Explain what this household may be owed and how to claim it, using ONLY the rules text and URLs provided. If the rules text does not cover something, say to check with DTE or MPSC. Draft a short, polite message the resident can send or read on the phone. Include 'Not legal advice.'"
Schema: `{"may_be_owed":[{"item","why","source_url"}],"steps":[{"text"}],"draft_message":"string","sources":[{"title","url"}],"as_of":"YYYY-MM-DD"}`

### 9.4 PULSE (model: FAST_MODEL)
System: shared rules + "From these search results only, extract: help_sites (open warming/cooling centers, resilience hubs, shelters with name, address if given, hours if given), updates (utility or city updates, one line each), closures (roads or services closed). Keep each item's source_url. Drop anything not about Detroit or older than 48 hours. If nothing qualifies, return empty arrays."
Schema: `{"help_sites":[{"name","address","hours","source_url"}],"updates":[{"text","source_url","published"}],"closures":[{"text","source_url"}]}`

### 9.6 RECEIPT (model: MODEL)
System: shared rules + "The resident logged these outages on their own device. Using ONLY the rules text and URLs provided, say whether a bill credit is likely, unlikely, or unclear, and which rule applies. Explain in 2–3 sentences. List what to do next (check the bill after the period the rules state; contact DTE; if the credit doesn't appear, use the Attorney General's inquiry form if a URL is provided; MPSC Customer Assistance 800-292-9555). Draft a short, polite inquiry the resident can paste, citing their own dates and durations. If the rules text is missing or doesn't cover the case, verdict is 'unclear'. Include 'Not legal advice.'"
Schema: `{"verdict":"likely"|"unlikely"|"unclear","rule_matched":"string|null","explanation":"string","what_to_do":["string"],"draft_inquiry":"string","sources":[{"title","url"}],"as_of":"YYYY-MM-DD"}`

### 9.5 ASK (P1, model: MODEL, tools: tavily_search, get_context)
System: shared rules + "Answer questions about preparing for, getting through, or recovering from storms and outages in Detroit. Use get_context for this user's risk. Use tavily_search only for current local facts. Cite sources. Medical questions: general guidance plus 'ask your pharmacist or doctor'; emergencies: 'Call 911.'"

---

## 10. Content and safety copy

### 10.1 Tier names and one-liners
- **Low** — "No storm threat to the grid in the next 3 days."
- **Elevated** — "Some outages possible. Charge devices tonight."
- **High** — "Outages likely in parts of the city. Get ready now."
- **Severe** — "Widespread, long outages possible. Act today."

### 10.2 Household questions (chips, all optional)
"Someone uses powered medical equipment" · "Medicine that needs a fridge" · "Kids or older adults at home" · "Sump pump" · "No car."

### 10.3 Fixed safety lines (exact text, reused everywhere)
- "Life-threatening emergency? Call 911."
- "Downed wire? Stay 25 feet away. Call 911 and DTE."
- "Never run a generator, grill or camp stove indoors or in a garage. Carbon monoxide kills."
- "Keep the fridge closed: food stays safe about 4 hours; a full freezer about 48 hours."
- "Report your outage to DTE" → link to DTE's outage center.

### 10.4 Banner (every view, small, not dismissible)
"Unofficial tool. Not a utility or government warning. Check weather.gov and DTE for official updates."

### 10.5 Attribution footer
"Forecasts: National Weather Service · Map: OpenFreeMap, © OpenStreetMap contributors · Replay weather: Open-Meteo.com · Data: HHS emPOWER, MPSC, US Census · Live updates: Tavily · Plans: Claude."

---

## 11. Front-end spec (condensed; the front-end PRD has the rationale)

Design thesis: **calm until it matters.** Apple Weather's modular cards that reorder by relevance; Watch Duty's trust cues (source + time on everything); Linear's restraint (one accent, quiet chrome, keyboard-first); Windy/Zoom Earth's map with a bottom time scrubber; Google Maps' bottom sheet on mobile.

### 11.1 Tokens (`public/styles/tokens.css`) — "Night Grid" colorway
```css
:root{
  /* type */
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --fs-12:.75rem; --fs-14:.875rem; --fs-16:1rem; --fs-18:1.125rem; --fs-22:1.375rem; --fs-28:1.75rem; --fs-40:2.5rem;
  --lh-tight:1.15; --lh-body:1.5;
  /* space (4px grid) */
  --s-1:4px; --s-2:8px; --s-3:12px; --s-4:16px; --s-5:20px; --s-6:24px; --s-8:32px; --s-10:40px; --s-12:48px;
  /* shape */
  --r-sm:8px; --r-md:12px; --r-lg:16px; --r-xl:24px; --r-pill:999px;
  /* motion */
  --ease-out:cubic-bezier(.2,.8,.2,1); --dur-1:120ms; --dur-2:200ms; --dur-3:320ms;
}
:root, [data-theme="dark"]{
  color-scheme: dark;
  --bg:#0A0E15; --surface:#111723; --surface-2:#182030; --surface-glass:rgba(17,23,35,.72);
  --border:#243047; --border-strong:#33415C;
  --text:#EAF0F8; --text-2:#A3AEC2; --text-3:#7C889E;   /* text-3 only on bg/surface */
  --brand:#8B9BFF; --brand-strong:#6F82FF; --on-brand:#0A0E15; --focus:#8B9BFF;
  --tier-0:#3DD68C; --tier-1:#F7C948; --tier-2:#FF8A3D; --tier-3:#FF5C75; --on-tier:#0A0E15;
  --tier-0-bg:rgba(61,214,140,.14); --tier-1-bg:rgba(247,201,72,.14); --tier-2-bg:rgba(255,138,61,.16); --tier-3-bg:rgba(255,92,117,.18);
  --water:#38D4F0; --water-bg:rgba(56,212,240,.14);
  --heat:#FF8A3D; --cold:#9CC8FF;
  --plum-1:#2A2140; --plum-2:#45306B; --plum-3:#6B4A9E; --plum-4:#9B78D1; --plum-5:#CDB6F5; /* equity ramp, low→high */
  --shadow-1:0 1px 0 rgba(255,255,255,.03) inset, 0 8px 24px rgba(0,0,0,.35);
}
@media (prefers-color-scheme: light){ :root:not([data-theme="dark"]){ /* same as [data-theme=light] */ } }
[data-theme="light"]{
  color-scheme: light;
  --bg:#F6F7F9; --surface:#FFFFFF; --surface-2:#EEF1F5; --surface-glass:rgba(255,255,255,.78);
  --border:#DCE1E8; --border-strong:#C5CDD8;
  --text:#0D1320; --text-2:#4A5568; --text-3:#667085;    /* text-3 only on bg/surface */
  --brand:#3D4FE0; --brand-strong:#2F3FC4; --on-brand:#FFFFFF; --focus:#3D4FE0;
  --tier-0:#0E7A4B; --tier-1:#8A6100; --tier-2:#B4470C; --tier-3:#C41E3A; --on-tier:#FFFFFF;
  --tier-0-bg:#E3F5EC; --tier-1-bg:#FFF4D6; --tier-2-bg:#FFE8DA; --tier-3-bg:#FFE1E6;
  --water:#0B7896; --water-bg:#E0F4F9; --heat:#B4470C; --cold:#2C64B5;
  --plum-1:#F3EEFB; --plum-2:#DCCDF3; --plum-3:#B597E3; --plum-4:#8058C2; --plum-5:#4E2E86;
  --shadow-1:0 1px 2px rgba(13,19,32,.06), 0 8px 24px rgba(13,19,32,.08);
}
```
All text/background pairs above were checked to WCAG AA (≥ 4.5:1). Implement the `prefers-color-scheme` block by duplicating the light values (CSS can't alias). Theme toggle in the header sets `data-theme` and saves to `localStorage`.
Inter: load from Google Fonts with `display=swap` (free) or fall back to the system stack. Use `font-feature-settings:"tnum" 1, "cv11" 1` on numbers.

### 11.2 Tier rendering rule
Color is never the only signal. Every tier shows **label + glyph**: Low `●`, Elevated `▲`, High `◆`, Severe `■`. Strip blocks show the glyph above 360 px and an `aria-label` always ("Thursday 6 PM to midnight: High — Gusts to 55 mph").

### 11.3 App shell
- Desktop ≥ 1024 px: 64 px top bar (logo "Outage Ready", nav segmented control `My address · Map · History`, Live/Replay switch, theme toggle). Content max-width 1120 px; View 1 uses a 12-column grid: left 7 cols (headline, strip, plan), right 5 cols (help, alerts, flags).
- Tablet 768–1023: single column, 2-up card grid where cards are short.
- Mobile < 768: top bar 56 px with logo + Live/Replay; **bottom tab bar** 64 px with three icons + labels; safe-area insets respected.
- Banner sits under the top bar, 12 px text, `--text-2`.
- Replay ribbon: full-width 36 px bar under the banner, `--brand` 12% tint background, brand-colored text, "Replay · July 23, 2026 · 1-day forecast · Exit replay."

### 11.4 View 1 layout (mobile order)
```
[ Address field ················ (Locate) ]
[ HEADLINE CARD  ◆ HIGH   Thu 6 PM – Fri 6 AM            ]
[ "Gusts to 55 mph with thunderstorms." (Claude or rule text) ]
[ 72-HOUR STRIP  ▮▮▮▮▮▮▮▮▮▮▮▮  (tap a block → details)    ]
[ Alerts (if any) ]  [ Flood flag (if any) ]  [ Heat/Cold (if any) ]
[ MY PLAN  chips: 5 questions → (Make my plan) → grouped checklist · EN/ES ]
[ HELP NEARBY  5 places · distance · source chip · Call first ]
[ CITY UPDATES (if pulse has items) ]
[ MY POWER IS OUT (button → expands)  ·  AFTER THE STORM (button → form → result) ]
[ YOUR AREA  ZIP 48205 · Electricity-dependent rate · Past storms link ]
[ footer attribution ]
```
Countdown: inside the headline card, "You have 9 hours to get ready," 22 px semibold, tabular figures, updates every minute; a 4 px accent progress bar for checklist completion. Hidden on Low.
Outage watch: switch row in the power-out card; armed state shows an 8 px pulsing accent dot and "Watching · plugged in"; on power loss a 40 px tabular live timer "Power out for 0:12:34". Confirm sheet on return: "Was this a power outage?" Yes / "No, I unplugged it."
Receipt card: dashed divider, rows date / out / back / duration, footer totals; verdict badge (Likely / Unlikely / Unclear) uses brand colors, never tier colors; print CSS gives a clean white one-page receipt with ZIP only and "Resident-kept record, not an official utility record."
Headline card: 24 px radius, tier-tinted background (`--tier-N-bg`), 40 px label in tier color with glyph, window in `--text`, explanation 18 px `--text-2`. Height ~ 180 px mobile.
Strip: 12 equal segments, 44 px tall (touch target), 2 px gaps, rounded ends, day labels beneath (Thu · Fri · Sat) at block boundaries, "now" marker. Selected block gets a 2 px `--focus` outline and a popover with drivers and numbers.

### 11.5 View 2 layout
Full-bleed map under the top bar. Floating glass panels (`--surface-glass`, `backdrop-filter: blur(16px)`, 1 px `--border`): **layer control** top-left (segmented: Risk · Help needed · Help sites), **legend** bottom-left, **time scrubber** bottom-center (play/pause, 12 ticks with day labels, current block label "Thu 6 PM–12 AM"), **list/map toggle** top-right. ZIP click → right side panel 360 px (desktop) or bottom sheet with 3 snap points (peek 120 px, half, full) on mobile. Hover outlines ZIP 2 px `--text`. Risk fills use tier colors at 55% opacity; selected ZIP 85%.

### 11.6 Card relevance rules (View 1)
Always: headline, strip, plan, help nearby, power-out button, after button, your area. Only when true: alerts (any active), flood (level ≥ 1), heat/cold (flag), city updates (pulse items). Order by urgency: alerts > headline > flood > heat/cold > plan > help > updates > power-out/after > area. When worst tier is Low and no flags, collapse the strip to a single "All clear for 3 days" row and move Help nearby below the plan.

### 11.7 Components
Buttons (primary filled `--brand`, secondary 1 px border, ghost), 40 px min height (44 px mobile). Chips (toggle, `aria-pressed`). Source chip: favicon-less text `domain · 2 h ago`, 12 px, `--text-2`, links out with `rel="noopener"`. Skeletons: shimmering `--surface-2` blocks (disable shimmer for reduced motion). Toast for errors (bottom, 4 s). Segmented control. Bottom sheet. Popover. Table (sticky header, zebra off, row hover `--surface-2`). Icons: Lucide via CDN (`lucide` UMD) — cloud-lightning, zap-off, droplets, thermometer, snowflake, map-pin, life-buoy, history, map, home.

### 11.8 Accessibility and performance
- Keyboard: every control reachable; visible 2 px focus ring `--focus` with 2 px offset; strip blocks are buttons with arrow-key navigation; map has the list view alternative.
- `prefers-reduced-motion`: no shimmer, no animated transitions > 0 ms except opacity.
- Text never below 12 px; body 16 px; line length ≤ 70 ch.
- `lang` attribute switches to `es` for Spanish plan content.
- Performance: no framework; total JS (excluding MapLibre) < 60 KB; MapLibre and Lucide loaded only on the Map view / after first paint; images none.
- Empty/error/loading states for every card (§11.9).

### 11.9 States
Loading: skeleton in the card's final shape. Error: one-line reason + retry button ("Couldn't reach the Weather Service. Retry"). Offline: banner "You're offline — showing your last saved plan" (plan in localStorage). Stale data: if forecast older than 2 h, show "Updated 3 h ago" in `--tier-1`. Budget-skipped Tavily: "Live updates paused — showing saved places."

---

## 12. Verification commands
```
node --test                                   # risk engine
npx wrangler dev                              # local
curl -s localhost:8787/api/health
curl -s "localhost:8787/api/geocode?q=2%20Woodward%20Ave%20Detroit%20MI"
curl -s localhost:8787/api/pulse
curl -s localhost:8787/api/budget
npx wrangler deploy && curl -s https://<name>.<account>.workers.dev/api/health
# secret scan — run before EVERY commit (public repo)
git add -A && git diff --cached | grep -nE "sk-ant-|tvly-|x-api-key: *[A-Za-z0-9]|Bearer [A-Za-z0-9_-]{20,}" && echo "SECRET LEAK — unstage and fix" || echo "scan ok"
git ls-files | grep -E "(^|/)\.dev\.vars$|(^|/)\.env" && echo "ENV FILE TRACKED — remove" || echo "env ok"
```
If a secret was ever pushed: rotate the key immediately (Anthropic console / Tavily dashboard), update it with `wrangler secret put`, and note it in PROGRESS.md. Rewriting history doesn't help once it's public.

## 13. Definition of done (demo-ready)
- Live URL works on a phone. Replay July 23 shows High or Severe with drivers and a countdown.
- Outage watch logs an unplug/replug on Chrome desktop; manual buttons work everywhere; Check my credit returns a sourced verdict.
- Plan generates in EN and ES. Help nearby shows ≥ 5 places with sources.
- Power-out and After cards work; After cites MPSC/DTE pages with a date.
- Map: risk fills change with the slider; electricity-dependent layer; list view.
- History: storm table with computed summary line and calm days.
- Banner + attribution present. No secrets in client. No console errors.

## 14. Things NOT to do
- Don't add React/Vite/Tailwind or any build step. Don't add paid services, SMS, auth, or analytics.
- Don't scrape DTE's outage map. Don't show "current outages."
- Don't call Tavily from the browser or per page view. Don't exceed the daily cap.
- Don't present thresholds as calibrated or claim an accuracy percentage.
- Don't use red/green alone to signal risk. Don't put text-3 on surface-2.
- Don't refactor working code during the last 15 minutes.

## 15. PROGRESS.md template
```
# PROGRESS
Live URL: (pending)
Repo URL: (pending, public)
Start (UTC): <filled by iteration 1>
Status: <BLOCKED: ... if any>

## Log
- [iter 1, +0 min] T0 — <what changed> — verify: <result> — next: T1 — issues: <...>
```

## 16. Loop prompt (paste this to start each iteration)
```
Read CLAUDE.md and follow §0 exactly: check the time, read PROGRESS.md and TASKS.md, do the next eligible task only, verify, deploy if required, update TASKS.md and PROGRESS.md, commit, and stop.
```
