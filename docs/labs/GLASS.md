# Meridian — Glass visual spec, v2: light, clear and creative

The user's verdict on the first build: the features and structure are fine but the look is not. We made it **glass, all the way through, with smooth motion**. Every feature, interaction, keyboard shortcut, data flow, layout and piece of information stays the same. What changes is surfaces, colour, type, radius, depth, spacing rhythm and motion.

The user saw the first glass pass (smoked, mostly flat panels) and asked for it to be **more transparent, lighter and more creative**. This v2 spec is the answer. It replaces v1. The rules are:

- **Clear.** You can see the colourful sky through every panel. Use low tint, strong blur and saturation, a bright specular edge and a soft inner glow. Never put a big opaque slab on the page.
- **Light.** The primary look is light, airy and luminous: a pastel aurora under white frosted glass, with dark ink text. Night (`prefers-color-scheme: dark`) is lighter too. It is deep indigo and teal glass, never near-black.
- **Creative.** Give it personality with restraint:
  - a drifting, breathing backdrop;
  - prismatic (iris) edges on key surfaces;
  - glass capsules;
  - glowing life-area colours;
  - sheen sweeps, presses and springs;
  - liquid meters and a glowing energy wave in place of flat steps.

The old Survey look is **retired completely**: square corners, paper, hairline map rules, hatching and condensed technical type. Don't bring any of it back.

The tokens live on `.lb-root` in `src/features/labs/LabsApp.svelte`. The creative kit is in `src/features/labs/ui/` (§10). The rules are enforced by `tests/unit/labs-css.test.ts`.

---

## 1. Principles

1. **The sky is the only colour field.** Panels never paint a page colour of their own. Content sits on glass, and glass sits on the sky. The sky must be *visible* through L1 panels: if a screen looks white, your tint is too high.
2. **Three depths of glass:**
   - **L1** panels float on the sky (blur).
   - **L2** cards and rows sit inside panels (no blur, clear white tint).
   - **L3** covers popovers, sheets, the command bar and toasts. These float over content, so they carry **more tint** (they must hide the text beneath).
   Chrome (the app bar and dock) is clear bar glass.
3. **Readable first.** Text sits on a tint (not only blur), so contrast stays AA: body ink ≥ 4.5:1 on the worst sky patch. In day the sky is pastel (high lightness), so dark ink always wins. At night the glass is indigo-tinted, so light ink wins. Where text sits directly over a busy area (labels over blocks, figures over meters), give it a pill or a tint behind it.
4. **Blur only where something scrolls or floats underneath.** Blocks, chips, rows, buttons and meters are tinted glass with **no** backdrop-filter. The budget is in §12.
5. **Colour means something.**
   - Area tints show what a block is.
   - One accent (violet-indigo) marks interaction.
   - One signal colour (`--lb-course`, rose) means over capacity or drift from the plan, and only that.
   - The iris (prismatic) gradient is **decoration for a few key surfaces**: the active tab thumb, the mark, the Fit meter, the now pill, and a hero panel. Don't use it for meaning.
6. **Motion is smooth and a little playful.** Use ease-out and springs (a small overshoot is fine for thumbs, popovers, sheets and toasts), plus a slow drift and breathing. Every duration is a `--lb-d-*` token, and they all become 0 under reduced motion.

## 2. The sky (backdrop)

LabsApp renders `<div class="lb-sky">` as the first child of `.lb-root`. It is `position: fixed; inset: 0; z-index: -1; contain: strict`, and `.lb-root` has `isolation: isolate`.

It paints:
1. a top glint, `--lb-sky-glint`;
2. a soft base gradient, `--lb-sky-base`;
3. **five colour blobs** (`.lb-blob`, radial gradients, no filter).

The blobs **drift and breathe** on `transform` only (`translate3d` + `scale`), on `--lb-d-drift` (≈ 46 s a leg, each blob at a different multiple, alternating). They are composited layers (`will-change: transform`). Under both reduced-motion switches they stop (`animation: none`). Nothing else in Meridian may animate the sky.

