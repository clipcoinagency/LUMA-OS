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
- [ ] 1. Research workflow (videos deep-dive, big apps esp. calendars, indie competitors + reviews/pricing, architecture map for isolation)
- [ ] 2. Product strategy + concept (what Labs IS), design direction exploration (prototypes) + judge
- [ ] 3. Build Labs (isolated) in packages + art-director polish
- [ ] 4. QA: isolation proof (pixel compare all 7 looks vs main), e2e, Labs e2e, responsive, console
- [ ] 5. Show user (screenshots + walkthrough); push only after their OK
