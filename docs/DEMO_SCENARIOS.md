# Demo scenarios

Each link opens the live app in the right state. Base: https://outage-ready-detroit.markhpaik.workers.dev
The main 4-minute run is in [DEMO.md](../DEMO.md); these are building blocks and backups. Times are approximate.

| # | Scenario | Who it's for | Link | Time |
|---|---|---|---|---|
| 1 | Wind storm, seen a day ahead | Everyone (the hook) | [/?replay=2026-03-13&zip=48205#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-03-13&zip=48205#/address) | 60 s |
| 2 | Basement flood | Homeowners with sump pumps | [/?replay=2026-05-18&zip=48227#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-05-18&zip=48227#/address) | 30 s |
| 3 | The honest miss | Skeptical judges, planners | [/?replay=2026-07-23&zip=48224#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-07-23&zip=48224#/address) then [History](https://outage-ready-detroit.markhpaik.workers.dev/#/history) | 45 s |
| 4 | Today, live | "Does it work right now?" | [/?replay=live&zip=48226#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=live&zip=48226#/address) | 20 s |
| 5 | Power out on stage (receipt) | Everyone (the differentiator) | [/?replay=2026-03-13&zip=48205#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-03-13&zip=48205#/address) | 60 s |
| 6 | Spanish-speaking family, no car | Equity, language access | [/?replay=2026-03-13&zip=48209#/address](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-03-13&zip=48209#/address) | 40 s |
| 7 | Block club captain | Community organizers | [/?replay=2026-03-13#/map](https://outage-ready-detroit.markhpaik.workers.dev/?replay=2026-03-13#/map) | 40 s |
| 8 | How Tavily is used | Tavily judges | [/tavily.html](https://outage-ready-detroit.markhpaik.workers.dev/tavily.html) | 45 s |

## 1. Wind storm, seen a day ahead (March 13, 2026, 164,000 out)
Say: "The day before this storm, here's what a resident on the east side would have seen."
- Headline **◆ High**, "Gusts to 53 mph," and **"You have about 30 hours to get ready."**
- Tap the High block in the strip: drivers and numbers.
- Point out the ribbon: "forecast as of 1 day before". It's a real 1-day-old forecast, not hindsight.

## 2. Basement flood (May 18, 2026)
Say: "Not every outage day is about wind." The 1-day forecast had about 2.6 in of rain in 24 hours, so the **High basement-flood risk** card appears while the outage headline stays **● Low**. Toggle **Sump pump** in the plan chips. Wind stayed below the outage tiers, which we say plainly.

## 3. The honest miss (July 23, 2026, 492,000 out)
Say: "The biggest outage of the year. Our tool showed Low." The headline reads **● Low** and the strip collapses to **All clear for 3 days**. Then open **History**: 1 of 6 storms flagged. Wind storms are forecastable a day out; pop-up thunderstorms aren't (`docs/BACKTEST.md`: 34 months, 12 big-outage days). That's why the after-the-storm receipt matters: when you can't see it coming, you can still document it.

## 4. Today, live
Shows the live NWS forecast for downtown. On a calm day, expect **All clear for 3 days** with a collapsed strip, which is the "calm until it matters" design. If the Weather Service is slow, the app falls back to the Worker proxy.

## 5. Power out on stage
1. Expand **My power is out** and turn on **Outage watch** (Chrome on a plugged-in laptop).
2. Unplug the laptop: "Power out for 0:00:05" starts ticking.
3. Plug back in: **Was this a power outage?** → **Yes**.
4. Under **After the storm → Your outage receipts**, the receipt shows the date, start, end and duration, with Print and CSV.
5. **Check my credit** returns a verdict from today's MPSC/DTE rules (pulled by Tavily) with sources and a drafted inquiry. This needs the Anthropic key set; without it the card says "AI plans are offline right now."
Backup if the Battery API is unavailable: use **My power just went out**, then **My power is back** (it appears once an outage starts), or **Load a sample receipt** (replay only).

## 6. Spanish-speaking family, no car (Southwest Detroit, 48209)
Toggle **Kids or older adults at home** and **No car**, then **Make my plan** → **Español**. The plan comes back in Spanish, timed to the countdown. Help nearby sorts by distance. Needs the Anthropic key.

## 7. Block club captain
On the map, scrub the 72-hour slider to the High block, switch to **Help needed** (HHS emPOWER: Medicare beneficiaries using electricity-dependent equipment), then open **List view** for the ranked ZIPs. Click a ZIP in the table → **Open in My address**.

## 8. How Tavily is used
Open `/tavily.html`. Walk the flow diagram, then scroll to the live panels showing today's real Tavily results, the credit-rules extract and today's credit use against the 250/day cap.

## Backup plans
- **Wi-Fi drops:** there is no offline cache, so open scenarios 1, 3 and 5 in separate tabs before going on stage and switch tabs instead of reloading.
- **AI offline:** every card except the plan and the credit check still works; the app says "AI plans are offline right now."
- **Fresh live updates:** run the pulse refresh in DEMO.md about 10 minutes before presenting.