| | base | blob 1 (top-left) | blob 2 (top-right) | blob 3 (upper centre) | blob 4 (bottom-right) | blob 5 (bottom-left) |
|---|---|---|---|---|---|---|
| Day | `#F4F1FB` + peach→lilac→sky→mint gradient | peach `rgba(255,160,130,.86)` | lilac `rgba(180,138,255,.80)` | sky `rgba(104,178,255,.74)` | mint `rgba(92,220,180,.70)` | butter `rgba(255,206,110,.62)` |
| Night | `#171B44` + indigo→teal gradient | rose `.42` | violet `.54` | blue `.50` | teal `.40` | amber `.22` |

The `<html>` background while Meridian is mounted is the same base (`#F4F1FB` / `#171B44`, guarded reset).

## 3. Tokens

All tokens are defined on `.lb-root`. Old names are kept with glass values, so unrestyled code keeps working.

### Ink
| Token | Use | Day | Night |
|---|---|---|---|
| `--lb-ink` | text | `#14152E` | `#F2F4FF` |
| `--lb-ink-2` | secondary | | |
| `--lb-ink-3` | meta, AA on glass | `#4B4F6E` | `#B0B7D8` |
| `--lb-ink-4` | **decoration only** (ticks, disabled) | | |

Also: `--lb-on-accent` is the text on accent fills, and `--lb-spec` / `--lb-spec-2` are white speculars.

### Glass materials
| Token | Use | Day | Night |
|---|---|---|---|
| `--lb-glass-1` | **L1** page panels | white **.22** | `rgba(30,34,88,.34)` |
| `--lb-glass-2` | **L2** cards and rows in a panel; outline buttons; chips; capsules | white **.28** | white .07 |
| `--lb-glass-3` | **L3** popovers, sheets, command bar, toast | white .62 | `rgba(30,34,86,.72)` |
| `--lb-glass-bar` | app bar, phone top bar, dock, sticky bars | white .34 | `rgba(26,30,78,.42)` |
| `--lb-glass-thumb` | selected thumb, hovered button or row, focused input, drag ghost | white .86 | white .20 |
| `--lb-glass-solid` | the rare surface that must hide everything | `#F9F7FE` | `#1D2252` |
| `--lb-gloss` | the light catching the top-left of glass | white gradient | faint white gradient |
| `--lb-fill-1/2/3` | wells, tracks, hover, pressed (indigo-tinted ink by day) | | |
| `--lb-scrim` | the modal veil (lilac-tinted) | | |

**Always layer the gloss over a glass fill:** `background: var(--lb-gloss), var(--lb-glass-1);`. The fill colour is the last layer.

Legacy names:
- `--lb-sheet` is L2-ish.
- `--lb-page` is a nearly opaque frosted fill, for sticky things with no blur.
- `--lb-page-2/-3` are hover and pressed.
- `--lb-rule` and `--lb-rule-2` are translucent hairlines for separators inside cards.

### Edges and highlights
- `--lb-edge` is the brightest rim.
- `--lb-edge-2` is the standard glass rim: **bright white by day** (.62), white .14 at night. Use it as `inset 0 0 0 1px var(--lb-edge-2)`.
- `--lb-edge-3` is a stronger ink outline for dashed or dotted shapes and key caps.
- `--lb-edge-ink` is a dark hairline, for the rare case where a white rim disappears.
- `--lb-hi` is the full specular: a bright 1px top edge, a faint white ring, a bottom catch-light and a soft inner glow. Put it first in a glass `box-shadow`.
- `--lb-hi-soft` is the top edge only, for small things.

### Glass stacks (use these; they keep every surface consistent)
| Token | Equals | Use |
|---|---|---|
| `--lb-sh-glass-1` | `--lb-hi`, rim, `--lb-sh-2` | L1 panels |
| `--lb-sh-glass-2` | `--lb-hi-soft`, rim, `--lb-sh-1` | L2 cards, capsules, chips |
| `--lb-sh-glass-3` | `--lb-hi`, rim, `--lb-sh-3` | L3 floating surfaces |

### Blur (`backdrop-filter` may ONLY take these)
| Token | Value | Use |
|---|---|---|
| `--lb-blur-1` | `blur(30px) saturate(190%)` | L1 |
| `--lb-blur-2` | `blur(24px) saturate(200%)` | bars |
| `--lb-blur-3` | `blur(42px) saturate(200%)` | L3 |
| `--lb-blur-scrim` | `blur(8px) saturate(140%)` | scrim |

Write both `-webkit-backdrop-filter` and `backdrop-filter`. All of these become `none` under reduced transparency.

