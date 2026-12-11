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
