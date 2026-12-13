# Meridian: final design system and screen spec

Status: **final for build**. This replaces the "Design directions" section (§4) of `synthesis.md`. Where they disagree, this file wins.
Build target: Svelte 5, plain scoped CSS and SVG (and `<canvas>` for the Year Ribbon only), inside `src/features/labs/`.

Files kept with this spec:

| File | What it is |
|---|---|
| `docs/labs/prototype.html` | The winning "Survey" prototype. One self-contained file, no network. Open with `?screen=day`, `line`, `year`, `phone-day` or `phone-line`; add `&palette=1` for Ctrl K. |
| `docs/labs/shots/01-day-sheet-desktop.png` | Survey Day Sheet, 1440×900 at 2x |
| `docs/labs/shots/02-line-week-desktop.png` | Survey Line, 7-day zoom, Shelf docked, card mid-drag |
| `docs/labs/shots/03-line-year-ribbon.png` | Survey Year Ribbon |
| `docs/labs/shots/04-day-sheet-phone.png` | Survey phone Day Sheet, 390×844 |
| `docs/labs/shots/05-line-day-phone.png` | Survey phone Line (day) with the Shelf sheet peeking |
| `docs/labs/shots/06-command-bar.png` | Survey Ctrl K with the parse row |
| `docs/labs/shots/07-ref-departures-timetable.png` | **Reference only**: the Timetable departures table that the Day Sheet borrows (re-set in Survey type and colour) |
| `docs/labs/shots/08-ref-day-dial-instrument.png` | **Reference only**: the Instrument Day Dial that Meridian borrows (redrawn in ink on paper, no dark chassis, no dot-matrix) |

The prototype is a **picture of the direction**, not a pixel source. Section 12 lists every place where this spec deliberately differs from it. When the prototype and this file differ, build this file.

---

## 1. Direction: "Survey"

**Time drawn as a survey map sheet.** An Ordnance Survey-style sheet shows ground already measured next to ground still projected. Meridian's whole idea is the plan (the projected course) against what was lived (the surveyed ground), so the metaphor *is* the product. Nothing on screen is decoration; every mark is a map mark with a legend.

The core visual grammar, which must hold on every screen:

1. **Lived time is printed.** Solid fill in the life area's layer colour.
2. **Time still ahead is drawn.** An outline on the sheet: solid if fixed, dashed if flexible.
3. **The plan is a course.** One magenta line, `--lb-course`, with waypoint ticks. It is shown only where the lived day departed from it (§5.9).
4. **Magenta means one thing: attention.** Plan line, "now", over capacity, at risk. Nothing else is magenta, and nothing else is a signal colour.
5. **Energy is relief.** Stepped warm bands, like contour shading. Never a line chart.
6. **Every sheet has a collar.** A neatline frame and a bottom title strip holding the sheet number, legend and survey status.

### 1.1 What was merged in from the other two prototypes

| From | Element | How it appears in Meridian |
|---|---|---|
| Timetable | Departures table | Day Sheet's main list (§5.6), set in mixed case, Survey colours |
| Timetable | SBB stepping needle | The "now" needle holds, then jumps one minute (§8.3) |
| Timetable | Split-flap digits | **Only** on the Fit number (§8.4) |
| Timetable | Capacity consequence line | Ctrl K shows "Thu after: 7h 25m / 6h 30m, over 55m" (§5.22) |
| Timetable | Condensed caps column heads | Table heads and the collar only (§3.2) |
| Timetable | Live header while dragging | Target day header updates as the card moves (§8.6) |
| Instrument | Day Dial | Redrawn in ink on paper (§5.25): Close screen, phone week row, widget face |
| Instrument | Year loupe | Selecting a month opens a magnified month strip under the ribbon (§5.24) |
| Instrument | Pins | Anything too short for a box becomes a labelled line (§5.12) |
| Instrument | Detented scale | The zoom control is a map scale bar with stops (§5.17) |

### 1.2 What was dropped

- Instrument's dark chassis as the main look, dot-matrix numerals, the Night/Day switch, amber.
- Timetable's signal red, its all-caps week grid, 9px labels.
- Any second accent colour. Green is never used to mean "good"; it is only the Body area.
- The prototype's per-block plan ticks on every block, the energy relief turned sideways on phone, 10px text.

### 1.3 How it differs from the app's seven looks

Meridian is never added to `theme.ts` and never reads the user's theme.

| Existing look | Why Meridian can't be mistaken for it |
|---|---|
| Light / Soft / Dark | Those are rounded cards on a dot grid with Inter. Meridian has zero radius, no cards, ruled columns, a condensed DIN-style face and a neatline frame. |
| Paper almanac | Paper is Fraunces on warm cream with grain. Meridian is cool grey-green chart paper (`#EFF0EA`), no grain, a sans UI. Serif appears in exactly two places (headline sentence, Echoes) and it's Source Serif, not Fraunces. |
| Night Ink | Night Ink is dark ink with an almanac serif. Meridian's night sheet is green-graphite chart with the same survey grammar and magenta course. |
| Nebula | No gradients, stars, glow or geometric display face. |
| Glass | No blur, translucency, rounded panels or tight-tracked Inter display. |

---

## 2. Hard rules (check every PR against these)

1. **No radius.** `border-radius: 0` everywhere. The only round things are the position-fix mark, the Day Dial and the timer glyph.
2. **No blur, no glow, no gradients** used as decoration. Allowed: the hatch, sleep and dot patterns in §3.6, the energy relief bands, and the two offset print shadows in §3.8.
3. **One signal colour**, `--lb-course`, used only for: the plan line, now (needle, fix mark, timer glyph), over capacity, at risk, drift figures (`+20`). Never for buttons, links, selection, tabs or decoration.
4. **No text under 11px** on desktop or under 12px on phone. Key caps are 11px.
5. **Every time, duration and amount uses tabular figures.**
6. **No icons as decoration.** The allowed glyphs are: the Meridian mark, the position-fix circle, money triangles ▲▼, key caps, the `//` scale break, life-status squares (§5.27), the chevrons `‹ ›` in pagers and `▾` in menus. Nothing from Lucide inside Meridian.
7. **No cards.** Content sits in ruled columns on the sheet. A box with a border is only allowed for: blocks, the command bar, popovers, the Inspector panel, the Shelf panel and key caps.
8. **State is shown by line style, not by extra colour** (§5.9).
9. **Mixed case** everywhere except column heads and the collar, which use condensed caps.
10. **Every interactive thing is reachable by keyboard** and has a visible focus ring (§3.9).
11. **Contrast:** body text ≥ 4.5:1, large numerals ≥ 3:1. The token values below are already checked; don't adjust a colour without re-checking.

---

## 3. Tokens

All tokens are custom properties on `.lb-root`, never on `:root`. All names start `--lb-`.

### 3.1 Colour: day sheet (default)

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `--lb-page` | `#EFF0EA` | Page outside the sheet, app bar, Shelf panel | |
| `--lb-page-2` | `#E6E8E0` | Hover on page | |
| `--lb-page-3` | `#D9DCD2` | Alternating scale segments, held placeholder hatch | |
| `--lb-sheet` | `#F6F6F1` | The sheet, today's column, ahead blocks, inputs | |
| `--lb-ink` | `#141D18` | Text, strong rules, frame, active tab, primary button fill | 15.9 on sheet |
| `--lb-ink-2` | `#46514B` | Secondary text, labels that matter | 7.6 on sheet, 7.2 on page |
| `--lb-ink-3` | `#5E6862` | Tertiary text: gutter hours, meta, source labels | 5.3 on sheet, 5.0 on page |
| `--lb-ink-4` | `#8C948E` | **Not for text.** Ticks, dot grids, skipped outlines, placeholder strokes | |
| `--lb-rule` | `#BCC2B7` | 1px rules between columns and sections | |
| `--lb-rule-2` | `#D3D7CD` | 1px soft rules between rows, empty bar tracks | |
| `--lb-on-ink` | `#FBFBF7` | Text on ink fills and on lived (today) blocks | 16.6 on ink |
| `--lb-course` | `#C3145F` | The one signal colour | 5.4 on sheet, 5.1 on page |
| `--lb-course-t` | `#F4D9E3` | Over-capacity bar track, landing-shadow hatch | |
| `--lb-sleep` | `#D2D6CB` | Sleep pattern stroke | |
| `--lb-relief-1` … `--lb-relief-5` | `#EFE9DC` `#E6DCC6` `#DCCCAE` `#CFB993` `#C1A578` | Energy levels 1–5 | |
| `--lb-relief-edge` | `#A9845A` | 1px top edge of the relief shape | |
| `--lb-relief-ink` | `#7A5A33` | Relief labels ("peak", "dip"), always on a knocked-out sheet chip | 4.6 on relief-2 |

**Life areas are map layers.** Each area has a full colour (`--lb-a-*`), a tint for small swatches (`--lb-a-*-t`), and a pressed colour for closed days (`--lb-a-*-p` = 32% area mixed into sheet; precomputed, so no `color-mix` at runtime).

| Area | Letter | Full | Tint | Pressed (closed days) | `--lb-on-ink` on full | Ink on pressed |
|---|---|---|---|---|---|---|
| Work | W | `#286892` | `#D6E3EC` | `#B4C9D3` | 5.8 | 10.0 |
| Body | B | `#3A7640` | `#D8E6D2` | `#BACDB8` | 5.3 | 10.3 |
| Money | $ | `#8F5A14` | `#EFE0C6` | `#D5C4AA` | 5.6 | 10.1 |
| Home | H | `#A2433A` | `#EEDAD5` | `#DBBDB6` | 6.0 | 9.8 |
| Mind | M | `#566B74` | `#DEE3E5` | `#C3CAC9` | 5.4 | 10.4 |
| Buffer / travel | · | `#77817B` | `#E3E5DE` | `#CDD1CB` | hatch only | 11.1 |

Money is `#8F5A14`, darker than the prototype's `#9E6418`, because the prototype value fails 4.5:1 on the page colour.

### 3.2 Colour: night sheet

There is **no theme picker**. Meridian follows the operating system: `@media (prefers-color-scheme: dark)` swaps the tokens on `.lb-root`. It doesn't follow the Life OS theme, and the Settings card says "Meridian follows your system's light or dark setting."

The night sheet is a chart printed for night use: green-graphite, same grammar, same magenta course (lifted).

| Token | Night hex | Notes |
|---|---|---|
| `--lb-page` | `#121513` | |
| `--lb-page-2` | `#181B19` | |
| `--lb-page-3` | `#2A2F2C` | |
| `--lb-sheet` | `#1B1E1C` | |
| `--lb-ink` | `#E4E7E0` | 13.5 on sheet |
| `--lb-ink-2` | `#A9B1AA` | 7.7 |
| `--lb-ink-3` | `#8D968F` | 5.5 |
| `--lb-ink-4` | `#5A625D` | not for text |
| `--lb-rule` | `#3A403C` | |
| `--lb-rule-2` | `#2A2F2C` | |
| `--lb-on-ink` | `#111412` | text on ink fills and on lived blocks |
| `--lb-course` | `#EA5A8E` | 5.1 on sheet |
| `--lb-course-t` | `#3A1F2A` | |
| `--lb-sleep` | `#2E332F` | |
| Relief 1–5 | `#23251F` `#2B2B22` `#353126` `#40392A` `#4C422F` | edge `#8A7350`, ink `#C9AE84` |
| Areas full | Work `#5B95C2`, Body `#6FA872`, Money `#D19A4E`, Home `#D27A6F`, Mind `#8DA3AC`, Buffer `#8E968F` | `--lb-on-ink` on each ≥ 5.7 |
| Areas pressed | Work `#2E424E`, Body `#344736`, Money `#52432B`, Home `#523A35`, Mind `#3D4647`, Buffer `#3D423F` | ink on each ≥ 7.6 |