### Shadows (soft, lilac-tinted; indigo-black at night)
- `--lb-sh-1` is for controls and small cards.
- `--lb-sh-2` is for L1 panels and hovered buttons.
- `--lb-sh-3` is for L3.
- `--lb-sh-lift` is for dragged or lifted things.

Coloured glows are allowed in area, accent, iris, liquid, wave, course and good colours, for example `0 6px 18px -8px var(--ag)`, `0 4px 16px -4px var(--lb-iris-glow)` or `0 0 12px var(--lb-liquid-glow)`.

### Radius (`border-radius` may only be these, 0, 50% or inherit)
| Token | Size | Use |
|---|---|---|
| `--lb-r-xs` | 6 | key caps, swatches |
| `--lb-r-sm` | 9 | Line blocks, menu rows, sm buttons |
| `--lb-r-md` | 13 | buttons, inputs, list cards |
| `--lb-r-lg` | 18 | cards, phone panels |
| `--lb-r-xl` | 24 | L1 panels, popovers, drawer |
| `--lb-r-2xl` | 30 | phone sheets, hero panels |
| `--lb-r-pill` | 999px | chips, capsules, tracks, thumbs, notices, toast, dock |

Nested corners are concentric: inner radius = outer radius − padding.

### Spacing
- `--lb-s1..s7` are 4 · 8 · 12 · 16 · 24 · 32 · 48.
- `--lb-gap` (16, or 10 on phone) is the gap between panels or cards. Panels pad 20–24 on desktop and 14 on phone.
- Airy means room: prefer one more step of padding to one more rule line.

### Accent and signal
- `--lb-accent` (`#5B54F0`), `-ink` (text-safe), `-2`, `-t`, `-p`, `-glow`.
- `--lb-accent-fill` is the primary gradient (violet → indigo → blue, white text AA).
- `--lb-course` (rose), `-t`, `-p`, `-glow` mean over capacity and plan drift **only**.
- `--lb-good` with `-t` and `-glow`.
- `--lb-focus` (outline colour) and `--lb-ring`, the **soft glow ring** (3px halo plus an 18px glow).

### Energy and sleep
- `--lb-relief-1..5` is a warm peach→amber translucent ramp.
- `--lb-relief-edge`, `--lb-relief-ink` and `--lb-sleep`.
- New energy drawings use `LbWave` (§10.4) and the `--lb-wave-*` tokens.

## 4. Type

There is one family, **"Meridian UI"**: Inter with its optical-size and weight axes. It is the file Life OS already bundles, so it adds 0 bytes.
- `--lb-f-voice` is the same family at weight 500–650.
- `--lb-f-key` is Almanac Mono, for key caps only.
- Figures are tabular.

| Token | Size / line height | Use |
|---|---|---|
| `--lb-t-date` | 50/1.02 (34 phone), weight 600–650, `--lb-track-display` | the day name |
| `--lb-t-fig-l / m / s` | 38 / 30 / 22 | big figures; give hero figures an `LbGlow` |
| `--lb-t-voice` / `-voice-s` | 21 / 17 | the headline |
| `--lb-t-echo` | | |
| `--lb-t-title` | 15/1.3, weight 600 | section titles |
| `--lb-t-h` | | |
| `--lb-t-body` | 13/1.45 | |
| `--lb-t-row` | | |
| `--lb-t-meta` | 11.5 | |
| `--lb-t-caps` | 11 | collar labels only |

Prefer sentence case. Glass reads calmer without uppercase eyebrows.

## 5. Life areas: luminous tints

`.lb-a-<area>` (work, body, money, home, mind, buffer) exposes these on the element:

| Variable | Meaning | Strength |
|---|---|---|
| `--a` | the text-safe accent | |
| `--at` | light tint | ~15% |
| `--ap` | lived tint | ~30% |
| `--ag` | glow | ~45%, for coloured shadows: lived blocks glow softly in their colour |
| `--ae` | edge | |

| Area | Day `--a` | Night `--a` |
|---|---|---|
| work | `#2F5BE0` blue | `#90B0FF` |
| body | `#08765A` green | `#66E3BA` |
| money | `#985300` amber | `#FFC266` |
| home | `#C23A30` coral | `#FF9C8E` |
| mind | `#7040DC` violet | `#C5AEFF` |
| buffer | `#5C6580` slate | `#AEB6D2` |

