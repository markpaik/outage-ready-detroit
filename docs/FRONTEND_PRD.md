# Outage Ready Detroit — Front-End PRD

Dec 12, 2026 · @Mark Paik

The interface should feel calm until it matters: one clear answer at the top, cards that appear only when they are relevant, a source and time on every live fact, and a map that scrubs through the next 72 hours like a weather radar.

## Design thesis and references

We borrow one proven idea from each of five widely used products and combine them; we copy no product's look, name or assets.

| Product | Why it matters | What we take | What we avoid |
| --- | --- | --- | --- |
| [Apple Weather](https://9to5mac.com/2021/09/24/ios-15-weather-app-hands-on/) | The default weather app for iPhone users; modular cards that rearrange when weather is coming | A headline answer, an hourly strip, and cards that appear or move up only when relevant | Decorative animated backgrounds that [hurt readability](https://fastcompany.com/90830240/the-lessons-apple-weather-should-have-learned-from-dark-sky) |
| [Watch Duty](https://www.yahoo.com/news/los-angeles-residents-turn-watch-001109159.html) | Disaster app with 7.2 million yearly users by end of 2024; trusted because it is fast and sourced | Source and time on every live fact; a calm map-first layout; plain alerts | Alert fatigue: its CEO warns errant alerts erode trust ([CBS via Yahoo](https://www.yahoo.com/news/watch-duty-became-essential-app-010945504.html)) |
| [Linear](https://linear.app/now/behind-the-latest-design-refresh) | Benchmark for calm, dense, modern software | Chrome that recedes, one accent color, Inter type, keyboard-first, ⌘K palette | Density that would overwhelm a resident on a phone |
| Windy and Zoom Earth | The standard for weather maps with time | A bottom time scrubber with play, layer picker, legend that explains itself | Dozens of layers; we keep three |
| Google Maps | Everyone knows its mobile pattern | Bottom sheet with peek, half and full positions; search-first | Ads and clutter |

### Principles

1. **Answer first.** The top of View 1 answers "Will my power go out, when, and why?" in under 12 words.
2. **Calm until it matters.** On a quiet day the page is short. Urgent cards rise to the top only when they apply.
3. **Show your work.** Every live fact carries its source and age; every tier shows its two drivers.
4. **Never color alone.** Tiers always pair color with a label and a glyph.
5. **One hand, one thumb.** Primary actions sit in the bottom third on phones; touch targets are at least 44 px.
6. **Neighbor voice.** Short sentences, no jargon, no blame, English and Spanish.

## Colorway: Night Grid

Night Grid pairs inky navy surfaces with a single periwinkle accent for anything you can press, and keeps warm colors only for risk, so warm always means danger. Water is cyan, heat and cold have their own hues, and the "where help may be needed" layer uses a plum ramp so it never reads as risk. Dark is the default when the phone is in dark mode; light mirrors every role.

| Role | Token | Dark | Light | Used for |
| --- | --- | --- | --- | --- |
| Page | `--bg` | #0A0E15 | #F6F7F9 | Background |
| Card | `--surface` | #111723 | #FFFFFF | Cards, panels |
| Raised | `--surface-2` | #182030 | #EEF1F5 | Inputs, hover, skeletons |
| Glass | `--surface-glass` | rgba(17,23,35,.72) | rgba(255,255,255,.78) | Map overlays with 16 px blur |
| Line | `--border` | #243047 | #DCE1E8 | Card borders, dividers |
| Text | `--text` | #EAF0F8 | #0D1320 | Primary text |
| Text, quiet | `--text-2` | #A3AEC2 | #4A5568 | Secondary text, source chips |
| Text, faint | `--text-3` | #7C889E | #667085 | Captions, only on page or card |
| Accent | `--brand` | #8B9BFF | #3D4FE0 | Buttons, links, focus ring, selected tab |
| Low | `--tier-0` | #3DD68C | #0E7A4B | Tier label, glyph ● |
| Elevated | `--tier-1` | #F7C948 | #8A6100 | Tier label, glyph ▲ |
| High | `--tier-2` | #FF8A3D | #B4470C | Tier label, glyph ◆ |
| Severe | `--tier-3` | #FF5C75 | #C41E3A | Tier label, glyph ■ |
| Water | `--water` | #38D4F0 | #0B7896 | Flood flag, rain |
| Cold | `--cold` | #9CC8FF | #2C64B5 | Wind chill flag |
| Help needed ramp | `--plum-1` to `--plum-5` | #2A2140 → #CDB6F5 | #F3EEFB → #4E2E86 | emPOWER and SVI map fills |

Tier backgrounds use the tier color at 14 to 18% opacity in dark mode and pale tints in light mode (#E3F5EC, #FFF4D6, #FFE8DA, #FFE1E6).

### Contrast results

Every text color passes WCAG AA (4.5:1) on the page and card backgrounds. Lowest results: faint text on dark cards 5.02, accent on dark raised surfaces 6.39, severe on dark raised surfaces 5.47, and all light-mode tier colors between 4.75 and 5.84. Two pairs fall just short on the lightest raised surface (faint text 4.39, water 4.48), so the rule is: never put faint text or water-colored text on `--surface-2` in light mode. Text on solid tier chips uses `--bg` in dark mode (6.5 to 12.3) and white in light mode (5.4 to 5.8).

### Why these choices

- **Periwinkle, not red or orange, is the brand.** Buttons never compete with risk colors.
- **The warm ramp runs green, yellow, orange, red-pink** so the order reads at a glance; glyphs carry the meaning for colorblind users.
- **Plum for vulnerability** keeps "who may need help" visually separate from "where the storm hits," which reduces the chance that a neighborhood is read as "dangerous."
- **Navy instead of pure black** reduces glare at night and lets glass overlays on the map read as layers.

## Type, spacing, shape and motion

One typeface (Inter, free from Google Fonts, with the system font as fallback), a 4 px spacing grid, generous corner radii, and quick, quiet motion.

### Type scale

| Style | Size / line height | Weight | Tracking | Used for |
| --- | --- | --- | --- | --- |
| Display | 40 / 44 | 650 | −0.02em | Tier word in the headline card |
| Title | 28 / 32 | 600 | −0.015em | View titles on desktop |
| Heading | 22 / 28 | 600 | −0.01em | Card titles |
| Lead | 18 / 26 | 450 | 0 | Headline explanation |
| Body | 16 / 24 | 400 | 0 | All body text (never smaller on phones) |
| Small | 14 / 20 | 450 | 0 | Table cells, chips, labels |
| Caption | 12 / 16 | 500 | 0.01em | Source chips, timestamps, legend |

Numbers use tabular figures (`font-feature-settings: "tnum" 1`) so values in the strip and tables line up. Line length stays under 70 characters.

### Spacing and layout

- 4 px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Card padding 16 px on phones, 20 px on tablet, 24 px on desktop; 12 px between cards on phones, 16 px above that.
- Page gutters 16 / 24 / 32 px; content max width 1120 px.

### Shape and elevation

- Radii: 8 px (chips, inputs), 12 px (buttons, small cards), 16 px (cards), 24 px (headline card, bottom sheet top corners), pill for segmented controls.
- Elevation comes from borders and surface steps, not heavy shadows. Cards: 1 px `--border` and `--shadow-1`. Map overlays: glass surface with 16 px backdrop blur.

### Motion

| Token | Duration | Used for |
| --- | --- | --- |
| `--dur-1` | 120 ms | Hover, press, chip toggle |
| `--dur-2` | 200 ms | Card expand, popover, tab change |
| `--dur-3` | 320 ms | Bottom sheet snap, map panel slide |

Easing is `cubic-bezier(.2,.8,.2,1)` everywhere. Cards entering on a tier change fade and rise 8 px, staggered 40 ms. With `prefers-reduced-motion`, only opacity changes and skeleton shimmer stops.

## App shell and navigation

Three destinations (My address, Map, History) and one global mode switch (Live or Replay) are reachable from anywhere, in one tap on a phone.

| Element | Phone (< 768 px) | Tablet (768–1023 px) | Desktop (≥ 1024 px) |
| --- | --- | --- | --- |
| Top bar | 56 px: wordmark, Live/Replay switch, theme toggle | 64 px: wordmark, nav, Live/Replay, theme | 64 px: wordmark, centered segmented nav, Live/Replay, theme, ⌘K hint |
| Navigation | Bottom tab bar, 64 px plus safe area; icon and label for each view | Segmented control in the top bar | Segmented control in the top bar |
| Disclaimer banner | Under the top bar, 12 px quiet text, always visible | Same | Same |
| Replay ribbon | 36 px bar under the banner in replay: "Replay · July 23, 2026 · 1-day forecast · Exit" | Same | Same |
| Content | Single column | Single column, short cards two-up | View 1: 7 + 5 column grid; Map: full bleed; History: single wide column |

### Live and Replay

- The switch is a two-option segmented control. Choosing Replay opens a sheet listing the 2026 storms and calm days, newest first, each with its customers-out count.
- Replay tints the ribbon with the accent color at 12% opacity, never a risk color, so nobody mistakes a replay for a live warning.
- Replay state lives in the URL (`#/address?replay=2026-07-23`) so a judge or teammate can open the same view.

### URLs

`#/address?zip=48205` · `#/map?layer=risk&t=5&zip=48205` · `#/history?storm=2026-07-23`. Back and forward work; reloading restores the view. Street addresses never appear in the URL; only ZIP.

### Keyboard (desktop)

⌘K or Ctrl+K opens the command palette (search an address, jump to a view, toggle replay, switch theme). 1, 2 and 3 switch views. On the map, the left and right arrows step the time scrubber and the space bar plays or pauses.

## View 1: My address

The first screen answers "Will my power go out, when, and why?" and everything below it is ordered by urgency. On a calm day the page is four cards long.

&#91;embedded content: View 1 phone wireframe · 8 regions, in scroll order\]

The phone layout in scroll order; on desktop, regions 2, 3 and 5 sit in the left 7 columns and 4, 6 and 7 in the right 5.

### Region specs

| Region | Spec | States |
| --- | --- | --- |
| Address field | 48 px tall, 12 px radius, search icon left, "Use my location" icon right (browser geolocation, then reverse to ZIP via the Census Geocoder). Accepts a street address or a ZIP. Recent ZIPs as chips under it. | Empty: "Enter an address or ZIP." Not in Detroit: "This app covers Detroit for now." |
| Headline card | 24 px radius, tier-tinted background, 40 px tier word with glyph in tier color, window in body text, two drivers in lead text. A small "Why this tier?" link opens the scoring rules. | Loading: skeleton in the same shape. Low: "All clear for 3 days" with ●. |
| 72-hour strip | 12 buttons, 44 px tall, 2 px gaps, rounded ends; day labels under block boundaries; a 2 px "now" tick. Selecting a block opens a popover with gusts, rain, ice, thunder chance and temperature. Arrow keys move between blocks. | Each block has an `aria-label` such as "Thursday 6 PM to midnight, High, gusts to 50 mph." |
| Flags | Pills, 32 px tall, outline in the flag's color with an icon: alert (tier color of its floor), flood (water), heat, cold. Tapping opens a short card with what to do. | Hidden when false. |
| My plan | Five toggle chips (`aria-pressed`), a primary "Make my plan" button, then groups by time with checkboxes. EN/ES segmented switch in the card header. | Loading: three skeleton groups, 5 to 20 s. Error: "Couldn't make a plan. Try again." Offline: last saved plan with its date. |
| Help nearby | Five rows: type icon, name, distance, a "Mentioned today" badge if Tavily found it, source chip (domain · age), "Call first." "See all on map" link. | Budget paused: "Live updates paused, showing saved places." |
| City updates | Up to three one-line updates and closures, each with a source chip. | Hidden when empty. |
| During and after | Two secondary buttons that expand in place. Power out: five fixed safety lines first, then the DTE report link. After: chips for hours without power, food lost, medical, damage; then Claude's result with sources and a copyable draft message. | Footer on After: "Not legal advice · MPSC Customer Assistance 800-292-9555." |
| Your area | ZIP, electricity-dependent residents rate against the city, link to this ZIP on the map and its past storms. | emPOWER missing: "Data unavailable." |

### Countdown and outage receipt

| Element | Spec | States |
| --- | --- | --- |
| Countdown line | Inside the headline card under the window: "You have 9 hours to get ready" in 22 px semibold, tabular figures, updating every minute; a 4 px progress bar under it fills as checklist items are ticked (accent color, never a tier color) | Hidden on Low. Under 1 hour: "Get ready now." Window started: "It's here — see what to do during an outage" linking to the power-out card |
| Timed plan groups | Group headers are clock times ("By 4 PM Thursday"), the first open group pinned and expanded, done groups collapsed with a check | Overdue items move to "Still to do" in the Elevated color |
| Outage watch | Switch row in the power-out card: label "Outage watch," helper "Keep this page open on a plugged-in laptop or Android phone." When armed, a pulsing 8 px accent dot and "Watching · plugged in." On power loss: large live timer (40 px, tabular) "Power out for 0:12:34" | Unsupported browser: switch hidden; two large buttons "My power just went out" / "My power is back" with an editable time |
| Confirm sheet | When power returns: "Was this a power outage?" Yes (primary) / No, I unplugged it (secondary) | Dismissed without answer: kept as "Unconfirmed" |
| Receipt card | Looks like a receipt: monospace-free, tabular figures, a dashed divider, rows for date, out, back, duration; footer totals "3 outages in 12 months · longest 41 h". Actions: Check my credit (primary), Print, Download CSV, Delete | Sample receipts in replay carry a "Sample (demo)" tag in the corner |
| Credit result | Verdict badge (Likely / Unlikely / Unclear) in brand, not tier colors; 2–3 sentence explanation; "What to do" list; copyable draft inquiry; source chips with the rules' date; buttons "Ask the Attorney General's office" and "Copy inquiry" | Rules unavailable: Unclear with "We couldn't load today's rules" |

Print style for the receipt: white page, black text, the app wordmark small at the top, the address line showing ZIP only, a footer "Resident-kept record, not an official utility record."

### Behaviors

- **Relevance order:** alerts, headline, flood, heat or cold, plan, help, updates, during and after, your area. A Severe tier moves the power-out button above the plan.
- **Tier change:** if the tier rises while the page is open, the headline card pulses once (opacity only) and a toast says "Risk went up to High for Thursday night."
- **Freshness:** "Updated 12 min ago" under the headline; it turns yellow-amber after 2 hours.

## View 2: City map

The map fills the screen and works like a weather radar: pick a layer, scrub through 72 hours, and tap a ZIP to see why it is colored the way it is.

### Layout

| Element | Position | Spec |
| --- | --- | --- |
| Base map | Full bleed under the top bar | MapLibre with an OpenFreeMap style; muted labels; Detroit centered, zoom 10.6; city boundary outlined 1.5 px `--text-2` |
| Layer control | Top-left, glass panel | Segmented: Risk · Help needed · Help sites. One layer at a time keeps the legend honest |
| Legend | Bottom-left, glass panel | Risk: four swatches with glyphs and labels. Help needed: plum ramp with "fewer" and "more" ends, the measure named ("Medicare beneficiaries using powered medical equipment, per 1,000"), source and date |
| Time scrubber | Bottom-center, glass, 560 px wide on desktop, full width minus 16 px on phones | Play/pause, 12 ticks with day labels, the current block named ("Thu 6 PM – 12 AM"), drag or arrow keys. Hidden for the Help sites layer |
| List toggle | Top-right | Switches to the ranked table; keeps the layer and time |
| ZIP panel | Right, 360 px on desktop; bottom sheet on phones | ZIP and nearby neighborhood names, tier now and worst in 72 h with drivers, flags, help-needed rate, three nearest help sites, "Open in My address" |
| Replay note | Inside the legend in replay | "Replay uses airport weather for every ZIP" |

### Fills and interaction

- **Risk:** tier colors at 55% opacity; selected ZIP 85% with a 2 px `--text` outline. Hover outlines 1.5 px.
- **Help needed:** five plum steps by quintile across Detroit ZIPs; missing data hatched with a "no data" legend entry.
- **Help sites:** 28 px circular pins in the accent color with a type icon; "Mentioned today" pins get a 2 px ring. Clusters above 6 pins at low zoom.
- **Loading:** ZIPs fill in as they are scored, with "Scoring 18 of 29 ZIPs" in the scrubber.
- **Bottom sheet (phones):** snap points at 120 px (peek: ZIP and tier), 50% and 90%. Drag handle, swipe down to dismiss, focus moves into the sheet when it opens.

### List view (accessible alternative and planner view)

A ranked table: rank, ZIP, worst tier (glyph + word), when, help-needed rate, priority. Sticky header, sortable columns announced to screen readers, row Enter opens the ZIP panel. A "Draft briefing" button (P1) asks Claude for a one-page memo on the top 10 ZIPs.

## View 3: History

The history view earns trust: one sentence of results at the top, then a table of every 2026 storm and calm day showing what the app would have said a day ahead.

### Layout, top to bottom

1. **Summary line** (22 px heading), computed from the table, never typed: "Flagged High or Severe a day ahead of N of 6 storms, and stayed Low on N of 3 calm days." Under it, one quiet line on method: "Replays use Open-Meteo's 1-day-ahead forecasts at Detroit Metro Airport and the same rules as live mode."
2. **Storm table**, newest first. Columns: date; customers out (MPSC initial report, "—" for calm days); app tier a day ahead (glyph + word, tinted cell); peak gust; rain total; forecast type ("1-day forecast" or "Hindcast"); actions ("Replay" opens View 1 in replay, "Map" opens View 2 in replay). A mismatch (storm with Low, or calm day with High) gets a quiet "Missed" or "False alarm" tag, not hidden.
3. **Storm cards** (P1): expanding a row shows a 3-sentence summary of news coverage with source chips, fetched once by Tavily and stored.
4. **Outage timeline** (P1): Wayne County customers out per day, 2014 to 2025, as a line with a zoom brush and 2026 storm markers. Hover shows the date and value; screen readers get the table.
5. **Footnote:** "Outage counts are DTE initial reports to the MPSC. History is city-wide, not neighborhood-level."

### Interaction

- Rows are keyboard focusable; Enter replays.
- On phones the table becomes stacked cards: date and tier on the first line, customers out and gust on the second, actions on the third.
- Showing misses openly is a feature: it is the honest answer to "how accurate is it?"

## Components, states and microcopy

A small kit of 14 components covers all three views; nothing is styled one-off.

| Component | Spec |
| --- | --- |
| Button | Primary: `--brand` fill, `--on-brand` text. Secondary: 1 px `--border`, `--text`. Ghost: text only. 40 px tall (44 px on phones), 12 px radius, 16 px side padding, 600 weight. Press scales to 0.98 |
| Tier badge | Glyph + word, tier color text on tier background; sizes 12, 14, 40 px |
| Chip | 32 px, pill, `aria-pressed`; on: accent border 1.5 px and 12% accent fill |
| Source chip | 12 px caption: "detroitmi.gov · 2 h ago", `--text-2`, opens in a new tab with `rel="noopener"` |
| Card | `--surface`, 1 px `--border`, 16 px radius, title row with optional action on the right |
| Segmented control | Pill track `--surface-2`, selected segment `--surface` with `--shadow-1` |
| Strip block | Button, 44 px tall, tier fill, selected 2 px `--focus` outline |
| Popover | `--surface`, 12 px radius, 12 px padding, arrow, closes on Escape and outside click |
| Bottom sheet | Three snap points, 24 px top radius, drag handle 36 × 4 px |
| Glass panel | `--surface-glass`, 16 px blur, 1 px `--border`, 16 px radius |
| Table | 14 px, sticky header, 44 px rows, hover `--surface-2`, sortable headers with `aria-sort` |
| Toast | Bottom center, 4 s, one line, optional action |
| Skeleton | `--surface-2` shapes in the final layout; shimmer 1.2 s, off for reduced motion |
| Banner and ribbon | Full width, 12 px text; ribbon uses accent tint with an Exit button |

### States

| State | What people see |
| --- | --- |
| Loading | Skeletons in the final shape; never a lone spinner |
| Empty | One sentence and the next action ("Enter an address to see your next 3 days") |
| Error | What failed, in plain words, and a Retry button ("Couldn't reach the Weather Service. Retry") |
| Offline | Banner "You're offline — showing your last saved plan" |
| Stale | "Updated 3 h ago" in the Elevated color |
| Budget paused | "Live updates paused — showing saved places" |
| Replay | Ribbon visible on every view |

### Microcopy

- Tier lines: Low "No storm threat to the grid in the next 3 days." Elevated "Some outages possible. Charge devices tonight." High "Outages likely in parts of the city. Get ready now." Severe "Widespread, long outages possible. Act today."
- Never "you will lose power." Always "outages likely" or "possible."
- Buttons are verbs: "Make my plan," "Replay this storm," "Call before you go."
- Numbers: whole mph, one decimal for rain, two for ice, 12-hour clock, "Thu 6 PM."

## Accessibility, language and performance

The target is WCAG 2.1 AA, a phone on a slow connection, and a reader in English or Spanish.

- **Contrast:** every text pair in the colorway passes 4.5:1 (see the contrast results).
- **Not color alone:** tiers carry glyph and word; flags carry icon and word; map layers have a list view.
- **Keyboard:** every control reachable in a logical order; 2 px focus ring in `--focus` with 2 px offset; skip link to main content; strip blocks and scrubber use arrow keys; Escape closes popovers and sheets.
- **Screen readers:** landmarks (`header`, `nav`, `main`, `footer`); live region announces tier changes and plan completion; tables use real `<table>` markup; the map canvas is `aria-hidden` with the list view as the alternative.
- **Touch:** 44 px minimum targets; no hover-only information.
- **Motion:** honors `prefers-reduced-motion`.
- **Text:** 16 px body minimum on phones; zoom to 200% without horizontal scroll; line length under 70 characters.
- **Language:** the `lang` attribute switches to `es` on Spanish content; Spanish is written naturally, not translated word for word; dates and times follow the reader's language.
- **Performance budget:** first meaningful paint under 1.5 s on a mid-range phone over 4G; app JavaScript under 60 KB (MapLibre loads only on the Map view); no web fonts block rendering (`font-display: swap`); the forecast fetch starts as soon as the address resolves.

## Build notes and sources

The build file for Claude Code (CLAUDE.md, section 11) carries these tokens as CSS variables; this doc is the reasoning behind them.

- No framework and no build step: vanilla ES modules, one `tokens.css`, one `app.css`.
- Free libraries from a CDN only: MapLibre GL JS, Lucide icons, Inter from Google Fonts.
- Map tiles from [OpenFreeMap](https://www.github.com/hyperknot/openfreemap), no key; attribution always visible.
- Theme follows the device and can be switched in the top bar; the choice is saved on the device.

### Sources

- [Apple Weather redesign hands-on (9to5Mac)](https://9to5mac.com/2021/09/24/ios-15-weather-app-hands-on/)
- [Lessons Apple Weather should have learned from Dark Sky (Fast Company)](https://fastcompany.com/90830240/the-lessons-apple-weather-should-have-learned-from-dark-sky)
- [Los Angeles residents turn to Watch Duty (Yahoo)](https://www.yahoo.com/news/los-angeles-residents-turn-watch-001109159.html)
- [How Watch Duty became essential during the L.A. wildfires (Yahoo / CBS News)](https://www.yahoo.com/news/watch-duty-became-essential-app-010945504.html)
- [Linear: a calmer interface for a product in motion](https://linear.app/now/behind-the-latest-design-refresh)
- [OpenFreeMap](https://www.github.com/hyperknot/openfreemap)
