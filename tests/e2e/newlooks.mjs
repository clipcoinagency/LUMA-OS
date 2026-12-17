// The new looks (Paper, Night Ink, Nebula) e2e on the BUILT file from file:// — their extra sections
// work, and the original three themes stay exactly as they were (no new sections, no new pages).
//  Paper: masthead + contents numbers → quick capture (plain English) → Breathe → Close the day
//  (move a loose end, one line, mood, close → journal note) → Seals → Nebula: year in light →
//  Light: has the same features (own style, own year title) → Finance debts + bills → phone 360 → no errors.
import { chromium } from 'playwright';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
const base = url.split('#')[0];
const channel = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'msedge';

let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) { failed++; if (process.env.GITHUB_ACTIONS) console.log(`::error title=e2e check failed::${name}${detail ? ' — ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : ''}`); } console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`); };
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log(`▶ ${channel}`);
const profile = path.join(os.tmpdir(), `lifeos-newlooks-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const go = async (hash) => { await page.goto(`${base}#/${hash}`); await page.locator('main h1').first().waitFor(); };
const themeRadio = (name) => page.locator('[role=radio]', { has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
// the colours switch at once, but the saved setting lands a moment later (slower on CI runners) —
// wait for the picker to show it as chosen, which is driven by the saved setting itself
const setTheme = async (name) => {
  await go('settings');
  await themeRadio(name).click();
  await page.waitForFunction((n) => document.documentElement.dataset.theme === n, name === 'Night Ink' ? 'ink' : name.toLowerCase());
  await page.locator('[role=radio][aria-checked=true]', { has: page.locator('.name', { hasText: new RegExp('^' + name + '$') }) }).waitFor();
};
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 8000 });
// for a failing width check: which (unclipped) elements stick out past the viewport
const overflowers = () => page.evaluate(() => { const vw = document.documentElement.clientWidth; const out = []; for (const el of document.querySelectorAll('body *')) { const b = el.getBoundingClientRect(); if (!b.width || b.right <= vw + 0.5 || getComputedStyle(el).position === 'fixed') continue; let p = el, clipped = false; while ((p = p.parentElement)) { const cs = getComputedStyle(p); if (cs.position === 'fixed' || /auto|scroll|hidden|clip/.test(cs.overflowX)) { clipped = true; break; } } if (!clipped) out.push(el.tagName + '.' + String(el.className?.baseVal ?? el.className).slice(0, 40) + '@' + Math.round(b.right) + ' in .' + String(el.parentElement?.className).slice(0, 30) + ' "' + (el.textContent || '').trim().slice(0, 50) + '"'); } return out.slice(0, 5).join(', '); });

