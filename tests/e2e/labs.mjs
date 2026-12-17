// Meridian (#/labs, preview) e2e on the BUILT file from file:// — isolation from the seven Life OS looks, the shell,
// its keyboard, the entry points and exit, the sample week and the data boundary (docs/labs/architecture.md §7).
//  1. onboarding → for each of the 7 looks: enter #/labs, check <html data-labs>, no AppShell/Aurora/Glass table,
//     the look's own attributes and widget colours unchanged, and the computed styles of h1/p/a/kbd/svg inside
//     .lb-root and the page background IDENTICAL across looks (no theme leaks in); exit removes data-labs.
//  2. keyboard: Esc on the bare shell doesn't exit; Life OS single keys don't fire; Ctrl K opens Meridian's own bar.
//  3. entry points: command palette, Settings card (+ sidebar switch → link after Settings), phone More sheet.
//  4. sample week banner + one-click clear; About popover (Export / Clear Meridian data); night sheet; reduced motion;
//     tabular figures in "Meridian UI".
//  5. flows on a fixed clock: NL add (Life OS task, Shelf item), tick a real task in Today → done in Life OS Tasks,
//     keyboard placement and pointer drag onto the Line update capacity, zoom 1–5, timer start/stop records lived
//     time, Sick → over capacity → Reflow preview + Undo, Review close/reopen, every tab at 1440 and 390 with no
//     horizontal overflow, clear sample; no console errors anywhere.
import { chromium } from 'playwright';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
const base = url.split('#')[0];
const channel = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'msedge';

