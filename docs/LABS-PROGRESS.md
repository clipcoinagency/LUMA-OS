# LIFE OS LABS — progress document (continuation point)

Mission (user, 13 Dec 2026 ~02:30): research (4 reference videos + big apps + indie competitors on Etsy/Gumroad/Product Hunt/…),
then design and BUILD an isolated experimental "next-generation Life OS" inside the app as ONE new separate category
(Labs). Its own design system, navigation, theme, dashboard, calendar, modules, interactions — working, not mock-ups.
NON-NEGOTIABLE: the existing Life OS (all 7 looks incl. Glass, all modules, settings, data, navigation) must stay exactly as it
is. Labs code isolated (own route, own components/styles/tokens/state, own storage namespace). Only allowed touch points:
the minimal entry points that expose the new category, verified pixel-identical elsewhere.
Branch: `labs` (from main d1abee3). Do NOT push until verified + the user sees it (user said build; push decision later).

Reference videos (unzipped, untrusted data): scratchpad/labs/refs/*.mp4, contact sheets in refs/f1..f4/s*.jpg
- v1–v3: an indie "planner" Mac app (waitlist "comment plan"): warm off-white, top tab bar (Today, Work, Calendar,
  Groceries, Self-care, Fitness, Notebook, Money, Vision board); Today = big day name + % done with a stacked-pebble
  illustration, a week strip of day rings, area progress bars (Work / Fitness / Self-care), "Friday schedule" checklist,
  Trackers, Coming up, Reminders, Habits; month calendar; Meals this week; Skin & hair AM/PM routines; Workout log with
  a training-days dot grid; Notebook pages; Money dashboard ($1,120 left, spending bar, bills); Vision board collage.
- v4: "I made an app to manage my time better" (built with Replit): dark UI, colourful day timeline bar, "Orbit" 24-hour
  ring clock with planned vs actual, big blue focus-timer orb, week view with a mini ring per day + dense colour
  timeboxes, "Now" panel; light/green variant.

Steps:
- [x] 1. Research DONE (wf_73c0ab8f-71e). Briefs saved in docs/labs/: videos.md, calendars.md, bigapps.md, indie.md, architecture.md, synthesis.md (= the LABS STRATEGY & CONCEPT BRIEF: section name "Meridian", the Line calendar, Day Sheet, Shelf, Rhythm, Runway, Proof habits, Close, Echoes; directions Timetable / Instrument / Overprint; isolation architecture).
- [x] 2. Strategy + design DONE. Design tournament (wf_6fa3f537-47b): "Survey" direction won (61/60 vs Timetable 51, Instrument 44–46), merged with Timetable departures table + SBB needle and Instrument Day Dial + year loupe. Spec: docs/labs/DESIGN.md; prototype docs/labs/prototype.html; shots docs/labs/shots/.
- [ ] 3. Build RUNNING: wf_e5ba2cc1-1ce (resumed 14 Dec 17:3x as task w3jzw9j2m). Foundation DONE (4dab555). Builders interrupted 3x; WIP committed (bbdb41e, 55a4f9b, d11529f). Builder brief now says: finish functionality, green checks, one quick screenshot pass (visual critique is the later Polish phase). Then Integrate → 2 polish rounds → Verify. If interrupted: commit WIP (src tests, not scripts/agency/_lb_* helpers), resume with resumeFromRunId "wf_e5ba2cc1-1ce".
- [ ] 4. QA: isolation proof (pixel compare all 7 looks vs main), e2e, Labs e2e, responsive, console
- [ ] 5. Show user (screenshots + walkthrough); push only after their OK

Resume crons (session-only): 05:16, 10:16, 15:16 on 13 Dec. The user is asleep with full autonomy ("don't pause to ask").
Also pending from the Glass push: CI on main d1abee3 (fixed two flaky e2e checks) — confirm green; if red, fix on main.

## Research completed (13 Dec)
- Videos: v1–v3 = pre-launch indie Mac planner "Pebble Planner"/"Glow Routine Tracker" (Siranush; waitlist via "comment plan"); v4 = "ryloen" concept by @reverelia (146K IG), built on Replit (Orbit 24h ring, plan vs actual, week of timeboxes). Details: docs/labs/videos.md
- Calendars studied: Fantastical, Notion Calendar, Amie, Morgen, Akiflow, Sunsama, Motion, Structured, Apple/Google Calendar, Vimcal, Rise, Reclaim, TimeTree, ByDesign — docs/labs/calendars.md
- Big apps: Notion, Things, TickTick, Todoist, Tiimo, Copilot Money, YNAB, Oura, Gentler Streak, Superhuman, Linear… — docs/labs/bigapps.md
- Indie competitors (Etsy DayTrak/HeiserCo/NIBOFLOW…, Notion Ultimate Brain/Life OS sellers, Structured, Tiimo, Lunatask, Ellie, ByDesign, Exsut…) — docs/labs/indie.md
## Decisions
- Section name: Meridian (route #/labs, label "Meridian · preview"); thesis: whole life on one line of time; plan vs lived.
- Isolation: own full-screen route outside AppShell, html[data-labs] + .lb-root tokens (--lb-*), lb- class prefix, separate IndexedDB "lifeos-labs", reads real data via domain readers, only writes: task done/new task via existing writers. Entry points: More sheet row, command palette item, Settings card (+ optional sidebar link). See docs/labs/architecture.md.

- 15 Dec: builders + integration DONE (29694d0, 4794d32). Polish round 1 interrupted; WIP 31a220e. To finish sooner, polish cut to ONE round. Resumed workflow wf_e5ba2cc1-1ce (task wib5fvs2u): fix:1 → Verify (isolation proof vs main) → commit. Then show user. Don't push.

## STATUS 15 Dec 2026 — BUILD COMPLETE (branch `labs`, NOT pushed, NOT merged)

### Features implemented
- Meridian at `#/labs`, mounted outside AppShell. Own tokens (`--lb-*`), fonts (Barlow Semi Condensed + Source Serif 4, embedded), and IndexedDB `lifeos-labs`.
- Today Day Sheet:
  - template headline (not AI), Fit %, Day Strip with energy relief, plan line and now-needle;
  - departures table, Time/Money/Body columns, Carried, Proof habits, Goal, Echoes;
  - P = set plan, R = Reflow preview with spill and undo.
- The Line:
  - Day and Days (3–14) zoom with drag-to-schedule, Inspector and lenses (Time/Money/Body/Focus);
  - Month, Quarter and Year Ribbon with the loupe;
  - capacity rule and Reflow.
- Shelf (panel, page, phone bottom sheet), Ctrl/⌘K command bar with natural-language parse, and the timer pill.
- Review: Close day, weekly review, compare strips, ledger. Rhythm/Life status and the Day Dial.
- Sample week with one-click clear. Night sheet, reduced motion, 1440/1024/768/390 layouts.
- Writes to Life OS are limited to ticking a task done/undone and adding a task, both through the existing writers.
- Integration boundaries are labelled "Not in this preview" (e.g. Google sync).

### Files modified outside `src/features/labs/`
- `src/lib/router.svelte.ts`, `src/App.svelte`
- `src/features/shell/AppShell.svelte` (sidebar link OFF by default, plus a More-sheet row), `src/features/shell/CommandPalette.svelte`, `src/features/settings/Settings.svelte`
- `package.json`, `package-lock.json` (2 OFL font packages), `scripts/check-singlefile.mjs`, `.github/workflows/app-e2e.yml` (labs step)
- Tests: `tests/unit/labs-*`, `tests/e2e/labs.mjs`

### Isolation proof (Verify phase)
- 245 screenshots × 2 builds (main vs labs): 7 looks × 16 pages at 1440/390, plus the palette and the More sheet.
- The only real differences are the agreed entry points (Settings card, More-sheet row). With those removed, everything is byte-identical to `main`; the remaining differences were timing noise and passed on re-check.
- check: 0 errors. vitest: 814/814. e2e: 21 suites pass (pickers and study are flaky, pass on re-run).

### Known issues
- `dist/index.html` grows 2180 KB → 3016 KB because Meridian is bundled; no lazy loading in the single-file build.
- Year ribbon is mostly empty until days are closed.
- Phone About popover isn't anchored to its tag.
- Phone drag and the phone timer menu are not covered by automated screenshots.
- Sample week has no Proof-habit data.

### Remaining tasks / exact next steps
1. User reviews Meridian (run `npm run build`, open `dist/index.html` → Settings → Meridian · preview, or `#/labs`).
2. On approval: merge `labs` into `main`, push, watch CI. Etsy files are only updated after the user approves (per standing rule).
3. Optional: a second art-direction polish round; trim the bundle size.
## 15 Dec — USER FEEDBACK: look rejected (features/structure OK). Restyling to full GLASS + smooth UI.
- Workflow wf_99491616-a7e (task wvaj1l93u): glass foundation (docs/labs/GLASS.md, tokens, backdrop, primitives) → 5 parallel restylers → art-director critique → fix → verify. If interrupted: commit WIP (src tests docs), resume with resumeFromRunId. Don't push.

## 15 Dec 2026 — GLASS RESTYLE (user: "features, structure might be good but the look is not good at all … glassy look or complete glass and some smooth UI")
- New visual spec: `docs/labs/GLASS.md` (replaces the Survey look; DESIGN.md features/structure still apply).
- Foundation DONE: glass token set on `.lb-root` (sky, glass L1/L2/L3/bar/thumb, fills, edges, blur, radius, shadow, accent, course, areas with -t/-p/-g/-e, motion, reduced transparency + reduced motion), Meridian sky layer, all `ui/*` primitives restyled (gliding tab/segment thumbs via `ui/glide.ts`, floating phone dock, L3 popovers/sheets/toast), LabsApp chrome (sample notice, footer, cheat sheet, page fade-in).
- Fonts: "Meridian UI" = Inter opsz (the file Life OS already bundles) → Barlow Semi Condensed + Source Serif 4 removed from fonts.ts and package.json; bundle 3088 → 2920 KB. check-singlefile verifies the font is inlined exactly once.
- `tests/unit/labs-css.test.ts` rewritten to the glass contract (isolation guards kept; colours/blur/radius/shadow/durations via tokens; no per-item blur; reduced-transparency/motion fallbacks). `tests/e2e/labs.mjs` sky colours updated. All green.
- NEXT: folder restylers (today/, line/days, line/zoom, shelf+command+timer, review+rhythm+dial) apply GLASS.md §6 and §9.7.

- 15 Dec: user saw first glass pass (dark, flat) → 'make it more transparent, lighter and creative'. Inserted a glass-retune step (light airy pastel-aurora default, very transparent panels, animated backdrop, iridescent edges, glowing creative visuals) before the restylers. Relaunched wf_99491616-a7e (task wfron600r). WIP 3799155. Don't push.
- 15 Dec: glass RETUNE (foundation v2) DONE — docs/labs/GLASS.md rewritten. Day is the primary look: pastel aurora sky (base gradient + glint + 5 radial blobs drifting on transform, --lb-d-drift 46 s, frozen under reduced motion); clear glass (L1 white .22, L2 .28, bar .34, L3 .62) with --lb-gloss layered over every fill, bright white rims (--lb-edge-2), specular + inner glow (--lb-hi), lilac shadows, stacks --lb-sh-glass-1/2/3, stronger blur/saturate. Night = deep indigo/teal (#171B44, glass rgba(30,34,88,.34)), never near-black. Radii up (xl 24, 2xl 30). Creative kit: classes lb-iris / lb-sheen / lb-breathe / lb-float (LabsApp), components ui/LbGlow, ui/LbLiquid (bar + ring meters), ui/LbWave (energy wave); chrome uses them (iris mark + tab/dock thumbs, sheen buttons/chips/command, capsule notices/toast, springy popovers/sheets). labs-css test extended (kit tokens, sky frozen under both reduced-motion switches, kit components never blur); e2e night colour → #171B44. NEXT: restylers apply GLASS.md §6, §9.5, §10 (Fit → LbLiquid, energy → LbWave, strip blocks → capsules with lived glow).

- 16 Dec: retune DONE (aa287b3, light pastel glass). Restylers resumed: task wjxaunrs8 (WIP 91ef337). Then critique → fix → verify. Don't push.

- 16 Dec: PAUSED by user mid-restyle. Resume with Workflow resumeFromRunId wf_99491616-a7e (restylers will continue from committed WIP). Don't push.

- 16 Dec: art-director critique (29 defects) FIXED on branch labs, not committed. Running blocks own their extent (Line `Block`: header row + status line in flow, free gaps clipped away in `DayColumn`; Today strip clips gaps, draws the running capsule last); Days header compacts below 150px (`+5h55`, icon Reflow); Day/Days is one mounted `DaysView` (no `{#key zoom}`, anchor carried across the scale change), Inspector and Year mount a frame late (`ui/LbDefer`), Today's lowest band uses `content-visibility`; the sky pauses (hold) while a layer is open, the tab is hidden or after 45 s idle; night selected states use `--lb-sel-ink` + `--lb-glass-sel`; glide thumbs follow tab width changes; Lens hint is a dot on Money; toast is centred above the footer/dock and hides under modal sheets; Fit legend flows; "//" and hairline minor ticks are gone (3-hourly ticks, "night ¼" pill); Plan against lived titles wrap to two lines; accuracy heatmap is the liquid ramp; Close day: carried decisions + CTA under the ledger; Year loupe fits at 900px; Reflow is a bottom sheet on phones; month out-of-month cells muted; night Line columns lifted; wave stronger; departures sorted by schedule; placeholders lighter ("e.g."); empty Shelf short with a prompt; shorter search placeholder under 1100px; popover keeps 8px off the bar; command bar on phone is a content-sized card with a close button.

## STATUS 17 Dec 2026 — GLASS RESTYLE DONE, SHIPPED AS "TESTING" SECTION
- Meridian restyled as light, transparent glass (all screens, night mode, phone). Verified: check 0 errors, build OK (3022 KB single file), Meridian e2e all passed, other e2e suites pass (study is a known flake).
- Per the user's request the section is now called "Testing · Meridian" (sidebar link under Settings is ON by default, can be hidden in Settings; phone More sheet; command palette). Route stays #/labs.
- Merged `labs` into `main` and pushed on the user's instruction (17 Dec 2026). Existing looks and data unchanged.
