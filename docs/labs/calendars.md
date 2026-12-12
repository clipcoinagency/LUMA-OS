**Calendar UX research: 15 patterns and 5 open gaps (research only, no repo edits)**

## The 15 most important patterns

**1. Views that switch by number and by letter.** Google Calendar uses `1`/`d` for day, `2`/`w` week, `3`/`m` month, `4`/`x` custom N-day and `5`/`a` agenda. `t` goes to today, `j`/`n` to the next period, `g` to a date, `c` creates, `/` searches. Fantastical offers DayTicker, Day, Week, Month, Quarter and Year. The lesson: the number of days shown is a setting you can dial, not a fixed mode.

**2. Command bar plus single-letter accelerators.** In Notion Calendar, Cmd/Ctrl+K opens "Type a command…". Each verb shows its own key on the right: Share availabilities `S`, Meet with `F`, Show database `O`. `?` opens a searchable list of every shortcut. Global shortcuts work while the app is in the background.

**3. Natural-language creation with a small, learnable grammar** (Fantastical):
- `at` adds a location and `with` adds invitees.
- `/h` picks a calendar.
- Repeats: "every Tuesday", "Tuesdays and Thursdays", "until 2/5". Alerts: "alert 30 minutes".
- Starting with `todo`/`task`/`reminder` makes a task, and `!!!` raises its priority.
- Text in quotes is kept literal.
- The preview block can be dragged to a new time, and the parsed details update to match.

iOS 27 adds "Smart Event Details", which fills fields as you type. Vimcal and iOS 26 create events from screenshots.

**4. An unscheduled tray, dragged into time blocks.** In Morgen's demo the dragged card lifts and tilts, an empty placeholder stays in the tray, and a grey landing area appears on the grid. Amie: you drop a todo onto a slot, then resize it to set the duration. Structured: long-press, then drag. Akiflow "Time Slots" are labelled containers (such as "Admin") that you fill with tasks, and a task may run longer than its slot.

**5. Tasks live in the grid as checkable blocks.** Morgen and Akiflow put a checkbox inside the block. Structured strikes completed items through. iOS 18 lets you complete reminders inside Calendar. Fantastical carries overdue tasks forward to future days.

**6. The "now" indicator as the hero.**
- Morgen draws a red line with a start triangle, turns the gutter hour label red ("10 AM") and fades past day headers.
- Structured shows "19 min remaining" on the current block and fills it as time passes.
- The Quilt concept card reads "Now · until 11:30 · 50 min left · Next: Stretch and water at 11:30".
- Pawel Wernio's horizontal concept puts a time chip ("8:12") on the axis.

**7. A mini-month that mirrors what's on screen.** Cron/Notion's sidebar highlights the days currently in view and animates in real time as you scroll. TimeTree, Structured and Quilt use week strips with coloured dots per day. Fantastical's calendar dots show event counts.

**8. Event states shown by line style, not extra colours.**
- Notion Calendar: a dotted outline means not yet answered, strikethrough means declined, and a hatched bar means tentative (in the menu-bar list).
- Reclaim: a dashed border marks flexible, auto-managed Focus Time.
- Vimcal: hatched blocks under meetings (likely buffers or holds).
- Fantastical availability marks: solid dot = busy, circle = free, no-entry sign = unavailable, dotted circle = maybe.

**9. Time zones as extra gutter columns.** Notion stacks several zone columns (GMT, EST, PST) and lets you drag them to reorder. Vimcal puts a zone chip ("CDT") at the top of the gutter, and its "Time Travel" shows overlapping working hours. When Cron spots a new time zone, it asks before switching instead of changing silently. Notion's booking page shows "GMT-8 Los Angeles 4:58pm".

**10. Pinch to change density (semantic zoom).** In iOS 18's month view, pinching morphs smoothly between Compact (dots coloured by calendar), Stacked (thin bars) and Details (every title). A List mode shows the month with the chosen day's agenda below. Fantastical's Year view is a heat map (darker = busier, tap to jump), and it also has a Quarter view.

**11. The DayTicker strip and its expand gestures** (Fantastical iPhone):
- Events are coloured pills placed by time of day, and you swipe to change dates.
- Pull down to reveal the month, pull again for full screen, and swipe up for Tasks.
- Rotating to landscape opens Week view.
- Day headers carry the weather (e.g. "74°/60°").

**12. A daily planning ritual with a capacity check.**
- Sunsama: `P` opens planning with the box "What would you like to focus on today?". Beside it sit the shutdown time (5:00 PM), weekly objectives and a daily theme ("Ship day · Every Tuesday"). The plan is reviewed with Undo.
- The planned total ("5:40") sits next to "Add task", and the day shows "6:15 free". Reviews say it warns when planned hours exceed the window (e.g. 10h planned for 6h).
- Akiflow: More → Rituals → Daily Planning, a 5-minute review of yesterday.
- Morgen "Frames" are a template of your ideal week, and its planner flags tasks at risk of being late.

**13. Planned vs actual time.** Each Sunsama row shows actual over planned ("0:55 / 1:45"), and the task view has ACTUAL and PLANNED fields. A progress bar sits under the date, and finished rows sink with their timestamps. Google's Time Insights breaks time down by focus, 1:1 and group meetings, shows week-over-week trends and the busiest day. Hovering a person highlights every meeting with them on the grid.

