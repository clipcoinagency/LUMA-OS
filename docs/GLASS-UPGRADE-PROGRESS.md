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
- [ ] 3. Build packages in parallel (Glass theme / Motion+nav / Year page / Brain dump+prompts+gentle streaks) — first run (wf_5e5efee4-d84) was cut off by the usage limit; partial work saved as local commit 3053037. RESUMED 11 Dec 03:55 as workflow wf_3f26ac46-691 (same script; agents told to continue the partial work). If interrupted again: Workflow({scriptPath:<session workflows/scripts/lifeos-glass-build-wf_5e5efee4-d84.js>, resumeFromRunId:"wf_3f26ac46-691"}).
- [ ] 4. Integrate: svelte-check, unit, build, fix e2e expectations (theme count 6→7, nav lists now include "Your year"), full e2e sweep
- [ ] 5. Adversarial review (design + correctness + perf) and fixes
- [ ] 6. Screenshots/preview for the user (all 7 looks, phone + desktop, nav motion clip) — then STOP and ask whether to push