Text on any tint is `--lb-ink`. **Never** put white text on area colours.

## 6. Block grammar (glass capsules)

Line blocks, Day Strip blocks and departures glyphs all use this grammar. They are tinted glass **with no blur**. Radius is `--lb-r-sm`, or `--lb-r-xs` when the block is under 22px tall. On the Day Strip, blocks are **floating glass capsules**: radius `--lb-r-md` or `--lb-r-pill` with a 2px gap from the track.

| State | Recipe |
|---|---|
| **lived** | `background: var(--ap)`; `box-shadow: inset 3px 0 0 var(--a), var(--lb-hi-soft), 0 6px 16px -8px var(--ag)` (a soft glow in its colour); title ink 600 |
| **running** | lived, plus `0 0 0 1px var(--ae), 0 8px 22px -6px var(--ag)`. Put a glow layer with `.lb-breathe` behind it, or use `LbGlow tone="area" breathe` |
| **ahead-fixed** | `background: var(--lb-gloss), var(--lb-glass-thumb)`; `box-shadow: inset 0 0 0 1px var(--ae), inset 3px 0 0 var(--a), var(--lb-sh-1)` |
| **ahead-flexible** | `background: var(--at)`; `border: 1px dashed var(--ae)`; no shadow; title ink-2 |
| **buffer** (commute) | `background: var(--lb-fill-1)`; `border: 1px dotted var(--lb-edge-3)`; ink-3 |
| **skipped / missed** | transparent; `1px dotted var(--lb-ink-4)`; title ink-3 with `line-through` |
| **free gap** | `var(--lb-fill-1)` at `--lb-r-sm` with a centred meta label, or nothing |
| **plan line / drift** | `--lb-course`: a 2–3px rounded bar with `0 0 6px var(--lb-course-glow)`. Drift chips are `--lb-course-t` pills |
| **now needle** | a 2px `--lb-course` line with a 10px dot (`0 0 0 4px var(--lb-course-t)` plus a breathing course glow). The time label is a course pill. It may carry `.lb-iris` with `--lb-iris-o: .6` |
| **selected** | `outline: 2px solid var(--lb-focus); outline-offset: 1px`, plus `var(--lb-sh-lift)` |
| **dragging** | `LbDragGhost`: white glass (thumb), `--lb-sh-lift`, area glow, `rotate(-1.5deg) scale(1.02)` |

`LbLegend` draws this grammar in miniature. Its energy swatch is a tiny `LbWave`.

## 7. States and focus

- **Hover:** interactive glass brightens one step (`glass-2` → `glass-thumb`, `fill-1` → `fill-2`), lifts `translateY(var(--lb-lift))` (−2px) and grows its shadow (sh-1 → sh-2). Buttons, chips and capsules that open something add **`.lb-sheen`**: a band of light sweeps across, on the way in only.
- **Press:** `transform: scale(var(--lb-press))` (.97) and the shadow drops.
- **Selected or current:**
  - In a track, use a white glass thumb that glides on the spring (`ui/glide.ts`). The app-bar tab thumb and the dock thumb also carry **`.lb-iris`**.
  - In lists, use `--lb-accent-t` with `--lb-accent-ink` text.
- **Disabled:** `--lb-fill-1`, ink-4, no shadow, no lift.
- **Focus:**
  - The guarded reset gives every focusable element `outline: 2px solid var(--lb-focus); outline-offset: 2px`.
  - Inputs and wells turn white glass with `box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring)`, a soft glow.

## 8. Motion

| Token | Value | Use |
|---|---|---|
| `--lb-ease` | `(.2,.8,.2,1)` | general |
| `--lb-ease-out` | `(.16,1,.3,1)` | entrances |
| `--lb-ease-in` | | exits |
| `--lb-ease-inout` | `(.45,0,.25,1)` | loops: drift, breathe, ripple |
| `--lb-ease-spring` | `(.34,1.42,.64,1)` | thumbs, popovers, toasts, sheets, meters |
| `--lb-ease-detent` | `(.34,1.32,.64,1)` | |

