# Meridian — Glass visual spec (replaces the "Survey" look)

The user's verdict on the first build: the features and structure are fine but the look is not. We are making it **glass, all the way through, with smooth motion**. Every feature, interaction, keyboard shortcut, data flow, layout and piece of information stays the same. What changes is surfaces, colour, type, radius, depth, spacing rhythm and motion.

The old Survey look is **retired completely**: square corners, paper, hairline map rules, hatching, condensed technical type, and the ban on blur and gradients. Don't bring any of it back.

The target is visionOS / iOS-widget glass. Picture a soft, luminous coloured sky with frosted translucent panels floating over it. Those panels have generous round corners, calm Inter type and soft layered depth. Life areas show as luminous tints, and everything moves on eased springs.

The tokens live on `.lb-root` in `src/features/labs/LabsApp.svelte`. The rules are enforced by `tests/unit/labs-css.test.ts`.

---

## 1. Principles

1. **The sky is the only colour field.** Panels never set a page colour of their own. Content sits on glass, and glass sits on the sky.
2. **Three depths of glass:**
   - **L1** panels sit on the sky.
   - **L2** cards and rows sit inside panels and have no blur.
   - **L3** covers popovers, sheets, the command bar and toasts, which float over content.
   Chrome (the app bar and dock) is its own bar glass.
3. **Glass needs tint, not just blur.** Text always sits on a fill of at least 50%, so contrast stays AA (body ink ≥ 4.5:1 on the worst sky patch).
4. **Blur only where something scrolls or floats underneath.** Blocks, chips, rows and buttons are tinted glass with **no** backdrop-filter. See the budget in §11.
5. **Colour means something.** Area tints show what a block is. One accent (indigo) marks interaction. One signal colour (`--lb-course`, rose) means over capacity or drift from the plan, and only that.
6. **Motion is calm and quick.** Use ease-out and soft springs, and never bounce more than about 4%. Every duration is a `--lb-d-*` token, and they all become 0 under reduced motion.

## 2. The sky (backdrop)

`<div class="lb-sky">` is the first child of `.lb-root`. It is `position: fixed; inset: 0; z-index: -1`, and `.lb-root` has `isolation: isolate`. It paints four soft radial colour fields over `--lb-bg`.

It is **static**: never animate it, because every backdrop-filter re-samples it. Because it has no detail, glass that sits directly on it looks the same with or without blur. That keeps fades and the reduced-transparency mode cheap.

| | base `--lb-bg` | field 1 (top-left) | field 2 (top-right) | field 3 (bottom-right) | field 4 (bottom-left) |
|---|---|---|---|---|---|
| Day | `#E8ECF6` | periwinkle `rgba(108,140,255,.62)` | peach `rgba(255,164,132,.56)` | mint `rgba(92,206,176,.48)` | lilac `rgba(184,144,255,.50)` |
| Night | `#070B16` | indigo `rgba(64,84,230,.46)` | magenta `rgba(190,60,150,.30)` | teal `rgba(16,140,150,.32)` | violet `rgba(112,72,220,.34)` |

The `<html>` background while Meridian is mounted is the same base (`#E8ECF6` / `#070B16`, guarded reset).

## 3. Tokens

All tokens are defined on `.lb-root`. Old names are kept with glass values, so unrestyled code keeps working.

### Ink
- `--lb-ink` is the main text (`#0F172A` by day, `#EEF2FA` at night).
- `--lb-ink-2` is secondary and `--lb-ink-3` is meta. Both are AA on glass.
- `--lb-ink-4` is **decoration only** (ticks, disabled), at 2.6:1.
- `--lb-on-accent` is the text on accent fills.
- `--lb-spec` / `--lb-spec-2` are white speculars, the same by day and night.

