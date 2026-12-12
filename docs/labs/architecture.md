**Labs isolation plan, from a read-only look at the code on branch `labs`**

Nothing in the repo was edited. I wrote one probe script, `scripts/agency/_r_isolation.mjs`, ran it and deleted it. It loaded `dist/index.html` in headless Edge, went through onboarding, then checked, per theme, which global styles reach a test `<main><h1><kbd>` placed inside a `.lb-root` div. Results are in `C:/Users/samiu/AppData/Local/Temp/claude/4b530bdaff5d014a/386f3a1b-7057-427f-a544-56e9e423069e/scratchpad/labs/research/isolation/leaks.json`. The screenshot `glass-dashboard-baseline.png` in the same folder actually shows the Paper theme (the last one the script set), not Glass.

What the probe showed:
- `#/labs` currently falls back to the dashboard.
- **Nebula:** a heading inside `<main>` renders with transparent colour.
- **Glass:** the heading becomes weight 700 with −1.35px letter spacing, and `kbd` gets a pill style.
- **Paper:** the heading switches to the "Fraunces Almanac" font.
- **Every theme:** `svg` is forced to `display:block`.
- So without a guard, Labs would look different depending on which of the seven themes the user picked.

## 1. Routing and mounting

Copy the pattern `#/widget` already uses: Labs is its own branch in `App.svelte` and never renders inside `AppShell`.

**`src/lib/router.svelte.ts`**
- Line 20, add to the Route union: `| { name: 'labs'; page?: string; arg?: string }`
- After line 38 (parse): `if (a === 'labs') return { name: 'labs', page: b, arg: parts[2] };`
- After line 55 (href): ``case 'labs': return `#/labs${r.page ? '/' + r.page : ''}${r.arg ? '/' + r.arg : ''}`;``
  - TypeScript forces this case: `href` has no default, so a missing case fails `npm run check`.
- Line 76 (depth): add `|| r.name === 'labs'`. This only matters for Glass page transitions, and those never run because Labs has no `#main`.

Labs keeps its own sub-routing (`#/labs/calendar/2026-12`, and so on) by reading `router.route.page` and `router.route.arg` inside `src/features/labs/`.

**`src/App.svelte`**
- Line 122: change to `{#if route.name !== 'widget' && route.name !== 'labs'}`. This stops Aurora (its pointermove listener and animation loop) and GlassTable from running behind Labs.
- After line 138, add: `{:else if route.name === 'labs'}<LabsApp />`. That puts it after the onboarding gate and outside the backup and "updated in another window" banners and `AppShell`.
- Lines 172–174 stay as they are, so the reminder alert, toasts, focus overlay, routine runner and Weekly Reset still work while in Labs. Labs should show its own notice when `app.staleWindow` is true.
- `routeKey` stays `'labs'` across Labs sub-pages, so line 115's "focus `#main` and scroll to top" runs once on entry only.
- Labs gets no `id="main"`. Use `<main id="labs-main">`, which also avoids the Glass `#main` rule at `glass.css` line 45.

Use a static import. The build is one HTML file (`vite-plugin-singlefile`, `cssCodeSplit:false`), so Labs code and CSS ship in every build anyway. A dynamic import also works (`widgets.svelte.ts` line 134 already uses one and `check-singlefile` passes). Either way, Labs modules must do nothing when imported: no database opened until mount.

## 2. Style isolation

Shadow DOM is not workable here:
- Svelte's component CSS is compiled into the single global stylesheet, not into a shadow root.
- Svelte's custom-element docs say global styles don't reach inside custom elements.
- The shortcut handler (`shortcuts.svelte.ts` line 53) looks for `dialog[open]` on the document and couldn't see dialogs inside a shadow root.

CSS layers and `@scope` don't help either. MDN says unlayered rules beat layered ones for normal declarations, and that `@scope` "does not completely isolate" a subtree. Global rules still reach in, and specificity decides.

Recommended approach instead:
1. **A root marker on `<html>`.** Labs sets `<html data-labs>` on mount and removes it on unmount. Never touch `data-theme`, `data-style`, `class` or `style` on `<html>`:
   - `widgets.svelte.ts` line 74 (`themeKey`) re-publishes the Android/Windows widgets whenever `data-theme` or `data-style` changes.
   - Line 63 (`readTheme`) reads `--surface`, `--text` and `--accent` from a probe element on `<body>`.
   - Line 126 copies `data-theme`, `data-style`, `class` and `style` into the pop-out window.
   - `data-labs` is in none of these, so widgets and the pop-out stay untouched.