The two offset print shadows become `rgba(0,0,0,.45)` at night. Everything else is identical.

### 3.3 Type

**Fonts: embedded, offline, about 115 KB added to the single-file build.**

| Role | Family name registered | Package and files | Weights | Raw woff2 (est.) |
|---|---|---|---|---|
| UI, numerals, labels | `Meridian UI` | `@fontsource/barlow-semi-condensed`, `files/barlow-semi-condensed-latin-{300,400,600}-normal.woff2` | 300, 400, 600 | ~13 KB each, ~39 KB |
| Voice (headline sentence, Echoes, Close note) | `Meridian Serif` | `@fontsource/source-serif-4`, `files/source-serif-4-latin-{400,600}-normal.woff2` | 400, 600 | ~22 KB each, ~44 KB |
| Key caps only | `Almanac Mono` | **already embedded** by `src/styles/fonts.ts` (JetBrains Mono) | as is | 0 KB |

- Raw total ≈ 83 KB, ≈ 111 KB once base64-inlined. **Hard budget: 140 KB inlined.** Add an assertion to `scripts/check-singlefile.mjs` that fails if the two Meridian packages' inlined bytes exceed it.
- Register them in `src/features/labs/fonts.ts` → `installLabsFonts()`, copying the `?url` import pattern from `src/styles/fonts.ts`. Call it in `LabsApp`'s mount. It is idempotent (checks for `style[data-fonts="labs"]`) and never removes the style. Use `font-display: block` for `Meridian UI` (it's inlined, so no flash) and `swap` for the serif.
- Do **not** add these faces to the global `installFonts()`; the main app must not change.
- Before merging, verify `tnum` survives the subset: render "1111" and "0000" in `Meridian UI` with `font-variant-numeric: tabular-nums` and assert equal widths in a Playwright check. If it fails, switch the UI face to `@fontsource-variable/archivo` (wdth axis) at a 75% width and record the change here.

**Stacks**

```
--lb-f-ui:    "Meridian UI", Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif;
--lb-f-voice: "Meridian Serif", "Source Serif 4", "Sitka Text", Georgia, serif;
--lb-f-key:   "Almanac Mono", Consolas, ui-monospace, monospace;
```

**Global type settings on `.lb-root`:** `font-family: var(--lb-f-ui); font-size: 13px; line-height: 1.35; font-variant-numeric: tabular-nums lining-nums; font-feature-settings: "tnum" 1; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;`

**Scale.** Sizes in px. "Light" means weight 300; numerals at display sizes are always light, with emphasis by weight 600, never by colour.

| Token | Size / line-height | Weight | Tracking | Where |
|---|---|---|---|---|
| `--lb-t-date` | 58 / 0.92 | 300, emphasised word 600 | −0.02em | Day Sheet date ("**Tuesday** 15") |
| `--lb-t-fig-l` | 40 / 1 | 300 | −0.01em | Fit number, "You are here" time |
| `--lb-t-fig-m` | 34 / 1 | 300 | −0.01em | Fact column big numbers |
| `--lb-t-fig-s` | 26 / 1 | 300 (today 600) | 0 | Line day-header numerals |
| `--lb-t-voice` | 25 / 1.22 | serif 400, lead phrase 600 | −0.005em | Headline sentence (desktop) |
| `--lb-t-voice-s` | 18 / 1.28 | serif 400 / 600 | 0 | Headline (phone), Year headline at 23/1.2 |
| `--lb-t-echo` | 14 / 1.35 | serif 400 | 0 | Echoes, Close note |
| `--lb-t-title` | 15 / 1.25 | 600 | 0 | Panel titles, Inspector title, "Deep work" |
| `--lb-t-h` | 13 / 1.3 | 600 | 0 | Column heads in sheet sections ("Time", "Money") |
| `--lb-t-body` | 13 / 1.35 | 400 | 0 | Default |
| `--lb-t-row` | 12.5 / 1.3 | 400 (values 600) | 0 | Ruled rows, Shelf items, block titles (600) |
| `--lb-t-meta` | 11 / 1.25 | 400 | 0.01em | Gutter hours, block meta, source labels, legend |
| `--lb-t-caps` | 11 / 1.2 | 600, `text-transform: uppercase` | 0.08em | Table column heads, collar title. Nowhere else. |
| `--lb-t-key` | 11 / 1 | mono 400 | 0 | Key caps |

Phone overrides: `--lb-t-date` 36, `--lb-t-fig-l` 28, `--lb-t-fig-m` 22, `--lb-t-voice` 18, `--lb-t-meta` 12, `--lb-t-row` 13.5, `--lb-t-body` 14.

### 3.4 Spacing and grid

- Base unit `--lb-u: 4px`. Steps: `--lb-s1` 4, `--lb-s2` 8, `--lb-s3` 12, `--lb-s4` 16, `--lb-s5` 24, `--lb-s6` 32.
- Page margin: desktop 24, tablet 16, phone 16.
- Sheet frame inset from the app bar: 12 top, 24 sides. Content inside the frame: 16 from the frame.
- Ruled row height: 24 desktop, 26 for the departures table, 44 phone (tap target).
- Column inner padding: 16 left and right, 0 left on the first column of a section.
- Time grid: 15-minute snap everywhere. Pixels per hour: Day zoom 96; Days zoom fitted to the waking window, min 36, max 64; phone day 116.

### 3.5 Rules

| Token | Value | Use |
|---|---|---|
| `--lb-rule-strong` | `1px solid var(--lb-ink)` | Closes a section: under the app bar, under the masthead, around the frame, header/grid divide |
| `--lb-rule-mid` | `1px solid var(--lb-rule)` | Between columns, around controls |
| `--lb-rule-soft` | `1px solid var(--lb-rule-2)` | Between rows |
| Neatline | frame `1px ink` + inner `1px rule` inset 3px | Every sheet (Day Sheet, Close, Year) |
| Active tab | `3px ink` under the label, inset 12px each side | App bar, phone nav (top edge) |
| Over capacity | `3px course` along the top of the day header | Line day header |
| Survey crosses | 7px `+` in `--lb-rule`, 1px stroke, at every hour × day intersection | Line Days grid, instead of full horizontal hour rules |
| Quarter ticks | 4px ticks in `--lb-ink-4` every 15 min in the gutter, 8px on the hour | Time gutters, ruler |

### 3.6 Patterns (CSS, no images)

| Name | Definition | Meaning |
|---|---|---|
| Buffer hatch | `repeating-linear-gradient(135deg, var(--lb-a-buf) 0 1px, transparent 1px 5px)` on sheet; lived buffers use `#5F6A64` 1.2px / `#C9CEC4` | Buffer or travel |
| Held hatch | `repeating-linear-gradient(135deg, var(--lb-page-3) 0 1px, transparent 1px 5px)` | Placeholder left in the Shelf while a card is lifted |
| Sleep | `repeating-linear-gradient(90deg, var(--lb-sleep) 0 1px, transparent 1px 3px)` | Asleep |
| Unsurveyed | `radial-gradient(var(--lb-ink-4) .6px, transparent .8px) 0 0 / 6px 6px` | Free time ahead not yet planned (strip only) |
| Landing | `1.5px solid course` + `repeating-linear-gradient(135deg, var(--lb-course-t) 0 3px, transparent 3px 6px)` | Where a dragged item will land |

### 3.7 Radii

`--lb-radius: 0`. Circles (`50%`) only for: position-fix mark, Day Dial, timer glyph.

### 3.8 Shadows

Only two, both hard offset "print" shadows, never blurred:
- `--lb-shadow-lift: 4px 4px 0 rgba(20,29,24,.14)` for a dragged card.
- `--lb-shadow-float: 6px 6px 0 rgba(20,29,24,.12)` for the command bar and popovers.

### 3.9 Focus

`.lb-root.lb-root :is(a[href], button, input, [tabindex], [role]):focus-visible { outline: 2px solid var(--lb-ink); outline-offset: 2px; }`
On ink or lived fills the ring is `--lb-on-ink`. Selected blocks use the same 2px ring plus resize handles (§5.10). Never magenta.

### 3.10 Z order

| Token | Value | Layer |
|---|---|---|
| `--lb-z-grid` | 1 | crosses, free-gap boxes |
| `--lb-z-block` | 2 | blocks |
| `--lb-z-rail` | 3 | plan brackets, pins |
| `--lb-z-now` | 6 | now needle; fix mark 7 |
| `--lb-z-select` | 8 | selection ring and handles |
| `--lb-z-sticky` | 10 | sticky day headers, gutter |
| `--lb-z-panel` | 12 | Shelf, Inspector |
| `--lb-z-drag` | 20 | lifted card, cursor label |
| `--lb-z-pop` | 30 | popovers, phone bottom sheets, menus |
| `--lb-z-scrim` | 50 | scrim |
| `--lb-z-cmd` | 51 | command bar |
| `--lb-z-toast` | 60 | toasts |

All Meridian layers stay **below 100**. The app's global overlays (reminder alert, toasts, focus overlay, routine runner, Weekly Reset) must render above Meridian; verify in e2e.

### 3.11 Motion

| Token | Value | Use |
|---|---|---|
| `--lb-ease` | `cubic-bezier(.2,0,0,1)` (ease-out) | everything by default |
| `--lb-ease-detent` | `cubic-bezier(.34,1.4,.64,1)` | needle jump, scale-bar stop (1–2px overshoot) |
| `--lb-d-snap` | 90ms | landing shadow snapping to the next 15 min |
| `--lb-d-step` | 120ms | state changes, hover, tab switch underline, toast in |
| `--lb-d-needle` | 180ms | the once-a-minute needle jump |
| `--lb-d-panel` | 160ms | Shelf/Inspector swap, phone sheet, zoom step |
| `--lb-d-flap` | 45ms per flap, max 6 flaps | Fit number only |
| `--lb-d-print` | 600ms, `steps(12)` | Close: the day's stripe prints into the ribbon |

Nothing fades in on page load. Nothing loops. No parallax.

