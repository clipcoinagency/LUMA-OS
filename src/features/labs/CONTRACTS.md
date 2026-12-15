# Meridian — contracts for builders

Meridian is the preview section at `#/labs`. The look comes from **`docs/labs/GLASS.md`** (complete glass; it replaces the
Survey look of `docs/labs/DESIGN.md`, whose features, structure and interactions still apply) and the mounting and isolation
rules from `docs/labs/architecture.md`. This file lists what the foundation provides, who owns which file, and the rules every file
follows. If this file and the code disagree, the code is right; tell the foundation owner.

---

## 0. Rules (each one has a test that fails when it is broken)

| Rule | Guard |
|---|---|
| All code lives in `src/features/labs/**`. Tests go in `tests/unit/labs-*.test.ts` and `tests/e2e/labs.mjs`. | review |
| Every class starts with `lb-`. Never use these global names: `btn card chip pill seg sheet toast press ico label input field row meta muted nav sidebar topbar title kbd`. | `labs-css.test.ts` |
| Design tokens are `--lb-*` and are defined on `.lb-root` (in `LabsApp.svelte`). No hex, `rgb()`, `hsl()`, `oklch()` or named colours outside the token block: every colour is a token (gradients built from tokens are fine). | `labs-css.test.ts` |
| Glass recipes come from tokens: `backdrop-filter` only `var(--lb-blur-1\|2\|3\|scrim)` (always with `-webkit-`); `border-radius` only `var(--lb-r-*)`, 0, 50% or inherit; `box-shadow` parts only a `--lb-*` token (`--lb-hi`, `--lb-sh-1/2/3/lift`, `--lb-ring`…), `inset …`, a `0 0 0 …` ring, or a glow in `var(--ag)` / `var(--lb-*-glow)`; transition and animation durations only `var(--lb-d-*)`. | `labs-css.test.ts` |
| Never blur per item: blocks, day columns, day bars, buttons, chips, keys, segmented controls, the legend, the mark and the drag ghost have no backdrop-filter. Blur only chrome, L1 panels and L3 floating layers (≈ 10 on screen max, GLASS.md §11). | `labs-css.test.ts` |
| Don't add global CSS. If you must, use `:global(...)` and start the selector with `:root[data-labs]` (or `:where(:root[data-labs])`). | `labs-css.test.ts` |
| Corners are round, from the `--lb-r-*` scale (GLASS.md §3). Don't use Lucide or Life OS icons. Draw in SVG or use type. | `labs-css.test.ts` |
| Every `z-index` stays below 100 (Life OS overlays use 100 and up). Don't use `<dialog>`. Popovers, sheets and the command bar use `use:portal` to move into `#lb-layer`. | `labs-css.test.ts` |
| Never import from `src/lib/ui/*`, `src/features/shell/*` or the `idb.ts` writers. Life OS data is read through the store only. | review |
| Only two writes ever reach Life OS: `meridian.toggleDone(task)` (sets done or undone) and `meridian.addTask(parse)` / `meridian.makeTask(shelf)` (creates a task). Every other write goes to `lifeos-labs`. | `labs-data.test.ts`, `labs-store.test.ts` |
| Anything that would need AI, servers or sync appears as `<LbBoundary>` with "Not in this preview". Never ship a control that looks like it works but doesn't. | review |
| Times use 24-hour `hm()` and durations use `fmtDur()`. Figures are tabular (the default for `--lb-f-ui`). | review |
| Keyboard shortcuts go through `labsKeys.register()`. Never add a `window` or `document` keydown listener. | review |

The look stays the same in all seven Life OS looks. `tests/e2e/labs.mjs` enters Meridian from each look and checks
that the computed styles of h1/h2/p/a/kbd/svg/button, the page background and `body::before/::after` are **identical**.
Run it after `npm run build`: `node tests/e2e/labs.mjs`.

---

## 1. Ownership