2. **Labs tokens live on the Labs root only.** Prefix them `--lb-*`. `--lx` is already taken by Glass (`app.svelte.ts` line 186). Labs may also redefine `--font-display`, `--focus`, `--radius-xs` and `--accent-ink` on `.lb-root` so the `base.css` element rules resolve to Labs values. Never redefine them on `:root`, or the widget colours change.
3. **One guarded reset block,** with enough specificity to beat the theme rules. The highest measured is (0,3,2), from `base.css` line 47:
   - `:global(:root[data-labs]) { background: var(--lb-bg) }` replaces the Glass page background.
   - `:global(:root[data-labs] body::before), :global(:root[data-labs] body::after) { display:none }` turns off the Paper grain, Nebula stars and Soft/Light/Dark dot grid, and stops the Nebula animation.
   - `:global(:root[data-labs] .lb-root.lb-root) :is(h1,h2,h3,p,a,kbd,svg) {…}` sets Labs typography explicitly, including `color` and `-webkit-text-fill-color` for the Nebula transparent heading.
   - A Labs focus ring scoped as `.lb-root.lb-root :is(a[href],button,[role]):focus-visible`.
4. **Avoid global class names.** Prefix every Labs class `lb-`. Never use `.glass`, `.glass-strong`, `.gcard`, `.hero`, `.slab`, `.field`, `.sheet`, `.kicker`, `.group`, `.tile`, `.stat(s)`, `.num`, `.meta`, `.muted`, `.card`, `.press`, `.lift`, `.well`, `.eyebrow`, `.pop`, `.top`, `.bottom`, `.sidebar`, `.fab`, `.edge` or `.ph`. Each of these is targeted by `base.css`, `glass.css`, `studio.css` or `motion.css`.
5. **Don't reuse the app's UI components** (`Card`, `Button`, `Modal` and so on); they follow the user's theme. Labs builds its own small set of primitives in its folder.
6. **Keep honouring user preferences.** The `[data-reduce-motion='true'] *` and `prefers-reduced-motion` rules in `base.css` should keep applying inside Labs.

## 3. Storage

- **Reading real data:** only through existing `src/lib/domain/*` functions (`listTasks`, `getRange('events','by_date',…)`, etc.). They open `lifeos` v6 read-only.
- **Writing real data** (for example ticking a task in Labs): only through the domain writers (`setTaskDone`, `updateTask`). They call `bump()` (`changes.svelte.ts` line 16), so widgets, notifications and other windows stay in sync. No raw `put`.
- **Labs' own data:** a separate IndexedDB called `lifeos-labs` with its own version number and migrations, plus its own BroadcastChannel `lifeos-labs-changes`.
  - Do **not** call `openDB('lifeos-labs')` from `idb.ts`. It caches one connection (`dbPromise`, line 72), so it would quietly hand back the main `lifeos` database. Labs needs its own small opener.
  - Never open `lifeos` with a different version number: `onversionchange` would flag every open window as stale (`app.svelte.ts` line 29).
- **Backups:** `BACKUP_STORES` and the restore check cover only `STORES` (`schema.ts` line 503; `backup.ts` line 120). Labs data is therefore never in backups, restores or migrations, and the Labs screen should say so.
- **"Delete everything":** this does not clear the Labs database. No change to `backup.ts` is needed. On mount, Labs reads `meta.lastResetAt` and `meta.lastRestoreAt` from the main database (`backup.ts` lines 190 and 231). If either is newer than Labs' own "last checked" time, Labs clears itself. Labs also offers its own "Clear Labs data" button.
- **Small Labs flags** (such as "show in sidebar") go in localStorage under `lifeos.labs.*`, the same way `prefs.svelte.ts` stores `lifeos.ui`. Not in Settings, so not in backups.

## 4. Notifications and widgets

- `initReminders` and `initNotifications` start at boot, not in `AppShell`, so they keep running in Labs.
- `initWidgets()` and `initShortcuts()` only start inside `AppShell`'s effect (line 30). If someone reloads or opens straight to `#/labs`, Android widgets would never publish in that session. **Labs should call the existing `initWidgets()` on mount.** It is idempotent, so this is safe.
- Don't start shortcuts inside Labs: they open the quick-add and plan screens, which live in the unmounted `AppShell`.
- The Ctrl/⌘+K palette is also unmounted in Labs, so Labs needs its own.