let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) { failed++; if (process.env.GITHUB_ACTIONS) console.log(`::error title=e2e check failed::${name}${detail ? ' — ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : ''}`); } console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`); };
const errors = [];

/** Fresh workspace through onboarding (defaults, name "Sam"). */
const onboard = async (pg) => {
  await pg.goto(url);
  await pg.getByRole('button', { name: /Set up my workspace/ }).click();
  const next = () => pg.getByRole('button', { name: 'Continue', exact: true });
  await pg.getByRole('heading', { name: 'Where would you like to start?' }).waitFor();
  await next().click();
  await pg.getByRole('heading', { name: 'Fine-tune your areas' }).waitFor();
  await next().click();
  await pg.getByRole('heading', { name: 'Pick your look' }).waitFor();
  await next().click();
  await pg.getByLabel('What should we call you?').fill('Sam');
  await next().click();
  await pg.getByRole('button', { name: 'Create workspace', exact: true }).click();
  await pg.getByRole('button', { name: /Open my workspace/ }).click();
  await pg.getByRole('heading', { level: 1, name: /, Sam$/ }).waitFor();
};

console.log(`▶ ${channel}`);
const profile = path.join(os.tmpdir(), `lifeos-labs-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const themeRadio = (name) => page.locator('[role=radio]', { has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
const setTheme = async (name) => {
  await page.goto(`${base}#/settings`);
  await page.locator('main h1').first().waitFor();
  await themeRadio(name).click();
  await page.waitForFunction((n) => document.documentElement.dataset.theme === n, name === 'Night Ink' ? 'ink' : name.toLowerCase());
  await page.locator('[role=radio][aria-checked=true]', { has: page.locator('.name', { hasText: new RegExp('^' + name + '$') }) }).waitFor();
  // Life OS adds <html class="theme-transition"> for 400 ms after a switch; wait it out so before/after snapshots are stable (slow CI).
  await page.waitForFunction(() => !document.documentElement.classList.contains('theme-transition'), null, { timeout: 5000 });
  await page.waitForTimeout(100);
};
const enterLabs = async () => {
  await page.evaluate(() => { location.hash = '#/labs'; });
  await page.locator('main#labs-main.lb-root').waitFor();
  await page.locator('.lb-bar .lb-tab[aria-current=page]').waitFor();
};
/** Life OS look state that Meridian must never change (and what the widgets read). The time-of-day light variables
 *  on <html> tick with the real clock, so only their presence is compared, not their values. */
const lookState = () => page.evaluate(() => {
  const h = document.documentElement;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const tok = (t) => { probe.style.color = `var(${t})`; return getComputedStyle(probe).color; };
  const out = { theme: h.getAttribute('data-theme'), style: h.getAttribute('data-style'), cls: h.getAttribute('class'), inline: (h.getAttribute('style') ?? '').replace(/(--tod-hue|--tod-strength|--light|--lx|--warm):[^;]*/g, '$1:<clock>'), surface: tok('--surface'), text: tok('--text'), accent: tok('--accent') };
  probe.remove();
  return out;
});
/** Computed styles inside .lb-root for the elements the looks restyle, plus the page background and body pseudos. */
const labsLook = () => page.evaluate(() => {
  const host = document.getElementById('labs-main');
  const box = document.createElement('div');
  box.innerHTML = '<h1>Heading</h1><h2>Sub</h2><p>Text</p><a href="#/labs">Link</a><kbd>K</kbd><svg width="10" height="10"></svg><button type="button">B</button>';
  host.appendChild(box);
  const pick = (el) => { const c = getComputedStyle(el); return [c.color, c.webkitTextFillColor, c.fontFamily, c.fontWeight, c.letterSpacing, c.fontSize, c.display, c.backgroundColor, c.backgroundImage, c.borderRadius, c.textShadow].join('|'); };
  const out = {};
  for (const el of box.children) out[el.tagName] = pick(el);
  box.remove();
  const html = getComputedStyle(document.documentElement), body = document.body;
  out.htmlBg = html.backgroundColor + '|' + html.backgroundImage;
  out.bodyBefore = getComputedStyle(body, '::before').display + '|' + getComputedStyle(body, '::before').content;
  out.bodyAfter = getComputedStyle(body, '::after').display + '|' + getComputedStyle(body, '::after').content;
  out.root = pick(host);
  return out;
});

try {
  // ---------------------------------------------------------------- onboarding
  await onboard(page);

  // ---------------------------------------------------------------- 1. isolation in all seven looks
  let first = null;
  for (const look of ['Soft', 'Light', 'Dark', 'Paper', 'Night Ink', 'Nebula', 'Glass']) {
    await setTheme(look);
    const before = await lookState();
    await enterLabs();
    const inLabs = await page.evaluate(() => ({
      labs: document.documentElement.hasAttribute('data-labs'),
      shell: !!document.querySelector('aside.sidebar, nav.bottom, #main'),
      aurora: !!document.querySelector('.aurora, .table'),
    }));
    check(inLabs.labs && !inLabs.shell && !inLabs.aurora, `${look}: Meridian mounts outside AppShell, with <html data-labs>, no Aurora / Glass table`, JSON.stringify(inLabs));
    check(JSON.stringify(await lookState()) === JSON.stringify(before), `${look}: the look's attributes and widget colours are unchanged inside Meridian`);
    const lk = await labsLook();
    if (!first) first = lk;
    const diff = Object.keys(first).filter((k) => first[k] !== lk[k]);
    check(diff.length === 0, `${look}: headings, text, links, kbd, svg, background and body pseudos are identical to Soft`, diff.map((k) => `${k}: ${lk[k]} ≠ ${first[k]}`).join(' ; ').slice(0, 400));
    check(lk.bodyBefore.startsWith('none') && lk.bodyAfter.startsWith('none'), `${look}: body::before/::after are off (no grain, stars or dot grid)`);
    await page.locator('.lb-bar .lb-exit').click();
    await page.locator('main#main').waitFor();
    check(!(await page.evaluate(() => document.documentElement.hasAttribute('data-labs'))), `${look}: exit removes data-labs`);
    { const after = await lookState(); check(JSON.stringify(after) === JSON.stringify(before), `${look}: the look is the same after leaving Meridian`, JSON.stringify(after) === JSON.stringify(before) ? "" : `${JSON.stringify(before)} → ${JSON.stringify(after)}`); }
    check(page.url().endsWith('#/settings'), `${look}: "Exit to Life OS" returns to the page you came from`, page.url().split('#')[1]);
  }
  check(first && /^rgb\(244, 241, 251\)/.test(first.htmlBg), 'Day sky base colour is #F4F1FB (light pastel glass, GLASS.md §2)', first?.htmlBg);
  check(first && /Meridian UI/.test(first.root), 'Meridian UI is the root face', first?.root);

  // ---------------------------------------------------------------- 2. keyboard isolation
  await setTheme('Soft');
  await enterLabs();
  await page.locator('#labs-main').focus();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(page.url().includes('#/labs'), 'Esc on the bare shell does not exit Meridian');
  for (const k of ['n', 'e', 'r', 'f', ',']) await page.keyboard.press(k);
  await page.waitForTimeout(200);
  check(page.url().includes('#/labs') && !(await page.evaluate(() => !!document.querySelector('dialog[open]'))), 'Life OS single-key shortcuts (n e r f ,) do not fire inside Meridian');
  await page.keyboard.press('Escape');                                      // close Meridian's own add bar (N)
  await page.keyboard.press('Control+k');
  check(await page.getByRole('dialog', { name: 'Command bar' }).isVisible(), 'Ctrl K opens Meridian’s own command bar');
  await page.keyboard.press('Escape');
  check(!(await page.getByRole('dialog', { name: 'Command bar' }).isVisible()) && page.url().includes('#/labs'), 'Esc closes the command bar and stays in Meridian');
  await page.keyboard.press('g'); await page.keyboard.press('l');
  await page.waitForFunction(() => location.hash === '#/labs/line');
  await page.locator('.lb-tab[aria-current=page]', { hasText: 'Line' }).waitFor({ timeout: 5000 }).catch(() => {});
  check(await page.locator('.lb-tab[aria-current=page]', { hasText: 'Line' }).isVisible(), 'G then L goes to the Line (sub-route #/labs/line)');
  await page.keyboard.press('g'); await page.keyboard.press('t');
  await page.waitForFunction(() => location.hash === '#/labs/today');
  check(true, 'G then T goes back to Today');

  // ---------------------------------------------------------------- 4. sample week, About, boundary note
  // the page swap after G T is a tick behind the hash: wait for the footer rather than racing it
  await page.getByText('not part of Life OS backups').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  check(await page.getByText('not part of Life OS backups').first().isVisible(), 'The backups boundary note is shown');
  const offer = page.getByRole('button', { name: 'Try with a sample week' }).first();
  check(await offer.isVisible(), 'A blank workspace is offered the sample week');
  await offer.click();
  await page.getByText('Sample week.').waitFor();
  check(await page.getByRole('button', { name: 'Clear sample' }).isVisible(), 'Sample banner: "Nothing here is yours" with Clear sample');
  await page.getByRole('button', { name: 'Clear sample' }).click();
  await page.getByRole('button', { name: 'Try with a sample week' }).first().waitFor();
  check(!(await page.getByText('Sample week.').isVisible()), 'Clear sample removes it in one click');
  await page.locator('.lb-bar .lb-tag').click();
  const about = page.getByRole('dialog', { name: 'About Meridian' });
  await about.waitFor();
  check(await about.getByRole('button', { name: 'Export Meridian data (JSON)' }).isVisible() && await about.getByRole('button', { name: 'Clear Meridian data' }).isVisible(), 'About Meridian: Export and Clear Meridian data');
  check(await about.getByText('Not in this preview').isVisible(), 'About Meridian: the integration boundary is labelled');
  await page.keyboard.press('Escape');
  check(!(await about.isVisible()) && page.url().includes('#/labs'), 'Esc closes the About popover (and stays in Meridian)');

  // tabular figures survive the font subset (DESIGN §3.3)
  const tnum = await page.evaluate(async () => {
    await document.fonts.ready;
    const s = document.createElement('span');
    s.style.cssText = 'font-family:"Meridian UI";font-size:40px;font-variant-numeric:tabular-nums;position:absolute;white-space:nowrap';
    document.getElementById('labs-main').appendChild(s);
    s.textContent = '1111'; const a = s.getBoundingClientRect().width;
    s.textContent = '0000'; const b = s.getBoundingClientRect().width;
    s.remove();
    return { a, b, loaded: document.fonts.check('40px "Meridian UI"') };
  });
  check(tnum.loaded && Math.abs(tnum.a - tnum.b) < 0.5, 'Meridian UI is embedded and its figures are tabular (1111 = 0000 wide)', JSON.stringify(tnum));

  // night sheet + reduced motion follow the system
  await page.emulateMedia({ colorScheme: 'dark' });
  check(/^rgb\(23, 27, 68\)/.test(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)), 'Night sky when the system is dark (#171B44, deep indigo)');
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  const dStep = await page.evaluate(() => getComputedStyle(document.getElementById('labs-main')).getPropertyValue('--lb-d-step').trim());
  check(/^0m?s$/.test(dStep), 'Reduced motion zeroes Meridian durations', dStep);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // ---------------------------------------------------------------- 3. entry points
  await page.locator('.lb-bar .lb-exit').click();
  await page.locator('main#main').waitFor();
  await page.goto(`${base}#/tasks`);
  await page.locator('main h1').first().waitFor();
  await page.keyboard.press('Control+k');
  const pal = page.locator('dialog[open]');
  await pal.waitFor();
  await page.keyboard.type('meridian');
  await pal.getByText('Testing · Meridian').click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Command palette: "Testing · Meridian" opens Meridian');
  await page.locator('.lb-bar .lb-exit').click();
  await page.waitForFunction(() => location.hash === '#/tasks');
  check(true, 'Exit returns to Tasks (where the palette was opened)');

  await page.goto(`${base}#/settings`);
  const card = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Testing · Meridian' }) }).last();
  await page.getByRole('heading', { name: 'Testing · Meridian' }).waitFor();
  const side = page.locator('aside.sidebar .foot a', { hasText: 'Testing · Meridian' });
  await side.waitFor();
  check(true, 'Sidebar: the Testing link is shown by default');
  check((await page.locator('aside.sidebar .foot a').first().innerText()).includes('Settings'), 'Sidebar: the Meridian link comes after Settings, outside <nav>');
  check(await page.locator('aside.sidebar nav a', { hasText: 'Meridian' }).count() === 0, 'Sidebar <nav> is unchanged');
  await side.click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Sidebar link opens Meridian');
  await page.locator('.lb-bar .lb-exit').click();
  await page.waitForFunction(() => location.hash === '#/settings');
  await page.getByRole('switch', { name: 'Show in sidebar' }).click();
  await side.waitFor({ state: 'detached' });
  check(true, 'Settings switch hides the Testing link');
  await page.getByRole('button', { name: 'Open Meridian' }).click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Settings card: Open Meridian');
  void card;

  // phone: More sheet row; Meridian's own 4-item bottom nav
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  check(await page.locator('.lb-bottom a').count() === 4 && await page.locator('.lb-bottom').isVisible(), 'Phone: Meridian has its own 4-item bottom nav');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'Phone: no horizontal scrolling in Meridian');
  await page.locator('.lb-top .lb-exit').click();
  await page.locator('main#main').waitFor();
  const bottom = page.locator('nav.bottom');
  check(await bottom.locator('a, button').count() === 5, 'Phone: Life OS bottom nav keeps exactly 5 items');
  await bottom.getByRole('button', { name: 'More' }).click();
  await page.getByRole('heading', { name: 'More' }).waitFor();
  await page.locator('dialog[open]').getByRole('link', { name: 'Testing · Meridian' }).click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Phone: More sheet → Testing · Meridian');
  await page.locator('.lb-top .lb-exit').click();
  await page.locator('main#main').waitFor();
} catch (e) {
  check(false, 'Unexpected error', e?.stack ?? String(e));
}
await ctx.close();