**Reduced motion** (both `prefers-reduced-motion: reduce` and the app's `[data-reduce-motion='true']`): every duration becomes 0; the needle moves without overshoot; the Fit number swaps without flaps; the stripe appears printed; the lifted card is not rotated; the caret in Ctrl K doesn't blink.

### 3.12 Breakpoints

| Name | Width | Layout |
|---|---|---|
| Desktop | ≥ 1200 | Designed at 1440×900; must work from 1200×760 |
| Tablet | 768–1199 | §6.2 |
| Phone | < 768 | Designed at 390×844; must work from 360×640 |

### 3.13 Token block to paste

```css
.lb-root {
  --lb-page:#EFF0EA; --lb-page-2:#E6E8E0; --lb-page-3:#D9DCD2; --lb-sheet:#F6F6F1;
  --lb-ink:#141D18; --lb-ink-2:#46514B; --lb-ink-3:#5E6862; --lb-ink-4:#8C948E;
  --lb-rule:#BCC2B7; --lb-rule-2:#D3D7CD; --lb-on-ink:#FBFBF7;
  --lb-course:#C3145F; --lb-course-t:#F4D9E3; --lb-sleep:#D2D6CB;
  --lb-relief-1:#EFE9DC; --lb-relief-2:#E6DCC6; --lb-relief-3:#DCCCAE; --lb-relief-4:#CFB993; --lb-relief-5:#C1A578;
  --lb-relief-edge:#A9845A; --lb-relief-ink:#7A5A33;
  --lb-a-work:#286892;  --lb-a-work-t:#D6E3EC;  --lb-a-work-p:#B4C9D3;
  --lb-a-body:#3A7640;  --lb-a-body-t:#D8E6D2;  --lb-a-body-p:#BACDB8;
  --lb-a-money:#8F5A14; --lb-a-money-t:#EFE0C6; --lb-a-money-p:#D5C4AA;
  --lb-a-home:#A2433A;  --lb-a-home-t:#EEDAD5;  --lb-a-home-p:#DBBDB6;
  --lb-a-mind:#566B74;  --lb-a-mind-t:#DEE3E5;  --lb-a-mind-p:#C3CAC9;
  --lb-a-buf:#77817B;   --lb-a-buf-t:#E3E5DE;   --lb-a-buf-p:#CDD1CB;
  --lb-f-ui:"Meridian UI",Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif;
  --lb-f-voice:"Meridian Serif","Source Serif 4","Sitka Text",Georgia,serif;
  --lb-f-key:"Almanac Mono",Consolas,ui-monospace,monospace;
  --lb-u:4px; --lb-s1:4px; --lb-s2:8px; --lb-s3:12px; --lb-s4:16px; --lb-s5:24px; --lb-s6:32px;
  --lb-radius:0;
  --lb-shadow-lift:4px 4px 0 rgba(20,29,24,.14); --lb-shadow-float:6px 6px 0 rgba(20,29,24,.12);
  --lb-ease:cubic-bezier(.2,0,0,1); --lb-ease-detent:cubic-bezier(.34,1.4,.64,1);
  --lb-d-snap:90ms; --lb-d-step:120ms; --lb-d-needle:180ms; --lb-d-panel:160ms; --lb-d-flap:45ms; --lb-d-print:600ms;
}
@media (prefers-color-scheme: dark) { .lb-root { /* night values from §3.2 */ } }
@media (prefers-reduced-motion: reduce) { .lb-root { --lb-d-snap:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-panel:0ms; --lb-d-flap:0ms; --lb-d-print:0ms; } }
:global(:root[data-reduce-motion='true'][data-labs]) .lb-root { /* same zeroes */ }
```

Every block element sets its area with a class: `.lb-a-work { --a: var(--lb-a-work); --at: var(--lb-a-work-t); --ap: var(--lb-a-work-p); }` and so on, so block CSS only ever reads `--a`, `--at`, `--ap`.

---

## 4. Words and numbers

- **Durations:** `7h 10m`, `55m`, `1h`. Never `7:10` for a duration, except in the timer (`0:50:12`).
- **Times:** follow the Life OS 12/24-hour preference; default 24-hour with a leading zero (`09:50`). Ranges with an en dash and no spaces in blocks (`09:50–11:30`), with spaces in sentences.
- **Money:** the user's currency format; outgoing with a real minus `−$1,250`; incoming `+$2,140`.
- **Dates:** `Tue 15 Dec`; full in the masthead `Tuesday 15` + `December 2026 · Week 51 · Sheet 349 of 365`.
- **Voice:** plain, sentence case, no exclamation marks, no emoji, never "AI". The headline sentence is written from templates and says so: "Written from your plan, not by AI".
- **Gentle:** say "Over by 1h 10m", never "You failed". No streak counts, only "17 of 30 days".

---

## 5. Components

Each component is a Svelte file in `src/features/labs/ui/` (names below). Every class is `lb-` prefixed. None of the forbidden global class names (`card`, `glass`, `tile`, `stat`, `num`, `meta`, `muted`, `sheet`, `top`, `bottom`, `sidebar`, `field`, `hero`, `pop`, `lift`, `edge`, `ph`, and the rest in `architecture.md` §2.4) may appear, even with a prefix-less helper.

### 5.1 App bar and navigation (`LbAppBar.svelte`)

Desktop and tablet: height 48, background `--lb-page`, bottom `--lb-rule-strong`, padding 0 24.

Left to right:
1. **Mark**: 22px SVG (a circle with a meridian line and a tick at noon, 1.5px ink stroke), "Meridian" 16/600, a "Preview" tag (11px, 1px `--lb-rule` border, padding 1 4, ink-3). Right border `--lb-rule-mid`, padding-right 22.
2. **Tabs**: Today · Line · Shelf · Review. Each 14px ink-2, padding 0 16, full bar height. Each has a count or time in 11px ink-3: Shelf `11`, Review `22:00` (close time, or "Due" in course after the close time). Active: ink, 600, 3px ink underline sitting on the bar's bottom rule. Keys: the chords `G T`, `G L`, `G S`, `G R` (digits are reserved for zoom levels).
3. Flexible space.
4. **Command field**: 340×30, sheet fill, `--lb-rule-mid` border, placeholder "Search, add or go to a date…" ink-3, then key caps `Ctrl` `K`. Click or Ctrl/⌘ K opens the command bar (§5.22).
5. **Timer pill** (§5.21).
6. **Exit**: 30 high, ink fill, on-ink text 13/600, "← Exit to Life OS". Esc does not exit (Esc closes things); `Ctrl Shift L` or clicking does.

Phone: top bar 44 (§6.3) and a bottom nav of 4 equal items, height 62 + `env(safe-area-inset-bottom)`, top `--lb-rule-strong`. Each item: label 13px, sublabel 11→12px ink-3 ("Sheet", "Day", "11", "Close at 22:00"). Active: ink 600, 3px ink bar at the top edge across the middle 56%. Tap target: the whole cell.

### 5.2 Sheet frame and collar (`LbSheet.svelte`)

- Frame: `--lb-rule-strong` on top, left and right (bottom open when the sheet scrolls past the viewport), sheet fill, neatline inset 3px.
- **Collar** (bottom strip, 30 high, top `--lb-rule-strong`, inside the 16px content margin):
  - Left: caps "MERIDIAN" + `Sheet 349 · Tue 15 Dec 2026` meta.
  - Centre: the legend (§5.29), only on the Day Sheet.
  - Right: `Surveyed to 10:40 · Close at 22:00` + key cap `C`.
- On Sample data, the collar title reads `MERIDIAN · SAMPLE SHEET` (§5.30).

### 5.3 Masthead (`LbMasthead.svelte`)

Desktop grid: `372px 1fr 330px`, padding 16 0 14, bottom `--lb-rule-strong`.

- **Date block (col 1):** `--lb-t-date` "**Tuesday** 15"; below (15px, 8 gap) "December 2026 · Week 51 · Sheet 349 of 365" with the last part ink-3. Then a row of chips, 6 gap:
  - **Day type chip**: 24 high, 1px ink-2 border, 12px, "Office day ▾". Opens a menu of day types with each type's capacity ("Office day · 8h 05m").
  - **Life status chip** (§5.27).
  - **Plan chip**: 1px rule border, ink-3: "Plan set 07:58" or, before it's set, "Plan not set · P".
- **Headline (col 2)** (§5.4), with 1px rules left and right, padding 0 28.
- **Position (col 3)** "You are here": label 11 ink-3 with the fix mark; time `--lb-t-fig-l`; qualifier 13 ink-2 "on course, 20 min late"; what's running 15/600 + context 13 ink-2; progress row: "50 min left", a 5px bar (track `--at`, fill `--a`), "till 11:30"; "Next **Standup + design review** at 11:30". When nothing runs: "Free until 11:30 · 50 min" and the progress row is replaced by a `Start something · Space` text button.

### 5.4 Headline and Fit (`LbHeadline.svelte`, `LbFit.svelte`)

- Label row: "Today in one line" left, "Written from your plan, not by AI" right, 11 ink-3.
- Sentence: `--lb-t-voice`, max 3 lines, `text-wrap: balance`. Lead phrase in 600 ("**A full Tuesday:**"). Amounts and durations inside it are tabular.
- **Templates** (pick the first that matches; all values come from the capacity model):
  1. Over: "**Over by {over}:** {planned} planned in {open} of open time. Reflow moves {n} flexible items to {day}."
  2. Sick/Low status: "**A gentle {weekday}:** capacity is {cap} while you're {status}. {k} things are fixed; the rest can wait."
  3. Bill before payday: "...{bill} leaves {when}, and after it you're {clear} clear until payday."
  4. Full (fit ≥ 80%): "**A full {weekday}:** {planned} planned in {open} of open time."
  5. Light (< 50%): "**A light {weekday}:** {free} free. {n} Shelf items fit today."
  6. Rest day: "**{Weekday}, rest day.** Nothing fixed until {first}."
  Money clause is appended when a bill or payday is within 2 days.
- **Fit row**, grid `auto 1fr auto`, gap 16, margin-top 14:
  - Number `--lb-t-fig-l` "89" + "% fit" 14 ink-2. Split-flap on change (§8.4).
  - Fit bar: track 12 high, 1px ink border. Lived = solid ink from 0. Still planned = 135° ink hatch (1px / 4px). Free = empty. Over = the bar extends past its right edge by the over amount in solid course with a course "Over 40m" label; the track's right border becomes course. Labels below in 11 ink-2: "Lived 2h 40m" at left, "Still planned 4h 30m" at the hatch start, "55m free" right-aligned.
  - Actions: `P Plan`, `R Reflow` quiet buttons (§5.31). Reflow is disabled (ink-4 text, no hover) when nothing flexible lies after now.

### 5.5 Day Strip (`LbDayStrip.svelte`, SVG)

Full width inside the sheet, bottom `--lb-rule-strong`. Left label column 72px (11px ink-3 labels, ink-2 for the row name). Rows, top to bottom:

| Row | Height | Content |
|---|---|---|
| Ruler | 24 | Hour labels 11 ink-3 every hour; 8px hour ticks, 4px quarter ticks in ink-4; baseline 1px ink. **Night compression:** from 00:00 to the wake window start minus 30m, time is drawn at ¼ scale with a `//` break mark (two 6px slashes, ink-3) on the baseline and through the block row. |
| Energy relief | 56 | Stepped filled shape: each step's height = level × 10px, filled with that level's relief colour, 1px `--lb-relief-edge` along the top. Labels "peak" and "dip · keep it light" in `--lb-relief-ink` on a knocked-out sheet chip, placed at the max and min, never overlapping the needle. Row label: "Energy" + "learned" (or "default" until 14 taps exist). |
| Course | 20 | Plan line (§5.9 rules for the strip). Row label "Plan" + "set 07:58" in course. |
| Lived & ahead | 64 | Blocks in their state styles (§5.9), 1px gaps. Sleep pattern from bedtime to wake. Free time ahead drawn with the unsurveyed dot pattern and "55m free" when ≥ 30m wide enough for the label. |
| Labels | 20 | Block titles 12.5 ink, left-aligned to their block with a 1px ink-4 leader. Collision: labels go in up to two tiers; a label that can't fit is dropped (it's in the departures table anyway). Only blocks ≥ 24px wide get a label. |

The **now needle** spans ruler to labels: 1.5px course; the fix mark (11px circle, 1.5px course ring, course centre dot, sheet fill) sits on the ruler baseline; time "10:40" 11/600 course above the ruler. Past the needle, the lived block row is solid; ahead it is outlines.