| Token | Duration |
|---|---|
| `--lb-d-flap` | 90 |
| `--lb-d-snap` | 120 (press) |
| `--lb-d-hover` | 180 |
| `--lb-d-step` | 200 |
| `--lb-d-needle` | 260 |
| `--lb-d-zoom` | 300 |
| `--lb-d-panel` | 320 |
| `--lb-d-sheet` | 460 |
| `--lb-d-tween` | 600 (number and meter tweens) |
| `--lb-d-print` | 700 (wave draw-in) |
| `--lb-d-sheen` | 760 (sheen sweep) |
| `--lb-d-breathe` | 4800 (breathe and float loops) |
| `--lb-d-wave` | 7000 (liquid ripple and roll) |
| `--lb-d-drift` | 46 s (sky) |

`--lb-press` is .97 and `--lb-lift` is −2px. All of these become 0 (press 1, lift 0) under `prefers-reduced-motion` and Life OS's `data-reduce-motion`. **Durations must never be literals** (tested). For a loop at another speed, use `calc(var(--lb-d-wave) * 1.6)`.

Recipes:
- **Page change:** `.lb-view` fades up 10px from scale .996 (`--lb-d-panel`, ease-out).
- **Zoom change (Line 1–5):** crossfade plus a 0.98 → 1 scale on `--lb-d-zoom`. Don't animate layout.
- **Popover:** scale .94 → 1 plus a 6px slide from the anchor side, on the spring. It closes instantly.
- **Sheet / drawer:** slides in on `--lb-d-sheet` with the **spring** (a small overshoot). The scrim fades.
- **Toast:** springs up 16px from scale .94.
- **Number tweens:** over `--lb-d-tween`. Read it with `getComputedStyle(el).getPropertyValue('--lb-d-tween')`.
- **Animate only** transform, opacity, background-color, box-shadow, color, and on meters only, width / stroke-dashoffset / background-position. Never animate anything under a blur in a way that changes its size every frame.

## 9. Components

### 9.1 Chrome (done)
- **App bar:** 48 high. Gloss over `--lb-glass-bar`, with `--lb-blur-2`, a bright bottom rim and sh-1. It holds **floating capsules**:
  - the **iris mark** (an accent orb with a prismatic rim);
  - "Meridian" with an accent-tint "Preview" pill;
  - the **tab capsule** (`--lb-glass-2` with `--lb-sh-glass-2`), whose white gloss thumb has an **iris rim** and an iris glow, gliding on the spring;
  - the command capsule (glass-2, lifts and sheens on hover);
  - the timer pill;
  - Exit, a gloss glass pill with sheen.
- **Phone:**
  - a 44-high clear top bar;
  - a **floating clear capsule dock**: gloss over `--lb-glass-bar` with blur-3 and `--lb-sh-glass-3`, 56 high, 10 off the sides, with an iris thumb.
- **Notices:** clear glass **capsules** (`--lb-r-pill`, gloss over glass-2). The sample notice is accent-tinted with a breathing dot.
- **Footer note:** ink-3 meta. "? All keys" is a fill-1 pill.

### 9.2 Controls (`ui/`, done)
| Control | Recipe |
|---|---|
| `LbButton` | **primary**: the gradient fill, a specular top, a white inner rim and an accent glow. **outline**: gloss + glass-2 with the bright rim and sh-1. Both lift and **sheen** on hover. **quiet**: fill-1. **link**: accent-ink. **pressed**: accent tint |
| `LbChip` | a gloss glass pill; a button chip lifts and sheens |
| `LbInput` | a fill-1 well with an inner shade; on focus, white glass with the glow ring |
| `LbSegmented` | a pill well with a gliding gloss-white thumb and a faint iris glow |
| `LbKey` | a small white glass cap with an ink rim and a lip |

### 9.3 Floating (done)
- `LbPopover`: gloss + glass-3 + blur-3, `--lb-sh-glass-3`, at `--lb-r-xl`. Menu rows hover to a white glass pill.
- `LbBottomSheet`: the same L3 material.
  - On phone it is at `--lb-r-2xl` and springs up.
  - On tablet it is a right-hand drawer that springs in.
- `LbToast`: an L3 **capsule** (pill) with a pill Undo.
- `LbDragGhost`: a gloss white-glass card, without blur.

### 9.4 Panels
- `LbSheet` (the Day Sheet) is an **L1 panel**: `background: var(--lb-gloss), var(--lb-glass-1)`, blur-1, `box-shadow: var(--lb-sh-glass-1)`, at `--lb-r-xl`.
- Every page-level panel uses that same recipe: the Line frame, Shelf panel, Review cards, Rhythm and Month / Quarter / Year.
- Cards inside a panel are L2: `background: var(--lb-gloss), var(--lb-glass-2)` (or plain glass-2), `box-shadow: var(--lb-sh-glass-2)`, no blur.