| Builder | Owns (create and edit only these) | Mounted by |
|---|---|---|
| **Today** | `today/**` | `LabsApp` → `today/TodayPage.svelte` `{ date?: DateKey \| null }` (`#/labs/today[/<date>]`) |
| **Line: days** | `line/LinePage.svelte`, `line/days/**` | `LabsApp` → `LinePage { zoom, anchor }`. LinePage mounts `days/DaysView { anchor, days }` at zoom 1 (days = 1) and zoom 2 (days = `prefs.daysCount`) |
| **Line: zoom** | `line/zoom/**` | `LinePage` → `MonthZoom { anchor, onpick }`, `QuarterZoom { anchor, onpick }`, `YearRibbon { year, lens, onlens, onpick }` |
| **Shelf / Command / Timer** | `shelf/**`, `command/**`, `timer/**` | `ShelfPanel { onclose }` (docked beside the Line), `ShelfPage` (`#/labs/shelf`), `CommandBar { open, mode, onclose }` and `TimerPill { variant: 'bar' \| 'phone' }` (both mounted by LabsApp) |
| **Review / Rhythm / Dial** | `review/**`, `rhythm/**`, `dial/**` | `ReviewPage { arg? }` (`#/labs/review[/week\|<date>]`), `CloseDay { date }`, `CloseWeek { weekStart }`, `EnergyTap { compact? }`, `StatusMenu { date }`, `DayDial { date, size = 28, inverted?, label? }` |
| **Foundation** (shared; ask before you change anything) | `LabsApp.svelte`, `data/**`, `logic/**`, `ui/**`, `dnd.svelte.ts`, `keys.svelte.ts`, `entry.svelte.ts`, `fonts.ts`, `types.ts`, `CONTRACTS.md` | — |

You may replace a stub's body completely, but its **props are fixed** because other builders mount it with those
props. You can add more files inside your own folders. If you need a new pure function, add it in your folder (for
example `today/rail.ts`) and test it in `tests/unit/labs-<area>-*.test.ts`. Ask the foundation owner before you touch `logic/*`.

Cross-mounts:
- Today mounts `rhythm/EnergyTap`, `rhythm/StatusMenu`, `dial/DayDial`, `timer/TimerPill` and `ui/LbReflow`.
- Line mounts `shelf/ShelfPanel`, `dial/DayDial` and `ui/LbReflow`.
- Review mounts `dial/DayDial`.
- `TimerPill variant="bar"` goes in the desktop status bar, which Line or Today own as page chrome. `variant="phone"` is mounted once by LabsApp.

---

## 2. The store: `import { meridian } from '../data/store.svelte'`

There is one runes singleton. LabsApp calls `meridian.init()` on mount and `dispose()` on unmount. Read its fields directly; they are reactive.

### State
| Field | Meaning |
|---|---|
| `ready`, `loading`, `error`, `stale` | Load state. `stale` is set when another Meridian window wrote data, and LabsApp shows the Reload notice. |
| `nowMs`, `today: DateKey`, `nowMin` | Ticks every 15 s. Use these and never call `new Date()` in components. |
| `page: 'today'\|'line'\|'shelf'\|'review'`, `arg?` | Comes from the hash (`#/labs/<page>/<arg>`). Navigate with `meridian.go(page, arg?)`. |
| `zoom: 1..5`, `anchor: DateKey` | The Line's zoom level and anchor day. Change them with `setZoom` / `setAnchor`; the anchor also widens the loaded range. |
| `selection: string \| null` | The selected item id (Inspector). Change it with `select(id)`. |
| `commandOpen`, `commandMode` | Use `openCommand(mode)` and `closeCommand()`. |
| `sidePanel: 'shelf'\|'inspector'\|null`, `cheatOpen`, `aboutOpen` | UI toggles. |
| `prefs: LabsPrefs` | `wakeMin 400`, `sleepMin 1395`, `closeMin 1320`, `defaultCapacityMin 485`, `daysCount 7`, `lens`, `show`, `shelfSort`, `shelfDocked`, `yearLens`. Change them with `setPrefs(patch)`. |
| `life: LifeView \| null` | Life OS data over `[from, to]`: `items`, `lived`, `shelf` (task candidates), `habits`, `money`, `datedCount`, `wellness`, `workouts`, `notes`, `goals`, `focus`. |
| `placements`, `shelfItems`, `timers`, `rhythm`, `snapshots`, `dayTypes`, `sampleLoaded` | Meridian's own records. |
| `runningTimer`, `shelf` (Meridian Shelf items that are live), `offerSample`, `energy { curve, learned, taps }` | Derived values. |
| `lastReflow` (for Undo), `reflowDraft { date, result } \| null` | `reflowDraft` is set while `ui/LbReflow` is open. The Line draws original → proposed positions from it. |

