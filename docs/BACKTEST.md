# Backtest of the outage-risk tiers (v0)

All numbers come from files in `/private/tmp/claude-501/s/650789437628/scratchpad/backtest` (events.csv, wx_*.csv, review/chk.py, review/c2.py, review/c3.py, and the four lens folders). This is a small-sample screening check, not a calibration.

## Verdict

Retroactively, the method does not work as an outage predictor. With the CONFIG in CLAUDE.md section 7.4 (gust 40/50/60), the 1-day-lead forecast at DTW flagged High or worse on 1 of 12 big-outage days (2026-03-13, a synoptic wind storm). It flagged High or worse on 6 other days (about 2 a year). Most big outages were thunderstorms with forecast gusts under 25 mph, and no gust threshold catches them without flagging a third of all days. Treat the tiers as "conditions that raise outage risk", never "predicted outage".

## Data and method

- Ground truth: MPSC list of DTE Electric events of 20,000+ customers. Event day = 50,000+ out (n=12 in the window; n=7 at 100,000+). A day not listed means under 20,000 out, not zero. Counts are cumulative, not peak. The two 88,038 rows (2025-06-18, 06-25) may be a PDF copy error. 2026-09-03 and 09-04 may be one event.
- Weather: Open-Meteo, 6-hour local blocks, DTW (and downtown), mph/inch/F. The day tier is the highest block tier. Window 2024-01-20 to 2026-10-31 (1016 days). The 2024-01-12 event (190,235 out) predates Previous Runs coverage (starts 2024-01-19) and is excluded.
- thunder_pct and NWS alerts do not exist in the historical data, so the thunder bump and alertFloor were not tested. Tier arithmetic was cross-checked against `public/lib/score.js` by three lenses (0 disagreements).

## Metrics by source (spec CONFIG, DTW; H/M/FA/CN = hits/misses/false alarms/correct nulls; n=1016 days, 12 event days)

Re-run by the reviewer (review/chk.py). "Previous Runs" are true forecasts at that lead. Hindcast (Historical Forecast) and ERA5 are not forecasts and are shown only to test whether lead time is the limit.

| Source | Lead | Elevated+ (H/M/FA/CN) | High+ (H/M/FA/CN) |
|---|---|---|---|
| Previous Runs | 1 day | 2/10/57/947 | 1/11/6/998 |
| Previous Runs | 2 day | 2/10/51/952 | 1/11/3/1000 |
| Historical Forecast (hindcast) | n/a | 1/11/41/963 | 1/11/2/1002 |
| ERA5 reanalysis | n/a | 2/10/28/976 | 1/11/2/1002 |

Downtown site gives the same range (Elevated+ POD 1-2 of 12; High+ 1 of 12 in all four sources). High+ at 1-day lead: POD 1/12 = 0.08, FAR 6/7 = 0.86. Elevated+ at 1-day lead: POD 2/12 = 0.17, FAR 57/59 = 0.97. At 100,000+ (n=7): High+ POD 1/7. Lens runs that ended 2026-11-30 show 1-2 more false alarms (for example 59 vs 57); the difference is window length. Hindcast is not better than the 1-day forecast, so there is no sign that lead time or hindcast leakage drives the result.

## Claims checked

| Claim | Status |
|---|---|
| High+ catches only 2026-03-13 (1 of 12); false alarms 6 | Confirmed (reviewer recount 1/11/6/998) |
| Elevated+ POD 2/12, FAR 0.97 | Confirmed (2/10/57/947) |
| Same result in prev2, hindcast, ERA5, downtown (POD 0.08-0.17) | Confirmed |
| Convective events show gusts under 25 mph (07-23: 14.8; 07-04: 22.8; 09-03: 23.0; 09-04: 20.1; 08-27: 19.5; 06-19: 19.9) | Confirmed from wx_prev1_dtw.csv |
| 2026-07-23 shows no storm in any source (prev1 14.8, hindcast 12.1, ERA5 16.3 mph; 0.00 in rain) | Confirmed; the 07-21 block hit 40 mph in prev1 only (hindcast 30.4, ERA5 34.2). Date or location mismatch not resolved. |
| Gust >= 35 is "robust" (POD 0.33 in train and test) | Refuted as a recommendation. Reviewer permutation check on DTW: 4 of 12 events caught while flagging 145 of 1016 days, p=0.08 (hindcast 3 of 12, p=0.11). That is chance level for a threshold picked after seeing the events. |
| Gust >= 30 or lower catches more | True in-sample (5 of 12, 272 flagged days, p=0.20), unusable alarm burden |
| Thunder proxy adds little | Unverified (proxy is not thunder_pct); the lens results agree it adds 0-1 hits |
| Calm-day check cannot fail | Confirmed by arithmetic: lowest tier starts at 40 mph, and a bump needs gust >= 35 |
| Alerts would help in live mode | Unverified (no historical alert data) |
| Day-alignment error explains misses | Not supported: +/-1 day tolerance changes nothing (calm-days lens, confirmed for 07-23 by neighbor days) |

