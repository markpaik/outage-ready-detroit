# Test plan — Outage Ready Detroit

QA agents (Sonnet) run these after each feature lands. Report failures with repro steps; do not fix.
Start: `npx wrangler dev --port 8790` (background; stop when done). Browser tests: Playwright via `npx playwright` (Chromium), viewports 1280×800 and 375×812. Capture console errors on every page.

## F1 Worker API
- `/api/health` → `{ok:true,time}`.
- `/api/geocode?q=2 Woodward Ave Detroit MI` → zip 48226, lat/lon, tract. Non-Michigan address → friendly error, 4xx JSON. Query never logged (grep wrangler output).
- `/api/nws?path=/points/42.33,-83.05` passes through; disallowed path → 400.
- `/api/budget` → `{date,used,cap:250}`. `/api/pulse` → object or `{empty:true}`.
- Claude routes (`/api/plan`, `/api/after`, `/api/receipt-check`): with no key → 503 `{error:"missing_secret"}`; with key → schema-valid JSON; second identical `/api/plan` has `x-cache: hit`.
- `/api/pulse/refresh` without `x-admin` → 401/403.

## F2 Risk engine
- `node --test` passes. July 23 replay worst tier ≥ High (or documented in docs/BACKTEST.md why not). Calm days → Low. prepWindow deadline < worst block start.

## F3 View 1 (address)
- Replay July 23 reachable in ≤ 1 click from every view; ribbon shows date + lead label.
- Headline shows tier label + glyph (never color only); countdown visible when tier ≥ Elevated; hidden on Low.
- Strip: 12 blocks, buttons with aria-labels, arrow keys move focus, popover shows drivers.
- Address "2 Woodward Ave, Detroit, MI" (live) renders a strip; ZIP "48205" accepted.
- Plan: chips toggle `aria-pressed`; Make my plan → skeleton → grouped checklist (or "AI plans are offline" if 503); EN/ES toggle; checkbox state persists on reload.
- Help nearby: ≥ 5 places, distance, source chip, "Call before you go".
- Power-out card: 5 safety lines exact text (§10.3), DTE link.
- Outage receipt: manual "My power just went out" / "My power is back" → receipt row with duration; Print/CSV/Delete work; replay "Load a sample receipt" works; Check my credit returns verdict or graceful offline message. Battery API path: simulate via `navigator.getBattery` stub in Playwright (dispatch chargingchange) → timer → confirm sheet → Yes saves.
- No street address in localStorage/sessionStorage/URL (inspect storage after geocode).

## F4 Map
- Map renders with attribution; ZIP fills change when slider moves; layer switch to Electricity-dependent and Help sites; ZIP click opens panel; list view table sorted, keyboard navigable; hash state updates.

## F5 History
- Table lists storms (newest first) + calm days; tier computed (not hard-coded) — change a replay file locally and see it change; summary line numbers match table rows; "Replay in My address" routes and sets replay.

## Global
- Banner on every view; footer attribution; dark/light toggle persists; 375 px no horizontal scroll; no console errors; `grep -ri "sk-ant\|tvly-" public/` empty; keyboard focus ring visible.
