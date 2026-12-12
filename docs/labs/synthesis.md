# Meridian, the Life OS Labs section: strategy and concept brief

## 1. Market read

**Who we compete with**
- **Etsy browser apps.** These are our most direct rivals: DayTrak (CA$12.99, "10 apps in 1"), HeiserCo ($14.99), NIBOFLOW (about $32) and ThePlannerEdition (free live demo). They share three problems: a generic glass-and-gradient look, no sync between devices, and sellers who warn buyers that clearing the browser erases their data. https://www.getdaytrak.com/
- **Notion template sellers.** Ultimate Brain ($129, 15,102 sales), Better Creating Life OS ($147), Gamified Life OS, and Acadashboard (4,509 ratings at 99% five-star). They win on breadth. They lose on setup work and a slow phone experience. https://thomasjfrank.com/brain/
- **Indie apps.**
  - Structured: about 170K ratings and a $99.99 lifetime option. One reviewer wrote "Please keep your one-time payment option!"
  - Tiimo: Apple's iPhone App of the Year 2025, subscription only.
  - Lunatask, Ellie ($299.99 lifetime), ByDesign ($79, one canvas that zooms from year to day), and Exsut ("anything with a date, from any module, lands in one place").
- **"Pro" AI planners.** Sunsama ($20–25 a month, 538 App Store ratings), Motion and Akiflow all rewrote their sites in 2026 around AI agents. They have left the consumer life market.
- **Concepts building hype.** "Pebble Planner" (shown as "Glow Routine Tracker" in its menu bar) is pre-launch, with real life data and a "Comment plan" waitlist. ryloen (@reverelia, 146K followers) is a concept with a 24-hour orbit and plan-versus-actual.