### Reads (synchronous, reactive)
- `itemsOn(date)`, `item(id)`, `rhythmOn(date)`, `snapshotOn(date)`, `statusOn(date) → { status, since }`, `dayTypeOn(date)`, `capacityBaseOn(date)`.
- **`day(date): DayModel`** gives everything a day column or Day Sheet draws: `blocks: DayBlock[]` (each has `state`: lived, running, ahead-fixed, ahead-flexible, buffer, skipped or missed, plus `progress`, `drift`, `overrun`, `bracket`, `added`, `pressed` and `assumed`), `untimed`, `unplanned`, `capacity {capacityMin, plannedMin, livedMin, aheadMin, freeMin, overMin, over, fitPct, reason, fixedMin}`, `gaps`, `diff`, `running`, `next` and `skippedCount`.
- **`headlineOn(date): { lead, rest, template }`** is the "today in one line" sentence. It comes from templates and never from AI. Set `lead` in bold serif and `rest` in regular serif.
- `shelfAll()` returns Meridian Shelf items and Life OS task candidates (undated or overdue) as one list for the Shelf.
- `reflowPreview(date?)` is a pure preview, normally shown through `ui/LbReflow`.
- `async proof(days = 30): ProofRow[]` and `async echoes(date?, limit = 2): Echo[]` read Life OS history on demand. Load them in an `$effect` and cache them per day.
- `async yearSpans(year)` returns ribbon spans for the Year view.

### Writes (async, each refreshes the store before it resolves)
| Call | Writes to |
|---|---|
| `place(target: MItem \| ShelfItem, date, start, end) → boolean` and `move(item, date, start, end)` | Meridian placements (Life OS events are `movable: false`, and `place` returns false for them) |
| `unschedule(item)`, `setFlexible(item, b)`, `setSkipped(item, b)`, `setArea(item, a)` | Meridian placements |
| `toggleDone(item)` | **Life OS** for a task (`setTaskDone`, with a Z Undo toast). For any other item it records a Meridian lived mark. |
| `addTask(parse: ParseResult) → taskId` and `makeTask(shelf, dueDate?)` | **Life OS** `createTask`. The task's time goes into a Meridian placement. |
| `addShelf(raw \| '', extra?)`, `updateShelf(id, patch)`, `dropShelf(id)` | Meridian shelf |
| `commitPlan(date?, auto?)`, `closeDay(date, note)` | Meridian snapshots and rhythm (the plan freezes automatically on the first open after 04:00, `AUTO_COMMIT_AFTER` = 240) |
| `applyReflow(r)`, `undoReflow()` | Meridian placements (applying shows a toast with Z Undo) |
| `startTimer({ itemId, title, area })`, `stopTimer()` | Meridian timers (only one runs at a time) |
| `tapEnergy(level, at?)`, `setStatus(s, date?)`, `setDayType(date, id)`, `setMood`, `setSleep`, `saveDayType`, `deleteDayType` | Meridian rhythm and day types |
| `setPrefs(patch)`, `loadSample()`, `clearSample()`, `exportJson()`, `clearAll()` | Meridian |

Ids: an MItem id is `${sourceKind}:${sourceId}`. Repeating sources add `@date` (`routine:abc@2026-12-15`). A Shelf item id is `sh_…`.
Minutes count from local midnight (0–1440). `DateKey` is `YYYY-MM-DD`.

The data layer (`data/db.ts`) uses its own database, `lifeos-labs` v1, with these stores: placements, shelf, snapshots,
timers, rhythm, daytypes, prefs and meta. A migrations map is ready for v2. Writes are broadcast on `lifeos-labs-changes`.
When Life OS is reset or restored, the Meridian data is cleared on the next mount. Components never call `db.ts`;
they go through the store.

---

## 3. Pure logic (`logic/*`, all unit-tested)