### 9.5 Screens (for the folder restylers): what to change
- **Today** (`today/**`):
  - **Fit** becomes an `LbLiquid` (bar, `value` = lived share and `plan` = planned share; or a ring next to the figure). The figure (`--lb-t-fig-l`) may sit in an `LbGlow`. Give the Fit block `.lb-iris` only if it is its own card.
  - The **energy relief** becomes an `LbWave` (points from `energySteps`, y = level / 5) under the strip. Keep the peak and dip labels as small glass pills.
  - **Day Strip** blocks are floating glass capsules (§6) with lived glow.
  - The now needle is a course line with a breathing dot and a course pill (optionally `.lb-iris`).
  - Departures, Time, Money, Body, Carried, Proof, Goal and Echoes are L2 cards. Their progress bars become `LbLiquid` bars.
- **Line Days** (`line/**`):
  - The frame is L1 and the sticky day header is gloss over glass-bar with blur-2.
  - Today's column gets a faint accent wash, and its date is an accent pill with a soft glow.
  - Blocks follow §6.
  - Capacity bars become `LbLiquid` bars (`over` past capacity).
  - The Inspector and Shelf panels are L1 or L3, floating 8px.
- **Month / Quarter / Year:**
  - Month and quarter are L1 frames with day cells as L2 tiles. Today is an accent ring with a glow.
  - Year: the ribbon is rounded and its loupe is L3.
  - Zoom changes crossfade.
- **Shelf / Command / Timer:**
  - Shelf items are L2 rows that lift on hover.
  - The command bar is L3 with a blurred scrim.
  - The running timer is a glass pill with an `LbGlow tone="course" breathe` dot.
- **Review / Close / Rhythm / Dial:**
  - Review is L1 panels.
  - The kept % may be an `LbLiquid` ring.
  - Rhythm energy uses `LbWave`.
  - The Day Dial is a glass bubble ring (like `LbLiquid kind="ring"`).

## 10. The creative kit

### 10.1 Utility classes (defined in LabsApp; opt-in on any element)
These classes paint with `::before` (iris) and `::after` (sheen), so the host must be **positioned**, carry a border-radius, and not use that pseudo-element itself. Never put them on per-item elements in long lists.

| Class | What it does |
|---|---|
| `lb-iris` | A 1.5px prismatic rim (a mask cut-out of `--lb-iris`). Strength comes from `--lb-iris-o` (default .9) and width from `--lb-iris-w` |
| `lb-sheen` | A light band sweeps across on hover (in only). Invisible under reduced motion |
| `lb-breathe` | An opacity pulse from 1 to .55 on `--lb-d-breathe`, for glow layers and live dots. Static under reduced motion |
| `lb-float` | A gentle 3px bob, for one hero element at a time |

### 10.2 `LbGlow`: a halo behind hero content
`<LbGlow tone="accent|course|good|iris|area" breathe spread={1}>…</LbGlow>`
- It is inline and adds no layout.
- `area` uses the nearest `.lb-a-*` ancestor's `--ag`.
- `iris` is a soft prismatic smear.

### 10.3 `LbLiquid`: liquid meters
- `<LbLiquid value={0..1} plan={0..1} thick={10} over label="Fit" />` is a **glass tube**:
  - the liquid is the `--lb-liquid` gradient, with a glossy top, a slow light ripple and a glow;
  - `plan` draws a faint planned liquid behind it;
  - `over` makes it course-coloured.
- `<LbLiquid kind="ring" value size={92}>{figure}</LbLiquid>` is a **glass bubble**: a glowing gradient arc, and a liquid level whose wave surface gently rolls. The figure sits in the middle.
- `role="meter"` is added when `label` is given.
- The level glides on `--lb-d-tween` with the spring.

### 10.4 `LbWave`: the energy wave
`<LbWave points={[[x, y], …]} />` takes x and y in 0..1, with y = 1 at peak.
- It draws a smooth monotone curve that never overshoots.
- The fill is the warm `--lb-wave-*` gradient, under a glowing crest line that draws itself in on mount.
- It fills its box, so overlay it on a strip. It is decorative unless you pass `label`.

