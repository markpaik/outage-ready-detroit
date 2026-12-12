# Replay notes (DTW 42.2124,-83.3534, window = date-1..date+1; max gust mph / total precip in)
| date | type | used | prev-run day1 | hindcast | ERA5 |
|---|---|---|---|---|---|
| 2026-03-13 | storm | 1 day | 58/0.23 | 56/0.06 | 58/0.17 |
| 2026-05-18 | storm | 1 day | 35/2.64 | 37/0.61 | 43/0.33 |
| 2026-07-04 | storm | 1 day | 31/0.57 | 26/1.62 | 33/2.06 |
| 2026-07-23 | storm | 1 day | 27/0 | 29/0 | 28/0 |
| 2026-09-03 | storm | 1 day | 25/1.2 | 24/0.5 | 27/0.97 |
| 2026-09-04 | storm | 1 day | 23/1.2 | 17/0.74 | 22/1.13 |
| 2026-09-27 | calm | 1 day | 18/0 | 14/0 | 17/0 |
| 2026-10-24 | calm | 1 day | 15/0 | 11/0 | 12/0 |
| 2026-10-28 | calm | 1 day | 27/0.09 | 27/0.18 | 28/0.01 |
July 23 is calm at DTW in all three sources (also at Detroit city 42.33,-83.05 ERA5 daily: Jul 21 gust 34/0.40in, Jul 23 16/0). The spec date may be wrong or the storm missed the sampling point.
Calm candidates 06-10, 08-15, 10-12 were rejected (gust >=30 or precip >0.5 in some source).
