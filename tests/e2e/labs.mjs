// Meridian (#/labs, preview) e2e on the BUILT file from file:// — isolation from the seven Life OS looks, the shell,
// its keyboard, the entry points and exit, the sample week and the data boundary (docs/labs/architecture.md §7).
//  1. onboarding → for each of the 7 looks: enter #/labs, check <html data-labs>, no AppShell/Aurora/Glass table,
//     the look's own attributes and widget colours unchanged, and the computed styles of h1/p/a/kbd/svg inside
//     .lb-root and the page background IDENTICAL across looks (no theme leaks in); exit removes data-labs.
//  2. keyboard: Esc on the bare shell doesn't exit; Life OS single keys don't fire; Ctrl K opens Meridian's own bar.
//  3. entry points: command palette, Settings card (+ sidebar switch → link after Settings), phone More sheet.
//  4. sample week banner + one-click clear; About popover (Export / Clear Meridian data); night sheet; reduced motion;
//     tabular figures in "Meridian UI"; no console errors.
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
};
const enterLabs = async () => {
  await page.evaluate(() => { location.hash = '#/labs'; });
  await page.locator('main#labs-main.lb-root').waitFor();
  await page.locator('.lb-bar .lb-tab[aria-current=page]').waitFor();
};
/** Life OS look state that Meridian must never change (and what the widgets read). */
const lookState = () => page.evaluate(() => {
  const h = document.documentElement;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const tok = (t) => { probe.style.color = `var(${t})`; return getComputedStyle(probe).color; };
  const out = { theme: h.getAttribute('data-theme'), style: h.getAttribute('data-style'), cls: h.getAttribute('class'), inline: h.getAttribute('style'), surface: tok('--surface'), text: tok('--text'), accent: tok('--accent') };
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
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  await page.getByRole('heading', { name: 'Where would you like to start?' }).waitFor();
  const next = () => page.getByRole('button', { name: 'Continue', exact: true });
  await next().click();
  await page.getByRole('heading', { name: 'Fine-tune your areas' }).waitFor();
  await next().click();
  await page.getByRole('heading', { name: 'Pick your look' }).waitFor();
  await next().click();
  await page.getByLabel('What should we call you?').fill('Sam');
  await next().click();
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /, Sam$/ }).waitFor();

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
    check(JSON.stringify(await lookState()) === JSON.stringify(before), `${look}: the look is the same after leaving Meridian`);
    check(page.url().endsWith('#/settings'), `${look}: "Exit to Life OS" returns to the page you came from`, page.url().split('#')[1]);
  }
  check(first && /^rgb\(239, 240, 234\)/.test(first.htmlBg), 'Day sheet page colour is #EFF0EA', first?.htmlBg);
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
  check(await page.locator('.lb-tab[aria-current=page]', { hasText: 'Line' }).isVisible(), 'G then L goes to the Line (sub-route #/labs/line)');
  await page.keyboard.press('g'); await page.keyboard.press('t');
  await page.waitForFunction(() => location.hash === '#/labs/today');
  check(true, 'G then T goes back to Today');

  // ---------------------------------------------------------------- 4. sample week, About, boundary note
  check(await page.getByText('not part of Life OS backups').first().isVisible(), 'The backups boundary note is shown');
  const offer = page.getByRole('button', { name: 'Load sample week' });
  check(await offer.isVisible(), 'A blank workspace is offered the sample week');
  await offer.click();
  await page.getByText('Sample week.').waitFor();
  check(await page.getByRole('button', { name: 'Clear sample' }).isVisible(), 'Sample banner: "Nothing here is yours" with Clear sample');
  await page.getByRole('button', { name: 'Clear sample' }).click();
  await page.getByRole('button', { name: 'Load sample week' }).waitFor();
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
  check(/^rgb\(18, 21, 19\)/.test(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)), 'Night sheet when the system is dark (#121513)');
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
  await pal.getByText('Meridian · preview (Labs)').click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Command palette: "Meridian · preview" opens Meridian');
  await page.locator('.lb-bar .lb-exit').click();
  await page.waitForFunction(() => location.hash === '#/tasks');
  check(true, 'Exit returns to Tasks (where the palette was opened)');

  await page.goto(`${base}#/settings`);
  const card = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Meridian · preview' }) }).last();
  await page.getByRole('heading', { name: 'Meridian · preview' }).waitFor();
  check(await page.locator('aside.sidebar .foot a', { hasText: 'Meridian' }).count() === 0, 'Sidebar link is off by default (sidebar unchanged)');
  await page.getByRole('switch', { name: 'Show in sidebar' }).click();
  const side = page.locator('aside.sidebar .foot a', { hasText: 'Meridian · preview' });
  await side.waitFor();
  check((await page.locator('aside.sidebar .foot a').first().innerText()).includes('Settings'), 'Sidebar: the Meridian link comes after Settings, outside <nav>');
  check(await page.locator('aside.sidebar nav a', { hasText: 'Meridian' }).count() === 0, 'Sidebar <nav> is unchanged');
  await side.click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Sidebar link opens Meridian');
  await page.locator('.lb-bar .lb-exit').click();
  await page.waitForFunction(() => location.hash === '#/settings');
  await page.getByRole('switch', { name: 'Show in sidebar' }).click();
  await side.waitFor({ state: 'detached' });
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
  await page.locator('dialog[open]').getByRole('link', { name: 'Meridian · preview' }).click();
  await page.locator('main#labs-main').waitFor();
  check(true, 'Phone: More sheet → Meridian · preview');
  await page.locator('.lb-top .lb-exit').click();
  await page.locator('main#main').waitFor();
} catch (e) {
  check(false, 'Unexpected error', e?.stack ?? String(e));
}
await ctx.close();
check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
console.log(`\n${failed ? `${failed} FAILED` : 'All passed'}.`);
process.exit(failed ? 1 : 0);