### 10.5 Recipes in tokens
| Effect | Tokens |
|---|---|
| Gloss | `--lb-gloss` |
| Iris | `--lb-iris`, `--lb-iris-conic`, `--lb-iris-glow` |
| Sheen | `--lb-sheen` |
| Liquid | `--lb-liquid-1/2/3`, `--lb-liquid`, `-a`, `-hi`, `-glow`, `-plan`, `-track` |
| Wave | `--lb-wave-1/2/3`, `-line`, `-glow` |
| Glows | `--lb-good-glow` |

## 11. Reduced transparency, contrast, fallbacks
- `@media (prefers-reduced-transparency: reduce)` sets every `--lb-blur-*` to `none` and makes the glass fills nearly solid (day and night).
- `@supports not (backdrop-filter)` makes the fills almost opaque.
- Body text uses ink or ink-2 on glass. ink-3 is for meta only, and ink-4 is never text. Course and area `--a` colours carry text at weight 600.
- The sky's drift stops under reduced motion.

## 12. Performance: the blur budget
- At most about **10 blurred layers** on screen: the app bar, a few L1 panels, and the L3 popover, sheet, command bar and toast.
- **Never blur per item.** Blocks, columns, day bars, chips, keys, buttons, the drag ghost, the legend, the mark and the kit components (`LbLiquid`, `LbWave`, `LbGlow`) never use backdrop-filter (tested).
- The sky animates transform only, very slowly. Kit loops (ripple, roll, breathe) are small and stop under reduced motion.
- Sticky elements over a scroller use gloss over `--lb-glass-bar` with blur-2 (one per scroller), or the opaque-ish `--lb-page`.

## 13. Test-enforced rules (`tests/unit/labs-css.test.ts`)
- **Isolation:**
  - every global selector is guarded by `:root[data-labs]`;
  - every class is `lb-`;
  - nothing writes data-theme, data-style or classes on `<html>`;
  - Meridian has its own database, and Life OS writes go through the adapter;
  - z-index stays below 100.
- **No** Lucide, `<dialog>` or global key handlers.
- **Colour:** no hex, `rgb()`, `hsl()` or named colours outside LabsApp's token block.
- **Recipes:**
  - `backdrop-filter` is `var(--lb-blur-*)` only;
  - radius is `var(--lb-r-*)`, 0, 50% or inherit;
  - `box-shadow` parts are a `--lb-*` token, `inset`, a `0 0 0` ring, or an area, accent or `*-glow` glow;
  - durations are `--lb-d-*` only;
  - no `filter: blur`.
- **No blur on per-item components** (the list in §12).
- **Tokens:** LabsApp defines the glass, kit (sky, gloss, glass stacks, iris, sheen, liquid, wave) and motion tokens.
  - Every blur is none under reduced transparency.
  - Every duration is 0 under both reduced-motion switches.
  - The sky blobs stop under both switches and animate transform only.
- **Fonts:** Meridian reuses the Inter file Life OS already bundles, within 140 KB. `scripts/check-singlefile.mjs` checks it is inlined once.

---

## 13. Critique round (16 Dec): rules that came out of it

- A running block owns its extent: free-gap wells and pins are not drawn under it (it has a solid fill and sits above them).
- Narrow day headers (< 150px) print compact figures (`+5h55`, `7h55 / 8h05`) and an icon-only Reflow; the over-capacity figure is never cut.
- No hairline rulers or break marks: ticks every 3 hours only, the quarter-scale night is a small glass pill ("night ¼"), never "//".
- Selected text at night is `--lb-sel-ink` (= `--lb-ink`) at weight 650 on `--lb-glass-sel` (white .28) plus a 1px `--lb-edge-2` rim.
- The accuracy scale is the liquid ramp; rose appears only on the lowest step. Rose still means over capacity or drift.
- The sky holds (animation paused) while an L3 layer is open, the tab is hidden, or after 45 s without input. Idle frames cost nothing.
- Heavy panels mount a frame late (`ui/LbDefer`): the Inspector and the Year ribbon. Day and Days share one mounted view.
- Toasts are centred, 12px above the footer / dock / status bar, and wait while a modal bottom sheet is open.
- Placeholders are examples ("e.g. …") and lighter than typed text.