| Module | Use it for |
|---|---|
| `time` | `hm`, `parseHM`, `fmtDur`, `fmtDrift`, `fmtRange`, `fmtMoney`, `snap/snapUp/snapDown` (SNAP = 15), `weekdayShort/Long`, `fmtDayShort`, `fmtDateMedium`, `sheetInfo` (sheet number), `isoWeek`, `mergeSpans`, `unionMinutes`, `overlapMin` |
| `day` | `buildDay` (the store calls this) and `departuresWindow(blocks, now)` for the phone departures board |
| `layout` | `layoutColumn(items, { origin, pxPerMin, minBoxPx = 22 })` returns lanes, pins and px positions for a day column |
| `capacity` | `capacity()` and `withExtra(c, addMin)` (gives the "day becomes 7h 30m of 8h 05m" text while dragging) |
| `gaps` | `freeGaps`, `fitsIn(gap, items, curve)`, `fitsToday(gaps, items)`, `firstSlot(gaps, dur)` (keyboard placement) |
| `energy` | `energyAt`, `meanEnergy`, `energySteps` (relief bands), `peakAndDip`, `isLowEnergySlot`, `snapToEnergy` |
| `reflow` | `reflow()` returns `{ moves, spills, toShelf, fixedCount, movedCount, totalSpillMin, overAfter, noop }` |
| `diff` | `diffPlan()` and `verdictLabel(row)`: kept, late, early, overran, short, moved, skipped, pending or added |
| `headline` | `headline()` and `closeHeadline(keptPct, biggest)` |
| `parse` | `parseLine(text, { today })` returns `ParseResult` with `tokens[]` (character ranges for underlines) and `becomes` (event, task, shelf, bill, energy or sleep) |
| `status` | `STATUS_LABEL`, `STATUS_EFFECT`, `capacityUnder`, `habitsPaused`, `overdueHidden` |
| `ribbon` | `ribbonCells` (96 cells per day as a `Uint8Array`), `quantize5`, `compressedPos/Minute` (night compression), `yearDates`, `monthOffsets` |
| `proof`, `echoes` | Day Sheet footer rows (use `meridian.proof()` / `meridian.echoes()`) |
| `areas` | `AREA_LABEL`, `AREA_LETTER`, `areaFromTag`, `inferArea`, `isHeavy` |

---

## 4. Shared UI (`ui/*`, finished; use them, don't fork them)