Limits of the checks: one airport point may not represent the DTE territory. n=12 events. Previous Runs 2026 values are read as real forecasts; I did not independently verify them against archived model runs.

## Recommended CONFIG

Keep `gust: [40, 50, 60]` and all other values unchanged. Evidence for lowering to 35 (train 2024-25: 2/4/120/587; test 2026: 2/4/48/280, combined-site lens numbers) is not statistically distinguishable from random flagging, so it did not survive review. If the team wants a more sensitive Elevated tier anyway, 35 is the least bad option, at roughly 14-19% of days flagged; label it as such. Do not add CAPE or weather code to the tiers. CAPE >= 1500 J/kg hit 7 of 10 summer events but flags 11-27% of summer days (in-sample); it may be shown as a separate hint only.

## What the replay demo can honestly claim

- 2026-03-13 (57.7 mph, High at 1-day lead) is the one true hit. Use it as the hit case.
- Under no CONFIG option is the 2026-07-23 replay High or Severe. In the existing replay file its 72-hour window max gust is 27.1 mph (day max 14.8). Spec CONFIG: Low. Gust [35,50,60]: Low. Elevated would need gust threshold <= 25, which flags about 40-50% of days (forecast-vs-threshold lens, 434-512 of 1046 days). High needs a gust of 50 mph or an alert floor, which the data does not contain. Making July 23 High would mean editing the data. The TEST_PLAN fallback ("or documented in docs/BACKTEST.md why not") applies: July 23 should be shown as an honest miss, and its date should be checked against DTE or NWS reports first.
- Label the replay "Previous Runs, 1-day lead". Say "v0 thresholds, not calibrated".

## History-view wording and calm days

Compute the line from a precomputed file. Suggested text with today's numbers: "Since Jan 2024, flagged High or Severe on 1 of 12 big-outage days (50,000+ customers), and on 6 of 1,034 other days (about 2 a year). Small sample, v0 thresholds. MPSC lists only outages over 20,000, so some flagged days may have had smaller outages." Do not present "stayed Low on 3 of 3 calm days" as evidence.

Replacement calm days (reviewer recomputed over the replay-style 3-day window, prev1 DTW, no listed event within 10 days, 0.00 in precipitation):

| Date | Window max gust (mph) | Temp range (F) | Note |
|---|---|---|---|
| 2026-01-29 | 24.6 | -1.9 to 16.4 | winter; tests cold flag |
| 2026-08-08 | 23.9 | 63.6 to 90.8 | summer; CAPE up to 2,250 J/kg per lens |
| 2026-02-08 | 37.4 | 2.7 to 25.9 | breezy hard negative, 3 mph under Elevated |
| 2026-09-27 | 18.3 | 47.8 to 76.4 | easy control |

Retire 2026-10-24 and 10-28 (four days apart). 2026-10-28 has a 26.8 mph window gust in its replay file, not the 12.5 quoted by one lens (that was day max). The cold flag and heat flag outcomes on these days were not run.

## Limitations

- 12 event days, one point, one 34-month window; thresholds explored in-sample.
- Truth list excludes outages under 20,000, so false alarms are an upper bound.
- No thunder_pct, no alerts, no ice data in replay.
- Flood flag: 24-hour rain >= 1.0 in on 45 days and >= 2.0 in on 13 (spec-as-is lens, unverified by reviewer); it adds 2 hits (05-18, 09-04) at 46 false alarms. The History line ignores the flood flag; the storm table should show it (05-18 had 2.6 in of rain, confirmed).