### Glass fills (materials)
| Token | Use | Day | Night |
|---|---|---|---|
| `--lb-glass-1` | **L1** page panels (Day Sheet, Line frame, Shelf panel, Review cards) | white .52 | `rgba(30,38,62,.56)` |
| `--lb-glass-2` | **L2** cards and rows inside a panel; secondary buttons; notices | white .58 | white .06 |
| `--lb-glass-3` | **L3** popovers, sheets, command bar, toast, dock, drag ghost | `rgba(248,250,255,.80)` | `rgba(26,32,52,.80)` |
| `--lb-glass-bar` | app bar, phone top bar, sticky status bars | .64 | .62 |
| `--lb-glass-thumb` | selected segment / tab thumb, hovered secondary button, focused input | white .94 | white .17 |
| `--lb-glass-solid` | an opaque glass colour, for the rare surface that must hide what is under it | `#F7F8FC` | `#161C2E` |
| `--lb-fill-1/2/3` | neutral translucent wells, tracks, hover (2) and pressed (3) | ink .045 / .075 / .12 | white .06 / .10 / .15 |
| `--lb-scrim` | the modal veil | | |

Legacy names:
- `--lb-sheet` is an L2-ish white .60.
- `--lb-page` is a nearly opaque frosted fill .84, for sticky elements that have no blur.
- `--lb-page-2` and `--lb-page-3` are hover and pressed fills.
- `--lb-rule` and `--lb-rule-2` are translucent hairlines.

### Edges and highlights
- `--lb-edge` is the light rim (white .78 by day).
- `--lb-edge-2` is the hairline where glass meets glass or where a well is cut (ink .09).
- `--lb-edge-3` is a stronger hairline for dashed outlines.
- `--lb-hi` is the full inner highlight: a 1px top specular plus a faint white inner ring. Put it first in a glass `box-shadow`.
- `--lb-hi-soft` is only the top specular, for small things.

### Blur (`backdrop-filter` may ONLY take these)
- `--lb-blur-1` is `blur(26px) saturate(170%)`, for L1 panels.
- `--lb-blur-2` is `blur(20px) saturate(180%)`, for bars.
- `--lb-blur-3` is `blur(34px) saturate(190%)`, for L3.
- `--lb-blur-scrim` is `blur(6px)`, for the modal scrim.

Always write `-webkit-backdrop-filter: var(--lb-blur-N); backdrop-filter: var(--lb-blur-N);`. All four become `none` under reduced transparency.

### Shadows
| Token | Use |
|---|---|
| `--lb-sh-1` | controls, chips, small cards |
| `--lb-sh-2` | L1 panels, hovered buttons |
| `--lb-sh-3` | L3 floating surfaces |
| `--lb-sh-lift` | dragged or lifted things |

Coloured glows are allowed only in the area or accent colour: `0 6px 16px -6px var(--ag)`, `var(--lb-accent-glow)`, `var(--lb-course-glow)`. Legacy `--lb-shadow-lift/-float/-float-l` map to `sh-lift` / `sh-3`.

The standard glass box-shadow stack is:
- **L1:** `var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2)`
- **L3:** the same stack with `var(--lb-sh-3)`
- **L2 card:** `var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2)`, plus `var(--lb-sh-1)` when it is interactive

### Radius (`border-radius` may only be these, 0, 50% or inherit)
| Token | Size | Use |
|---|---|---|
| `--lb-r-xs` | 5 | key caps, swatches, tiny tags |
| `--lb-r-sm` | 8 | Line blocks, menu rows, sm buttons |
| `--lb-r-md` | 12 | buttons, inputs, list cards |
| `--lb-r-lg` | 16 | cards, notices, toast, phone panels |
| `--lb-r-xl` | 22 | L1 panels, popovers, drawer |
| `--lb-r-2xl` | 28 | phone sheets, big hero panels |
| `--lb-r-pill` | 999px | chips, tracks, tab thumbs, dock, tags |

Nested corners are concentric: inner radius = outer radius − padding (for example a panel at xl with 8 padding holds lg children).

### Spacing
- `--lb-s1..s7` are 4 · 8 · 12 · 16 · 24 · 32 · 48.
- `--lb-gap` (14, or 10 on phone) is the gap between sibling panels or cards.
- Panels pad 20–22 on desktop and 14 on phone. Rows are at least 28 high on desktop and 44 on phone.