Hover on a block shows a popover (§5.32) with title, planned vs lived, drift. Click opens it in the Line at Day zoom with the Inspector open.

### 5.6 Departures table (`LbDepartures.svelte`)

The Day Sheet's main list. Borrowed from Timetable, re-set in Survey type.

Columns at desktop width 560: `Time 52 | Actual 52 | Line 22 | Destination 1fr | Dur 48 | Status 140`. Header row: `--lb-t-caps` ink-3, height 28, bottom `--lb-rule-strong`. Rows: 26 high, `--lb-rule-soft` between.

- **Time**: scheduled start, 12.5/600 tabular.
- **Actual**: shown only if lived start differs by ≥ 5m, 12.5 ink-2.
- **Line**: a 16px square in the area's full colour with its letter (11/600, `--lb-on-ink`). Buffers show a hatched square, no letter.
- **Destination**: title 12.5 ink + context 11 ink-3 inline after a ` · ` ("Q1 pricing deck"). Truncate with an ellipsis.
- **Dur**: planned duration, ink-2.
- **Status** (12.5, the only coloured column):

| State | Text | Style |
|---|---|---|
| Departed on time | Arrived | ink-2 |
| Departed late/early | Arrived +20 / Arrived −10 | ink-2, the figure in course 600 |
| Overran | Ran +45 | figure in course |
| Skipped | Skipped | whole row ink-3, title struck |
| Moved | Moved to Fri | ink-2 |
| In service | In service · 50 min left | 600 ink; row has a 3px course left rule and a 2px progress underline in `--a` under the status |
| Next | Boards in 20 min | inverse chip: ink fill, on-ink text, padding 1 6. Only one row ever has it. |
| Future fixed | On time | ink-2 |
| Future flexible | Flex · movable | ink-3 |
| At risk | At risk · over capacity | course, 600 |

**Window:** the table shows the last 2 departed rows, the in-service row, and as many upcoming rows as fit (min 6). Above the table header a line reads "16 today · 5 lived · 1 skipped" (meta) and on the right "All on the Line ›". Keyboard: ↑/↓ moves through rows, Enter opens in the Line, Space starts the timer on that row.

### 5.7 Fact columns (`LbFact.svelte`)

Three ruled columns: **Time**, **Money**, **Body**. Each:
- Head: `--lb-t-h` title + right source label 11 ink-3 ("waking day 06:40–23:15", "from Finance", "Rhythm"). Padding-bottom 8.
- Big figure `--lb-t-fig-m` + qualifier 13 ink-2 ("55m free, 17:00–17:45"; "$38 safe to spend today"; "6h 50m slept, 23:40–06:30").
- Ruled rows (top `--lb-rule-mid`, then `--lb-rule-soft` between): label ink-2 left, value 600 right.
  - Time: Open time, Planned, Lived so far, Drift from plan (course if non-zero).
  - Money: next bill ("Rent · leaves Wed 16  −$1,250"), Clear after rent, budget left this week ("$71 of $120"), Payday.
  - Body: Energy (1–5 tap row: five 16px squares, 1px rule border; the logged value is ink-filled with on-ink digit; clicking logs), Workout ("Push day · 07:05–07:50  Logged"), Water ("2 of 8"), Bedtime target.
- No green for "good". Values are ink.
- A missing source shows a one-line empty state in ink-3 ("No Finance data yet · Open Finance ›") instead of the figure.

### 5.8 Carried, Proof habits, Goal, Echoes (`LbCarried`, `LbProof`, `LbGoal`, `LbEchoes`)

- **Carried from {day}**: head + "3 items · 1h 25m". Rows: 9px area square (1px `--a` border, `--at` fill), title 12.5 + sub 11 ink-3 ("Skipped Mon 16:00"), duration right. Actions: `Move all to today` (outline button), `Shelve` (quiet), and a meta note at right when they don't fit ("only 55m free", course if they'd push the day over).
- **Proof habits**: rows of label (118px) | 30 cells (flex, 1px gap, 11 high; done = ink-2, not done = rule-2, today = course outline if not yet done, course fill if done) | "17 / 30" right 600. Head note: "last 30 days · ticked from your data". Never a streak number.
- **Goal**: title 14/600, meta 12 ink-2 ("41 of 120 lessons · 34% · on pace"), progress bar 8 high with 1px `--a` border, fill `--a`, 30 tick divisions in rule-2; "Next step: **Chapter 9 reading**" + "on the Line 20:30" right.
- **Echoes**: up to 2. Date and source 11 ink-3 ("15 Dec 2025 · Fitness"), text in `--lb-t-echo`. Quotes from journal entries keep the user's own text in straight quotes. Second echo separated by `--lb-rule-soft`.

### 5.9 Blocks: states (`LbBlock.svelte`)

A block is a rectangle on the time grid. **Anatomy:** padding `3px 6px 3px 8px`; title 12.5/600 (one line, ellipsis); meta line 11 (time range and context, ellipsis); optional drift chip top-right. The left 3px is the "edge". Minimum height for a box: 22px; anything shorter becomes a pin (§5.12).

| State | Fill | Border | Edge | Text | Notes |
|---|---|---|---|---|---|
| **Lived, today** | `--a` | 1px `--a` | (fill) | `--lb-on-ink` title and meta | "Printed". The strongest mark on screen. |
| **Lived, closed day** ("pressed") | `--ap` | 1px `--a` mixed 60% into sheet (Work `#7AA1B8`, Body `#85A987`, Money `#B8986C`, Home `#C48B83`, Mind `#96A3A6`, Buffer `#AAB0AA`) | 3px `--a` | ink title, ink-2 meta | Stops past days reading as a solid slab. |
| **Ahead, fixed** | `--lb-sheet` | 1px solid `--a` | 3px `--a` inset | ink, meta ink-2 | |
| **Ahead, flexible** | `--lb-sheet` | 1px dashed `--a` | none | ink, meta ink-2 | Only flexible blocks move in Reflow. |
| **Buffer / travel** | buffer hatch | 1px `--a` | none | title on a knocked-out sheet chip (`padding 0 3px`) | Lived buffers use the darker hatch. |
| **Skipped** | `--lb-sheet` | 1px dotted `--lb-ink-4` | none | ink-3 400, title struck | Placement rule below. |
| **Running (in service)** | lived part `--a` from start to now; ahead part as fixed/flexible below | whole block outlined `1.5px course` (outline-offset −1) | | "50 min left · on course" in `--a` 11/600 in the ahead part | |
| **Overran** | lived continues past planned end | | | | drift chip `+45` |
| **Selected** | as state | + 2px ink focus ring, offset 1 | | | Resize handles: 16×3 ink bars centred on the top and bottom edges, 8px hit zone |
| **Preview (from Ctrl K / Reflow)** | `--lb-sheet` | 1px dashed `--lb-ink` | | ink-2 | Shown with the landing pattern while unconfirmed |

**Drift chip:** top-right, knocked-out sheet background, 11/600 course, "+20", "20m late", "−10". Shown when lived start or end differs from the plan snapshot by ≥ 5m.

**Ghost plan, "course bracket" (`LbPlanRail.svelte`).** The plan snapshot is drawn **once, and only where it matters**:
- A 2px course vertical line placed 4px left of the block lane, spanning the planned interval, with 6px horizontal ticks (1.5px) at the planned start and end.
- Drawn when: (a) a lived block's start or end differs from plan by ≥ 5m; (b) a planned item was skipped; (c) a future block was moved or resized after the plan was set; (d) an item was added after the plan was set (bracket is absent and the block gets a 6px course "new" tick at its top-left instead).
- Not drawn when a block was kept as planned. The day header shows "Plan set 07:58" once.
- Filter "Show: Plan / Lived / Both" (default Both): **Plan** draws every snapshot item as dotted course outlines and hides lived fills; **Lived** hides future outlines and brackets; **Both** is the rule above.
- In the Day Strip: past time draws the full course line (2px, waypoint ticks at each planned block boundary, dotted 1px course across planned gaps); future time draws it only where (c) or (d) applies.

**Skipped placement.** Skipped items never overlap a block.
- Day zoom: a slip in a right "margin lane" (the column's right 32%, which other blocks don't use for one-column days).
- Days zoom: a 2px dotted ink-4 bracket in the left margin at the planned interval, and "1 skipped" in the day header's third row. The Inspector and Close list them.

**Low energy.** Shown only while dragging and in the Inspector: when a block marked heavy (≥ 60m, Work or Mind) sits where the learned energy is level 1–2, a note "Low energy slot" (11 ink-2 with a 10×3 `--lb-relief-5` swatch) under the landing shadow.

### 5.10 Day column, gutter, crosses, free gaps (`LbDayColumn`, `LbGutter`)

- **Gutter**: 58 wide, right `--lb-rule-mid`. Hour labels 11 ink-3, vertically centred on the hour. Quarter ticks (§3.5). A 12px **energy relief strip** runs down the gutter's right side (vertical steps, level → width 2–12px, relief colours). In Days zoom one strip describes the learned curve (it's the same for every day).
- **Columns**: left `--lb-rule-mid`. Today's column has sheet fill; other days are page. Survey crosses at every hour × column boundary; no full hour lines (the 15-min snap guide appears only while dragging, §8.6).
- **Free gap**: for gaps ≥ 30m inside the waking window, today and later: an inset 4px box, 1px dashed ink-4, centred "45 min free" 11 ink-2. Click or Enter opens a popover listing Shelf items that fit, sorted by energy match; choosing one places it at the gap start.
- **Sleep**: sleep pattern from bedtime to wake in each column.

### 5.11 Now needle (`LbNow.svelte`)

- Today's column: 1.5px course line across the column. Other visible day columns: 1px dotted course at the same height. Spans only the grid, not the Shelf.
- Fix mark (11px, §5.5) on the gutter's right edge; gutter label replaced by "10:40" 11/600 course on a page-coloured knock-out.
- Steps once a minute (§8.3). Lived blocks "ink in" by the same step.

### 5.12 Pins (`LbPin.svelte`)

Rule: if a block's rendered height < 22px, render a pin instead of a box.
- A 1.5px horizontal line in `--a` across the column width at the start time; a 6px square in `--a` at the left; label "11:30 Stretch · 10m" 11px ink on a knocked-out sheet chip right of the square.
- Lived pins: solid square. Ahead pins: hollow square (1px). Skipped pins: struck label, ink-4 line.
- Collisions: pins closer than 16px stack their labels downward with 1px ink-4 leaders. More than 3 in 48px collapse to one pin "11:30 +3 short items" which opens a popover.
- Text never goes below 11px; if even a pin label can't fit (column < 90px), show only the square and line; the label lives in the hover popover and Inspector.

### 5.13 Day header and capacity (`LbDayHeader.svelte`)

Height 88, bottom `--lb-rule-strong`, padding 8 10 0, left `--lb-rule-mid`.

| Row | Content |
|---|---|
| 1 (16) | Weekday 12 ink-2 ("Today" for today, 600 ink) + type if non-default ("Sun · Rest"). Right: money marker: `▼ Rent $1,250` / `▲ Payday +$2,140` in `--lb-a-money` 11/600, or "$41 safe" 11 ink-3 when no bill. Under the Money lens both show. |
| 2 (30) | Date numeral `--lb-t-fig-s`. Right: a 28px mini Day Dial (§5.25). |
| 3 (16) | Capacity "7h 10m / 8h 05m" 12 (planned / capacity), right: drift "+20m" course or "1 skipped" ink-3. Closed days: "Closed · 82% kept". |
| 4 (4) | Capacity bar: track rule-2, fill ink to planned/capacity. Closed days: fill ink-2 to kept %. |