## 5. Entry points, kept small

| Where | Change | Seen by tests and pixel compare? |
|---|---|---|
| Phone "More" sheet, `AppShell.svelte` lines 444–452 | One `<a href="#/labs">` row after the theme button (line 450) | No. It's inside the sheet; `nav.bottom` keeps exactly 5 items (`file-launch.mjs` line 157) |
| Command palette, `CommandPalette.svelte` line 57 | Push `p-labs` "Labs · preview" **after** `a-keys` | No. The first 14 results shown on an empty search are unchanged; it appears when typed |
| Settings, `Settings.svelte` before line 228 (the About card) | A "Labs (preview)" card with an Open button and a "Show in sidebar" switch | Only on `#/settings`, which the pixel compare doesn't capture |
| Desktop sidebar, `AppShell.svelte` after line 370 | Optional link, only when `lifeos.labs.sidebar === '1'` | Off by default, so no change. Placing it after Settings keeps `.foot a` pointing at Settings (`newlooks.mjs` line 219). The collapsed-sidebar styles in `layout.css` already handle `.foot a` |

Don't put the link inside the sidebar `<nav>`: `file-launch.mjs` lines 20 and 90 check links there by position (`nav[1]==='Habits'`).

Don't add Labs as a theme in `theme.ts`: tests expect exactly seven (`newlooks.mjs` line 54; `v2.mjs` line 163).

## 6. Files touched outside `src/features/labs/`

1. `src/lib/router.svelte.ts` (about 4 lines)
2. `src/App.svelte` (2 lines plus an import)
3. `src/features/shell/AppShell.svelte` (one row in the More sheet, plus the optional sidebar link)
4. `src/features/shell/CommandPalette.svelte` (1 line plus an icon)
5. `src/features/settings/Settings.svelte` (1 card)

No changes to `nav.ts` (`groupOfRoute` falls through to `'dev'`, which is harmless), `main.ts`, the global CSS, `schema.ts`, `idb.ts`, `backup.ts` or the widget code.

## 7. Risks and how to show nothing else changed

**Risks:**
- Theme styles leaking into Labs (confirmed above); handled by section 2.
- Widget colours or pop-out changing if Labs touches `<html>`; handled by using only `data-labs`.
- The stale `openDB` connection trap.
- Labs data surviving "Delete everything", and not being backed up.
- `initWidgets` never running if the session starts in Labs.
- The focus timer's floating pill overlapping the Labs layout.
- A bigger single-file build (currently 2.18 MB).

**Verification:**
1. **Pixel compare:** build main as A and `labs` as B, then run `THEMES="Light,Soft,Dark,Paper,Night Ink,Nebula,Glass" node scripts/promo/_compare-modes.mjs A/dist/index.html B/dist/index.html out`. Expect every one of the 10 pages × 7 themes to be IDENTICAL. Add a 390×844 phone pass (the script is desktop-only) to cover `nav.bottom`.
2. **New unit test, `labs-css.test.ts`,** in the same style as `glass-css.test.ts`: every `:global(` in `src/features/labs/**` must start with `:root[data-labs]`; no `lb-` file may use the forbidden class names; Labs code must never write `dataset.theme`, `dataset.style` or `documentElement.style`.
3. **Unit tests:** `parse('#/labs/calendar/x')` and `href` round-trip; the Labs database never opens `lifeos`, and `createBackup()` keys are unchanged.
4. **e2e:** open `#/labs`, then check `aside.sidebar` and `nav.bottom` are absent, `html[data-labs]` is set, and `readTheme()` gives the same result before and after. Exit Labs and check `data-labs` is removed. Run the existing `npm test`, `npm run check` and all e2e suites unchanged.

Sources: [MDN @layer](https://developer.mozilla.org/en-US/docs/Web/CSS/@layer), [MDN @scope](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope), [Svelte custom elements API](https://svelte.dev/docs/custom-elements-api), [sveltejs/svelte#16130](https://tgfed.nhyvvfeijnh.workers.dev/sveltejs/svelte/issues/16130)