**14. Gaps, energy and buffers made visible.**
- Structured inserts "30min of free time?" into gaps.
- Its Energy Monitor tags tasks as draining (three levels, roughly 1/2/3 points per 30 minutes), relaxing or neutral. The default limit is 20 points (36–42 recommended). An all-day meter turns green, orange, then red.
- Morgen adds travel time and buffers automatically and re-plans around conflicts.
- Amie's assistant handles "I'm sick, move everything to Thursday".

**15. Colour and type carry meaning.**
- Vimcal colours events automatically by keyword and shows a time breakdown.
- The Callione concept organises by life "Areas" (Personal, Work, Family, Health, Social, Fitness), each with an icon.
- TimeTree uses photo chips for each shared calendar and red Sunday / blue Saturday numerals.
- Structured uses an icon pill whose height equals duration, threaded on one vertical line.
- Sajon's popular Dribbble concept uses huge stacked dates ("13.12 DEC") as the main visual.

**Anti-patterns:** Motion's and Akiflow's purple gradient "AI" heroes are exactly the generic look the brief rules out. Rise was shut down in March 2025 and deleted users' data. Amie has pivoted to meeting notes. Cloud dependence is a real risk that local-first avoids.

## 5 things nobody does well yet (suited to a local-first offline app)

1. **Plan-vs-lived "ghost layer".** Freeze the morning plan as a faint ghost behind what actually happened. At Close the day, show the difference: moved, skipped, overran, done early. Roll it into a weekly "plan accuracy" heat map. Sunsama shows numbers per task, but nobody shows the two shapes of the day overlaid.

2. **Life lenses on one time grid.** Overlay bills due, habit windows, workouts, sleep, safe-to-spend days and goal milestones, switched as lenses (Money, Body, Focus). The Year heat map can switch lens too: busyness, spending, habits, mood. Cloud calendars can't do this because they don't hold that data. Life OS does.

3. **A personal energy curve as the day's background.** Learn it on the device from when tasks actually get finished and from quick energy ratings. Drag-and-drop then snaps toward high-energy slots. Structured's version is a points total, not a curve along the timeline.

4. **One continuous zoom canvas.** Ctrl+scroll or pinch should move hour → day → week → month → year without switching modes. Blocks become bars, then dots, then heat colours, and the "now" anchor stays fixed. Apple only does this inside the month view. With all data in memory, every frame can be instant offline.

5. **Offline grammar plus a one-key "reflow".** Use a predictable on-device parser (Fantastical-style tokens) with live highlighting of each token. When something overruns, one key pushes the rest of the day later. It previews what falls off into tomorrow, with full undo. Add single-file export and instant search across years of history, since there is no server that can disappear like Rise's did.

## Sources
- https://flexibits.com/fantastical
- https://flexibits.com/fantastical/help/adding-events-and-tasks
- https://flexibits.com/fantastical/help/calendar-views
- https://flexibits.com/fantastical-ios/help/calendar-views
- https://apps.apple.com/us/app/fantastical-calendar/id718043190
- https://www.notion.com/product/calendar
- https://www.notion.com/help/notion-calendar-keyboard-shortcuts
- https://builtformars.com/company/cron
- https://www.morgen.so
- https://akiflow.com
- https://product.akiflow.com/help/articles/3089241-time-slots
- https://www.sunsama.com
- https://help.sunsama.com/docs/daily-planning
- https://www.asianefficiency.com/schedule-management/sunsama-review/
- https://structured.app
- https://help.structured.app/en/articles/998530
- https://apps.apple.com/us/app/structured-daily-planner/id1499198946
- https://www.vimcal.com
- https://reclaim.ai
- https://timetreeapp.com/intl/en
- https://www.risecalendar.com
- https://amie.so
- https://amie.so/documentation/features/tasks
- https://www.usemotion.com
- https://support.google.com/calendar/answer/37034
- https://support.google.com/calendar/answer/10738043
- https://www.macrumors.com/2024/06/18/ios-18-whats-new-in-the-calendar-app/
- https://9to5mac.com/2026/06/24/heres-everything-new-for-apple-calendar-in-ios-27/
- https://9to5mac.com/2025/10/21/ios-26-gives-apples-calendar-app-a-convenient-new-advantage/
- https://dribbble.com/shots/27644473-Personal-Life-Calendar-Schedule-Management-Dashboard
- https://dribbble.com/shots/27879127-Quilt-ADHD-Day-Planner-App
- https://dribbble.com/shots/3993559-Timeline-day-planner
- https://dribbble.com/search/calendar-app

## Screenshots (all viewed)
Folder: C:/Users/samiu/AppData/Local/Temp/claude/4b530bdaff5d014a/386f3a1b-7057-427f-a544-56e9e423069e/scratchpad/labs/research/calendar/

Most useful:
- notioncal-0.png to notioncal-3.png (time-zone columns, Cmd+K, dotted and struck events)
- morgen-0.png to morgen-2.png (now line, drag ghost)
- sunsama-0.png to sunsama-3.png (planned/actual, planning ritual)
- structured-2.png, structured-appstore-0.png (timeline, gap prompt)
- vimcal-0.png to vimcal-2.png
- reclaim-0.png, reclaim-1.png
- timetree-0.png
- fantastical-appstore-0.png
- akiflow-0.png
- rise-0.png (shutdown notice)
- builtformars-cron-0.png
- dshot-0.png, dshot-6.png, dshot-7.png, dshot-9.png, dribbble-1.png (concepts)

Others in the folder: amie-*, motion-*, gcal-*, fantastical-*, apple-cal-mac-0.png, plus page text dumps text1.txt to text3.txt. The Behance page wouldn't load. My temporary scripts in scripts/agency/ were deleted.