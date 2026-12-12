# Outage Ready Detroit

Type a Detroit address and get what your household needs for the next storm. **Before:** a countdown, 72-hour outage risk, basement-flood and heat/cold flags, and a personal checklist. **During:** your plugged-in phone or laptop becomes your outage meter. **After:** your outage receipt, checked against today's MPSC/DTE credit rules. Built for the Claude Community × Tavily Build Day, Detroit (Track 3, "Ready for Anything").

**Live:** https://outage-ready-detroit.markhpaik.workers.dev · Demo script: [DEMO.md](DEMO.md) · Scenarios: [docs/DEMO_SCENARIOS.md](docs/DEMO_SCENARIOS.md) · Tavily explainer: [/tavily.html](https://outage-ready-detroit.markhpaik.workers.dev/tavily.html) · Backtest: [docs/BACKTEST.md](docs/BACKTEST.md)

> Unofficial tool. Not a utility or government warning. Check weather.gov and DTE for official updates.

## Features
- **My address:** 72-hour risk strip (12 six-hour blocks), headline tier with drivers, prep-window countdown, NWS alerts, basement-flood and heat/cold flags, household plan (English/Spanish), help nearby with sources, "My power is out" safety card, Outage watch (Battery API) and manual outage log, outage receipts (print/CSV), "Check my credit."
- **Map:** ZIP risk choropleth with a 72-hour slider, electricity-dependent residents layer (HHS emPOWER), help sites, ranked ZIP list.
- **History:** 2026 DTE storms vs what the app would have shown, with calm-day checks; one-click replay.

## Architecture
- Cloudflare Worker (`src/worker.ts`) serves static assets and `/api/*`; secrets stay in Worker secrets.
- Forecast fetching and risk scoring run in the browser (`public/lib/nws.js`, `public/lib/score.js`) to stay under the Workers free-tier CPU limit.
- Workers KV holds only small, bounded blobs: live pulse, credit rules, cached plans, daily Tavily budget.
- No framework or build step: vanilla ES modules, MapLibre + OpenFreeMap tiles on the map view.
- Data prep scripts in `scripts/` (Census ZCTA, NWS gridpoints, emPOWER, Open-Meteo Previous Runs replays).

## How Tavily is used
A cron job every 30 minutes (at most every 2 hours unless a Wayne County alert is active) searches official and local-news domains for open warming/cooling centers, DTE restoration updates and storm closures. Once a day it extracts the MPSC outage page and searches for current credit rules and the Attorney General's inquiry form. A hard cap of 250 credits a day is enforced in code. Every item shows its source and retrieval time.

## How Claude is used
Claude turns the risk summary into a short household plan timed to the countdown (cached 6 h), structures Tavily results, and explains outage-credit eligibility from the retrieved rules text only, with a drafted inquiry. Only the ZIP and the risk summary are sent, never an address.

## Limitations
- Risk thresholds are version-0 hypotheses, not calibrated. A 34-month backtest (`docs/BACKTEST.md`) found the tiers flag wind-driven storms (for example March 13, 2026) but miss pop-up thunderstorms such as July 23, 2026. Replay uses airport weather for the whole city.
- Outage history is city- or utility-wide (MPSC reports), not neighborhood-level. There is no live outage feed.
- Outage receipts are the resident's own record, not an official one. Not legal advice. MPSC Customer Assistance: 800-292-9555.

## Run locally
```
npm install
# .dev.vars (git-ignored): ANTHROPIC_API_KEY=..., TAVILY_API_KEY=..., ADMIN_TOKEN=...
npx wrangler dev
node --test tests/
```

## Data and attribution
Forecasts: National Weather Service · Map: OpenFreeMap, © OpenStreetMap contributors · Replay weather: Open-Meteo.com · Data: HHS emPOWER, MPSC, US Census · Live updates: Tavily · Plans: Claude. MIT License.
