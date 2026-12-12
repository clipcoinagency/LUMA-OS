**Research: what successful life and productivity apps get right (for Life OS Labs)**

**Method.** I loaded 33 product sites and 22 App Store pages with Playwright (Edge, headless), saved the text from each, and pulled ratings from the iTunes Search API. I viewed 27 of the screenshots. Nothing in the repo was changed: my two `_r_apps_*` scripts are deleted. Other agents' `_r_calendar*` and `_r_competitors.mjs` files are still in `scripts/agency/`.

**Market signal (App Store rating counts, used as a proxy for reach).**
- Consumer life and wellbeing apps: Finch 785K, Oura 335K, Structured 170K, Todoist 132K, Monarch 123K, Day One 119K, WHOOP 102K, Opal 93K, Rise 76K, YNAB 62K, TickTick 47K, Copilot 31K, Things 28K, Streaks 27K, Tiimo 23K.
- "Pro" AI planners: Sunsama 538, Morgen 217, Akiflow 212, Amie 128.
- In 2026 Sunsama, Akiflow, Amie, Routine, Any.do, Todoist and Linear all rewrote their homepages around AI agents and MCP.
- So the large, open space is a visual, gentle, private life planner, not another AI work tool.

## Ranked opportunities for Labs

**1. A morning "front page" with one number and one sentence.** This is what gets people to open the app every morning.
- Oura shows Readiness 88 with "Go get 'em". WHOOP shows three dials (Sleep 75%, Recovery 85%, Strain 14.2). Copilot shows "$2,272 left".
- Dia's Morning Brief is laid out like a newspaper: serif "The Friday Brief", a vertical date, a painting, and one push for the day.
- Local version: a "Day shape" made from calendar load, bills due, habits, sleep/energy log and budget left. The headline comes from templates, not AI. Tapping it drills into the detail.

**2. A guided plan with capacity math, plus a shutdown step.**
- Sunsama's plan screen has a brain-dump box ("What would you like to focus on today?"), a shutdown time and weekly objectives. Each task shows planned vs actual time, and the day header shows the total (5:40).
- Morgen flags tasks at risk of running late and carries over unfinished ones.
- Local version: add up estimates, compare with free calendar time, and say "Over by 1h 20 — move 2 things?". The same flow ends the day in "Close the day".

**3. One vertical timeline for the whole day.**
- Structured (15M+ downloads, 500K+ Pro users) puts tasks, events and routines on a single line with icons.
- Tiimo (App of the Year) adds a visible countdown ("Stay focused, not frozen") and lets users choose colours and icons.
- Things shows the day's calendar events at the top of Today.
- Labs version: events, tasks, routines, bills and habits share one time axis, with a "now" needle and a countdown for the current block.

**4. Pause without guilt: a status, not a streak.**
- Gentler Streak lets you set your status (Active / On a Break / Sick / Injured) and says it has "streaks that celebrate rest".
- Oura has Rest Mode. Streaks keeps your streak safe on scheduled days off. A Finch reviewer: "You also don't get penalized/made to feel bad."
- Labs version: one global "Life status" switch that pauses streaks, softens goals and hides overdue counts.

**5. Habits that tick themselves off.** Streaks links tasks to Apple Health and marks them done when the data arrives. Life OS can do this with data it already holds:
- Fitness log → workout habit.
- No spending today → no-spend habit.
- A completed focus session → deep-work habit.
- A journal entry → reflect habit.

**6. "Ideal week" templates with a planner that suggests, not AI.** Morgen's Frames template your ideal week; the planner previews a schedule and you accept or adjust it. A fixed set of rules (priority, energy window, duration, free gaps) gives about 80% of what Motion or Akiflow's "AI auto-schedule" does, offline. Motion charges about $19/month for its version.

**7. Finance: one number, plus insights it works out itself.**
- Copilot: "$3,900 left", "$8 under", and proactive notes such as "Gas is down $190 a month, Transit is up $95", plus "Instructions" like tagging a trip's spending.
- YNAB asks "What's it for?" before you spend. Monarch ties goals to cash flow.
- Local version: month-over-month category changes, bills landing before payday, and trip tags with date ranges. All are simple rules on data the app already has.

**8. Resurfacing memories.** Day One's "On This Day" is the feature its users praise in public (Ali Abdaal cites it). Labs could show past notes and journal entries, finished goals and spending from this date in earlier years. That links Your year, Notes and Seals.

**9. A command bar for keyboard users.**
- Raycast sells speed ("Think in milliseconds", Ctrl K actions). Notion Calendar advertises its "command menu and shortcuts". Linear and Superhuman are the craft benchmarks.
- Labs version: Ctrl K with typed sentences, e.g. "rent 1200 on the 1st monthly" creates a bill, "gym tue thu 7am" creates a routine. Every action reachable from the keyboard.

**10. Brain dump, then triage.** Sunsama and TickTick turn free text or voice into dated tasks. A local date parser can split each line into a task, event, bill, note or goal, with a review step before anything is filed. This builds on the existing Brain dump.

**11. Widgets you can read at a glance.** Tiimo says "Your schedule, one tap away", and Streaks and Structured ship home-screen widgets. Labs widget idea: what's next, the countdown, money left and the day's status. The Android native-widget work already in the app can carry this.