// ---------------------------------------------------------------- 5. flows, on a fixed clock (Tue 15 Dec 2026, 10:30)
// Real data first (NL add → Life OS task, tick it in Today, Shelf add, keyboard placement, zoom 1–5, timer, Life OS
// Tasks shows the tick), then the sample week (pointer drag, Sick → over capacity, Reflow + Undo, Review close/reopen,
// every tab at 1440 and 390, clear sample).
{
  const fctx = await chromium.launchPersistentContext(path.join(os.tmpdir(), `lifeos-labs-flows-${channel}-${Date.now()}`), { channel, viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'en-US' });
  const page = fctx.pages()[0];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.install({ time: new Date(2026, 11, 15, 10, 30) });
  const hash = (h) => page.evaluate((x) => { location.hash = x; }, h);
  const focusRoot = () => page.locator('#labs-main').focus();
  /** N, type a line, Enter (the command bar's first row). */
  const add = async (text) => {
    await focusRoot();
    await page.keyboard.press('n');
    await page.getByRole('dialog', { name: 'Command bar' }).waitFor();
    await page.keyboard.type(text, { delay: 5 });
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
  };
  /** aria-label of a day header on the Line, e.g. "Tue 15 Dec, today: 6h planned of 8h 05m". */
  const head = (prefix) => page.locator('.lb-dh').evaluateAll((els, p) => els.map((e) => e.getAttribute('aria-label') ?? '').find((l) => l.startsWith(p)) ?? '', prefix);
  const planned = (label) => { const m = /: (?:(\d+)h)? ?(?:(\d+)m)? planned/.exec(label ?? ''); return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : NaN; };
  const dur = (s) => { const m = /(?:(\d+)h)? ?(?:(\d+)m)?/.exec(s ?? ''); return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : NaN; };
  const labsStore = (store) => page.evaluate((s) => new Promise((res, rej) => {
    const r = indexedDB.open('lifeos-labs');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const db = r.result; const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => rej(q.error); };
  }), store);
  const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1);
  const T = 'Tue 15 Dec', W = 'Wed 16 Dec';
  try {
    await onboard(page);
    await hash('#/labs');
    await page.locator('.lb-date').first().waitFor();

    // real data: a natural-language line becomes a Life OS task; ticking it in Today writes done to Life OS
    await add('Review pull requests today 14:00 45m');
    await page.getByText(/Added to Life OS Tasks: Review pull requests/).first().waitFor();
    check(true, 'Command bar: "Review pull requests today 14:00 45m" becomes a Life OS task');
    const tick = page.getByRole('button', { name: 'Mark done: Review pull requests (writes to Life OS Tasks)' });
    await tick.waitFor();
    await tick.click();
    await page.getByRole('button', { name: /^Mark not done: Review pull requests/ }).waitFor();
    check(true, 'Today: ticking the real task in Departures shows it done');

    await add('Water the plants 15m');
    await page.getByText(/On the Shelf: Water the plants/).first().waitFor();
    check(true, 'Command bar: an untimed line ("Water the plants 15m") becomes a Shelf item');

    // Line: keyboard placement from the Shelf panel updates the day's capacity
    await hash('#/labs/line');
    await page.locator('.lb-lb').first().waitFor();
    await focusRoot();
    await page.keyboard.press('2');
    await page.locator('.lb-dh.lb-dh-today').first().waitFor();
    await page.keyboard.press('s');
    const beforeLabel = await head(T);
    const before = planned(beforeLabel);
    const row = page.locator('.lb-sl-row', { hasText: 'Water the plants' }).first();
    await row.waitFor();
    await row.focus();
    await page.keyboard.press('Enter');
    await page.getByText(/^Placing/).first().waitFor();
    await page.keyboard.press('Enter');
    await page.waitForFunction(([t, b]) => [...document.querySelectorAll('.lb-dh')].some((e) => { const l = e.getAttribute('aria-label') ?? ''; return l.startsWith(t) && l !== b; }), [T, beforeLabel], { timeout: 5000 }).catch(() => {});
    const after = planned(await head(T));
    check(after - before === 15, 'Line: keyboard placement of a 15m Shelf item adds 15m to today’s capacity', `${before} → ${after} min`);

    // zoom 1–5
    const zoomOk = {
      1: async () => (await page.locator('.lb-dh').count()) === 1,
      2: async () => (await page.locator('.lb-dh').count()) >= 3,
      3: () => page.locator('section.lb-month [role=grid]').isVisible(),
      4: () => page.locator('section.lb-quarter [role=grid]').isVisible(),
      5: () => page.locator('section.lb-year canvas').first().isVisible(),
    };
    for (const z of [1, 2, 3, 4, 5]) {
      await focusRoot();
      await page.keyboard.press(String(z));
      await page.locator(`.lb-sc [role=radio][aria-checked=true][aria-label$="(key ${z})"]`).waitFor();
      await page.waitForTimeout(400);
      check(await zoomOk[z](), `Line: zoom ${z} (key ${z}) shows its view`);
    }
    await focusRoot();
    await page.keyboard.press('2');
    await page.locator('.lb-dh.lb-dh-today').first().waitFor();

    // timer: start, 10 minutes, stop → a lived session in lifeos-labs
    await hash('#/labs/today');
    await page.locator('.lb-date').first().waitFor();
    await page.getByRole('button', { name: /Start something/ }).click();
    const pill = page.locator('.lb-tp.lb-tp-on').first();
    await pill.waitFor();
    await page.clock.fastForward('10:00');
    await page.waitForTimeout(300);
    check(/10 minutes/.test(await pill.getAttribute('aria-label') ?? ''), 'Timer pill counts the running timer', await pill.getAttribute('aria-label'));
    await pill.click();
    await page.getByRole('menuitem', { name: /^Stop/ }).click();
    await pill.waitFor({ state: 'detached' });
    const sessions = (await labsStore('timers')).filter((t) => !t.sample);
    const mins = sessions.map((t) => (Date.parse(t.endedAt) - Date.parse(t.startedAt)) / 60000);
    check(sessions.length === 1 && mins[0] >= 9.5 && mins[0] <= 11, 'Timer: stop records the lived time in Meridian’s own database', JSON.stringify(sessions.map((t) => [t.title, t.startedAt, t.endedAt])));

    // Life OS Tasks shows the task ticked in Meridian as done
    await page.locator('.lb-bar .lb-exit').click();
    await page.locator('main#main').waitFor();
    await page.goto(`${base}#/tasks`);
    await page.locator('main h1').first().waitFor();
    check(await page.getByLabel('Mark not done: Review pull requests').isVisible(), 'Life OS Tasks: the task ticked in Meridian is done there');

    // sample week: pointer drag onto the Line
    await page.goto(`${base}#/labs/line`);
    await page.getByRole('button', { name: 'Try with a sample week' }).first().click();
    await page.getByText('Sample week.').waitFor();
    await page.locator('.lb-dh.lb-dh-today').first().waitFor();
    await focusRoot();
    await page.keyboard.press('s');
    const w0 = await head(W);
    const src = page.locator('.lb-sl-row', { hasText: 'Book dentist' }).first();
    await src.waitFor();
    const sb = await src.boundingBox();
    const at = await page.locator('.lb-col[data-date="2026-12-16"]').evaluate((el) => { const r = el.getBoundingClientRect(); const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight); return { x: r.left + r.width / 2, y: top + (bottom - top) * 0.6 }; });
    await page.mouse.move(sb.x + 20, sb.y + sb.height / 2);
    await page.mouse.down();
    await page.mouse.move(sb.x + 40, sb.y + sb.height / 2 + 10, { steps: 4 });
    await page.mouse.move(at.x, at.y, { steps: 12 });
    await page.waitForTimeout(200);
    const during = (await page.locator('.lb-root').getByText(/day becomes/).first().textContent().catch(() => '')) ?? '';
    check(/day becomes/.test(during), 'Drag: while dragging, the status bar says what the day becomes', during);
    await page.mouse.up();
    await page.waitForTimeout(500);
    const w1 = await head(W);
    const predicted = dur(/day becomes ([^o]+?) of/.exec(during)?.[1]);
    check(planned(w1) > planned(w0) && planned(w1) === predicted, 'Drag: dropping a Shelf row on Wed updates its capacity as the status bar said', `${w0} → ${w1}`);

    // Sick → over capacity → Reflow preview → accept → Undo
    await hash('#/labs/today');
    await page.locator('.lb-date').first().waitFor();
    await page.getByRole('button', { name: /^Life status:/ }).first().click();
    await page.getByRole('menuitemradio', { name: /^Sick/ }).click();
    await hash('#/labs/line');
    await page.locator('.lb-dh.lb-dh-today').first().waitFor();
    const over = await head(T);
    check(/over by/.test(over), 'Life status Sick lowers capacity: today is over on the Line', over);
    await focusRoot();
    await page.keyboard.press('r');
    const rf = page.getByRole('dialog', { name: 'Reflow preview' });
    await rf.waitFor();
    check(await rf.getByText(/Moves later|Spills to|Back to Shelf/).first().isVisible(), 'Reflow preview lists what would move');
    await page.keyboard.press('Enter');
    await rf.waitFor({ state: 'detached' });
    await page.waitForTimeout(400);
    const moved = await head(T);
    check(planned(moved) < planned(over), 'Reflow: Enter accepts and moves flexible items off the over day', `${over} → ${moved}`);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(500);
    const back = await head(T);
    check(planned(back) === planned(over), 'Reflow: Undo (Ctrl Z) puts every item back', back);

    // Review: close the day, then reopen it
    await hash('#/labs/review');
    const closeBtn = page.getByRole('button', { name: /^Close the day/ }).last();
    await closeBtn.waitFor();
    await closeBtn.click();
    await page.getByText(/^Printed\. Sheet \d+ of \d+\./).waitFor();
    check((await labsStore('rhythm')).some((r) => r.date === '2026-12-15' && r.closedAt), 'Review: Close the day prints the sheet and records the close');
    await page.getByRole('button', { name: /^Reopen/ }).first().click();
    await page.getByRole('button', { name: /^Close the day/ }).last().waitFor();
    check(true, 'Review: Reopen puts the day back');

    // every tab renders at desktop and phone sizes, with no horizontal overflow
    for (const [vw, vh] of [[1440, 900], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width: vw, height: vh });
      for (const tab of ['today', 'line', 'shelf', 'review']) {
        await hash(`#/labs/${tab}`);
        await page.waitForTimeout(500);
        const ok = await page.evaluate(() => { const p = document.querySelector('#labs-main .lb-page'); return !!p && p.children.length > 0 && p.textContent.trim().length > 40; });
        check(ok && await noHScroll(), `${vw}px: ${tab} renders with no horizontal overflow`);
      }
      // the app bar (or the phone top bar) keeps Exit on screen
      const exitRight = await page.evaluate(() => { const e = [...document.querySelectorAll('.lb-exit')].find((x) => x.getBoundingClientRect().width > 0); return e ? e.getBoundingClientRect().right : Infinity; });
      check(exitRight <= vw, `${vw}px: Exit is fully on screen`, String(Math.round(exitRight)));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await hash('#/labs/today');
    await page.getByRole('button', { name: 'Clear sample' }).click();
    await page.getByRole('button', { name: 'Try with a sample week' }).first().waitFor();
    const left = await labsStore('placements');
    check(left.every((p) => !p.sample) && left.length > 0, 'Clear sample removes the sample and keeps your own placements', String(left.length));
  } catch (e) {
    check(false, 'Unexpected error (flows)', e?.stack ?? String(e));
    await page.screenshot({ path: path.join(ROOT, 'tests', 'e2e', 'screenshots', `labs-flows-fail-${channel}.png`) }).catch(() => {});
  }
  await fctx.close();
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
console.log(`\n${failed ? `${failed} FAILED` : 'All passed'}.`);
process.exit(failed ? 1 : 0);