try {
  // ---------------------------------------------------------------- onboarding straight into Paper
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  await page.getByRole('heading', { name: 'Where would you like to start?' }).waitFor();
  const next = () => page.getByRole('button', { name: 'Continue', exact: true });
  await next().click();                                       // persona
  await page.getByRole('heading', { name: 'Fine-tune your areas' }).waitFor();
  await next().click();                                       // modules
  await page.getByRole('heading', { name: 'Pick your look' }).waitFor();
  // count inside the theme picker only — on a slow runner the previous step's cards are still fading out
  const looks = page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio');
  check((await looks.count()) === 7, 'Onboarding offers seven looks', String(await looks.count()));
  await themeRadio('Paper').click();
  await next().click();
  await page.getByLabel('What should we call you?').fill('Sam');
  await next().click();
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /, Sam$/ }).waitFor();
  check((await page.evaluate(() => document.documentElement.dataset.style)) === 'almanac', 'Paper uses the Almanac style');
  check(await page.locator('.mast').isVisible(), 'Paper: the masthead is on Home');
  check(/no\. \d+/i.test(await page.locator('.mast').innerText()), 'Paper: masthead shows the day number' /* shown in capitals */, await page.locator('.mast').innerText());
  check((await page.locator('aside nav a .pg').first().getAttribute('data-pg')) === 'i', 'Paper: contents numbers in the sidebar');
  check(await page.getByRole('link', { name: 'Close the day' }).isVisible(), 'New looks add "Close the day" to Reflect');

  // ---------------------------------------------------------------- Get started checklist
  const gs = page.getByRole('region', { name: 'Get started' });
  await gs.waitFor();
  check(/^0 of \d+ done/.test((await gs.locator('.meta').innerText()).trim()), 'Get started: a new workspace starts at 0 done', (await gs.locator('.meta').innerText()).trim());

  // ---------------------------------------------------------------- quick capture
  const qc = page.getByPlaceholder(/Add anything/);
  await qc.fill('Call mom tomorrow 6pm #family !high');
  check(await page.locator('.qc .chip', { hasText: 'Tomorrow' }).isVisible(), 'Quick capture: understands "tomorrow"');
  check(await page.locator('.qc .chip', { hasText: '6:00 PM' }).isVisible(), 'Quick capture: understands "6pm"');
  await qc.press('Enter');
  await page.getByText(/Added “Call mom”/).waitFor();
  check(true, 'Quick capture: adds the task with a confirmation');
  await qc.fill('Water plants');
  await qc.press('Enter');
  await page.getByText(/Added “Water plants”/).waitFor();
  await go('tasks');
  await page.getByRole('radio', { name: /^All/ }).click();
  const mom = page.locator('main').getByText('Call mom', { exact: true });
  await mom.waitFor();
  check(await mom.isVisible(), 'Quick capture: the task is in Tasks');
  await go('dashboard');
  await page.locator('.gs li.on', { hasText: 'Add your first task' }).waitFor({ timeout: 6000 });
  check(true, 'Get started: "Add your first task" ticks itself');
  await page.getByRole('button', { name: 'Hide the Get started list' }).click();
  await page.getByRole('region', { name: 'Get started' }).waitFor({ state: 'detached', timeout: 4000 });
  check(true, 'Get started: can be hidden');

  // ---------------------------------------------------------------- breathe
  await go('dashboard');
  await page.getByRole('button', { name: /^Breathe/ }).click();
  const dlg = page.locator('dialog[open]').last();
  await dlg.getByRole('button', { name: /Start · 1 minute/ }).click();
  await dlg.getByText('Breathe in').waitFor({ timeout: 3000 });
  check(true, 'Breathe: the guided minute starts');
  await page.keyboard.press('Escape');
  await closed();

  // ---------------------------------------------------------------- close the day
  await page.getByRole('button', { name: /^Close the day/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Close the day' }).waitFor();
  const loose = page.locator('.loose li', { hasText: 'Water plants' });
  await loose.waitFor();
  await loose.getByRole('button', { name: 'Tomorrow' }).click();
  await page.getByText('“Water plants” → tomorrow').waitFor();
  await page.waitForFunction(() => ![...document.querySelectorAll('.loose li')].some((l) => l.textContent.includes('Water plants')));
  check(true, 'Close the day: a loose end moves to tomorrow');
  check(await page.locator('.tom').getByText('Water plants').isVisible(), 'Close the day: it now shows under Tomorrow');
  await page.getByPlaceholder(/What mattered today/).fill('A calm, good day.');
  await page.getByRole('radio', { name: 'Good' }).click();
  await page.getByRole('button', { name: 'Close the day', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /, Sam$/ }).waitFor();
  await page.getByRole('button', { name: /^Day closed/ }).waitFor();
  check(true, 'Close the day: Home shows "Day closed"');
  await go('notes');
  const note = page.getByText('Day closed', { exact: true }).first();
  await note.waitFor();
  check(await note.isVisible(), 'Close the day: the line is saved as a journal note');

  // ---------------------------------------------------------------- seals
  await go('seals');
  const lights = page.locator('.seal.earned', { hasText: 'Lights out' });
  await lights.waitFor();
  check(await lights.isVisible(), 'Seals: "Lights out" is earned after closing the day');

  // ---------------------------------------------------------------- keyboard shortcuts (new looks)
  await go('dashboard');
  await page.locator('body').click({ position: { x: 700, y: 8 } }).catch(() => {});
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await sheet.waitFor();
  check(await sheet.getByText('Go to a page').isVisible(), 'Shortcuts: "?" opens the cheat sheet');
  await page.keyboard.press('Escape'); await closed();
  await page.keyboard.press('g'); await page.keyboard.press('t');
  await page.waitForFunction(() => location.hash === '#/tasks', null, { timeout: 4000 });
  check(true, 'Shortcuts: "g" then "t" goes to Tasks');
  await page.keyboard.press('n');
  await page.getByRole('heading', { name: /New task/ }).waitFor({ timeout: 4000 });
  check(true, 'Shortcuts: "n" opens a new task');
  await page.keyboard.press('Escape'); await closed();
  await go('dashboard');
  await page.getByPlaceholder(/Add anything/).fill('');
  await page.getByPlaceholder(/Add anything/).pressSequentially('gtn?f');
  check((await page.getByPlaceholder(/Add anything/).inputValue()) === 'gtn?f' && (await page.evaluate(() => location.hash)) === '#/dashboard' && !(await page.locator('dialog[open]').count()),
    'Shortcuts: typing in a text box never triggers them');
  await page.getByPlaceholder(/Add anything/).fill('');

  // ---------------------------------------------------------------- CSV export (new looks)
  await go('settings');
  await page.getByRole('heading', { name: 'Export to a spreadsheet' }).waitFor();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('li', { hasText: 'Every task with its dates' }).getByRole('button', { name: 'Export .csv' }).click(),
  ]);
  const csvPath = await dl.path();
  const csv = fs.readFileSync(csvPath, 'utf8');
  check(/^LifeOS-tasks-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), 'CSV export: sensible file name', dl.suggestedFilename());
  check(csv.startsWith('\uFEFFTask,Done,Completed on,Due date') && csv.includes('Call mom,no,') && csv.includes('\r\n'), 'CSV export: header, a real task row and spreadsheet line ends');

  // ---------------------------------------------------------------- Nebula
  await setTheme('Nebula');
  check((await page.evaluate(() => document.documentElement.dataset.style)) === 'nebula', 'Nebula uses its own style');
  check(await page.getByRole('heading', { name: 'Reminders & notifications' }).isVisible(), 'New looks: Settings has Reminders & notifications');
  await go('dashboard');
  await page.getByText('Your year and this day in history').click();   // folded away by default
  await page.getByRole('heading', { name: 'The year in light' }).waitFor();
  check(true, 'Nebula: "The year in light" on Home');
  check(await page.getByRole('heading', { name: 'Today, hour by hour' }).isVisible(), 'Nebula: the day timeline on Home');

  // ---------------------------------------------------------------- Glass
  await setTheme('Glass');
  check((await page.evaluate(() => document.documentElement.dataset.style)) === 'glass', 'Glass uses its own style');
  const clarity = page.getByRole('radiogroup', { name: 'Glass clarity' });
  check(await clarity.isVisible(), 'Glass: Settings shows the Glass clarity control');
  // a machine that asks for less transparency (some CI runners do) keeps the glass frosted whatever is chosen
  const osLessTransparency = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
  if (osLessTransparency) {
    check(await page.evaluate(() => document.documentElement.dataset.clarity === 'frosted'), 'Glass: the OS "reduce transparency" keeps the glass frosted');
  } else {
    await clarity.getByRole('radio', { name: /Frosted/ }).click();
    await page.waitForFunction(() => document.documentElement.dataset.clarity === 'frosted', null, { timeout: 8000 });
    check(true, 'Glass: Frosted clarity sets data-clarity');
    await clarity.getByRole('radio', { name: /Balanced/ }).click();
    await page.waitForFunction(() => document.documentElement.dataset.clarity === 'balanced', null, { timeout: 8000 });
  }
  await go('dashboard');
  // Glass has its own Home ("Light table"): greeting + Day crystal, the ribbon with the NOW lens, Up next / Gently
  await page.locator('.gh .brief:not([aria-busy="true"])').waitFor();
  check(await page.locator('main h1.greet').isVisible(), 'Glass: Home greets with the big greeting');
  check(await page.getByRole('img', { name: /crystal, \d+% poured/i }).first().isVisible(), 'Glass: the Day crystal on Home');
  check(await page.getByRole('heading', { name: 'Your day' }).isVisible(), 'Glass: the day ribbon on Home');
  check(await page.getByRole('slider', { name: /Now lens/ }).isVisible(), 'Glass: the NOW lens can scrub the day');
  check(await page.getByRole('heading', { name: 'Gently' }).isVisible() && !(await page.getByRole('heading', { name: 'Today, hour by hour' }).isVisible()), 'Glass: Gently replaces the old Home lists');
  check(await page.locator('.gh .next h2').isVisible(), 'Glass: Up next names one thing (or says nothing is next)');
  check(await page.locator('.gh form.addbar').isVisible(), 'Glass: the floating add bar sits on Home');
  {
    const lensEl = page.getByRole('slider', { name: /Now lens/ });
    const v0 = Number(await lensEl.getAttribute('aria-valuenow'));
    await lensEl.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    const v1 = Number(await lensEl.getAttribute('aria-valuenow'));
    await page.keyboard.press('Escape');
    check(v1 > v0, 'Glass: the arrow keys move the NOW lens through the day', `${v0} → ${v1}`);
  }
  await page.getByRole('button', { name: /^New$/ }).click();
  await page.getByRole('textbox', { name: 'What do you want to add?' }).waitFor();
  await page.keyboard.type('Stretch today 11:58pm for 10 min');
  check(await page.locator('dialog[open]').getByRole('button', { name: 'Add task' }).isVisible(), 'Glass: Create names its button after the detected type');
  check(await page.getByText(/^Lands today( at [^,]+)?,/).isVisible(), 'Glass: Create previews where the new thing lands');
  await page.keyboard.press('Escape');
  check(await page.locator('nav.bottom, aside.sidebar').first().evaluate((el) => getComputedStyle(el).backdropFilter !== 'none' || getComputedStyle(el).webkitBackdropFilter !== 'none'), 'Glass: the navigation is glass (blurred)');
  // the sidebar's foot (Start focus / Search / Settings) is pinned inside the sidebar, whatever the height
  check(await page.evaluate(() => { const sb = document.querySelector('aside.sidebar'), a = sb?.querySelector('.foot a'); if (!sb || !a) return false; const r = a.getBoundingClientRect(), b = sb.getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom + 1; }), 'Glass: Settings stays inside the sidebar (the nav scrolls, the foot is pinned)');
  // Calmer visuals: a Settings switch that freezes the field and drops the card / hero blurs
  await go('settings');
  // some machines start calm on their own (touch-first + few cores — e.g. headless CI runners report hover:none):
  // make sure it is ON first, whatever the starting point
  const calmSw = page.getByRole('switch', { name: /Calmer visuals/ });
  if ((await calmSw.getAttribute('aria-checked')) !== 'true') await calmSw.click();
  await page.waitForFunction(() => document.documentElement.dataset.calm === 'true', null, { timeout: 8000 });
  check(await page.evaluate(() => !!document.querySelector('.table') && document.getAnimations().filter((a) => a.effect?.target?.closest?.('.table')).length === 0), 'Glass: Calmer visuals keeps the light table still');
  await page.getByRole('switch', { name: /Calmer visuals/ }).click();
  await page.waitForFunction(() => document.documentElement.dataset.calm === 'false', null, { timeout: 8000 });
  check(true, 'Glass: Calmer visuals switches back off');
  // keyboard focus on a switch is an outline (a component box-shadow can no longer hide the ring)
  await page.keyboard.press('Shift');
  const tintSwitch = page.getByRole('switch', { name: /Calmer visuals/ });
  await tintSwitch.focus();
  check(await tintSwitch.evaluate((el) => !el.matches(':focus-visible') || getComputedStyle(el).outlineStyle !== 'none'), 'Glass: a focused switch shows an outline ring');

  // ---------------------------------------------------------------- the original themes now have every feature too
  await setTheme('Light');
  check((await page.evaluate(() => document.documentElement.dataset.style)) === 'aurora', 'Light keeps its own style');
  await go('settings');
  check(await page.getByRole('heading', { name: 'Reminders & notifications' }).isVisible(), 'Light: Settings has Reminders & notifications');
  check(await page.getByRole('heading', { name: 'Export to a spreadsheet' }).isVisible(), 'Light: Settings has the spreadsheet export');
  await go('dashboard');
  check(await page.getByPlaceholder(/Add anything/).isVisible(), 'Light: quick capture on Home');
  check(!(await page.locator('.mast').isVisible()), 'Light: no almanac masthead');
  await page.getByText('Your year and this day in history').click();
  check(await page.getByRole('heading', { name: 'Your year, day by day' }).isVisible(), 'Light: the year view has its own title');
  check(await page.getByRole('link', { name: 'Close the day' }).first().isVisible(), 'Light: navigation lists Close the day');
  await page.goto(`${base}#/close`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  check((await page.evaluate(() => location.hash)) === '#/close', 'Light: the Close the day page opens');
  await go('dashboard');
  await page.locator('body').click({ position: { x: 700, y: 6 } }).catch(() => {});
  await page.keyboard.press('?');
  await page.locator('dialog[open]').waitFor({ timeout: 5000 });
  check(true, 'Light: ? opens the shortcuts sheet');
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 });
  await page.keyboard.press('g'); await page.keyboard.press('t');
  await page.waitForFunction(() => location.hash === '#/tasks', null, { timeout: 5000 });
  check(true, 'Light: g then t goes to Tasks');

  // ---------------------------------------------------------------- Light and Dark keep their original colours; Soft is the pink look, deliberately re-coloured on 17 Dec 2026 (strawberry milk)
  const rootVar = (n) => page.evaluate((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim().toLowerCase(), n);
  for (const [theme, bg, accent] of [['Soft', '#fff0f6', '#c2306b'], ['Light', '#f2f5fc', null], ['Dark', '#04050d', null]]) {
    await setTheme(theme);
    check((await rootVar('--bg')) === bg && (!accent || (await rootVar('--accent')) === accent), `${theme}: original colours unchanged`, await rootVar('--bg'));
    check((await page.evaluate(() => document.documentElement.dataset.style)) === 'aurora', `${theme}: original style unchanged`);
  }
  await setTheme('Light');

  // ---------------------------------------------------------------- Finance: bills and debts (Light)
  await go('finance');
  await page.getByRole('radio', { name: 'Debts' }).click();
  await page.getByRole('button', { name: 'Add debt' }).first().click();
  const debtDlg = page.locator('dialog[open]');
  await debtDlg.getByLabel('Borrowed from').fill('Sam');
  await debtDlg.getByLabel('Amount', { exact: true }).fill('120.00');
  await debtDlg.getByRole('button', { name: 'Add debt' }).click();
  await debtDlg.waitFor({ state: 'detached', timeout: 5000 });
  await page.getByText('Sam', { exact: true }).first().waitFor();
  check(await page.getByText('$120.00').first().isVisible(), 'Debts: a debt I owe is listed with its balance');
  await page.getByRole('button', { name: 'Pay', exact: true }).first().click();
  const pay = page.locator('dialog[open]');
  await pay.getByLabel(/Amount/).fill('20.00');
  await pay.getByRole('button', { name: 'Record payment' }).click();
  await pay.waitFor({ state: 'detached', timeout: 5000 });
  await page.getByText('$100.00').first().waitFor();
  check(true, 'Debts: a repayment lowers the balance (120 → 100)');
  await page.getByRole('radio', { name: 'Bills' }).click();
  await page.getByRole('button', { name: 'Add bill' }).first().click();
  const bd = page.locator('dialog[open]');
  await bd.getByLabel('Name', { exact: true }).fill('Netflix');
  await bd.getByLabel('Amount', { exact: true }).fill('15.99');
  await bd.getByRole('button', { name: 'Add bill' }).click();
  await bd.waitFor({ state: 'detached', timeout: 5000 });
  await page.getByText('Netflix', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Mark paid' }).first().click();
  await page.getByText(/recorded as an expense/).first().waitFor({ timeout: 5000 });
  check(true, 'Bills: Mark paid records an expense');
  await page.getByRole('radio', { name: 'Money' }).click();
  await page.getByText('Netflix', { exact: true }).first().waitFor({ timeout: 5000 });
  check(true, 'Bills: the paid bill shows up in Money transactions');


  // ---------------------------------------------------------------- phone
  await setTheme('Nebula');
  await page.setViewportSize({ width: 360, height: 780 });
  for (const h of ['dashboard', 'close', 'seals']) {
    await go(h); await sleep(600);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `Phone 360px: no horizontal scrolling on ${h} (Nebula)`, over > 0 ? `${over}px: ${await overflowers()}` : '0px');
  }
  await setTheme('Glass');
  for (const h of ['dashboard', 'close', 'year', 'routines']) {
    await go(h); await sleep(600);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `Phone 360px: no horizontal scrolling on ${h} (Glass)`, over > 0 ? `${over}px: ${await overflowers()}` : '0px');
  }
  await setTheme('Paper');
  for (const h of ['dashboard', 'close']) {
    await go(h); await sleep(600);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `Phone 360px: no horizontal scrolling on ${h} (Paper)`, `${over}px`);
  }
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
