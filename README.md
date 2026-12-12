# Outage Ready Detroit

Type a Detroit address and get what your household needs for the next storm. **Before:** a countdown, 72-hour outage risk, basement-flood and heat/cold flags, and a personal checklist. **During:** your plugged-in phone or laptop becomes your outage meter. **After:** your outage receipt, checked against today's MPSC/DTE credit rules. Built for the Claude Community × Tavily Build Day, Detroit (Track 3, "Ready for Anything").

**Live:** https://outage-ready-detroit.markhpaik.workers.dev

> Unofficial tool. Not a utility or government warning. Check weather.gov and DTE for official updates.

## Run locally
```
npm install
# .dev.vars (git-ignored): ANTHROPIC_API_KEY=..., TAVILY_API_KEY=..., ADMIN_TOKEN=...
npx wrangler dev
node --test
```
API keys live only in Cloudflare Worker secrets (`wrangler secret put`), never in the repo or the browser.

## Data and attribution
Forecasts: National Weather Service · Map: OpenFreeMap, © OpenStreetMap contributors · Replay weather: Open-Meteo.com · Data: HHS emPOWER, MPSC, US Census · Live updates: Tavily · Plans: Claude.