### Accent and signal
- `--lb-accent` is the indigo brand colour.
- `--lb-accent-ink` is the text-safe accent for links and selected text.
- `--lb-accent-2` is lighter.
- `--lb-accent-t` (tint), `--lb-accent-p` (pressed or selected tint), `--lb-accent-glow`.
- `--lb-accent-fill` is the primary-button gradient.
- `--lb-course` (rose, text-safe), `-t`, `-p`, `-glow` mean over capacity and plan drift **only**.
- `--lb-good` / `--lb-good-t` mean positive or kept.
- `--lb-focus` is the focus outline colour and `--lb-ring` is the focus glow ring (`box-shadow`).

### Energy and sleep
- `--lb-relief-1..5` is a translucent amber ramp (calm to peak).
- `--lb-relief-edge` is the top edge of the relief and `--lb-relief-ink` is its text.
- `--lb-sleep` is the night band tint.

## 4. Type

There is one family, **"Meridian UI"**: Inter with its optical-size and weight axes (`fonts.ts`). It is the same file Life OS already ships for the Glass look, so it adds **0 bytes**. The old Barlow and Source Serif files and packages are removed.

- `--lb-f-voice` is now the same family. Give "voice" text (headline, echoes, notes) weight 500–600 and `--lb-track-title`, not a different face.
- `--lb-f-key` is Almanac Mono (JetBrains Mono), for key caps only.
- Figures are tabular everywhere (`"tnum"`, set on root).

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `--lb-t-date` | 50/1.02 (34 phone) | 600–650, `--lb-track-display` | the day name |
| `--lb-t-fig-l / m / s` | 38 / 30 / 22 | 500–600, tracking −.02em | big figures (Fit %, the clock, $) |
| `--lb-t-voice` | 21/1.32 | 500, lead 650 | the headline |
| `--lb-t-voice-s` | 17/1.36 | | |
| `--lb-t-echo` | 14/1.45 | 400–500 | |
| `--lb-t-title` | 15/1.3 | 600, `--lb-track-title` | section titles |
| `--lb-t-h` | 13/1.3 | 600 | card heads |
| `--lb-t-body` | 13/1.45 | | body |
| `--lb-t-row` | 12.5/1.35 | | rows |
| `--lb-t-meta` | 11.5/1.3 | ink-3 | meta |
| `--lb-t-caps` | 11 | 600, uppercase | rarely: collar labels only |

Prefer sentence case. Glass reads calmer without uppercase eyebrows.

## 5. Life areas

`.lb-a-<area>` (work, body, money, home, mind, buffer) exposes these on the element:

| Variable | Meaning |
|---|---|
| `--a` | the text-safe accent (bars, outlines, labels), ≥ 4.4:1 on glass |
| `--at` | light tint, around 11% |
| `--ap` | lived tint, around 22% |
| `--ag` | glow, for coloured shadows |
| `--ae` | edge, for outlined glass |

| Area | Day `--a` | Night `--a` |
|---|---|---|
| work | `#2A5BDB` blue | `#86A9FF` |
| body | `#0A7353` green | `#5BD8AE` |
| money | `#9A5800` amber | `#FFBA55` |
| home | `#BE3A2F` coral | `#FF9183` |
| mind | `#6E45D6` violet | `#BBA4FF` |
| buffer | `#5E6A80` slate | `#A3ADBF` |

Text on any tint is `--lb-ink`. **Never** put white text on area colours.

## 6. Block grammar (redesigned for glass)

Line blocks, Day Strip blocks and departures glyphs all use this. They are tinted glass with **no blur**, radius `--lb-r-sm` (`--lb-r-xs` when under 22px tall).