**Over state:** a 3px course rule along the top edge of the header; row 3 reads "Over by 1h 10m" in course 600, then key cap `R` + "Reflow" (course, underlined on hover) which opens Reflow for that day. The bar's track becomes course-t and its fill course, full width. At the foot of that day's column: "Reflow spills 1h 10m to Fri" 11 course on a knocked-out sheet chip.

The plan can never be silently over: any action that pushes a day over shows this state immediately and a toast ("Thu is over by 55m · R Reflow · Z Undo").

### 5.14 Shelf panel and cards (`LbShelf.svelte`, `LbShelfItem.svelte`)

Desktop: docked right, 304 wide, page fill, left `--lb-rule-strong`.
- Head (padding 12 16 10, bottom `--lb-rule-strong`): "Shelf" 15/600 + "11 unplaced · 4h 05m" 12 ink-2. Sort segmented control (24 high): **Fits today** · Area · Oldest · Energy.
- Groups: label row 11 ink-3 with count right ("Fits the 17:00 gap  4", "Carried", "Goal steps", "Unsorted · from brain dump").
- **Item**: grid `10px 1fr auto`, gap 9, padding 6 16, bottom rule-soft. 9px area square; title 12.5; sub 11 ink-3 ("Home · renew by Feb", "Carried 6 days"); duration 12 ink-2 right ("20m", or "—" if none).
- Item states:
  - **Rest.**
  - **Hover**: sheet fill, cursor `grab`.
  - **Focused**: focus ring; Enter starts keyboard placement (§8.7).
  - **Lifted (placeholder)**: held hatch, text ink-3, sub replaced by "Lifted · placing on Tue 17:00", square at 40%.
  - **Fits** (in the Fits today sort): duration in ink 600.
  - **Doesn't fit today**: duration ink-3 plus "no gap" 11 ink-3.
- **Add line** at the bottom: 30 high, 1px dashed ink-4, `N` key cap + placeholder 'Type to add · "call Mum sat 6pm 20m"'. Typing here uses the same parser as Ctrl K, and Enter files the item to the Shelf unless the text has a time.

Phone: a bottom sheet (§6.3) with a 36×3 ink-3 grab handle. Peek height 196 (head + 2 items), half 50%, full 92%.

### 5.15 Shelf page (Shelf tab)

Desktop grid: `1fr 360px` inside a sheet frame.
- Left: the Shelf list at full width, rows 32 high, with columns `square | title + sub | area | added | duration | actions` (actions on hover/focus: `Place`, `Edit`, `Drop`). Multi-select with Shift/Ctrl; `Place` on a selection opens a "Place 3 items" popover listing today's gaps.
- Right: **Triage** for the selected line: the raw text in serif 14; the parse row from Ctrl K (Becomes / Amount / Repeats / Next / Area); then "Today's gaps" as a mini Day Strip (lived/ahead row + gap boxes, 40 high) where clicking a gap places the item.
- Brain dump: a multi-line input at the top of the list ("One thing per line"). Each line becomes an unsorted Shelf row; nothing is filed into Life OS until the user presses `Place` or `Make task`.

### 5.16 Inspector (`LbInspector.svelte`)

Desktop: the 304 right panel; a two-tab switch at its top "Shelf | Inspector" (keys `S` and `I`). Selecting a block switches to Inspector; Esc returns to Shelf. Tablet: overlay drawer from the right, same width. Phone: bottom sheet at half height.

Anatomy, top to bottom:
1. Head: 9px area square, title 15/600 (editable on `E`), sub 11 ink-3 "Work · from Tasks" or "Life OS event".
2. **Planned vs lived** mini-gantt, 2 rows × 14 high on a shared axis spanning both intervals + 15m: row "Plan 07:58" as a dotted course outline; row "Lived" as the block in its state. Below it, 11 ink-2: "Started 20m late · still running".
3. Ruled rows: Planned `09:50–11:30 · 1h 40m`; Lived `09:50–now · 50m`; Drift `+20m` (course); Type: segmented `Fixed | Flexible`; Area: dropdown; Energy: "Peak (4)" with a relief swatch; Linked: task / goal / bill names as links that open in Life OS in the same tab (route out of Meridian).
4. Note: one line, serif 14, underline 1px rule, placeholder "Add a note".
5. Actions (outline buttons, 28 high, each with its key cap): `Space Start timer` (or `Stop`), `M Mark lived`, `Del Back to Shelf`, `E Edit`. For Life OS events (not placements), "Back to Shelf" is replaced by "Open in Life OS".

### 5.17 Line toolbar, zoom scale, lens switcher (`LbLineBar`, `LbScale`, `LbLens`)

Toolbar: height 46, bottom `--lb-rule-mid`, padding 0 24, gap 18.
- Title "Line" 20/600 + range 13 ink-2 ("14 – 20 December 2026 · 7 days").
- Pager: `‹` `Today` `›` (26 high, 1px rule border; Today has an ink border when not on today).
- **Zoom scale bar** (`LbScale`): a map scale bar of 5 segments × 64 wide. Each segment: label above (11 ink-3, "Day 1", "Days 2", "Month 3", "Quarter 4", "Year 5"; the digit is the key in mono ink-3), a 6px bar with 1px ink border, alternating sheet and page-3 fills like a real scale bar, 12px end ticks. Active segment: ink fill, label ink 600. Clicking moves with the detent ease. In Days zoom a small `‹ 7 ›` stepper appears after the bar (3–14 days; `-`/`=` keys).
- Right group: "Lens" label + **lens switcher**: segmented control, 26 high, segments Time · Money · Body · Focus; active = ink fill, on-ink 600. Key cap `L` after it. The Money segment shows a 3px `--lb-a-money` underline when a bill falls in view while another lens is active (a hint, not an alert).
- "Show" label + segmented Plan · Lived · Both.

**Lens effects** (all on the same grid; switching is instant, no animation):
- **Time** (default): as described.
- **Money**: day headers show safe-to-spend in row 1 and bill/payday markers; bills appear as pins at their due time in `--lb-a-money`; non-money blocks recede (lived → pressed colours, ahead → ink-4 outlines, text ink-2). Month zoom adds the runway line (§5.19).
- **Body**: the sleep band is drawn in each column; workouts and Body blocks keep full style; habit windows as a 4px `--lb-a-body-t` band at the column's left edge; others recede.
- **Focus**: deep-work blocks and focus sessions keep full style, sessions inside them as 2px ink ticks per 25m; others recede. Header row 3 shows "Focus 2h 30m" instead of capacity.

### 5.18 Line: Days zoom layout

See §6.1 for pixel layout. Week columns are equal width; with the Shelf docked at 1440, 7 columns are about 154 wide each (§6.1). The grid scrolls vertically if the waking window doesn't fit at 36px/h; the header and gutter are sticky.

### 5.19 Month and Quarter zoom (`LbMonth`, `LbQuarter`)

- **Month**: weeks as rows, Mon–Sun columns, header row with weekday caps. Cell (min 108 high): date numeral 20/300 (today 600, other-month days ink-3) + right money marker; capacity "6h 45m / 7h 30m" 11; a **stacked day bar** 10 high spanning the cell width: one segment per area proportional to hours, lived segments solid `--a` (pressed `--ap` for closed days), planned segments as `--a` outlines; free remainder empty with a 1px rule track. Below, up to 2 lines of fixed items "13:00 Quarterly review" 11 ink-2 and "+4 more". Over days: 3px course top rule. Closed days: "82% kept" 11 ink-3 bottom-right.
  - Money lens adds the **runway line**: a 2px `--lb-a-money` stepped line along the bottom 24px of each week row showing safe-to-spend at day end; bills as ▼ on it; a course dot where it dips below 0.
- **Quarter**: 13 week rows × 7, cells 28 high: date numeral 11 ink-3 + the stacked day bar (6 high). Month names in a 48px left margin at each month's first week; month boundaries as `--lb-rule-strong`.
- Clicking a day in either opens Days zoom centred on it; `Enter` on a focused cell does the same.

### 5.20 Reflow preview (`LbReflow.svelte`)

