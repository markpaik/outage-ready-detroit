# Detroit Outage Readiness App — PRD & Hackathon Plan

Dec 12, 2026 · @Mark Paik

## Summary

**Working name: Outage Ready Detroit.** Someone types an address and gets everything they need for the storm in one place: before (outage risk for the next 72 hours, a basement-flood flag, a personal checklist), during (what to do when the power goes out, where to go), and after (what they may be owed and how to claim it). A city map explorer shows risk, alerts, help sites and vulnerability for every ZIP code. A history explorer looks back at past storms and replays what the app would have said before each one. Claude writes the explanations, checklists, claims help and planner briefings. Tavily keeps live local information current, with sources attached.

**Why Detroit, why now.** DTE had six storm events in 2026 big enough to report to the state, including 387,000 customers out on July 4 and 492,000 on July 23 ([MPSC outage history](https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history)). On September 4, Islandview had a confirmed tornado, the first in the city in nearly three decades ([FOX 2](https://www.fox2detroit.com/news/dte-outage-more-than-90000-still-without-power-after-severe-storms-tornado)). From 2000 to 2023, Michigan reported 157 major weather-related outages, second only to Texas ([Climate Central via ABC](https://abc7.com/how-extreme-weather-impacts-power-grids/15251262/)).

**The gap it fills.** Outage maps tell people their power is already out. Weather apps report the hazard, not what it means for the grid. Nobody gives a Detroit household a plain-language heads-up 24 to 48 hours ahead, while there is still time to charge devices, move medicine, check on a neighbor or get to a warming center.

**Hackathon scope.** Built for the Claude Community × Tavily Build Day in Detroit, Track 3 "Ready for Anything," which names storms and heat, outages and where to get help. Detroit only, a 72-hour forecast window, risk shown as four tiers (Low, Elevated, High, Severe) rather than a false-precision percentage, and a backtest against 2026 storms for the demo.

## How it works

A scoring service turns the forecast into an outage tier for each census tract. Claude sits between the scores and the people: it explains them, personalizes them, and calls Tavily for anything that changes by the hour.

&#91;embedded content: system architecture · 3 inputs, 2 scores, 1 agent, 2 views\]

Forecasts and stored history feed the risk engine; equity layers only affect the planner's priority score, never a household's tier.

### Risk model

1. **Version 0 (hackathon): transparent rules.** For each tract and 6-hour block, score the forecast's peak wind gust, ice accumulation, thunder probability and snowfall, plus forecast rain for a separate basement-flood flag, then adjust by the ZIP's MPSC outage frequency. Starting thresholds are guesses to calibrate, for example Elevated at gusts of 40 mph and High at 58 mph (the NWS severe-thunderstorm wind threshold).
2. **Calibrate on history.** Pair EAGLE-I Wayne County outages (2014 to 2025) with airport weather for the same hours. Fit a logistic regression for "more than 1% of county customers out within 24 hours," then set tier cutoffs from it.
3. **Version 1 (after the hackathon).** Add tree canopy and grid data, and tract-level labels if MPSC or DTE will share them.

### Claude's jobs

| Job | Input | Output |
| --- | --- | --- |
| Explain | Tier and drivers from the risk tool | Two plain sentences in the user's language |
| Plan | Household answers and the 72-hour timeline | Checklist ordered by time: 48 hours before, 24 hours, 6 hours, during, after |
| Brief | Ranked tracts, weights, Tavily results | One-page planner memo with sources |
| Answer questions | "Is my insulin OK if the fridge is off for 8 hours?" | Safe general guidance, and a pointer to a pharmacist or 911 when it matters |

Claude gets four tools: `get_risk(address)`, `get_priority(weights)`, `tavily_search(query)` and `tavily_extract(url)`. Its instructions say to use only numbers that come from a tool and to cite every Tavily result.

### Tavily's jobs

- **Search** recent news, limited to sites such as detroitmi.gov, dteenergy.com, weather.gov, michigan.gov and local newsrooms, for center openings, DTE storm updates and city announcements.
- **Extract** current hours and addresses from city pages, and the current outage-credit rules from MPSC and DTE pages for the After card.
- **Backfill history** once: a news summary for each past storm card, stored so it never costs credits again.

### Tavily budget: 8,000 credits

A basic search costs 1 credit and an advanced one 2 ([Tavily docs](https://docs.tavily.com/documentation/api-credits.md)). Tavily runs on a schedule for the whole city, never once per visitor, so traffic doesn't drain credits.

| Use | Pattern | Credits |
| --- | --- | --- |
| Help sites and city updates | 3 basic searches every 2 hours on normal days | 36 a day |
| Same, during an NWS warning | 3 basic searches every 30 minutes | 144 a day |
| Credit rules and center pages | Daily extract of about 5 pages | About 1 to 2 a day |
| History backfill | 2 advanced searches for each of about 40 storms, once | About 160 total |
| Ask questions | At most 1 search per question, cached for an hour, capped at 100 a day | Up to 100 a day |

A normal month uses about 1,100 credits for the schedule; five warning days add about 550. With the history backfill and the cap on questions, the 8,000 credits last several months. A guard in the Worker stops searching at 250 credits a day.

### Suggested stack: Cloudflare

Everything runs as one Cloudflare Worker, deployed with `wrangler deploy`, on the free tier.

- **Front end:** static HTML, CSS and JavaScript served as the Worker's static assets, with MapLibre GL and Lucide icons from a CDN. No build step.
- **In the browser:** NWS forecasts and alerts are fetched and scored by the same `score.js` module used for replays, because free Workers allow only 10 ms of CPU per request.
- **API routes in TypeScript:** `/api/geocode`, `/api/plan`, `/api/after`, `/api/pulse`, `/api/budget`, and a pass-through `/api/nws` fallback.
- **Scheduled job:** a Cron Trigger every 30 minutes runs the Tavily searches when due and writes one city-wide snapshot to KV.
- **Data:** prepared files served as static assets (ZIP shapes, emPOWER, SVI, the 2026 storm list, help sites, replay weather).
- **Code:** a public GitHub repo. `ANTHROPIC_API_KEY` and `TAVILY_API_KEY` live only in Worker secrets, and a secret scan runs before every push.

### Free services and their limits

| Service | Used for | Free limit or terms |
| --- | --- | --- |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits) | API routes and scheduled jobs | 100,000 requests a day; 10 ms of CPU per request; 50 outbound fetches per request; static assets free and unlimited |
| [Workers KV](https://developers.cloudflare.com/kv/platform/limits) | City-wide snapshot | 100,000 reads and 1,000 writes a day |
| [D1](https://www.cloudflare.com/plans.md) | History tables | 5 GB; 5 million rows read a day |
| NWS API | Forecasts and alerts | Free; requires a User-Agent header |
| [Census Geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) | Address to coordinates and census tract | Free, no key |
| [OpenFreeMap](https://www.github.com/hyperknot/openfreemap) | Map tiles for MapLibre | No key, no request limits; provided as-is |
| [Open-Meteo](https://open-meteo.com/) | Past weather, past forecasts for replay, air quality | No key; non-commercial use, about 10,000 calls a day; attribution required |
| HHS emPOWER, CDC SVI, EAGLE-I, MPSC, FEMA NRI | Prepared data files | Free public downloads |
| Claude API | Explanations, checklists, memos, claims help | Not free: uses hackathon credits |
| Tavily | Live local information | 8,000 credits (budget above) |

## Users and MVP requirements

The MVP serves two audiences from the same risk engine: households who need to act, and planners who need to decide where to send help.

| User | Situation | What they need from the app |
| --- | --- | --- |
| Resident | Renter or homeowner, often on a phone with limited data | "Will my power go out, when, and what do I do tonight?" |
| Caregiver | Cares for someone on oxygen, a ventilator, dialysis or refrigerated medicine | Earlier warning and a backup-power and evacuation plan |
| City planner or emergency manager | Decides where to stage outreach, wellness checks, warming centers and generators | Tracts ranked by likely outage and harm, with the reasons shown |
| Community organization or resilience hub | Runs a site such as Eastside Community Network at The Stoudamire | When to open, who to call, what to stock |

### View 1: My address (before, during, after)

The person types an address; the Worker geocodes it with the free Census Geocoder, which also returns the census tract. The page opens with one headline (the worst tier in the next 72 hours, when, and why in one sentence), then cards in this order. Cards appear only when they matter, so a calm day stays short.

| Card | What it shows | Source | When it appears |
| --- | --- | --- | --- |
| 72-hour strip | 12 six-hour blocks colored by tier; tap one for gusts, ice, rain, thunder chance and temperature | NWS hourly forecast | Always |
| Alerts | Active NWS warnings and advisories for this point | NWS alerts | When any are active |
| My plan | Checklist by time (48 hours before, 24, 6, during, after) from 5 optional household questions; ticked items saved on the device | Claude | Always |
| Basement flood flag | Forecast rain total and steps: clear drains, lift valuables, check the sump pump and its backup | NWS rainfall | When forecast rain crosses the threshold |
| If the power goes out in this weather | Heat index or wind chill, who is most at risk, and the nearest place to go | NWS temperature | When heat or cold is dangerous |
| Air quality | Smoke and AQI, with indoor-air tips | Open-Meteo air quality | When AQI is unhealthy |
| Help nearby | Warming or cooling centers, resilience hubs, libraries, recreation centers: distance, hours, source, time retrieved, "call first" | Tavily, city pages | Always |
| Your area's record | This ZIP's outage frequency and duration compared with Detroit, plus recent big storms | MPSC, EAGLE-I | Always |
| My power is out | Report to DTE, downed-wire safety, generator and carbon-monoxide safety, fridge food-safety timer (USDA 4-hour rule), medical-device steps | Claude, fixed safety text | A button; opens itself during an active warning |
| After the storm | What you may be owed (DTE outage credits, food loss), insurance and FEMA steps, city debris pickup; Claude drafts the claim or complaint | Tavily extract of MPSC and DTE pages, Claude | A button; opens itself for 7 days after a big event |
| Ask | Chat with Claude using the same tools | Claude | Always |
| Share | Print the plan or switch to Spanish | Claude | Always |

### What no one else does: countdown and outage receipt

The storm arc is **Before: a countdown. During: your phone is your meter. After: your receipt.**

- **Prep-window countdown.** The headline says "You have 9 hours to get ready" instead of only naming a tier, and Claude times the plan to that deadline ("By 4 PM Thursday: charge devices, freeze water"). No Low day ever shows a countdown.
- **Outage watch.** On a plugged-in laptop or Android phone, Chrome's Battery Status API notices when the charger loses power and when it returns, and logs both times on the device. iPhones and other browsers get "My power just went out" and "My power is back" buttons. Unplugging looks the same as an outage, so the app asks before keeping a record.
- **Outage receipt.** Each logged outage shows its duration; the card totals outages in the last 12 months and the longest one. **Check my credit** sends only the dates and durations to Claude, which compares them with today's MPSC and DTE rules pulled by Tavily and says whether a credit is likely, unlikely or unclear, then drafts an inquiry. A button opens the Attorney General's Power Outage Credit Feedback & Inquiry Form ([AG Nessel, July 2026](https://www.michigan.gov/ag/news/press-releases/2026/07/06/ag-nessel-reminds-residents-to-report-extended-power-outages-following-severe-weather)), which the resident submits themselves.

Why it matters: Michigan now requires regulated utilities to track outages and credit customers automatically ([AG Nessel, 2024](https://www.michigan.gov/ag/news/press-releases/2024/04/08/ag-nessel-intervenes-as-upper-peninsula-power-seeks-permanent-outage-credit-waiver)), so residents have to trust the utility's count. The receipt gives them their own record. Outage-alarm phone apps exist, and the Attorney General's form exists; nothing connects a forecast, a resident-kept outage log and the credit rules. Receipts stay on the device and are not official records.

Stretch goals in the same spirit: a printable **block club storm brief** in four languages with a QR code; **read my plan aloud** with the browser's free speech; **snap your basement** for Claude vision prep tips; and, later, anonymous receipts grouped by ZIP (shown only at 5 or more reports) as the neighborhood outage data no public source has.

### View 2: City map explorer

A full-screen MapLibre map on free OpenFreeMap tiles, colored by ZIP code. A time slider steps through the next 72 hours in 6-hour blocks. Clicking a ZIP opens a side panel with its summary and a link to View 1 for that ZIP.

| Layer | What it shows | Unit | Source |
| --- | --- | --- | --- |
| Outage risk | Tier per 6-hour block, follows the time slider | ZIP | NWS and the risk engine |
| Alerts | Warning and advisory areas | NWS zone or polygon | NWS |
| Flood flag | Forecast 24-hour rain | ZIP | NWS |
| Help sites | Centers, hubs, libraries, recreation centers | Point | City pages via Tavily |
| Electricity-dependent residents | emPOWER count and share of Medicare beneficiaries | ZIP | HHS emPOWER |
| Social vulnerability | SVI percentile, overall and by theme | ZIP | CDC SVI (ZIP version) |
| Reliability record | Outage frequency and duration | ZIP | MPSC |
| Priority | Outage chance multiplied by harm | ZIP | Computed |

**Planner mode** adds a ranked table of ZIPs, weight sliders, and a button for Claude's briefing memo. A list view gives the same information without the map, for screen readers and slow phones. The map's state (layer, time, ZIP) lives in the URL so a view can be shared.

### View 3: History explorer

The history view looks back and earns trust: it shows how often big outages happen and what the app would have said before each one.

| Module | What it shows | Source |
| --- | --- | --- |
| Outage timeline | Wayne County customers out, daily peak, 2014 to 2025, with a zoom brush; 2026 storms as markers | EAGLE-I; MPSC storm list |
| Storm cards | For each big event: date, peak customers out, hours until 90% restored, peak gust, rain and ice at Detroit Metro Airport, a 3-sentence news summary with sources | EAGLE-I, Open-Meteo archive, Tavily (fetched once and stored) |
| Storm replay | Pick an event, load the forecast as it stood 24 to 48 hours before, run the same risk engine, and show what the app would have said next to what happened | Open-Meteo Previous Runs API (forecasts at a 1-day lead, from January 2024); labeled "hindcast" if it must fall back to near-observed weather |
| Patterns | Big outages by month and by hazard (wind, ice, heat) | EAGLE-I, Open-Meteo |
| ZIP record | Reliability metrics for a chosen ZIP, compared with Detroit | MPSC |

The history is county-level for outages, because no public source has neighborhood outage history. The view says so instead of implying finer detail.

### Non-functional requirements

- Mobile-first, readable on a slow connection, and meets WCAG 2.1 AA; every map has a list alternative.
- Addresses are geocoded inside the Worker and never stored or logged. Only the ZIP and tract stay in the page.
- Every screen says it is not an official warning, links to NWS alerts and DTE's outage center, and tells people to call 911 in a medical emergency.
- Claude's text never states a probability the model didn't produce; it explains the tier and its drivers.
- Every Tavily-sourced fact shows its source link and when it was retrieved.
- Only free services, apart from Claude and Tavily credits (see the stack).

## Data sources: weather, outages and the grid

Everything the risk engine needs is free and public. Wayne County (FIPS 26163) is the unit for training, and ZIP codes and census tracts are the units for display.

| Source | What it gives | Geography | Role in the app |
| --- | --- | --- | --- |
| [NWS API](https://www.weather.gov/documentation/services-web-api) (api.weather.gov) | Hourly gridpoint forecast (wind gust, ice accumulation, snowfall, thunder probability, temperature) and active alerts; free, needs a User-Agent header | 2.5 km grid; forecast zones | Live input, refreshed every 30 to 60 minutes |
| [EAGLE-I outage data](https://doi.ccs.ornl.gov/dataset/c09fce3f-5faa-54ef-878a-cb0af6851cb6), Oak Ridge National Laboratory | Customers without power every 15 minutes, 2014 to 2025, scraped from utility outage maps | County | Training labels: which weather led to big outages |
| Iowa Environmental Mesonet airport observations (METAR) | Past wind, gusts, precipitation and temperature at DTW, DET and nearby airports | Station | Historical weather to pair with EAGLE-I labels |
| [MPSC Electric Reliability app](https://www.michigan.gov/mpsc/commission/news-releases/2026/07/07/mpsc-expands-access-to-utility-performance-data) (launched July 2026) | How often customers lose power, average time without power, and average restore time for DTE and Consumers | ZIP code | Baseline: some ZIPs lose power more often in the same storm |
| [MPSC customer outage history](https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history) | Each DTE storm event with start date and customers out | Service territory | Event list for the backtest |
| DTE Outage Center map | Current outages and restoration estimates | Outage area | Link out only; check terms before any scraping |
| [PowerOutage.us](https://poweroutage.us/products) | Live outage counts by utility, sold as a REST API | County, utility | Optional paid source after the hackathon |

The MPSC app doesn't say whether its data can be downloaded. Its ArcGIS hub may expose a feature service; checking that is an open question for day one.

## Community prioritization with government data

Priority for each census tract is the chance of an outage multiplied by how much harm an outage would do there. The two parts stay visible separately, so a planner can see whether a tract ranks high because of the storm or because of who lives there.

```latex
\text{Priority}_t = P(\text{outage}_t) \times \left( w_1 \cdot \text{ElecDependent}_t + w_2 \cdot \text{SVI}_t + w_3 \cdot \text{EJ}_t + w_4 \cdot \text{HazardLoss}_t + w_5 \cdot \text{HubDistance}_t \right)
```

Each factor is scaled to a 0 to 1 percentile within Detroit. The weights start equal and the planner view shows them as sliders.

| Dataset | What it measures | Geography | Status (Dec 2026) |
| --- | --- | --- | --- |
| [HHS emPOWER](https://empowerprogram.hhs.gov/empowermap) | Medicare beneficiaries who rely on electricity-dependent medical equipment (ventilators, oxygen, and others), updated monthly, de-identified | ZIP code | Live; 2026 historical file on [data.gov](https://catalog.data.gov/dataset/2026-hhs-empower-map-historical-dataset). The strongest single signal for outage harm |
| [CDC/ATSDR Social Vulnerability Index 2022](https://www.atsdr.cdc.gov/place-health/php/svi/svi-data-documentation-download.html) | 16 census factors in 4 themes: socioeconomic status, household characteristics and disability, minority status and language, housing type and transportation | Census tract | Live; backup copy at [ICPSR](https://www.datalumos.org/datalumos/project/251188/version/V2/view) |
| [MiEJScreen 1.5](https://www.michigan.gov/egle/maps-data/miejscreen) (Michigan EGLE) | Environmental exposures plus sensitive populations and socioeconomic factors, modeled on CalEnviroScreen | Census tract | Live; updated March 2026 |
| [FEMA National Risk Index](https://hazards.fema.gov/nri/data-resources) | Expected annual loss for strong wind, winter weather and other hazards, plus community resilience | Census tract | Live; CSV and shapefile downloads |
| [Census Community Resilience Estimates 2024](https://www.census.gov/newsroom/press-releases/2026/2024-cre-natural-hazard-risk-tables.html) | Share of residents with risk factors that make disasters harder to weather | Census tract | Live; released January 2026, also on the Census API |
| City of Detroit [resilience hubs](https://detroitmi.gov/government/mayors-office/office-sustainability/resilience-and-adaptation/resilience-hubs-detroit) and recreation centers | Where people can go for heat, cooling, charging, food and water | Point locations | Live web pages; Tavily keeps the list current |
| CEJST and EPA EJScreen | Federal disadvantaged-community and EJ screening scores | Census tract | Removed from federal sites in January and February 2025; unofficial copies at [screening-tools.com](https://screening-tools.com/epa-ejscreen). Use for comparison only ([Harvard EELP tracker](https://eelp.law.harvard.edu/tracker/epa-added-environmental-health-indicators-to-ejscreen/)) |

### Using it responsibly

- **Use the ranking to add help, never to withhold it.** The output is an outreach order (calls, door knocks, wellness checks, generator staging). Every resident still gets the same warning.
- **Show the weights.** Planners see each factor, can change the weights, and the memo states which weights were used.
- **Decide on race deliberately.** SVI includes a minority-status theme; CEJST was designed without race. Offer SVI with and without that theme, and have the city's lawyers weigh in before any funding decision rests on it.
- **Keep the data aggregate.** emPOWER is de-identified ZIP totals. The app must never try to locate individual people.
- **Optional asset layer.** Schools, libraries and recreation centers can be added as sites for meals, charging and family communication if partners agree.

## Competition and climate positioning

The open lane is the 24 to 48 hours before a storm, for households and city planners. Utility-grade outage prediction already exists but is sold to utilities, and consumer tools mostly report outages after they happen.

| Player | What it does | What it leaves open |
| --- | --- | --- |
| DTE Outage Center and map | Reports current outages and restoration estimates; automatic outage credits | Only after the fact; utility voice, not a neighbor's |
| [PowerOutage.us](https://poweroutage.us/about) | Live outage tracking; has added a forecast overlay and "Power Outage Outlook"; sells data to businesses | National and map-first; no household guidance or equity lens |
| [Whisker Labs Ting app](https://drj.com/industry_news/whisker-labs-introduces-first-ever-nationwide-hyperlocal-power-outage-alerts-now-free-in-the-ting-app/) | Free, neighborhood-level real-time outage alerts, launched September 2025 | Real-time, not ahead of the storm |
| [IBM / The Weather Company Outage Prediction](https://www.ibm.com/new/announcements/weathering-the-storm-why-outage-prediction-is-the-future-of-grid-resiliency), Climavision, Urbint | Outage forecasts for utility crew planning | Sold to utilities; residents never see them |
| Weather apps and NWS alerts | Hazard warnings | Say "60 mph gusts," not "you'll likely lose power, here's what to do" |

**Closest look-alike: [Power Outage Predictor](https://poweroutagepredictor.com/).** A national, county-level dashboard with live outage counts from DOE's ODIN database, NWS alert counts, "AI-powered" risk percentages without a stated method, and a 24-hour playback map. It treats all of Detroit as one county, offers no household guidance, and showed basemap errors when checked on December 12, 2026. Lead the pitch with the household arc (countdown, meter, receipt), not the map, so judges don't file this as another outage map.

### How climate change shapes the pitch

- **Outages are mostly weather now.** 80% of major U.S. outages from 2000 to 2023 were weather-related, and 2014 to 2023 had about twice as many as 2000 to 2009 ([Climate Central](https://www.climatecentral.org/report/weather-related-power-outages-rising)). Thunderstorms and high winds caused 58% and winter weather 23%, which are Detroit's two seasons of risk.
- **Heat plus outage is the deadly combination.** Outages during heat waves take away cooling when people need it most ([Climate Central, heat season](https://climatecentral.org/climate-matters/heat-season-power-outages)). Detroit opened cooling centers repeatedly in summer 2026.
- **Be honest that DTE is improving.** DTE reports Detroit customers had 49% fewer outages than in 2023 ([CBS Detroit](https://www.cbsnews.com/detroit/news/dte-addresses-reliability-concerns-severe-weather/)), and its $10 billion plan targets 30% fewer outages by 2029 ([DTE](https://www.dteenergy.com/us/en/newsroom/2025/Investments-in-smart-grid-technology-keep-lights-on-for-DTE-customers%2C-preventing-more-than-16%2C000-outages-so-far-this-year.html)). The pitch is not "the grid is failing"; it is "everyday reliability is improving, but the big storms keep coming, and 2026 had three events over 350,000 customers." That framing also makes DTE a possible partner rather than a target.

### What would make it hold up after the hackathon

1. **A published track record.** Score every forecast against EAGLE-I and post the hit rate. Calibrated, public accuracy is what no consumer app has.
2. **Trust and language.** A tone that speaks to Detroiters, in their languages, distributed through churches, block clubs, schools and resilience hubs.
3. **Government and health buyers.** City emergency management, Wayne County, hospital systems, home-health agencies and Area Agencies on Aging all have duties toward electricity-dependent residents.
4. **Portability.** NWS, EAGLE-I, SVI, emPOWER and the National Risk Index are national, so the engine moves to other cities. Only the MPSC baseline is Michigan-specific.
5. **Avoid the trust trap.** Selling generator or battery ads beside a risk score will make people doubt the score. Keep the warnings free and earn money from the planner tools and the API.

## Hackathon plan

The build has two hours with Claude Code, deploys to Cloudflare, and uses only free services apart from Claude and Tavily credits. The MVP works by ZIP code instead of census tract, because emPOWER and the MPSC data are already by ZIP and SVI has a ZIP-level version. It uses hand-set rules instead of a trained model. **Gates:** a placeholder Worker is live by minute 10; if View 1 isn't done by minute 75, View 3 shrinks to the replay alone.

### Phases

1. **0 to 10 minutes, deploy first.** Scaffold the Worker, add secrets, `wrangler deploy`, create the public GitHub repo and push.
2. **10 to 27 minutes, data files.** Detroit ZIP shapes, emPOWER counts, SVI by ZIP, the 2026 MPSC storm list, seed help sites, the July 23 replay forecast.
3. **27 to 61 minutes, View 1 core.** Risk engine and tests, geocode, tiers, strip, alerts, flags, Claude's plan.
4. **61 to 77 minutes, help and after.** Tavily pulse and Help nearby; power-out and After cards.
5. **77 to 95 minutes, the differentiators.** Prep-window countdown, then Outage watch and outage receipts with Check my credit.
6. **95 to 112 minutes, explorers.** ZIP map with the time slider and list view; storm table with the July 23 replay.
7. **112 to 120 minutes, ship.** Feature freeze, accessibility pass, deploy, push, screen recording as a backup.

### Two-hour scope

| In the demo | After the hackathon |
| --- | --- |
| View 1: headline, countdown, 72-hour strip, alerts, flood flag, timed plan, help nearby, Outage watch, outage receipts with Check my credit, Spanish toggle | Block club brief, read aloud, snap your basement, air quality; Arabic and Bengali reviewed by native speakers |
| View 2: risk layer, electricity-dependent layer, help sites, ranked table | SVI and priority layers with weight sliders; census tracts; ODIN live county outages if DTE shares data |
| View 3: 2026 storm list and July 23 replay | Full EAGLE-I timeline, patterns, ZIP record, public accuracy page, neighborhood receipts |
| Cron snapshot, Tavily budget guard, Cloudflare deploy, public repo | Text-message alerts |

### Demo script (4 minutes)

1. **The hook (20 s).** "On July 23, 492,000 DTE customers lost power. Before: a countdown. During: your phone is your meter. After: your receipt."
2. **Before (60 s).** Replay July 23 with an eastside address: High, the drivers, and "You have N hours to get ready." Answer the household questions; Claude's plan arrives timed to the deadline; flip to Spanish.
3. **Help (20 s).** Help nearby with sources and times.
4. **During (40 s).** Arm Outage watch and unplug the laptop on stage: the timer starts. Plug back in, confirm it was an outage.
5. **After (40 s).** The receipt; tap Check my credit: Claude explains from today's MPSC and DTE rules whether a credit is likely and drafts the inquiry, with the Attorney General's form one tap away.
6. **The city (35 s).** Map slider and electricity-dependent layer; storm table with the replay results, misses shown.
7. **Close (15 s).** Free services, national data, works for any US county.

## Red team, metrics and open questions

The concept is strong and fits Track 3; the biggest risk is scope, and the second is promising more accuracy than the model has. Outage forecasting is hard: a 2025 Michigan study using EAGLE-I reached only 6% precision 48 hours ahead ([Stanishevska, arXiv](https://arxiv.org/pdf/2510.03959v1)). Make View 1 excellent, make Views 2 and 3 thin but real, and let the storm replay answer the accuracy question.

| Finding | Severity | Fix |
| --- | --- | --- |
| Three full views plus before, during and after won't all reach a polished bar in 2 hours | High | View 1 complete; View 2 with 4 layers; View 3 as the storm list plus the July 23 replay. Everything else is a stretch goal |
| No free live outage feed and no neighborhood outage history exist | High | No "current outages" layer; link to DTE's map; label history as county-level |
| Judges will ask "how accurate is it?" | High | Replay table across the 2026 storms plus calm days; call it version 0 out loud |
| Tavily results can be stale (a center that closed) | High | Source and time on every item, "call first," official domains first; Claude may not add places Tavily didn't return |
| EAGLE-I ends in 2025 and its files are national and large | Medium | Script filters to Wayne County; if the download is slow, ship the MPSC 2026 storm list and add EAGLE-I later |
| KV allows 1,000 writes a day; caching per ZIP or per visitor would blow it | Medium | One city-wide snapshot per cron run; a few bounded keys for plans and the budget; browser storage for everything else (the Cache API may not persist on workers.dev) |
| Free Workers get 10 ms of CPU per request | Medium | Fetch and score forecasts in the browser; the Worker only handles keys, geocoding, Claude and Tavily |
| Today's weather may be calm | Medium | The replay is the main demo path; live mode is shown second |
| Claude calls aren't free | Medium | Cache checklists by household answers and tier (32 combinations); cap response length |
| "Everything helpful" can overwhelm | Medium | Headline first; cards appear only when relevant; a calm day shows about 4 cards |
| A public vulnerability map can stigmatize neighborhoods | Medium | Call it "where help may be needed," show sources, ZIP-level only |
| After-the-storm guidance could be out of date or read as legal advice | Medium | Pull current rules from MPSC and DTE pages with the date; say it is not legal advice; give the MPSC customer line, 800-292-9555 |
| Addresses are personal | Medium | Geocode in the Worker; don't log query strings; store nothing |
| Open-Meteo's free tier is non-commercial | Low now | Fine for the hackathon; switch to NWS or Iowa Mesonet data, or pay, before any commercial use |
| OpenFreeMap is provided as-is | Low | The list view works without the map |

### Success metrics

- **Demo day:** the backtest flags High or Severe ahead of the 2026 DTE events of 350,000 or more customers out (July 4, July 23, September 3 to 4) and stays Low or Elevated on calm days.
- **Model:** Brier score and precision and recall for "more than 1% of Wayne County customers out within 24 hours," measured against EAGLE-I.
- **Residents:** share of visitors who complete a checklist; text-alert sign-ups.
- **Planners:** a city or county office uses the briefing in one real storm.

### Open questions

- [ ] Does the hackathon provide Claude API credits, and how many?
- [ ] Is the MPSC reliability data available as a download or feature service?
- [ ] How large is the EAGLE-I 2025 file, and can it be filtered to Wayne County in minutes?
- [ ] What rain total should trigger the basement-flood flag? Ask the city or the Detroit water department for their threshold.
- [ ] Which languages do Detroit community partners need first?
- [ ] Which city office or community partner would pilot the map and planner view?

### Sources

- [MPSC customer outage history](https://www.michigan.gov/mpsc/consumer/electricity/customer-outage-history)
- [MPSC electric reliability app announcement](https://www.michigan.gov/mpsc/commission/news-releases/2026/07/07/mpsc-expands-access-to-utility-performance-data)
- [EAGLE-I Power Outage Data 2025](https://doi.ccs.ornl.gov/dataset/c09fce3f-5faa-54ef-878a-cb0af6851cb6)
- [NWS API documentation](https://www.weather.gov/documentation/services-web-api)
- [Tavily API credits](https://docs.tavily.com/documentation/api-credits.md)
- [HHS emPOWER Map](https://empowerprogram.hhs.gov/empowermap)
- [CDC/ATSDR SVI data](https://www.atsdr.cdc.gov/place-health/php/svi/svi-data-documentation-download.html)
- [MiEJScreen](https://www.michigan.gov/egle/maps-data/miejscreen)
- [FEMA National Risk Index data](https://hazards.fema.gov/nri/data-resources)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits)
- [Cloudflare KV limits](https://developers.cloudflare.com/kv/platform/limits)
- [Census Geocoder API](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html)
- [OpenFreeMap](https://www.github.com/hyperknot/openfreemap)
- [Open-Meteo](https://open-meteo.com/) and its [historical forecast API](https://open-meteo.com/en/docs/historical-forecast-api)
- [Climate Central: weather-related power outages rising](https://www.climatecentral.org/report/weather-related-power-outages-rising)
- [Early warning of thunderstorm-driven outages in Michigan (arXiv)](https://arxiv.org/pdf/2510.03959v1)