| State | Recipe |
|---|---|
| **lived** | `background: var(--ap)`; `box-shadow: inset 3px 0 0 var(--a), var(--lb-hi-soft)`; title ink 600 |
| **running** | lived, plus `0 0 0 1px var(--ae), 0 6px 18px -6px var(--ag)`; a soft breathing glow on `--lb-d-tween` (static under reduced motion) |
| **ahead-fixed** | `background: var(--lb-glass-thumb)` (white glass); `box-shadow: inset 0 0 0 1px var(--ae), inset 3px 0 0 var(--a), var(--lb-sh-1)` |
| **ahead-flexible** | `background: var(--at)`; `border: 1px dashed var(--ae)`; no shadow; title ink-2 |
| **buffer** (commute) | `background: var(--lb-fill-1)`; `border: 1px dotted var(--lb-edge-3)`; ink-3 |
| **skipped / missed** | transparent; `1px dotted var(--lb-ink-4)`; title ink-3 with `line-through` |
| **free gap** | `var(--lb-fill-1)` at `--lb-r-sm` with a centred meta label, or nothing |
| **plan line / drift** | one colour, `--lb-course`: a 2–3px rounded bar with `0 0 6px var(--lb-course-glow)`. Drift chips (+10, −5): `--lb-course-t` pill, course text |
| **now needle** | a 2px `--lb-course` line with a 10px dot ringed `0 0 0 4px var(--lb-course-t)`; the time label is a course pill |
| **selected** | `outline: 2px solid var(--lb-focus); outline-offset: 1px` and lift `var(--lb-sh-lift)` |
| **dragging** | `--lb-glass-3`, `--lb-sh-lift`, area glow, `rotate(-1.5deg) scale(1.02)` (none under reduced motion) |

`LbLegend` draws this grammar in miniature.

## 7. States and focus

- **Hover:**
  - Interactive glass brightens one step (`glass-2` → `glass-thumb`, or `fill-1` → `fill-2`), lifts `translateY(var(--lb-lift))` and grows its shadow (sh-1 → sh-2).
  - Rows only get the fill.
- **Press:** `transform: scale(var(--lb-press))` (.97) and the shadow drops.
- **Selected or current:**
  - In a track, use a white glass thumb that glides (`ui/glide.ts`).
  - In lists, use the `--lb-accent-t` fill with `--lb-accent-ink` text.
- **Disabled:** `--lb-fill-1` with ink-4, no shadow, no lift.
- **Focus:**
  - The guarded reset gives every focusable element `outline: 2px solid var(--lb-focus); outline-offset: 2px`. The outline follows the element's radius and leaves box shadows alone.
  - Inputs and wells use `box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring)` with a `--lb-glass-thumb` fill.

## 8. Motion

| Token | Value | Use |
|---|---|---|
| `--lb-ease` | `cubic-bezier(.2,.8,.2,1)` | general |
| `--lb-ease-out` | `(.16,1,.3,1)` | entrances and slides |
| `--lb-ease-in` | | exits |
| `--lb-ease-spring` (`= --lb-ease-detent`) | `(.34,1.32,.64,1)` | thumbs, popovers, toasts, detents |
| `--lb-d-flap` | 90 | |
| `--lb-d-snap` | 120 | press |
| `--lb-d-hover` | 160 | |
| `--lb-d-step` | 180 | |
| `--lb-d-needle` | 260 | |
| `--lb-d-zoom` | 280 | zoom-level crossfade |
| `--lb-d-panel` | 300 | popover, page fade, thumb glide |
| `--lb-d-sheet` | 420 | sheets and drawers |
| `--lb-d-tween` | 520 | number tweens, breathing glow |
| `--lb-d-print` | 600 | |
| `--lb-press` | .97 | |
| `--lb-lift` | −1px | |

All of these are 0 (press 1, lift 0) under `prefers-reduced-motion` and Life OS's `data-reduce-motion`. **Durations must never be literals** (the test enforces this).

Recipes:
- **Page change:** `.lb-view` fades up 6px (`--lb-d-panel`, ease-out). LabsApp does this already.
- **Zoom change (Line 1–5):** crossfade plus a 0.98 → 1 scale of the new zoom on `--lb-d-zoom`. Don't animate layout.
- **Popover:** scale .96 → 1 plus a fade from the anchor side, on a spring. It closes instantly (so e2e and keyboard users never wait).
- **Sheet:** slides up on `--lb-d-sheet` ease-out. Detent changes glide on height with the spring. The scrim fades.
- **Toast:** springs up 12px.
- **Number tweens:** tween figures over `--lb-d-tween`. Read the duration with `getComputedStyle(el).getPropertyValue('--lb-d-tween')`, so it is 0 under reduced motion.
- **Animate only** transform, opacity, background-color, box-shadow and color. Never animate the sky or anything under a blur every frame.

## 9. Components

