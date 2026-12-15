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
