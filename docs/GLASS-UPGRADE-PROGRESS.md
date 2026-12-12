# Glass + 2027 upgrade (branch upgrade-10) — progress log

Request (user, 10 Dec 2026 ~23:00): make the app smoother and better-looking, a bit glassy; add a NEW "transparent" theme
(→ "Glass"); iPhone-like smooth effect on the navigation icons when changing page; research top apps; add new
features for marketing it as "the planner app for 2027"; not generic. **"First show me, then I will let you know if it
needs to be pushed."** → NEVER push, never merge to main, never touch Vercel/Etsy files until the user says yes.
Local commits on `upgrade-10` are fine.

If a usage limit stops work, resume crons are set (session-only) for ~03:53 and ~08:53 on 11 Dec.

Research + code maps (read these first, they are the spec inputs):
`C:\Users\samiu\AppData\Local\Temp\claude\4b530bdaff5d014a\386f3a1b-7057-427f-a544-56e9e423069e\scratchpad\u\`
(research-apps.md, research-features.md, map-theme.md, map-motion.md, map-features.md, map-patterns.md, critic.md)

Decisions:
- Theme id `glass`, name "Glass", style `glass` (own layer `src/styles/glass.css`), light clear glass over a living colour
  field; optional "Tinted" readability (`settings.glassTint`). Existing themes' colours untouched.
- Motion for every look in `src/styles/motion.css` + AppShell: liquid spring lens, icon bounce + stroke draw-on, press
  feedback, slide-to-switch on the tab bar (nav.bottom must keep exactly 5 items), gtabs sliding pill, View Transitions
  page changes (skipped under reduced motion; name only during the transition — backdrop-root trap).
- "A bit glassy" for the original looks = the floating nav layer only; cards keep their Studio structure.
- New 2027 features: **Your year** page `#/year` (word of the year + intention, quarters/90-day focus, year at a glance,
  countdowns, year in pixels (mood / activity), last-year review) ; **Brain dump** quick sheet ; **journal prompts** ;
  **gentle streaks** (`settings.gentleStreaks`, default on).