**12. One earned moment of delight per day.**
- Streaks: when all tasks are done, the page turns gold.
- Opal: collectible "Focus Gems".
- Finch: a pet you care for (the biggest result in this set, at 785K ratings). Tiimo: confetti on tick-off.
- Keep it to one "day complete" moment. No points everywhere.

**13. A first open that already knows you.**
- Rise works out your sleep need from phone history on day one. Copilot says you can "build a personalized budget in minutes".
- Labs should pre-fill itself from existing Life OS data, so it is never an empty dashboard.

**14. Spaces for areas of life.** Dia has Profiles for work, freelance and personal life. Labs could switch the dashboard's focus by area (Work, Home, Health, Money) without switching apps.

## Design lessons
- **Hierarchy:** score, then a one-line explanation, then the detail (Oura, WHOOP, Copilot). One headline number per screen.
- **Typography over cards:**
  - Dia, Tiimo ("Monday" in serif) and Day One (date column, photo list) feel premium through type and layout, not containers.
  - Avoid what Reflect (purple glow, "Think better") and Akiflow (a purple-gradient "powered by AI") do; that is the look the brief rejects.
- **Time is the main axis.** Timelines, planned vs actual, and countdowns beat lists of cards.
- **Colour carries meaning only.** WHOOP's green/yellow/red recovery, Structured's colour per task, Oura's dark UI with one accent.
- **Restraint sells.** Things users praise the team for "knowing when to say 'no'"; Things sits at #4 in Productivity with no subscription.
- **Copy:** speak like a calm person ("Today Feels Great", "Go get 'em"), not a dashboard.

## Pricing (what a one-time purchase replaces)
| App | Price |
|---|---|
| Things | $9.99 iPhone, $49.99 Mac, one-time |
| Streaks | $5.99, one-time, "no subscription" |
| Structured | $29.99/yr or $99.99 lifetime |
| Tiimo | $79.99/yr |
| Sunsama | $20–25/mo |
| Motion | $19+/mo |
| Akiflow | $8–14/mo |
| Todoist Pro | about $60/yr |
| TickTick | $49.99/yr |
| YNAB | $109/yr |
| Monarch | $99.99/yr |
| Copilot | about $95–119/yr |

- Sunsama, YNAB, Structured and TickTick together come to roughly $430 a year.
- The Etsy pitch: "replaces ~$400/yr of subscriptions, private, offline".
- The third-party price figures conflict in places; check the vendors' own pages before using them in marketing.

## Sources
https://www.sunsama.com/ · https://www.usemotion.com/ · https://akiflow.com/ · https://ticktick.com/ · https://www.todoist.com/ · https://culturedcode.com/things/ · https://www.any.do/ · https://routine.co/ · https://amie.so/ · https://www.morgen.so/ · https://www.craft.do/ · https://structured.app/ · https://www.tiimoapp.com/ · https://reflect.app/ · https://dayoneapp.com/ · https://bear.app/ · https://www.copilot.money/ · https://www.ynab.com/ · https://www.monarch.com/ · https://habitify.me/ · https://streaks.app/ · https://gentlerstories.com/gentlerstreak · https://opalapp.com/ · https://www.risescience.com/ · https://superhuman.com/ · https://www.raycast.com/ · https://www.diabrowser.com/ · https://linear.app/ · https://www.notion.com/product/calendar
App Store: https://apps.apple.com/us/app/id1499198946 (Structured) · id1480220328 (Tiimo) · id1528595748 (Finch) · id1576857102 (Gentler) · id1447330651 (Copilot) · id904237743 (Things) · id1043837948 (Oura) · id933944389 (WHOOP) · id963034692 (Streaks)
Pricing: https://www.asianefficiency.com/schedule-management/sunsama-review/ · https://habitbox.app/blog/structured-app-review · https://lifestack.ai/blog/tiimo-pricing · https://www.costbench.com/compare/ynab-vs-copilot-money/ · https://www.thepennyhoarder.com/budgeting/budgeting-copilot-money-review/ · https://dev.to/pickuma/motion-vs-akiflow-vs-sunsama-ai-calendar-planners-compared-in-2026-525h · https://morgen.so/blog-posts/motion-pricing

## Screenshots (all in `C:/Users/samiu/AppData/Local/Temp/claude/4b530bdaff5d014a/386f3a1b-7057-427f-a544-56e9e423069e/scratchpad/labs/research/apps/`)
- **Viewed:** store_structured.jpg, store_tiimo.jpg, store_finch.jpg, store_copilot.jpg, store_gentler.jpg, store_oura.jpg, store_whoop.jpg, store_things.jpg, web_sunsama_1.jpg, web_sunsama_2.jpg, web_akiflow_0.jpg, web_linear_0.jpg, web_raycast_0.jpg, web_raycast_1.jpg, web_copilot_1.jpg, web_streaks_1.jpg, web_gentler_1.jpg, web_morgen_1.jpg, web_opal_1.jpg, web_opal_2.jpg, web_dia_1.jpg, web_structured_1.jpg, web_dayone_1.jpg, web_things_1.jpg, web_tiimo_1.jpg, web_reflect_0.jpg, web_monarch_1.jpg
- **Also there:** web_<app>_0..3.jpg for all 33 sites, store_<app>.jpg for 22 apps, matching .txt page text, and meta.json (iTunes ratings and descriptions). mem.ai never loaded (the page navigated away during capture).