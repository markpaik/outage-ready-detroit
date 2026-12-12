# Harsh critique: Outage Ready Detroit (2026-12-12, 2:35 PM build)

Sources: code review, 14-agent persona battery, Fable design review, Sonnet regression QA, the backtest, and the lead's own read. Status: **Fixed** (deployed today), **Mitigated** (made honest, not solved), **Open**.

## The product
| # | Critique | Status |
|---|---|---|
| 1 | The core promise, "a countdown before the storm," fails for most big outages: v0 tiers flagged 1 of 12 big-outage days, while missing the thunderstorms that cause the largest ones (July 23, 492k out). | Mitigated: History, README, DEMO and BACKTEST say so plainly; the demo leads with a real hit and shows the miss. A real fix needs convective signals (SPC outlooks, CAPE, NWS watches) and calibration. |
| 2 | Replay uses one airport point for the whole city, so the map in replay is a single color. It looks like analysis but isn't. | Mitigated: legend says "Replay uses airport weather for all ZIPs." Open: per-ZIP replay grids. |
| 3 | History's "stayed Low on 3 of 3 calm days" read as evidence, but it can't fail at these thresholds. | Fixed: now labeled a sanity check, "not proof of accuracy." |
| 4 | Spanish covers only the AI plan; every other label is English. | Mitigated: a note in Spanish says so. Open: UI strings. |
| 5 | Credit-rule answers depend on whatever Tavily retrieved that day; the AG "form" link is a general utilities page. | Mitigated: sources, as-of date, "Not legal advice," MPSC number. Open: pin the official form URL. |
| 6 | Tavily's own answer summaries had wrong dates (July 7 for a July 23 storm). | Fixed: History shows real headlines and links only, never generated text. |
| 7 | Live "help sites" from news have no coordinates, so they can't be sorted by distance. | Mitigated: seed places always listed first by distance; at most 2 "Mentioned today" extras. |

## Engineering
| # | Critique | Status |
|---|---|---|
| 8 | AI never ran before 2:25 PM; Haiku 5.5's default thinking ate the token budget and truncated every JSON reply. | Fixed: thinking off at low effort; all five AI paths verified live (`scripts/verify-ai.sh`). |
| 9 | Code review: a 4000-token floor overrode each call's budget; first `{` to last `}` JSON extraction broke on stray braces; server retries could outlast the browser's 40 s timeout. | Fixed: budgets honored, balanced-brace parser with tests, one 35 s deadline. |
| 10 | Plan cache key included `prep.hours_until` (a float), so near-identical requests missed the cache. | Fixed: hours rounded before hashing. |
| 11 | No rate limit on `/api/plan`, `/api/after`, `/api/receipt-check`; anyone can spend Claude credits. Body validation and 8 KB cap only. | Open: per-IP daily counter in KV (bounded) or Cloudflare rate-limiting rule. |
| 12 | Tavily budget check is read-then-write, not atomic; concurrent refreshes can slightly overshoot the cap. | Open (low risk: refreshes are cron/admin only). |
| 13 | Total JS is about 77 KB raw, over the 60 KB budget in the spec. | Open (fine gzipped). |
| 14 | No offline cache/service worker; the offline banner promises more than it delivers. | Open. |

## Design and accessibility
| # | Critique | Status |
|---|---|---|
| 15 | Empty tinted ribbon band in Live mode on every screen. | Fixed. |
| 16 | Headline card had six competing text sizes; the countdown was fifth. | Fixed: tier, then countdown, one drivers line. |
| 17 | Every selected toggle looked like a primary button. | Fixed: quiet selected state. |
| 18 | History table hid the verdict on phones; 18 filled buttons. | Fixed: tier visible at 360 px, quiet "Replay"/"Map" buttons. |
| 19 | Power-out card had no affordance and sat low on the page. | Fixed: +/– cue, moved above Help nearby. |
| 20 | No oxygen/medical-equipment line; no DTE phone number. | Fixed. |
| 21 | Geocoder text shown in all caps. | Fixed: title case. |
| 22 | Printed receipt said "ZIP —" and spilled to a blank second page. | Fixed (ZIP); print layout pinned to one page. |
| 23 | Focus drops to the page body after a view re-renders (screen-reader users lose their place). | Open. |
| 24 | Map tiles are light under the dark theme. | Open: needs a dark map style. |
| 25 | On the Help sites layer, ZIP fills kept the stale risk color (an invalid map expression). | Fixed: neutral base, dots carry the layer, legend has a dot key. |
| 26 | In replay on phones the Live/Replay switch is hidden; "Exit replay" in the ribbon is the only way out. | Open (intentional for space; consider an icon). |

## Privacy and safety
| # | Critique | Status |
|---|---|---|
| 27 | Exact geocoded coordinates were stored in localStorage and sessionStorage keys. | Fixed: rounded to about 1 km; NWS cache keyed by grid. |
| 28 | Off-topic and social-media items in "Local news." | Fixed: Detroit and trusted-domain filters; Claude structuring now live. |
| 29 | The Anthropic key was pasted into chat. | Open: rotate it after the event (it is stored only in git-ignored `.dev.vars`, `~/.secrets/.env`, and Worker secrets). |

## Found by the AI-features QA (after the key was added)
| # | Critique | Status |
|---|---|---|
| 30 | Clicking Español blanked the plan: the old card's `make()` wrote into a detached element. | Fixed: language switch regenerates the plan in the new card (browser-verified). |
| 31 | Check my credit and its drafted inquiry quoted outage times in UTC ("10:00 AM UTC" for 6 AM local). | Fixed: Worker converts receipts to Detroit local time before calling Claude. |
| 32 | The plan invented a food rule ("40°F for two hours") that conflicts with the app's 4-hour line. | Fixed: PLAN prompt now allows only the app's food-safety rule. |
| 33 | Credit sources show domain only, so three michigan.gov links look identical. | Open: show page titles. |
| 34 | English and Spanish group labels name the deadline differently ("By Thursday 12 AM" vs "Antes de las 12 AM del viernes"). | Open: pass pre-formatted group times from the client. |