**What wins**
- One number plus one sentence: Oura "Readiness 88 / Go get 'em", Copilot "$2,272 left".
- One time axis for the whole day (Structured, Tiimo).
- A ritual that opens and closes the day (Sunsama's plan and shutdown).
- Seeing "your day, filled in" with real data (the Pebble videos).
- Paying once, and restraint (Things).

**What customers complain about**
- Setup work.
- Streak shame, then quitting.
- Data loss in browser apps.
- Subscription fatigue.
- Cluttered all-in-one apps.
- Life dashboards whose calendar is a bare month grid with no time in it (Pebble's weakest screen).

**The gap we own: a calendar for your whole life, not just your meetings.**
- Cloud calendars can't show your bills, habits, workouts or energy, because they don't hold that data.
- Life dashboards hold that data but have weak calendars.
- AI planners went to work and agents.

Meridian puts every dated thing from every life area on one surface. It shows the plan against what actually happened, works offline and is paid for once. A launch hook comes with it: Microsoft retires To Do on 30 June 2027 and offers personal users no replacement (https://www.windowslatest.com/2026/11/19/microsoft-is-killing-to-do-and-telling-you-to-choose-another-app/). That suits a Windows-first life app.

## 2. Product thesis

**Name: Meridian.** The route stays `#/labs`; the UI label is "Meridian · preview". "Labs" says unfinished. A meridian is the line through time (noon's line), and it names the product's core object: **the Line**.

**Promise:** *"Your whole life on one line of time. Plan it in the morning, live it, and see the difference at night."*

**Why someone opens it every morning:** the Day Sheet gives one honest sentence about the day ahead, written from templates, not AI. For example: "Heavy Tuesday: 7h 10m planned, 6h 30m free. Rent leaves tomorrow, and you're $212 clear." One key (`P`) fixes it.

Principles:
1. **Time is the main way in.** Every module writes onto the Line, and nothing lives only in a card.
2. **The plan is a promise, what actually happened is the truth, and the gap is the insight.**
3. **Gentle by design:** a status instead of a streak, counts instead of chains.
4. **Zero setup:** it fills itself from existing Life OS data on first open.

## 3. Core experience map

**Navigation.** Four places plus one command bar. No sidebar listing 16 modules.
- **Today:** the Day Sheet.
- **Line:** the calendar.
- **Shelf:** everything not yet scheduled.
- **Review:** Close the day and the week.

Ctrl/⌘ K works everywhere. On phones there is a 4-item bottom bar.

### 3.1 Day Sheet (home)

It is laid out like a departure board or a newspaper front page: ruled columns, no cards.
- **Masthead:** a large date, an editable **day type** chip ("Office day", "Rest Sunday") and the **Life status**.
- **Headline:** one sentence and one number, **Fit**: planned time over free time, drawn as a single bar.
- **Day Strip:** today across 24 hours. The plan shows as a faint outline and what actually happened as solid ink, with a "now" needle and a countdown ("Stretch in 14 min").
- **Three ruled fact columns:**
  - **Time:** free, planned, over.
  - **Money:** safe to spend today, next bill.
  - **Body:** sleep and energy logged, workout planned.
- **Carried over:** "3 carried, Move all to today / Shelve".
- **Footer:** Echoes ("On this day").
- **Completion object (instead of Pebble's pebbles):** the Day Strip inks in as the day is lived. At Close it becomes one stripe in the **Year Ribbon**, so a year turns into a woven record of lived days. It is ownable, quiet, and has no points.

### 3.2 The Line (the centrepiece)

**One continuous zoom canvas, not separate view modes.**
- Ctrl+scroll or pinch, or keys `1`–`5`, moves through the levels:
  - **Day:** 1 column, 15-minute snap, with the Shelf and Inspector docked.
  - **Days:** a dial from 3 to 14 columns.
  - **Month:** blocks collapse into stacked bars per day.
  - **Quarter.**
  - **Year:** the Ribbon, 365 day-stripes.
- The "now" anchor stays fixed while zooming. Every frame is local, so it is instant offline. Benchmarks: ByDesign's one canvas, iOS 18's pinch density in month view.
- On desktop, days are columns and time runs down the page, which is what people expect for dragging. On phone there is one vertical day with a swipeable day strip (Fantastical DayTicker style).

**Plan against what actually happened (the ghost layer).**
- When the user commits the morning plan (`P`, or automatically at the first open after 4am), it is frozen as a snapshot.
- Planned blocks show as dotted outlines offset to the left. Lived blocks are solid. They come from timer sessions, the time a task was ticked, routines run and workouts logged.
- A Plan / Lived / Both filter; the default is Both.
- Nobody overlays the two shapes of the day. Sunsama shows numbers per task only.

**Event state is shown by line style, not extra colours.**

| Style | Meaning |
|---|---|
| Solid | Fixed |
| Dashed | Flexible |
| Hatched | Buffer or tentative |
| Struck through | Skipped |
| Dotted | Planned (ghost) |

**Lenses are overlays on the same grid, cycled with `L`.**
- **Time** (default).
- **Money:** bills as ticks on date headers, payday markers, safe-to-spend under each date, and a runway line in Month view.
- **Body:** sleep band, workouts, habit windows.
- **Focus:** deep-work blocks and sessions.

The Year Ribbon switches by lens too: busyness, spending, habits, mood, plan accuracy.

**Energy curve.**
- A thin stepped sparkline in the time gutter, learned on the device from 1–5 energy taps and from when tasks actually get finished. It starts from a sensible default curve.
- Dragging snaps toward high-energy slots. Placing a heavy task in a low point shows a quiet "low energy" note.

**Shelf (the unscheduled tray).**
- Docked right on desktop, a bottom sheet on phone.
- It holds unscheduled tasks, brain-dump lines, carried-over items and goals' next steps, with a "Fits today" sort.
- Drag onto the grid: the card lifts, a placeholder stays in the Shelf, and a landing shadow snaps to 15 minutes. The capacity counter updates live. Drag a block's ends to resize. `Del` sends a block back to the Shelf.
- Free gaps show "45 min free". Clicking one offers the Shelf items that fit.

**Capacity is a hard rule.**
- The day header shows "5h 40m / 6h 30m".
- If the plan is over, the header rule turns signal red and reads "Over by 1h 10, Reflow?"
- The plan can never silently exceed the day. ryloen showed "25h 15m of 24h"; Meridian must not.

**Reflow (`R`).**
- Pushes every flexible block after "now" later. Fixed events stay put.
- A preview lists what spills into tomorrow. `Enter` accepts and `Z` undoes.

**Natural language (`N`, or typing in Ctrl K).** A deterministic on-device grammar with live token highlighting, like Fantastical:

| Token | Example |
|---|---|
| Time | `at 7`, `7–8:30`, `7pm for 45m` |
| Date | `tue`, `tomorrow`, `12/20` |
| Repeat | `every tue thu`, `weekdays`, `until 3/1` |
| Area | `#work` |
| Priority | `!` |
| Flexible | `~` |
| Goes to the Shelf | `todo` |
| Becomes a bill | `$1200` (e.g. "rent $1200 on the 1st monthly") |

A preview block appears on the grid; dragging it rewrites the tokens.

**Keyboard map**

| Key | Action |
|---|---|
| `1`–`5` | Zoom levels |
| `T` | Today |
| `J`/`K` or ←/→ | Previous / next period |
| `G` | Go to date |
| `/` | Search |
| `[` `]` | Nudge selected block by 15 min |
| Shift+`[` `]` | Resize selected block |
| `Space` | Start/stop timer on the selected block |
| `E` | Edit |
| `?` | Cheat sheet |

**Inspector and timer.**
- Selecting a block opens the Inspector: planned against lived time, a note, links to the task, goal or bill, and Mark lived / Unschedule.
- A persistent mini timer pill stays on screen across Meridian.

**Orbit verdict: don't make the 24-hour ring the main surface.** A ring shows only one day, can't hold readable labels, and becomes a muddle of overlapping arcs past about six blocks. Keep the best of it in two places:
- **Day Dial:** plan on the outer ring, what actually happened on the inner ring, and a "now" hand. Use it as the phone glance on the Day Sheet and as the future Android/Windows widget face.
- **A row of seven mini-dials** above the multi-day view (ryloen's best idea).

The Line is where the work happens; the Dial is for glancing.

### 3.3 Modules that work together

1. **Shelf:** inbox plus brain-dump triage. Each line is parsed into a task, event, bill, note or goal step, and nothing is filed before the user reviews it.
2. **Rhythm:** energy (1–5), mood chips, sleep times, and **Life status** (Active / Low / Sick / Away / Rest week).
   - Status pauses streaks, softens goals, hides overdue counts and lowers the default capacity (as Gentler Streak, Oura Rest Mode and Streaks do).
   - It feeds the energy curve and the capacity check.
3. **Runway:** money placed on time.
   - Safe-to-spend per day, and bills as dated items on the Line.
   - "Bill lands before payday" warnings.
   - Rule-based notes such as "Groceries up $90 on last month".
   - It reads the existing Finance data.
4. **Proof habits:** habits that tick themselves from data the app already has.
   - Workout logged, a no-spend day, a focus session of 25 minutes or more, a journal entry.
   - Shown as habit windows on the Line, counted as "17 of 30 days", not streak chains.
5. **Close:** the evening comparison.
   - The day's plan overlaid on what actually happened, labelled moved / skipped / overran / early.
   - One note line and one energy tap.
   - Each carried item is decided: tomorrow, Shelf or drop. The day becomes its Ribbon stripe.
   - Weekly: a plan-accuracy heat map and hours by life area.
6. **Day types and Frames:** named day types, each with a template block layout (as in Morgen's Frames) and its own default capacity. One key applies a type to a day.
7. **Echoes:** notes, journal entries, finished goals and Seals from this date in earlier months and years.

**How they chain:** Brain dump → Shelf → Line (energy-aware) → time lived (timer, ticks) → Proof habits tick → Close comparison → Rhythm learns → tomorrow's Day Sheet headline. Runway warnings appear in the headline and on the Line's date headers.

### 3.4 Signature features

Nobody in this market has these together:
- the ghost-plan layer
- Reflow with a spill preview
- money, body and focus lenses on one time grid
- a learned energy curve with snap-to-energy dragging
- Proof habits
- the lens-switchable Year Ribbon
- Life status in place of streak shame
- a hard capacity rule

### 3.5 What not to build

- AI chat or "assistant" panels.
- Glowing gradients, glassmorphism, purple heroes, streak flames, points, pets.
- A dashboard of rearrangeable cards.
- Social features, sharing, collaboration, booking links, time-zone columns.
- A vision-board canvas, Notion-style databases, cloud sync.
- A theme picker (Meridian has one identity).
- Any change to the main app's seven themes (the owner's rule).

## 4. Design directions

All three use embeddable OFL fonts, subset to woff2 at roughly 40–80 KB each, because the build is a single HTML file.

### A. "Timetable" (chosen)

The language of railway and transit timetables: the most legible design system ever made for time.

- **Type:**
  - **Archivo** (variable width): condensed caps for labels, wide for the headline number.
  - **IBM Plex Mono** with tabular figures for every time and amount.
- **Colour:**
  - Station white `#F3F3F0`, ink `#111214`, hairline `#C9CBC6`.
  - Signal red `#E3271B`, used only for "now" and over-capacity.
  - Life areas as transit-line colours: Work `#1F5FAD`, Body `#2E8B57`, Money `#C98A00`, Home `#B5523B`, Mind `#4A6B6B`.
- **Density and shape:**
  - High density on a 4px grid with 1px rules.
  - Corner radius 2px at most, no shadows, no blur.
  - Blocks are rectangles with a 3px line-colour bar and a condensed caps label.
- **Motion:**
  - Mechanical: split-flap changes on headline numbers.
  - 120ms ease-out.
  - The "now" needle steps like the Swiss railway (SBB) station-clock second hand.
- **References:** Hans Hilfiker's SBB clock, Vignelli's 1972 NYC subway diagram, Solari departure boards, Otl Aicher's Munich '72 system, Dieter Rams's Braun.

### B. "Instrument" (adopted as Meridian's night variant)

A matte hi-fi and avionics panel. It keeps Timetable's grid and type scale and swaps the materials.

- **Colour:** warm graphite `#1A1917`, panel `#22211E`, text `#E8E6E1`, one phosphor-amber accent `#FFB000`.
- **Effects:** zero glow and zero blur, so it stays clearly apart from Night Ink and ryloen.
- **Type:** dot-matrix numerals (**Doto**) for big figures and **Martian Mono** for labels.
- **Materials:** engraved scales and knurled tick rings; the Day Dial lives most naturally here.
- **Motion:** detented, values step like a turning knob, with a light haptic tick on Android via Capacitor Haptics.
- **References:** Teenage Engineering OP-1/TP-7, Braun ET66 calculator, Nothing OS dot-matrix UI, Leica rangefinder scales, aircraft altimeters.

### C. "Overprint" (parked: build the Day Sheet in it once, for comparison only)

A two-ink risograph print.

- **Colour:**
  - Stock `#E6E4DE`, federal blue `#3255A4` for the plan, fluorescent pink `#FF48B0` for what actually happened.
  - Where they overlap they print as deep violet, which literally means "plan kept". The colour itself carries the meaning.
  - Halftone fill for the ghost plan, with a deliberate 1px misregistration.
- **Type:** **Bricolage Grotesque** at poster sizes.
- **Motion:** a stamp effect (scale 1.02 → 1 over 90ms).
- **References:** Hato Press, Experimental Jetset, Corita Kent prints, riso zines.

**Decision:** A for day and B for night, both inside Meridian only, never added to `theme.ts`. C appears as one comparison screen.

## 5. First build: real, local, honest

**Real data, read only through existing domain functions:**
- Tasks, events, reminders, routines, habits, Finance (budget, bills, safe-to-spend), fitness, notes and journal, Seals.
- They are read with `listTasks`, `getRange('events', 'by_date', …)` and the other domain readers.

**Writes into the main database (the only two):**
- Task done/undone through `setTaskDone`.
- New tasks from the Shelf through the existing task writer, which calls `bump()` so widgets and other windows stay in sync.

Scheduling a task does not change it. Its time on the Line is stored as a Meridian **placement**.

**Meridian's own data**, in a separate IndexedDB `lifeos-labs` with versioned migrations:
- placements and blocks
- plan snapshots
- timer sessions
- rhythm (energy, mood, sleep, status)
- day types and Frames
- preferences
- a sample-data flag

**Fully working in v1:**
- Day Sheet with template headlines.
- The Line: zoom levels 1–5 including the Year Ribbon, ghost and lived layers, the four lenses and the energy curve (default curve plus learning).
- Shelf with drag, resize and "fits today".
- The natural-language parser: deterministic and unit-tested.
- Capacity check, Reflow with undo, Inspector, timer pill.
- Rhythm with Life status, Proof habits (derived and shown), Close comparison with weekly accuracy, Echoes.
- Command bar and full keyboard map.
- Phone layout at 390px, honouring reduced-motion settings.

**Sample data.** If the user has fewer than about 20 dated items, Meridian offers "Try with a sample week". The sample is stored only in `lifeos-labs`, sits under a "Sample data" banner, and clears with one click.

**Integration boundaries, labelled in the UI:**

| Category | Items |
|---|---|
| Not in this preview (needs AI or servers) | AI planning, voice capture, weather, live Google/Outlook sync, sync between devices, screenshot-to-event |
| Offline-possible, v2 | read-only `.ics` file overlay, Microsoft To Do import from its export file, Day Dial widget face through the existing `initWidgets` pipeline |
| Backups | Meridian data is **not** in Life OS backups. A visible note says so and offers "Export Meridian data (JSON)" |

**Quality bar:**
- 60fps zoom with a year of data (about 5,000 items).
- Works fully offline.
- Every action reachable by keyboard.
- Every existing page identical in the pixel compare across all 7 themes.

**Milestones:**
1. Shell, the Line at day and multi-day zoom, Shelf drag, natural-language parser.
2. Ghost and lived layers, timer, capacity check, Reflow.
3. Day Sheet, Close, Rhythm.
4. Lenses, Year Ribbon, Proof habits, Echoes, the Overprint comparison screen.

## 6. Isolation architecture (decided)

**Routing**
- `{ name: 'labs', page?, arg? }` is added in `router.svelte.ts` (parse, `href`, depth).
- `App.svelte` mounts `<LabsApp />` as its own branch after the onboarding gate, outside `AppShell`. Aurora and GlassTable are skipped on `labs`.
- The global overlays stay active: reminder alert, toasts, focus overlay, routine runner, Weekly Reset.
- Sub-routes such as `#/labs/line/2026-12` are handled inside `src/features/labs/`.
- The root is `<main id="labs-main">`, never `#main`.

**Styles**
- No Shadow DOM: Svelte's component CSS lands in the single global stylesheet, and the shortcut handler can't see dialogs inside a shadow root.
- Instead:
  - Set `<html data-labs>` on mount and remove it on unmount. Never touch `data-theme`, `data-style`, `class` or `style` on `<html>`, so widgets and the pop-out stay untouched.
  - Tokens are `--lb-*`, defined on `.lb-root` only.
  - One guarded reset beats the strongest theme rule (0,3,2). It removes the body pseudo-element effects, sets typography explicitly (including `-webkit-text-fill-color` for Nebula) and fixes `svg` display.
  - Every class is prefixed `lb-`. The forbidden global class names are banned. Meridian builds its own small set of components and does not reuse the app's.
  - Reduced-motion rules keep applying.

**Storage**
- The separate database `lifeos-labs` has its own small opener. Never use `idb.ts` `openDB`, which caches one connection and would quietly return the main `lifeos` database.
- Meridian has its own BroadcastChannel.
- It clears itself when the main database's `meta.lastResetAt` or `meta.lastRestoreAt` is newer than its last check, and it offers "Clear Meridian data".
- Small flags go in localStorage under `lifeos.labs.*`.

**Runtime**
- Call `initWidgets()` on mount; it is safe to call twice.
- Meridian has its own command palette and does not start the global shortcuts.

**Entry points**
- A row in the phone "More" sheet.
- A command-palette item added after `a-keys`.
- A Settings card.
- An optional desktop sidebar link after Settings, outside the `<nav>`, off by default.
- Five small edits outside `src/features/labs/` in total.

**Proof that nothing else changed**
- Pixel compare of main against `labs`: 10 pages × 7 themes, plus a phone pass at 390×844.
- A `labs-css.test.ts` guard test.
- A router round-trip test.
- An e2e check that `data-labs` is set on entry and removed on exit, and that `readTheme()` gives the same result before and after.
- The existing `npm test`, `npm run check` and all e2e suites, unchanged.

**Main sources:**
- https://flexibits.com/fantastical/help/adding-events-and-tasks
- https://help.sunsama.com/docs/daily-planning
- https://structured.app
- https://bydesign.io
- https://www.tiimoapp.com
- https://gentlerstories.com/gentlerstreak
- https://www.copilot.money/
- https://www.getdaytrak.com/
- https://www.instagram.com/reverelia/

**Screenshots used**, under `C:/Users/samiu/AppData/Local/Temp/claude/4b530bdaff5d014a/386f3a1b-7057-427f-a544-56e9e423069e/scratchpad/labs/research/`:
- `videos/v4/f023.jpg` (ryloen week canvas)
- `videos/v1/f005.jpg` (Pebble Today screen)
- `competitors/bydesign_canvas_2.png`

No repo files were changed.