### 9.1 Chrome (foundation, done)
- **App bar:** 48 high, `--lb-glass-bar` with `--lb-blur-2`, a bottom hairline and sh-1. It holds:
  - the mark (an accent orb);
  - "Meridian" at 15/650 with a pill "Preview" tag in accent tint;
  - the **tab track**: a pill well with a gliding white thumb;
  - the command field: a pill well with a search glyph and caps;
  - the timer pill;
  - Exit, a white glass pill.
- **Phone:** a 44-high frosted top bar. The bottom nav is a **floating glass capsule dock** (`--lb-glass-3` with blur-3, 56 high, 10 off the sides, inside the reserved 62 + safe-area band) with a gliding accent-tint thumb.
- **Notices:** L2 glass strips (`--lb-r-lg`, sh-1) with a status dot, inside 10/24 padding under the bar. The sample notice has an accent tint.
- **Footer note:** ink-3 meta, no rule. "? All keys" is a fill-1 pill.

### 9.2 Controls (`ui/`, done)
| Control | Recipe |
|---|---|
| `LbButton` (md 30, sm 26, lg 38, touch 44, radius md) | **primary**: the accent gradient, a specular top edge and an accent glow. **outline**: white L2 glass with the hairline and sh-1. **quiet**: fill-1. **link**: accent-ink text, underline on hover. **pressed**: accent tint |
| `LbChip` | 26-high glass pill; muted = fill-1 |
| `LbInput` | a fill-1 well (radius md); focus turns it into the white thumb with an accent ring |
| `LbSegmented` | a pill well with a gliding white thumb (md 28, lg 30, touch 36) |
| `LbKey` | a fill-1 cap, radius xs, with a hairline and bottom lip; `onInk` makes it translucent white on accent fills |

### 9.3 Floating (done)
- `LbPopover`: L3 (`--lb-r-xl`, 28 on phone), with menu rows inset 6px at `--lb-r-sm`.
- `LbBottomSheet`:
  - On phone it is L3 at `--lb-r-2xl`, 6 off the sides, with a 38×5 pill handle and a blurred scrim.
  - On tablet it is a right-hand drawer floating 8px inside the window at `--lb-r-xl`.
- `LbToast`: an L3 capsule with an accent-tint Undo.
- `LbReflow`: L3 content with fill-1 lists and a course-tint "over by" callout.

### 9.4 Panels
- `LbSheet` (Day Sheet) is an **L1 panel** (`--lb-r-xl`, blur-1, sh-2) with padding 20/22 and a quiet collar above a hairline.
- Use the same recipe for every page-level panel. Each restyler applies it in their folder:
  - Line frame
  - Shelf panel
  - Review cards
  - Rhythm
  - Month / Quarter / Year

### 9.5 Labels
- `LbBoundary` is a dashed neutral pill.
- `LbLegend` is the block grammar in miniature.
- `LbMark` is the accent orb.

### 9.6 Drag and toast
- `LbDragGhost` is a glass-3 card **without blur** (it moves every frame), with an area accent edge, sh-lift and an area glow.

### 9.7 Screens (for the folder restylers)
- **Today** (`today/**`): the Day Sheet is one L1 panel (or a grid of L1 panels with `--lb-gap`).
  - **Header:**
    - The date is at `--lb-t-date` 650.
    - The headline lead is 650 and the rest 500 ink-2.
    - Fit % uses `--lb-t-fig-l`, with a **rounded pill progress bar**: a fill-2 track, the lived segment in ink or accent, planned in `--lb-accent-p` and free as track.
    - Day-type and status chips are `LbChip`s or glass pills.
  - **Day Strip:**
    - The relief is a soft amber ramp with rounded tops.
    - Blocks follow §6.
    - The plan line and needle are course.
    - Hour ticks are fill-3 hairlines.
  - **Departures** is a list of L2 rows: rounded `--lb-r-md` and hover fill. The area letter glyph becomes a 20px rounded-xs tint square (`--ap` fill, `--a` letter). The done tick is a round glass checkbox (accent fill when checked).
  - **Time / Money / Body / Carried / Proof / Goal / Echoes** are L2 cards inside the sheet (or small L1 panels), each with a 15/600 title, meta at ink-3 and rows separated by `--lb-rule-2`. Progress bars are rounded pills. Echoes are 14/1.45 ink in `--lb-f-voice` 500.
