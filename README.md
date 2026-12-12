# Outage Ready Detroit

Type a Detroit address and see what your household needs for the next storm.

- **Before:** a 72-hour outage-risk forecast, a "be ready by" countdown, and a personal checklist written by Claude.
- **During:** your plugged-in phone or laptop works as an outage meter.
- **After:** an outage receipt, checked against today's MPSC and DTE credit rules.

Built for the Claude Community × Tavily Build Day, Detroit (Track 3, "Ready for Anything").

| | |
|---|---|
| **Live app** | https://outage-ready-detroit.markhpaik.workers.dev |
| **Storm simulation** | https://outage-ready-sim.markhpaik.workers.dev/?zip=48205 (the March 13, 2026 storm, time-shifted to arrive in about 30 hours; clearly labeled as a simulation) |
| **How it uses Claude, Tavily and the prediction model** | [/tavily.html](https://outage-ready-detroit.markhpaik.workers.dev/tavily.html) |
| **Demo script and scenarios** | [DEMO.md](DEMO.md), [docs/DEMO_SCENARIOS.md](docs/DEMO_SCENARIOS.md) |
| **Backtest** | [docs/BACKTEST.md](docs/BACKTEST.md) |
| **Known issues** | [docs/CRITIQUE.md](docs/CRITIQUE.md) |

> Unofficial tool. Not a utility or government warning. Check weather.gov and DTE for official updates.

## What you see

**My address**
- A risk headline (Low, Elevated, High or Severe) and a countdown: "You have about 30 hours to get ready."
- A mini map of your ZIP, shaded by risk, with nearby help sites.
- A 72-hour forecast chart: hourly gusts plotted against the 40, 50 and 60 mph thresholds, with the deadline, the peak and the rain marked on the chart.
- Weather alerts, help nearby (sorted by distance) and local news.
- A household plan in English or Spanish.
- "My power is out" safety steps, outage receipts and "Check my credit."
- The brand follows the city you look up.

**Map:** a ZIP-level risk map with a 72-hour time slider, a layer for electricity-dependent residents (HHS emPOWER), help sites, and a ranked ZIP list.

**History:** six 2026 storms compared with what the app would have shown, including the storm it missed, with one-click replay.

## How the prediction works
The prediction runs entirely in the browser (`public/lib/score.js`). It is rules-based, not machine learning.

**Inputs:** the National Weather Service hourly forecast for your ZIP's forecast grid cell, plus active alerts.

**Scoring:** it splits the next 72 hours into 12 six-hour blocks and scores each one:

| Gust | Tier |
|---|---|
| Under 40 mph | Low |
| 40 mph or more | Elevated |
| 50 mph or more | High |
| 60 mph or more | Severe |

Ice, snow and thunder raise a block's tier, and active NWS alerts set a minimum tier.

**Countdown:** the "be ready by" deadline is the start of the first block rated High or worse.

**What it does not use:** outage history, trees or grid condition. Claude never sets the risk. It only writes the plan from the risk.

**Honest result:** a 34-month backtest found the thresholds flag wind-driven storms (March 13, 2026, was a hit). They miss pop-up thunderstorms: July 23, 2026, when 492,000 customers lost power, looked calm in every forecast. Next steps are convective signals (SPC outlooks, CAPE) and per-ZIP calibration.

## How Claude and Tavily are used
**Claude (Haiku 5.5)** runs from the Worker only; the key never reaches the browser. It does four jobs:
1. Write a short household plan timed to the countdown, in English or Spanish. Plans are cached for 6 hours.
2. Structure Tavily search results into help sites and updates, keeping each source link.
3. Explain what you may be owed after an outage, using only the retrieved MPSC and DTE rules text.
4. Check a receipt against those rules and draft an inquiry.

Only the ZIP and the risk summary are sent to Claude, never an address. Thinking is turned off and effort set to low for short JSON replies, and every call shares one 35-second deadline.

**Tavily** runs every 30 minutes on a schedule. It searches official and local-news sites for warming and cooling centers, DTE restoration updates and closures. Once a day it pulls the current credit rules and the Attorney General's inquiry form. A hard cap of 250 credits a day is enforced in code, and every item shows its source and when it was retrieved.

## Architecture
- **Server:** a Cloudflare Worker (`src/worker.ts`) serves the static assets and `/api/*`. Secrets live in Worker secrets.
- **Storage:** Workers KV holds only small blobs: the live updates, the credit rules, cached plans, and the daily Tavily budget.
- **Front end:** vanilla ES modules with no build step. MapLibre with OpenFreeMap tiles draws the maps.
- **Design:** a paper-and-ink editorial style. Instrument Serif for headings, Newsreader for reading text, Inter for controls. The risk colors are one warm scale that passed colorblind-safety checks (`public/styles/editorial.css`).
- **Simulation:** the same code, deployed as a second Worker (`wrangler deploy --env sim`). On a hostname containing "sim", `public/lib/nws.js` replaces the live forecast with the March 13 replay, shifted in time, and the page shows a permanent "Simulated storm" banner. That site is not indexed.
- **Data scripts:** `scripts/` builds the ZIP shapes (Census ZCTA), the NWS grid points, emPOWER, the help-site seed and the replays (Open-Meteo Previous Runs).

## Run locally
```
npm install
# .dev.vars (git-ignored): ANTHROPIC_API_KEY=..., TAVILY_API_KEY=..., ADMIN_TOKEN=...
npx wrangler dev
node --test tests/            # risk engine and NWS parser
bash scripts/verify-ai.sh     # checks every Claude path against a running Worker
```
To try simulation mode locally, run `sessionStorage.setItem("sim","1")` in the browser console and reload.

## Deploy
```
npx wrangler deploy             # live app
npx wrangler deploy --env sim   # storm simulation
```

## Limitations
- The risk thresholds are version-0 hypotheses, not calibrated. Replays use airport weather for the whole city.
- Detroit only for now: the 29 Detroit ZIPs, Michigan credit rules and local help sites. Expanding to any US address is planned (see docs/CRITIQUE.md).
- Outage receipts are the resident's own record, not an official one. Not legal advice. MPSC Customer Assistance: 800-292-9555.

## Data and attribution
- **Forecasts:** National Weather Service
- **Map:** OpenFreeMap, © OpenStreetMap contributors
- **Replay weather:** Open-Meteo.com
- **Data:** HHS emPOWER, MPSC, US Census
- **Live updates:** Tavily
- **Plans:** Claude

MIT License.