Steps:
- [x] 1. Research + maps (workflow wf_a5c7b77c-04c)
- [x] 2. Scaffold (commit acc0968): ThemeId glass, THEMES, styleOf, THEME_COLORS, glass.css/motion.css imports, Year route + nav item + placeholder page, settings fields
- [x] 3. Build packages (all four built + reviewed; local commits up to 68148... on upgrade-10). Reports in scratchpad/b/*.md
- [x] 4. Integrated (commit 0acf527): unit 451 pass, build ok, full e2e sweep green incl. routines/study/year/braindump, theme count 7 + Glass section in newlooks, CI workflow lists year+braindump
- [~] 5. Review done (reports in scratchpad/b/rev2-*.md: router race, reset leaves year plan, brain-dump data loss, contrast, focus rings, sidebar clip, glass too frosted...). FIXING via workflow wf_1defe6e9-ec7 (3 fixers + verifiers; script lifeos-glass-fix-wf_1defe6e9-ec7.js; resume with resumeFromRunId). After it: commit, rebuild, unit + full e2e sweep, then step 6.
- [ ] 6. Screenshots/preview for the user (all 7 looks, phone + desktop, nav motion clip) — then STOP and ask whether to push

## Status 11 Dec ~18:30 (WEEKLY usage limit hit; resets 14 Dec 08:30; resume cron set for 14 Dec 08:41)
- Local commits on upgrade-10 up to 250b9a5 + a small test fix. NOTHING pushed.
- Fix workflow wf_1defe6e9-ec7: data-router package DONE+VERIFIED (router race, reset clears year plan, brain-dump remainder + in-sheet Undo, year review streak, bills, prompts). year-habits-ui fix DONE but its verifier did not run. glass-shell fix was cut off mid-way (partial edits are in AppShell/glass.css/tokens/base.css/Settings/Aurora/Segmented/ThemePicker/schema/app.svelte + tests/unit/glass-css.test.ts, segFit.ts) — needs a verifier pass against rev2-design.md / rev2-perf-a11y.md (scratchpad/b): segmented clip at 360, focus ring, reduced transparency for .top.scrolled/.hero, hero blur under hover:none, contrast (.eyebrow .add .ba .ar), print h1, forced-colors, sidebar clipping Settings/Search at 1440x900, calmer clearer Glass material + calm Aurora, Calmer visuals setting.
- Unit: 500 pass; svelte-check 0 errors; build ok (1776 KB). e2e sweep result: see temp sweep4.txt.
- Then step 6: screenshots of all 7 looks (desktop + phone) + nav motion frames, show user, ask before pushing.

## Status 11 Dec ~19:45 — USER FEEDBACK: Glass is too frosted/pastel and GENERIC. Wants: far more transparent ("like white, complete transparent"), features more creative/better, not generic.
- Weekly limit is no longer blocking (user said use extra usage; the 14 Dec resume cron was cancelled).
- Old glass-shell fix workflow stopped (superseded). Local commit 6ac82bf holds all work so far (NOT pushed).
- NOW: design exploration workflow wf_9db2faa3-4e6 (3 prototype directions in scratchpad/design2/{clearwhite,objects,daylight}, then a judge writes a BUILD SPEC). Next: implement the spec in the real app (glass.css, tokens glass block, Aurora, AppShell chrome, Year page, Brain dump), carry over valid review fixes from scratchpad/b/rev2-design.md + rev2-perf-a11y.md (focus ring, reduced transparency incl .top.scrolled/.hero, hover:none blur drop, contrast, sidebar clipping Settings/Search, segmented 360 clip, calmer visuals setting, print h1, forced-colors), rebuild, unit + e2e, screenshots (scripts/agency/_show-glass.mjs <outdir>), show user, ask before push.

## Status 12 Dec ~00:40 — CLEAR GLASS v2 (user: "make it far better, go beyond the prototypes, study high-grossing glassy apps, WOW, no limits")
- Resume crons: 04:16 and 09:17 on 12 Dec (session-only).
- Design round 1 (wf_9db2faa3-4e6): prototypes in scratchpad/design2/{clearwhite,objects,daylight}; judge spec scratchpad/d2/judge.md (winner clearwhite). User saw them and asked to go BEYOND.
- Stubs committed (53e2a38): src/lib/ui/lens.ts (API: initLens(), use:lens={{bezel,disp,ca,radius,circle,mag,xl}}), src/lib/ui/GlassTable.svelte.
- NOW: research+design round 2 workflow wf_ec1aad05-3a3 (research2/{ios26,grossing,craft} screenshots; prototypes design3/{a,b}; judge -> BUILD SPEC v2). Resume with resumeFromRunId if interrupted.
- NEXT: build workflow from spec v2 with disjoint packages — P1 material/tokens/glass.css/lens.ts/GlassTable/controls/Settings(Tinted→data-reduce-transparency, calm visuals)/base focus ring; P2 shell (AppShell nav bead + tab-bar lens bubble + scrub + scroll-edge scrim, Modal sheets, motion.css, App.svelte mounts GlassTable for glass + initLens); P3 Home (glass hero/day instrument + loupe, Do-this-next, Create sheet with parse chips) in src/features/dashboard/* (+ quick/QuickActions); P4 Your year + Brain dump (+ year in pixels). Each with an art-director polish stage that compares app screenshots with the prototype. Carry over valid rev2 fixes (scratchpad/b/rev2-*.md). Then build, unit, e2e sweep, screenshots via scripts/agency/_show-glass.mjs, send to user. NEVER push.

## Status 12 Dec ~01:35 — BUILDING Glass v2 "Light Table"
- Round-2 research + design done (wf_ec1aad05-3a3): research in scratchpad/d3/research-*.md, prototypes design3/{a,b}, BUILD SPEC v2 in scratchpad/d3/judge.md. Accent chosen: vermilion (Glass is a new look). Crystal = hexagonal prism.
- Stubs committed: lens.ts, GlassTable.svelte, src/features/glass/Crystal.svelte (f4958f4).
- RUNNING build workflow wf_29310820-5c1 (script lifeos-clear-glass-build-wf_29310820-5c1.js): 4 packages (material / shell / home / year) each + art-director polish pass. If interrupted (usage limit), first `git add -A src tests && git commit -m "WIP"`, then re-run with resumeFromRunId "wf_29310820-5c1" after adding a RESUMING note to COMMON in the script (like the earlier fix workflow).
- After it: npm run build, vitest, svelte-check, full e2e sweep (node scripts/_e2e-all.mjs routines study year braindump); fix; screenshots with scripts/agency/_show-glass.mjs <outdir> (+ glass close/year/dump shots); send to user. NEVER push.
- 12 Dec 09:20: the 01:35 and 04:16 runs were both cut by the 5-hour limit; partial work committed as 75ed2d6 (35 files + new glass components). Build workflow RESUMED (same run id wf_29310820-5c1, builders told to continue the partial work). Next resume cron: 14:16.

## Status 12 Dec ~23:20 — Glass v2 BUILT and shown to the user (screenshots sent). WAITING for the user's verdict. Do NOT push.
- Commits on upgrade-10 up to d7e4b01 (local only). Unit 561 pass, svelte-check 0 errors, build ok (2.18 MB). e2e: all suites pass when run alone (v2/pickers/widgets/dashboard flaked only under load).
- Screenshot harness: scripts/agency/_show-glass.mjs <outdir> [looks] with SHOW_DAY=1 SHOW_TIME=... (dev helper, not shipped).
- Known open items: lens magnified label shows a doubled edge at the lens boundary; vermilion reads redder than the prototypes (contrast); real-phone performance of Glass unmeasured; Android widgets not restyled for Glass.

## 12 Dec ~23:35 — USER APPROVED PUSH, with a condition
"push it but as a new theme, keep the other themes and their structure as it is; new features may go to other themes too but don't change the UI of the other themes".
- RUNNING isolation workflow wf_edadb923-1fc (diff audit + pixel compare vs main → scope every leak to data-style='glass' → independent verify). Main baseline worktree in scratchpad/iso/main-wt.
- AFTER it passes: commit, merge upgrade-10 into main (fast-forward), push, watch CI (app-e2e, Android APK, Tauri), confirm Vercel deploy + android-latest release rebuilt. Etsy files NOT updated until the user asks.

## 13 Dec — PUSHED. main = upgrade-10 = 9f45e4a (Glass isolated; six looks verified identical to the previous main except the new features). Watching CI; Vercel deploys from main; android-latest APK rebuilt by CI. Etsy files untouched.

13 Dec — CI GREEN on main 1c03c14 (Windows + macOS e2e). Test-only fixes after the Glass push: Calmer-visuals check honours
auto-calm, year label in either date order, clarity check honours OS reduce-transparency, MonthNav focus poll, toast
animation recorded at start. Glass task COMPLETE.