- **Line Day and Days** (`line/LinePage`, `line/days/**`):
  - The whole Line is one L1 frame below the bar, with an 8–12px gutter from the window edges.
  - The day headers are a glass-bar sticky row. The today column gets a faint `--lb-accent-t` wash, and its header date is an accent pill.
  - The hour grid uses `--lb-rule-2` hairlines, with every other hour in fill-1.
  - Blocks follow §6 (radius sm, 2px inset from column edges, gap 2).
  - The status bar is glass-bar, holding `LbKey` caps.
  - The Inspector and Shelf panel are L1 or L3 side panels (`--lb-r-xl`, floating 8px).
  - The capacity bar under each day is a rounded pill. Over capacity is course.
- **Month / Quarter / Year** (`line/zoom/**`):
  - Month and quarter are L1 frames, with day cells as L2 tiles (`--lb-r-md`) and today as an accent ring.
  - The year ribbon is rounded and its loupe is L3.
  - Zoom changes crossfade (§8).
- **Shelf / Command / Timer:**
  - Shelf items are L2 rows. The command bar is L3 at radius xl with a blurred scrim. The timer pill is a glass pill.
  - Running state: a course dot that gently pulses, with a fig-s clock.
  - The phone timer is a floating L3 capsule above the dock.
- **Review / Close / Rhythm / Dial:**
  - Review is L1 panels in a grid.
  - Compare strips use §6.
  - The ledger is L2 rows.
  - CloseDay's note is an `LbInput`-style well, and its primary action is `LbButton primary lg`.
  - Rhythm energy squares become rounded-xs tint cells on the relief ramp. The status menu is L3 rows.
  - The Day Dial is a glass ring: a fill-2 track with area-coloured arcs, a course needle and a soft inner highlight.

## 10. Reduced transparency, contrast, fallbacks

- `@media (prefers-reduced-transparency: reduce)` sets every `--lb-blur-*` to `none` and makes the glass fills nearly solid (day and night).
- `@supports not (backdrop-filter)` makes the fills almost opaque.
- Body text uses ink or ink-2 on a ≥ 50% fill. ink-3 is for meta only, and ink-4 is never text.
- Course and area `--a` colours are text-safe at ≥ 4.2:1 on the worst sky patch. Use them at 600 weight when they carry text.

## 11. Performance: the blur budget

- At most about **10 blurred layers** on screen. Blur goes on the app bar, L1 panels (a few), and L3 popovers, sheets, the command bar and the toast.
- **Never blur per item.** Blocks, columns, day bars, chips, keys, buttons, the drag ghost, legend swatches and the mark must not use backdrop-filter (tested).
- Sticky elements inside a scroller that need to hide what is under them use `--lb-glass-bar` with blur-2 (one per scroller), or the opaque-ish `--lb-page`.
- Never animate an element that has a backdrop-filter in a way that changes its size every frame (use transform), and never animate the sky.

## 12. Test-enforced rules (`tests/unit/labs-css.test.ts`)

- **Isolation:**
  - every global selector is guarded by `:root[data-labs]`;
  - every class is `lb-`;
  - nothing writes data-theme, data-style or classes on `<html>`;
  - Meridian uses its own database, and Life OS writes go through the adapter only;
  - z-index stays below 100.
- **No** Lucide icons, `<dialog>` or global key handlers.
- **Colour:** no hex, `rgb()`, `hsl()`, `oklch()` or named colours outside the LabsApp token block.
- **Recipes:**
  - `backdrop-filter` is `var(--lb-blur-*)` only.
  - `border-radius` parts are `var(--lb-r-*)`, 0, 50% or inherit.
  - `box-shadow` parts are a `--lb-*` token, `inset …`, a `0 0 0` ring, or an area or accent glow.
  - Transitions and animations use `--lb-d-*` durations only.
- **No blur on per-item components** (the list in §11).
- **Tokens:** LabsApp defines the glass, motion and fallback tokens. Every `--lb-blur-*` is `none` under reduced transparency, and every `--lb-d-*` is 0 under both reduced-motion switches.
- **Fonts:** Meridian's font files are files Life OS already bundles, within the 140 KB budget. `scripts/check-singlefile.mjs` also checks that the font is inlined exactly once.
