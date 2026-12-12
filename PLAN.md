# PLAN — Outage Ready Detroit (deadline 2:45 PM EST, 2026-12-12)

Spec: `CLAUDE.md` (wins on everything). This file only adds the parallel split and contracts.
Parallel builders own disjoint files. Do not edit files you don't own; if you need a change elsewhere, note it in your final report.

## Ownership
| Track | Owner | Files |
|---|---|---|
| A Data (T1) | builder-data | `scripts/*`, `public/data/*` |
| B Engine (T2, nws.js, prepWindow) | builder-engine | `public/lib/score.js`, `public/lib/nws.js`, `tests/*` |
| C Worker (all /api) | builder-worker | `src/*`, `wrangler.jsonc` |
| D Shell + View 1 (T3 UI, T4 UI, T5 card, T6, T6a, T6b) | builder-view1 | `public/index.html`, `public/styles/*`, `public/app.js`, `public/lib/api.js`, `public/lib/ui.js`, `public/lib/receipt.js`, `public/views/address.js` |
| E Map + History (T7, T8) | builder-map | `public/views/map.js`, `public/views/history.js`, `public/views/map.css` (optional) |

## Contracts
- Hourly schema §7.1; score output §7.6. `score.js` exports `CONFIG`, `scoreHours(hours, alerts, now?) → result`, `prepWindow(result, now) → {deadline, hours_until, tier, label}|null`, `TIERS = [{name,glyph,line}]`.
- `nws.js` exports `async getForecast({lat, lon, gridUrl?}) → {hours, alerts, gridUrl, updated}` (browser-direct, fallback `/api/nws?path=`), `async loadReplay(date) → {hours, lead, date}` (fetches `/data/replay/<date>.json`).
- Replay file: `{date, lead:"1 day"|"hindcast", source, location:{lat,lon}, hours:[§7.1 rows]}`.
- `zips.json`: `[{zip, name, partial, lat, lon, grid_url, forecast_zone, empower, empower_rate, svi}]`. `zips.geojson` features have `properties.zip`.
- `storms.json`: `[{date, customers_out|null, source, calm?:true}]`. `help_seed.json`: `[{name,address,lat,lon,type,source_url,note}]`.
- Views: each `public/views/<name>.js` exports `render(el, state)`; `state` = `{replayDate|null, zip|null, lat, lon, theme, params}`; `app.js` owns routing (`#/address`, `#/map`, `#/history`), the Live/Replay switch, and `setState(patch)` exported for views (`import { setState, getState } from "/app.js"`).
- API (Worker, JSON, errors `{error,message}`; 503 `{error:"missing_secret"}` if a key is absent): `/api/health`, `/api/geocode?q=`, `/api/nws?path=`, `POST /api/plan` (x-cache), `GET /api/pulse`, `POST /api/pulse/refresh` (x-admin), `POST /api/after`, `POST /api/receipt-check`, `GET /api/budget`, `GET /api/rules`.

## Verify
Local: `npx wrangler dev` (port 8787; `.dev.vars` has TAVILY_API_KEY, ADMIN_TOKEN; ANTHROPIC_API_KEY may be missing → 503). `node --test`.
Deploy blocked until `npx wrangler login`.

## Known
- Open-Meteo previous-runs (day1) at DTW for 2026-07-22..24: max gust ≈ 27 mph, precip 0 — the storm may not show. Engine track must check other variables/lead/hindcast and report.
