# Demo script (4 minutes)

Live: https://outage-ready-detroit.markhpaik.workers.dev · Repo: https://github.com/markpaik/outage-ready-detroit

1. **Hook.** "On March 13, 2026, 164,000 DTE customers lost power. Here's what this app would have shown the day before."
2. **My address → Replay.** Click **Replay** in the header (opens March 13, 2026, 1-day forecast). Enter an eastside ZIP, e.g. `48205`. Headline: **◆ High**, "Gusts to 53 mph," **"You have about N hours to get ready."** Tap a strip block to show drivers.
3. **Plan.** Toggle chips (Sump pump, Medicine that needs a fridge) → **Make my plan** → checklist timed to the countdown → **Español** for Spanish.
4. **Help nearby.** Five places, distance, source chip and time; "Call before you go."
5. **Outage receipt.** In **My power is out**, arm **Outage watch** on a plugged-in laptop (Chrome). Unplug → timer starts. Plug back in → "Was this a power outage?" → **Yes** → receipt. (Backup: **Load a sample receipt** in replay.) **Check my credit** → verdict from today's MPSC/DTE rules (Tavily) with sources and a drafted inquiry.
6. **Map.** Scrub the 72-hour slider; switch to **Help needed** (emPOWER electricity-dependent residents); open **List view** for the ranking.
7. **History, and the honest part.** The storm table shows what the app would have flagged. It caught the March wind storm but **missed the July 23 thunderstorm (492,000 out)**: forecast gusts were under 30 mph. See `docs/BACKTEST.md`: across 34 months, the v0 tiers flagged 1 of 12 big-outage days. Wind-driven outages are forecastable a day ahead; pop-up thunderstorms are not. That's why the app pairs a countdown with the receipt: you can't always see it coming, but you can always document it.
8. **Close.** Free services and national data (NWS, Census, Open-Meteo, HHS emPOWER), so it works for any US county.

Force a live-updates refresh before the demo (admin token is in `.dev.vars`, never shown):
```
curl -X POST -H "x-admin: $ADMIN_TOKEN" https://outage-ready-detroit.markhpaik.workers.dev/api/pulse/refresh
```