| Component | Props |
|---|---|
| `LbButton` | glass (GLASS.md §9.2): primary = accent gradient, outline = white glass, quiet = neutral fill, link = accent text. `variant 'primary'\|'outline'\|'quiet'\|'link'`, `size 'sm'\|'md'\|'lg'\|'touch'` (26 · 30 · 38 · 44), `key?` (shows a key cap), `disabled`, `href`, `type`, `title`, `label` (aria), `pressed`, `onclick`, children |
| `LbChip` | `muted`, `onclick`, `title`, `haspopup`, children |
| `LbInput` | `bind:value`, `label` (required, visible), `placeholder`, `type 'text'\|'search'\|'time'\|'number'`, `id`, `mono`, `oninput(v)`, `onkeydown`, `bind:inputEl` |
| `LbSegmented<T>` | `options [{ value, label, key?, disabled? }]`, `value`, `onchange(v)`, `label` (aria), `size 'md'\|'lg'\|'touch'` (28 · 30 · 36; a pill well whose white thumb glides to the value; radiogroup that moves with the arrow keys) |
| `LbKey` | `keys: string \| string[]`, `onInk` |
| `LbPopover` | `open`, `anchor`, `onclose`, `label`, `role 'dialog'\|'menu'`, `width = 280`, `align 'start'\|'end'`. It moves into `#lb-layer`, Esc closes it, focus returns to the anchor, and it closes when you click outside. |
| `LbBottomSheet` | `open`, `label`, `side 'bottom'\|'right'` (right gives the tablet drawer), `bind:detent 'peek'\|'half'\|'full'`, `detents`, `peek = 196` px, `modal?` (default: modal unless peeking), `aboveNav = true`, `onclose?` (Esc), `head?` snippet, children. Use it for the phone Inspector and Shelf and the tablet drawer. |
| `LbSheet` | `title = 'MERIDIAN'`, `meta`, `centre`/`right` snippets, `label`, children (the Day Sheet collar and frame) |
| `LbReflow` | `open`, `date`, `anchor`, `onclose`. This is the full Reflow preview: Enter accepts and Esc cancels, and it publishes `meridian.reflowDraft`. |
| `LbNotice` | `kind 'sample'\|'stale'`, children, `action?` snippet |
| `LbBoundary` | `text = 'Not in this preview'`, `reason?` (the only allowed way to show a feature that isn't built) |
| `LbLegend` | `planAt?`, `relief` (the glossary row) |
| `LbGlow` | `tone = 'accent' \| 'course' \| 'good' \| 'iris' \| 'area'`, `breathe?`, `spread = 1`, children: a soft halo behind hero content (GLASS.md §10.2) |
| `LbLiquid` | `value` (0..1), `plan?`, `kind = 'bar' \| 'ring'`, `size = 92` (ring), `thick = 10` (bar), `over?`, `label?` (adds role=meter), children (ring centre): liquid meters (§10.3) |
| `LbWave` | `points: [x, y][]` (0..1, y = 1 peak), `height?`, `line = true`, `label?`: the glowing energy wave (§10.4) |
| `LbMark` | `size = 22` (the dial mark) |
| `LbDragGhost` | No props. LabsApp mounts it once. It draws the lifted card while a drag is outside a day column. |
| `LbToast` + `lbToast.show(text, action?, ms?)` | Use one toast at a time; Undo actions go through `lbToast` (Z runs the action). |
| `LbAppBar`, `LbAbout` | Shell parts that LabsApp mounts. |
| `use:glide` (`ui/glide.ts`) | `{ sel, key }`: writes the selected child's offset/width as `--gx`/`--gw`/`--go` on a pill track, so a `.lb-thumb` child glides to it (tabs, dock, LbSegmented). |
| `use:portal` (`ui/portal.ts`) | Moves an element into `#lb-layer` (inside `.lb-root`, so the tokens apply). |

Area colour: put the class `lb-a-<area>` on any element and it sets `--a` (text-safe accent), `--at` (light tint), `--ap` (lived tint), `--ag` (glow) and `--ae` (edge) for that element and its children. Block states follow GLASS.md §6.

---

## 5. Keyboard: `import { labsKeys } from '../keys.svelte'`

```ts
$effect(() => labsKeys.register([
  { key: 'Enter', label: 'Open', run: () => open() },
  { key: 'ArrowUp', when: () => !!sel, run: () => nudge(-15) },
  { key: 'Escape', allowInInput: true, run: () => close() },   // return false to fall through
]));
```
- The layer registered last wins, so an open popover shadows the page underneath it. Unregister by returning the function from `$effect`.
- Bindings: `mod` (Ctrl or ⌘), `shift`, `allowInInput`, `when`, `label` (a binding with a label appears in the `?` cheat sheet).
- Chords: write them as `'g t'`. `'g *'` is the fallback for any other key after G. LabsApp already binds `g t/l/s/r`.
- LabsApp binds: Ctrl K (command), N (add), `/` (search), P (set the plan), C (Review), `?` (cheat sheet), Ctrl Shift L (exit) and Esc (clear selection). **Esc never exits Meridian.**
- Life OS's global shortcuts never fire inside Meridian, because the listener stops propagation before the event reaches `window`.

## 6. Drag and drop: `import { draggable, dropTarget, labsDnd, minuteAtY } from '../dnd.svelte'`

- `use:draggable={{ payload: () => DragPayload, disabled? }}`. The payload is `{ kind: 'shelf', shelfId, title, area, durationMin }` or `{ kind: 'item', itemId, title, area, durationMin, grabOffsetMin, from }`. A drag starts after 4 px of movement, so clicks still work. It uses pointer events only, so touch works too.
- `use:dropTarget={{ id, accepts?, hover(p, x, y, rect) → DropHint | null, drop(p, hint), leave? }}`. **Day columns use the id `day:<date>`** and the Shelf uses `shelf`. `LbDragGhost` hides while the pointer is over a `day:` target, because the column draws its own lifted card and the landing shadow there.
- `minuteAtY(y, rect, origin, pxPerMin, grabOffsetMin)` returns a minute snapped to 15.
- During a drag, `labsDnd.active`, `.pointer`, `.hint` and `.overId` are reactive. Esc cancels. Run `meridian.place()` / `move()` inside `drop`.

## 7. Type and tokens (defined on `.lb-root` in `LabsApp.svelte`; full spec: `docs/labs/GLASS.md`)

- Face: `--lb-f-ui` = "Meridian UI", which is Inter (opsz + wght axes, the file Life OS already bundles for Glass, so 0 extra bytes). `--lb-f-voice` is the same family (use weight 500–650 for voice). `--lb-f-key` is Almanac Mono (key caps). Figures are tabular.
- Sky: `--lb-bg`, `--lb-sky-base`, `--lb-sky-glint`, `--lb-sky-1..5` (drawn once by LabsApp's `.lb-sky`: a pastel aurora of five slowly drifting blobs, frozen under reduced motion; never paint a page colour of your own, and never animate it).
- Ink: `--lb-ink/-2/-3` (text), `--lb-ink-4` (decoration only), `--lb-on-accent`, `--lb-spec/-2` (white speculars).
- Glass (clear by design, GLASS.md §3): `--lb-glass-1` (L1 panels), `--lb-glass-2` (L2 cards/rows), `--lb-glass-3` (L3 popovers/sheets), `--lb-glass-bar`, `--lb-glass-thumb`, `--lb-glass-solid`; `--lb-gloss` (layer it first: `background: var(--lb-gloss), var(--lb-glass-1)`); `--lb-fill-1/2/3` (wells, hover, pressed); `--lb-edge/-2/-3/-ink`, `--lb-hi`, `--lb-hi-soft`; the stacks `--lb-sh-glass-1/2/3`; `--lb-scrim`; `--lb-blur-1/2/3/scrim`.
- Creative kit (GLASS.md §10): classes `lb-iris` (prismatic rim), `lb-sheen` (hover sweep), `lb-breathe`, `lb-float`; components `ui/LbGlow`, `ui/LbLiquid` (bar/ring meters), `ui/LbWave` (energy wave); tokens `--lb-iris/-conic/-glow/-w`, `--lb-sheen`, `--lb-liquid-1/2/3`, `--lb-liquid/-a/-hi/-glow/-plan/-track`, `--lb-wave-1/2/3/-line/-glow`, `--lb-good-glow`.
- Depth and shape: `--lb-sh-1/2/3/lift`, `--lb-r-xs/sm/md/lg/xl/2xl/pill`, `--lb-s1..s7`, `--lb-gap`.
- Colour: `--lb-accent`, `-ink`, `-2`, `-t`, `-p`, `-glow`, `-fill`; `--lb-course` (+ `-t`, `-p`, `-glow`) for over capacity and plan drift only; `--lb-good/-t`; `--lb-focus`, `--lb-ring`; `--lb-relief-1..5/-edge/-ink`, `--lb-sleep`; `--lb-a-<area>` + `-t/-p/-g/-e`.
- Legacy names still work with glass values: `--lb-page` (nearly opaque frosted), `--lb-page-2/-3` (hover/pressed fills), `--lb-sheet` (white glass), `--lb-rule/-2` (translucent hairlines), `--lb-shadow-lift/-float/-float-l`. Prefer the new names in new code.
- Motion: `--lb-d-flap/snap/hover/step/needle/zoom/panel/sheet/tween/print/sheen/breathe/wave/drift` with `--lb-ease`, `--lb-ease-out`, `--lb-ease-in`, `--lb-ease-inout`, `--lb-ease-spring` (a small overshoot) and `--lb-ease-detent`, `--lb-press` (.97) and `--lb-lift` (−2px). All are 0 / neutral under reduced motion, so always animate with them.
- Reduced transparency (`prefers-reduced-transparency`) and browsers without backdrop-filter get solid tints automatically.
- Type scale: `--lb-t-date`, `-fig-l/m/s`, `-voice`, `-voice-s`, `-echo`, `-title`, `-h`, `-body`, `-row`, `-meta`, `-caps`, `-key`, with `--lb-track-display/-title/-caps`. Use them as `font: 600 var(--lb-t-title) var(--lb-f-ui)`.
- Hooks on the guarded reset: `--lb-h-color`, `--lb-h-weight` and `--lb-h-track` for headings, and `--lb-u-thick` and `--lb-u-offset` for link underlines. Links inherit ink. Focus is a 2px `--lb-focus` outline that follows each control's radius.

## 8. Sample data and limits

- `offerSample` is true when Life OS has fewer than 20 dated things in range. The sample is only stored in `lifeos-labs`. It is labelled ("Sample week. Nothing here is yours") and `clearSample()` removes it in one click. Sample MItems have `sample: true`, so you can show a "SAMPLE" collar.
- The footer note reads "Preview — Meridian data is stored separately on this device and is not part of Life OS backups". Export and Clear are in About (the Preview tag).
- Not in this preview (show `LbBoundary`): AI planning, calendar sync, sharing, and any server feature.