Triggered by `R`, the Fit row's Reflow button, or a header's Reflow link.
1. The day column (and the next day's column if spill exists) enters preview: original positions of moved blocks become ink-4 dotted outlines at 35% text; proposed positions render as preview blocks (§5.9) with a course "+40m" chip; a 1px course leader joins each original to its new place.
2. A popover anchored to the day header (320 wide, sheet, 1px ink, float shadow):
   - Title "Reflow after 10:40" 15/600.
   - Rows: "Moves later: 6 flexible items", "Fixed stays: 3", "Spills to Fri 18:" followed by each spilled item with duration, "Total spill 1h 10m".
   - If spill would push the target day over, a course line "Fri becomes over by 20m".
   - Buttons: `Enter Accept` (ink fill), `Esc Cancel`.
3. After accepting: toast "Reflowed 6 items · 1h 10m to Fri · Z Undo" for 8s. `Z` (or `Ctrl Z`) undoes.

Rule: fixed blocks never move; flexible blocks keep their order; nothing is placed inside sleep; spill goes to the next day with free capacity, never past 7 days (then to the Shelf, listed as "Back to Shelf: 1").

### 5.21 Timer pill (`LbTimer.svelte`)

- Desktop: in the app bar, 30 high, 1px ink border, padding 0 10, gap 8: timer glyph (9px circle, 2px course ring, course centre), elapsed `0:50:12` 13/600 tabular, title 13 ink-2 (max 160px, ellipsis). Click opens a menu: `Space Stop`, `Switch to…`, `+5 min`, `Open in Line`.
- No timer running: 1px rule border, "Start timer" ink-2 + key cap `Space`; disabled look if nothing selected and nothing runs now.
- Phone: a pinned bar above the bottom nav, 44 high, full width, top `--lb-rule-strong`, sheet fill: glyph + elapsed + title + `Stop` button right. **Content reserves its height**: page body padding-bottom = 62 + 44 + safe-area when a timer runs, so nothing is clipped.
- If Life OS's own focus timer is running, the pill mirrors it (read-only) instead of starting a second one.

### 5.22 Command bar (`LbCommand.svelte`)

Ctrl/⌘ K anywhere in Meridian; `N` opens it in "add" mode; `/` in "search" mode; `G` in "go to date" mode.
- Scrim: page colour at 78% opacity (no blur). Panel: 680 wide, top 84, sheet fill, 1px ink, float shadow.
- **Input row**: 52 high, `›` prompt ink-3, 18px text. Tokens are underlined live (2px) and coloured by type: time and date `--lb-a-work`, repeat `--lb-a-body`, amount `--lb-a-money`, area `--lb-a-home`, priority and flexible ink 600. (This is the one place area colours label something other than an area; they're paired with the legend at the bottom, so meaning stays explicit.) Esc key cap right.
- **Parse row** (shown once something parses), grid of label (11 ink-2) over value (13/600): Becomes · Amount · Repeats · Next · Area. Value colours match token colours.
- **Consequence line** (new, from Timetable), under the parse row when the item has a time: "Thu after: 7h 25m / 6h 30m" + a 4px capacity bar + "over 55m" in course if it overflows; otherwise "fits · 35m left".
- **Results**: rows 40 high, grid `96px 1fr auto`: kind label 11 ink-3 (Create, Instead, Go to, Lens, Open, Not in preview), text 13.5, key cap. Selected row: ink fill, on-ink text. First row is always the parse result.
- **Footer** (11 ink-3): the token legend (`at 7` time, `tue` date, `every mon` repeat, `#work` area, `~` flexible, `!` priority, `$` bill) and "Parsed on this device" right.
- A preview block appears on the Line while the bar is open in add mode; dragging it rewrites the tokens.

### 5.23 Lens switcher on the Year Ribbon

A segmented control (26 high) on the Year headline row: Lived time · Busyness · Spending · Habits · Mood · Plan accuracy. Same style as §5.17.

### 5.24 Year Ribbon and loupe (`LbYear.svelte`, `<canvas>`)

Drawn on two stacked canvases (ribbon, overlay) sized with `devicePixelRatio`. Target redraw < 8ms for 365 days × 96 quarter-hour cells. The "365 stripes drawn locally in 4 ms" status line must report the real measured time.

- **Headline**: serif 23/1.2 "**2026, as lived.** 349 days surveyed, one stripe each, midnight at the top." + 12 ink-2 sub-line. Lens switcher right.
- **Annotations band** (64 high): Life-status spans and milestones as labels with 1px ink leaders down to the ribbon, two tiers, 11px: "**Flu** Sick status · 9–13 Feb", "**Lisbon** Away · 3–9 Aug". From Rhythm status changes, goal milestones and Seals.
- **Month axis**: month names 13/600 at month starts with 8px ink ticks, under the annotations.
- **Ribbon** (desktop 360 high): one vertical stripe per day; stripes touch (no gaps); time runs down from 00:00. **00:00–06:00 is drawn at ¼ scale** with a `//` break on the left axis, giving that height back to waking hours. Axis labels left: 00, 06, 12, 18, 24 (11 ink-3); a dotted ink-4 "noon" line.
  - Lived time lens: each quarter-hour cell in its area colour; sleep in `--lb-sleep`; unrecorded waking time empty sheet. Days after today: plan only, at 30% (precomputed tint). Closed days only use lived data.
  - Busyness: planned hours per day as cell density in ink shades (5 steps).
  - Spending: stripe height fixed, colour steps of `--lb-a-money` tints (5 steps).
  - Habits: one row per proof habit inside the stripe height, ticks in `--lb-a-body`.
  - Mood: 5-step ink-3 → ink scale.
  - Plan accuracy: 5 steps from `--lb-course-t` to `--lb-course` (the plan's colour; this is the only "data scale" in magenta).
- **You are here**: 1.5px course vertical line through the ribbon and lens strips, fix mark at the top, label "Tue 15 Dec · you are here" 11 course.
- **Lens strips** under the ribbon, 28 high each, labelled left (Spending bars, Plan kept, Mood, Habits). They use the same x-axis.
- **Loupe** (from Instrument): click a month label, click on the ribbon, or press Enter on a focused month → a 200-high panel opens directly below the ribbon (pushing the strips down, `--lb-d-panel`). It shows that month's days at full width (≈ 72px each at 1440), hour labels 9/12/15/18/21 left, day number + weekday letter under each stripe, and dotted ink-4 connector lines from the month's bracket on the ribbon to the loupe's corners. Right side of the loupe: four figures ("74% kept in Nov", "27 / 30 days closed", "13 workouts", "41h 30 deep work") in `--lb-t-fig-m` with 11 ink-3 labels. Esc closes; ←/→ moves month.
- **Stats band** under everything, 4 ruled columns: Hours by area (bars 9 high in `--a`), Plan kept by month (12 bars, the lowest in course-t with course border), Life status (days per status, "no streaks were broken"), Selected day (lived/planned, same day last year, month so far; "Enter to open").

### 5.25 Day Dial (`LbDayDial.svelte`, SVG)

Redrawn from Instrument in ink on paper. Sizes: **280** (Close screen; widget face), **120** (tablet Day Sheet), **28** (mini, day headers and phone week row).

Anatomy at 280 (radii as % of the outer radius R):
- Face: sheet fill, 1px ink circle at R; a second 1px rule circle at 0.97R (neatline).
- 24 hour ticks between 0.97R and 0.92R (1px ink-4; 3-hourly 1.5px ink, labelled 00/03/…/21 at 0.84R in 11 ink-3). **Noon at the top, midnight at the bottom.**
- **Outer ring = plan** (0.90R–0.78R): each planned block an arc segment in its state style: fixed = 1px `--a` outline with sheet fill, flexible = dashed, buffer = hatch.
- **Inner ring = lived** (0.74R–0.60R): solid `--a` arcs (pressed colour for closed days). Sleep as the sleep pattern arc.
- **Hand**: today only. 1.5px course line from 0.2R to 0.92R at now; fix mark at its tip.
- **Centre**: time `--lb-t-fig-l` (28 at 120 size; hidden at 28), and under it 11 ink-2 "1:1 Priya in 20 min" or on the Close screen "82% kept".
- Over capacity: a 1.5px course circle at 0.94R.

At **28px**: no ticks or labels; outer ring = 3px ink-4 stroke arc covering planned time; inner disc segments = lived area colours; today's hand 1px course; over = course outer stroke. It's a glyph, so it has an `aria-label` ("Tue: 7h 10m planned, 2h 40m lived").

### 5.26 Close screen (Review tab, evening) (`LbClose.svelte`)

Opens from the Review tab, `C`, or the collar. Available any time; the tab shows "Due" in course after the user's close time.

Desktop: sheet frame; grid `1fr 360px`.

**Masthead** (full width): "Close · **Tuesday** 15" at `--lb-t-date` 40px variant; serif headline from templates: "**You kept 82% of the plan.** Deep work ran 20 min late and the pricing deck moved to 15:00."

**Left column:**
1. **Comparison strips** on one shared time axis (the strip ruler, with night compression): row "Plan · set 07:58" (44 high, every snapshot item as a dotted course outline with its title) and row "Lived" (44 high, blocks in lived style). Moved items are joined by a 1px course diagonal from plan to lived position. Above each changed item a verdict label 11: "kept", "moved +20", "overran +45", "early −10", "skipped" (course for anything but kept/early).
2. **Ledger** table (caps heads): Item | Planned | Lived | Δ | Verdict, rows 26 high, Δ in course when ≠ 0. Sorted by the size of Δ, kept items folded into one row "9 kept as planned ›".
3. Weekly line (Sundays, or "Week" toggle): see Week review below.

**Right column (360):**
1. Day Dial 280.
2. **Energy tonight**: 5 squares 32×32 (keys 1–5), the chosen one ink-filled.
3. **One line**: serif 15 input, 1px rule underline, placeholder "One line about today". Saved to Meridian's rhythm store, and (optional checkbox, off by default) also as a Life OS journal entry.
4. **Carried decisions**: every unfinished planned item. Row: area square, title, duration, and a 3-way segmented control `Tomorrow | Shelf | Drop` (keys T, S, D on the focused row; default Tomorrow if it fits tomorrow's capacity, otherwise Shelf, marked as the default with a 1px ink underline). Header shows "Tomorrow after carrying: 6h 50m / 7h 00m" with the over state if needed.
5. Primary button full width, 36 high, ink fill: "Close the day" + key cap `Enter`.

**After closing:** the right column's bottom shows a 30-day mini ribbon (the last 30 stripes, 120 high); today's stripe prints into it from top to bottom (`--lb-d-print`, steps), then "Printed. Sheet 349 of 365." The Review tab label returns to the next close time.

**Week review** (toggle "Day | Week" on the masthead, default Week on Sundays): a plan-accuracy grid of 7 days × waking hours (cells 5 course steps, empty = no plan), hours by area bars (planned outline vs lived solid per area), Life status for the week, "Best kept day: Thu 96%", and "Carry into next week" list using the same 3-way control.

### 5.27 Rhythm and Life status (`LbStatus.svelte`)

Status chip: 24 high, 1px ink-2 border, 12px, a 7px glyph + label + ▾. Glyphs are **shapes, not colours** (all ink):

| Status | Glyph | Effect shown in the menu |
|---|---|---|
| Active | filled square | "Normal capacity" |
| Low | half-filled square (bottom half) | "Capacity −25%, overdue counts hidden" |
| Sick | hatched square | "Capacity 2h, habits paused, nothing is overdue" |
| Away | outline square | "Fixed items only, habits paused" |
| Rest week | dotted square | "Capacity −40% for 7 days, goals softened" |

Changing status is instant and reversible; every capacity figure on screen updates and shows the reason in 11 ink-3 ("6h 00m · Low").

Rhythm inputs (energy 1–5, mood chips, sleep times) live in the Body fact column, the Close screen and Ctrl K ("energy 3", "slept 23:40 6:30").

### 5.28 Empty states (text only, ruled, one action)

| Where | Text | Action |
|---|---|---|
| Line, no items in range | A dashed ink-4 box in the grid centre: "Nothing on this sheet yet." + 'Type to add, like "call Mum sat 6pm 20m"' | `N Add` · `Try with a sample week` |
| Shelf empty | "The Shelf is clear." 13 ink-2 | none |
| Day Sheet, first open with < 20 dated items | Masthead as normal; headline: "**A blank sheet.** Meridian fills itself from Life OS; you have {n} dated things so far." | `Try with a sample week` · `Add your first item` |
| Year, < 7 closed days | Ribbon area in the unsurveyed pattern: "Stripes print when you close a day. {n} closed so far." | `Close today` |
| Fact column without data | "No {Finance} data yet." | `Open {Finance} ›` |
| Departures, nothing today | "No departures today." + free time figure | `Plan today · P` |

No illustrations.

### 5.29 Legend (`LbLegend.svelte`)

Swatches 18×9 with labels 11 ink-2, gap 14: Lived (solid work), Ahead fixed (sheet + 1px border + 2px inset edge), Ahead flexible (dashed), Buffer (hatch), Plan set 07:58 (2px course line with a tick), Skipped (dotted, struck), Energy relief 1–5 (5 relief bands, 30 wide). Appears in the Day Sheet collar and in the `?` cheat sheet.

### 5.30 Sample-data banner (`LbSampleBanner.svelte`)

When sample data is loaded: a 28-high strip directly under the app bar (desktop) or under the phone top bar, full width, `--lb-page-3` fill with an 8px held-hatch block at the left edge, bottom `--lb-rule-mid`. Text 12.5 ink: "**Sample week.** Nothing here is yours, and nothing is written to Life OS." Right: `Clear sample` (outline button). Collar reads "SAMPLE SHEET". Sample items can't be marked done into Life OS (the done action is local to Meridian while sample data is on).

### 5.31 Buttons, chips, segmented controls, key caps

| Kind | Spec |
|---|---|
| Primary | ink fill, on-ink 12.5/600, 28 high (36 on Close, 44 on phone), padding 0 12. Hover: `#2A352F` (night: `#C9CEC6`). |
| Outline | 1px ink border, sheet fill, ink 12.5. Hover: page-2. |
| Quiet | 1px rule border, sheet fill, ink 12.5. |
| Disabled | ink-4 text, rule-2 border, no hover, `aria-disabled`. |
| Segmented | 24–26 high, 1px rule border, segments separated by 1px rule; active segment ink fill, on-ink 600. |
| Chip | 24 high, 1px ink-2 border, 12px; muted chip: rule border, ink-3 text. |
| Key cap | `--lb-t-key`, padding 2 4, 1px rule border, sheet fill, ink-2. Inside ink fills: transparent fill, on-ink text, border `#59645E`. |
| Text link | ink with 1px ink-4 underline offset 2; hover underline ink. |

All buttons that have a key show its key cap first ("`P` Plan").

### 5.32 Popovers, menus, toasts

- Popover/menu: sheet fill, 1px ink, float shadow, padding 8 0, rows 28 high (44 on phone) 12.5 with key caps right; separators rule-soft; max 320 wide. Opens below its anchor, flips when cramped. Esc closes and returns focus.
- Toast: bottom-left, 16 above the status bar, sheet fill, 1px ink, no shadow, 13px, max 420; one line + key cap actions ("Z Undo"); 6–8s; one at a time (newer replaces older).

### 5.33 Status bar (Line) (`LbStatusBar.svelte`)

26 high, top `--lb-rule-strong`, page fill, 11.5 ink-2, padding 0 24. Left: context key hints (`[ ]` nudge 15m, `Space` timer, `R` reflow after now, `Del` back to Shelf, `?` all keys). Right: live state ("Dragging **Return Zara parcel** · Tue 17:00–17:20 · day becomes 7h 30m of 8h 05m") and "Offline · saved on this device".

### 5.34 Preview and integration-boundary labels (`LbBoundary.svelte`)

- **Tag style**: inline, 11 ink-3, 1px dotted ink-4 border, padding 1 5: "Not in this preview".
- **In Ctrl K**: typing a boundary feature ("sync google", "voice", "weather", "AI plan") shows a disabled result row with kind "Not in preview" and the reason ("needs servers or AI").
- **About Meridian** popover (from the "Preview" tag in the app bar): three ruled groups from `synthesis.md` §5: "Not in this preview" (AI planning, voice capture, weather, live Google/Outlook sync, sync between devices, screenshot-to-event), "Planned for v2, offline" (.ics overlay, Microsoft To Do import, Day Dial widget face), "Backups" ("Meridian data is not in Life OS backups." + `Export Meridian data (JSON)` + `Clear Meridian data`).
- **Backups note** also appears once in the Close screen footer and in the exit menu.

### 5.35 Stale-window and reset notices

If `app.staleWindow` is true: a 28-high strip like the sample banner but with a 3px ink left rule: "Life OS was updated in another window." + `Reload`. If Meridian cleared itself after a Life OS reset/restore: toast "Meridian data was cleared because Life OS was reset."

---

## 6. Screen layouts

### 6.1 Desktop (≥ 1200; designed at 1440×900)

**Today / Day Sheet**

```
0   ┌ App bar 48 ──────────────────────────────────────────────────────┐
48  │ (sample banner 28, if any)                                        │
    │ 12 ┌ Sheet frame, inset 24 left/right ─────────────────────────┐  │
    │    │ Masthead 156: 372 | 1fr headline+fit | 330 position        │  │
    │    │ Day Strip 184: label col 72 + 24h strip                    │  │
    │    │ Lower band ≥ 272: Departures 1.5fr | Time 1fr | Money 1fr | Body 1fr │
    │    │ Footer band 188: Carried 1.1fr | Proof 1.2fr | Goal .9fr | Echoes 1.1fr │
    │    │ Collar 30                                                   │  │
    └────┴─────────────────────────────────────────────────────────────┘
```
- Content width at 1440: 1440 − 48 (page margins) − 2 (frame) − 32 (content margins) = 1358.
- Lower band at 1358: Departures ≈ 452, each fact column ≈ 302. (At ≥ 1600, Departures gets 560 and shows the Dur column; below 1360 the Actual column hides and its figure moves into Status.)
- Heights at 900: 48 + 12 + 156 + 184 + 272 + 188 + 30 = 890. Taller viewports give extra height to the Lower band (more departures rows). Shorter than 860: the sheet scrolls as one page; the app bar stays fixed.
- Column dividers: `--lb-rule-mid`; band dividers: `--lb-rule-strong`.

**Line, Days zoom**

```
App bar 48
Toolbar 46
┌ Grid area (1fr) ─────────────────────────┬ Shelf / Inspector 304 ┐
│ Day headers 88 (sticky)                   │ head 76               │
│ Gutter 58 | 7 columns                     │ list (scroll)         │
│ grid scrolls vertically                   │ add line              │
└──────────────────────────────────────────┴───────────────────────┘
Status bar 26
```
- At 1440: grid area 1136; columns (1136 − 58) / 7 ≈ 154 (with 5 days: 215). At 154px, block titles fit about 18 characters; meta lines hide below 36px block height.
- `\` toggles the Shelf; hidden Shelf gives columns ≈ 198 at 7 days.
- Waking window fitted: (900 − 48 − 46 − 88 − 26) = 692 px for the window; at 16h that's 43px/h.

**Line, Day zoom**: same frame; one day column of `1fr` with the skipped-slip lane at its right 32%; Inspector docked; pixels per hour 96; the strip-style energy relief runs as a 24px band at the column's left edge instead of the gutter strip; the left 220 shows a mini month calendar (date grid, 28px cells, capacity bar under each date) above "Unplaced today" (Shelf items that fit).

**Line, Month / Quarter**: toolbar as Days; grid fills the area; Shelf hidden by default (`\` shows it).

**Line, Year**: toolbar (no lens switcher; the Year has its own); content padding 0 24; headline 76; annotations 64; month axis 24; ribbon 360; (loupe 200 when open); lens strips 4 × 28; legend row 20; stats band fills the rest; status bar.

**Shelf**: sheet frame; `1fr 360`.

**Review / Close**: sheet frame; masthead 120; `1fr 360`; collar.

### 6.2 Tablet (768–1199; check at 1024×768 and 768×1024)

- App bar: command field shrinks to 220 (placeholder "Search or add…"); timer pill drops the title; Exit becomes "Exit".
- **Day Sheet**: masthead grid `1fr 300`: date block and headline stacked in the left column, position in the right; Day Strip full width (labels drop to one tier); Lower band: Departures full width (window shows 6 rows); then Time | Money | Body as 3 columns; Footer: Carried | Proof habits in 2 columns, then Goal | Echoes in 2 columns. A 120 Day Dial sits at the right of the masthead in landscape only.
- **Line**: default Days zoom = 5 days (landscape) or 3 days (portrait). Shelf and Inspector become a 304 overlay drawer from the right (page fill, left `--lb-rule-strong`, `--lb-shadow-float`), toggled by a "Shelf 11" button in the toolbar or `\`. Dragging from the drawer closes it once the card leaves it.
- **Year**: ribbon 280 high; stats band becomes 2 × 2.
- **Close**: single column: masthead, comparison strips, Day Dial 200 + energy + note side by side, carried decisions, ledger.
- Touch: all targets ≥ 40.

### 6.3 Phone (< 768; designed at 390×844)

Global: page margin 16; OS status bar area respected via `env(safe-area-inset-top)`; bottom nav 62 + safe area; timer bar 44 when running (reserved, §5.21).

**Top bar** (44, bottom `--lb-rule-strong`): page title 16/600 ("Meridian" + "preview" tag on Today; "Line" + "December, week 51" on Line), flexible space, a context control (Today: `Search`; Line: lens menu "Time ▾"), and `Exit` (ink fill). All 44 tall hit areas (visual 28–32).

**Today (phone Day Sheet)**, a single scrolling column:
1. Masthead (padding 12 0 10, bottom ink rule): date 36 "**Tuesday** 15 Dec"; chips row (day type, status, "Sheet 349").
2. Headline: serif 18/1.28, then Fit row: number 28 + "% fit", bar with "Lived 2h 40m" / "55m free" labels.
3. Day Strip, phone variant: 06–24 window (night not shown), ruler with 3-hour labels, relief 32 high, plan row 14, blocks 80, one tier of labels. The needle and fix mark as desktop.
4. **Next departures** (from Timetable): 3 rows, 44 high each: in-service row (3px course left rule, title 15/600, "50 min left · then Standup 11:30", `Stop` button 44×44 right), then the next 2 with "Boards in 20 min" chip / "On time".
5. Fact rows, 4 × (min 56 high), grid `62px 1fr auto`: Time / Money / Body / Carried, each with a two-line middle and a right figure 22/300 + 12 ink-3 label. Carried row has `Move` (44 high).
6. **This week**: a row of 7 mini Day Dials (28px in 48-wide cells with weekday letter 12 ink-3 above and date 13 below; today inverted to an ink cell). Tap opens the Line at that day.
7. Echo: serif 14, top ink rule.
8. Bottom padding: nav + timer + 16.

**Line (phone day)**:
1. Top bar.
2. **Day ticker**: 7 cells (390/7 ≈ 55.7), 64 high, bottom ink rule: weekday 12 ink-3, date 19/300, 3px capacity bar (ink-2 fill; course on course-t if over); money ▼/▲ 6px triangle top-right; selected day = ink cell, on-ink text, paper bar. Swipe horizontally on the grid or the ticker to change day.
3. Capacity row (36): "7h 10m of 8h 05m · 55m free" 13.5 + Plan/Lived/Both segmented (32 high).
4. Day grid: gutter 44 (hours 12 ink-3), a **vertical energy gutter strip** 10 wide right of the hour labels (stepped widths, with "peak" and "dip" labels 12 relief-ink rotated 0° in the gutter, never sideways relief), course bracket lane 12, blocks from x = 64 to 16 from the right edge. 116px/h. Pins under 22px as desktop.
5. Shelf bottom sheet peeking at 196 (head + 2 items) above the nav. Drag the handle up for half/full. **Long-press** an item (350ms) lifts it; the sheet collapses to the peek; drag onto the day grid; the landing shadow snaps to 15m; the capacity row updates live; release to place. Alternatively tap an item → "Place in a gap" list of today's gaps (each a 44 row).
6. Tap a block → Inspector bottom sheet (half height).

**Shelf (phone)**: full-page list (rows 56), brain-dump input at the top, item tap → Triage sheet.

**Review (phone)**: Close as one column: masthead, comparison strips (06–24), Day Dial 200 centred, energy squares 44, note, carried decisions (segmented 44 high), "Close the day" 44 primary pinned above the nav.

**Year (phone)**: rotated: days run **down** (one row per day, 2px high, 730px for a year, scrolling), time runs across (00–24 with night at ¼ scale), months labelled in a 32px left margin; tapping a month opens the loupe as a full-width panel. Lens menu in the top bar.

**Command bar (phone)**: full-screen sheet from the top; input 52; parse row wraps to two lines; results rows 48; keyboard-safe.

---

## 7. Keyboard map (Meridian only; global shortcuts are not started)

| Key | Action |
|---|---|
| Ctrl/⌘ K | Command bar |
| N | Add (command bar in add mode) |
| / | Search |
| G then T / L / S / R | Go to Today / Line / Shelf / Review |
| G (alone, then type) | Go to date |
| T | Jump to today (in Line) |
| 1–5 | Zoom: Day, Days, Month, Quarter, Year |
| - / = | Fewer / more days (Days zoom) |
| J / K, ← / → | Previous / next period |
| ↑ / ↓ | Move selection between blocks in time order |
| [ / ] | Nudge selected block 15m earlier / later |
| Shift+[ / ] | Shrink / grow selected block by 15m |
| Space | Start / stop timer on the selected (or running) block |
| E | Edit selected |
| M | Mark lived |
| Del / Backspace | Back to Shelf |
| R | Reflow after now (preview) |
| Enter / Esc | Accept / cancel (Reflow, placement, popovers) |
| Z, Ctrl Z | Undo last change |
| P | Commit the morning plan (freeze snapshot) |
| L | Cycle lens |
| \ | Show / hide Shelf |
| S / I | Shelf / Inspector in the side panel |
| C | Close the day |
| ? | Cheat sheet (popover listing this table, with the legend) |

Keys are ignored while typing in inputs, except Esc, Enter and Ctrl/⌘ K.

---

## 8. Interaction and motion specs

### 8.1 General
- Hover: 120ms colour change only (no movement, no shadow).
- Tab switch: content swaps instantly; the 3px underline slides 120ms.
- Panels (phone sheets, tablet drawer, Shelf/Inspector swap): 160ms `transform` only.
- Nothing animates on first render.

### 8.2 Zoom (1–5, Ctrl+wheel, pinch)
- "Now" (or the selected item, if any) is the anchor and stays at the same screen position across levels.
- Each step: the current frame scales around the anchor for 160ms while the next level renders, then swaps to the crisp render. Ctrl+wheel accumulates; one detent per 100 wheel units; pinch snaps to the nearest level on release.
- The scale bar's active fill moves with the detent ease.
- Reduced motion: instant swap.

### 8.3 Now needle (SBB step)
- The needle holds still for the minute, then at :00 moves to the new minute in 180ms with `--lb-ease-detent` (1px overshoot). Lived fills of running blocks extend by the same step. The "You are here" time and timer seconds update on their own (the timer ticks every second, plain).
- Uses one `setTimeout` aligned to the next minute boundary, re-armed each minute and on `visibilitychange`.

### 8.4 Fit number split-flap
- When Fit changes, each changed digit cycles through intermediate digits, 45ms per flap, at most 6 flaps, ending on the new value. Render with two half-height clipped spans and a 1px page-3 seam; no 3D transform.
- No other number in Meridian flaps. Other figures change in place.

### 8.5 Ink-in
- When a block becomes lived (timer start, tick, routine run), its fill grows from its top to "now" in 120ms. On Close, the day stripe prints (600ms, steps).

### 8.6 Drag from the Shelf (desktop)
1. **Press and move 4px**: the item lifts. In the Shelf, a held-hatch placeholder stays in place ("Lifted · placing on …").
2. **Lifted card**: sheet fill, 1px ink, `--lb-shadow-lift`, rotated −1.2°, title 12.5/600 + sub "20m · Home · from Shelf". **Its width is the target column's inner width, and it is drawn clipped inside the target column**, so it never covers a neighbouring day. The pointer offset is preserved.
3. **Landing shadow** inside the column at the snapped 15m slot: landing pattern, label "17:00–17:20" 11/600 course top-right. Moves between slots in 90ms.
4. **15-min guides**: while dragging, the target column shows 1px rule-2 lines every 15 minutes.
5. **Live capacity**: the target day header's row 3 updates on each slot change ("7h 30m / 8h 05m", flipping to the over state if needed), and the status bar repeats it.
6. **Low energy note** under the landing if applicable (§5.9). Snap-to-energy: when the pointer is within 15m of a higher-energy slot boundary in the same free gap, the landing prefers it (a gentle magnet, never across a fixed block).
7. **Overlap**: dropping over a fixed block is allowed only for flexible items into a gap; over a fixed block the landing turns to a dotted ink-3 outline with "Overlaps Client call" and drop places it immediately after that block.
8. **Drop**: the card disappears, the block appears in its ahead state (120ms fade from 60%), placeholder removed, toast "Placed Return Zara parcel · Tue 17:00 · Z Undo".
9. **Cancel**: Esc or drop outside the grid; the card returns (instant), placeholder clears.
10. **Resize**: drag a selected block's top or bottom handle; snaps to 15m; the header updates live; a time label follows the handle.
11. **Move**: drag a block body; same landing rules; dragging onto the Shelf panel unschedules it ("Back to Shelf").

### 8.7 Keyboard placement
Focus a Shelf item → Enter: a landing shadow appears at the first gap that fits today. ←/→ change day, ↑/↓ move by 15m, Shift+↑/↓ by 1h, Enter places, Esc cancels. Screen readers hear "Return Zara parcel, Tuesday 17:00 to 17:20, day becomes 7 hours 30 of 8 hours 05".

### 8.8 Plan commit (P)
P (or automatically at the first open after 04:00 if not set) freezes the snapshot. Visual: the "Plan not set · P" chip becomes "Plan set 07:58"; a one-time toast "Plan set. Changes from now on show against it." No other animation.

### 8.9 Touch (phone and tablet)
- Long-press 350ms to lift a Shelf item or a block; a haptic tick via Capacitor Haptics on Android if available.
- While dragging near the grid's top or bottom edge (48px), the grid auto-scrolls at up to 600px/s.
- Swipe left/right on the day grid changes day (with the ticker updating), not during a drag.

---

## 9. Accessibility

- All colour pairs above are AA-checked; re-check with any change.
- Each block is a `button` inside a per-day `list` with `aria-label` like "Deep work, 09:50 to 11:30, running, 20 minutes late, 50 minutes left".
- The Day Strip, Day Dial and Year Ribbon are images with full text alternatives: the strip's alternative is the departures table; the dial's is its label; the ribbon has a hidden data table per month (`<table>` with day, lived hours by area, kept %).
- Over-capacity, at-risk and drift are always stated in text, never by colour alone.
- Line styles (solid / dashed / hatched / dotted / struck) carry state for colour-blind users; the legend is available on `?`.
- Focus order: app bar → page content in reading order → side panel → status bar. Popovers trap focus and return it on close.
- Minimum targets: 24×24 desktop (dense rows), 44×44 phone.
- Reduced motion as §3.11.

---

## 10. Isolation and implementation notes

- Root: `<main id="labs-main" class="lb-root">`; `<html data-labs>` set on mount, removed on unmount. Never touch `data-theme`, `data-style`, `class` or `style` on `<html>`.
- Every `:global(` in Meridian starts with `:root[data-labs]`. The reset block from `architecture.md` §2.3 sets `background: var(--lb-page)` on `:root[data-labs]`, hides `body::before/after`, and sets `color`, `-webkit-text-fill-color`, `font-family`, `letter-spacing` and `font-weight` on `h1, h2, h3, p, a, kbd, svg` inside `.lb-root.lb-root`, and `svg { display: inline-block }` where Meridian needs inline SVG (blocks set their own).
- Because the tokens live on `.lb-root`, popovers, toasts and the command bar must render **inside** `.lb-root` (portal into `#labs-main`, not `body`).
- Canvas (Year Ribbon) reads token values with `getComputedStyle(root)` once per redraw and on `prefers-color-scheme` change.
- Component files (in `src/features/labs/ui/`): `LbAppBar`, `LbSheet`, `LbMasthead`, `LbHeadline`, `LbFit`, `LbDayStrip`, `LbDepartures`, `LbFact`, `LbCarried`, `LbProof`, `LbGoal`, `LbEchoes`, `LbLegend`, `LbLineBar`, `LbScale`, `LbLens`, `LbDayHeader`, `LbGutter`, `LbDayColumn`, `LbBlock`, `LbPin`, `LbPlanRail`, `LbNow`, `LbFreeGap`, `LbLanding`, `LbShelf`, `LbShelfItem`, `LbInspector`, `LbReflow`, `LbMonth`, `LbQuarter`, `LbYear`, `LbLoupe`, `LbDayDial`, `LbClose`, `LbWeekReview`, `LbStatus`, `LbTimer`, `LbCommand`, `LbPopover`, `LbToast`, `LbStatusBar`, `LbSampleBanner`, `LbBoundary`, `LbButton`, `LbSegmented`, `LbKey`.
- Extend the `labs-css.test.ts` guard to also fail on: any `border-radius` other than `0`/`50%`, any `box-shadow` other than the two tokens and inset edges, any `filter: blur`/`backdrop-filter`, any `linear-gradient` outside the pattern tokens, and any hex colour literal outside the token block.

---

## 11. Acceptance checklist for visuals

A screen is done when:
1. It matches the grid numbers in §6 at 1440×900, 1024×768 and 390×844 (screenshot each, plus night sheet).
2. No text is smaller than 11px (desktop) / 12px (phone); measure with a Playwright script that walks computed font sizes inside `.lb-root`.
3. Magenta appears only in the roles of §2.3 (grep the CSS for `--lb-course`; each use is justified in a comment).
4. No block below 22px is drawn as a box; no label overlaps another label or a block (Playwright: bounding-box collision check over `.lb-block, .lb-pin-label, .lb-slip`).
5. Plan brackets appear only on drifted, skipped, moved or added items.
6. A closed day's lived blocks render pressed; today's render full.
7. Dragging never draws outside the target column; the target header updates live.
8. Reduced motion leaves no transitions (check computed `transition-duration` is 0).
9. All 10 pages × 7 themes of the main app are pixel-identical to `main` (from `architecture.md` §7).
10. Owner test: put the screen next to Sunsama, Structured, Fantastical, Notion templates and DayTrak at the same size. If it could be mistaken for any of them, it isn't done.

---

## 12. Deliberate differences from `prototype.html`

| Prototype | Build this instead | Why |
|---|---|---|
| Bahnschrift / Sitka (Windows only) | Embedded Barlow Semi Condensed + Source Serif 4; Almanac Mono for keys | Same look on macOS/Android, offline |
| `--ink-3 #77817B` | `#5E6862` (and `#8C948E` as a non-text ink-4) | Prototype value is 3.7:1, fails AA |
| Money `#9E6418` | `#8F5A14` | Fails AA on page colour |
| 10–10.5px labels | 11px minimum (12 phone) | Legibility |
| Plan ticks beside every block in the week | Course bracket only where lived drifted, skipped, moved or added; "Plan set" once per day | Says the plan once |
| Plan line repeated over future outlines in the Day Strip | Future plan line only where changed | De-duplicate |
| Monday's lived blocks fully saturated | Closed days pressed (32% tint, 3px full edge, ink text) | Past days read lighter; today stays the strongest mark |
| Day Sheet "Time" column + equal panels | Departures table + Time/Money/Body ruled columns; Carried moves to the footer band | Kills the equal-panels dashboard look, adds density |
| Green "Logged", "$212" | Ink values | One signal colour |
| Skipped "Reply to landlord" slip overlapping a block | Margin lane (Day) or margin bracket + header count (Days) | Never overlap |
| Short buffers with no label, 15-min blocks as tiny boxes | Pins below 22px | Readable |
| Drag card overlapping the next column | Card clipped to target column width | Judges' note |
| Year: 00–06 at full height | ¼ scale with `//` | Gives ~20% height back to lived time |
| Year: no month detail | Loupe | From Instrument |
| Phone: energy relief turned sideways | Vertical 10px gutter strip with peak/dip labels | Legibility |
| Phone: no week overview | Row of 7 mini Day Dials on Today | From Instrument / ryloen |
| Phone: now block only | Three "Next departures" rows | From Timetable |
| Ctrl K: parse row only | Parse row + capacity consequence line | From Timetable |
| Static frames | Real drag, resize, nudge, zoom, needle, Reflow, Close | It's the product |
| Not drawn | Close, Week review, Reflow preview, Inspector, Month, Quarter, Body/Focus lenses, Shelf page, empty states, sample banner | Specified in §5 |
