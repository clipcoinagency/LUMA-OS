// "Your year" e2e on the BUILT file from file://: the tab → it opens on the right year (next year in December) → pick a word
// from the suggestions, write an intention and a quarter focus → all saved in the meta store under year:<YYYY> and still there
// after a reload → "Add a goal for Qn" opens the goal form with the quarter's last day → an exam counts down → the year at a
// glance reads a day back → year in pixels switches Mood / Activity → switching years → the command palette's "Set your word
// of the year" focuses the word → no sideways scrolling at 360px → no console errors.
import { chromium } from 'playwright';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
const base = url.split('#')[0];
const channel = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'msedge';

let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) { failed++; if (process.env.GITHUB_ACTIONS) console.log(`::error title=e2e check failed::${name}${detail ? ' — ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : ''}`); } console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail ? ' — ' + detail : ''}`); };
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the same rule as the app: this year, or next year once December arrives (local time, like the app's clock)
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const thisYear = now.getFullYear();
const Y = now.getMonth() === 11 ? thisYear + 1 : thisYear;
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };

console.log(`▶ ${channel} (opens on ${Y})`);
const profile = path.join(os.tmpdir(), `lifeos-year-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const meta = (key) => page.evaluate((key) => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const g = r.result.transaction('meta').objectStore('meta').get(key); g.onsuccess = () => { r.result.close(); res(g.result?.value ?? null); }; g.onerror = () => res(null); }; r.onerror = () => res(null); }), key);
const putEvent = (ev) => page.evaluate((ev) => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const tx = r.result.transaction('events', 'readwrite'); tx.objectStore('events').put(ev); tx.oncomplete = () => { r.result.close(); res(true); }; tx.onerror = () => res(false); }; }), ev);
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
const h1 = () => page.getByRole('heading', { level: 1, name: 'Your year' }).waitFor();

try {
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();

  // ---------------------------------------------------------------- the tab and the year it opens on
  check((await page.getByRole('link', { name: 'Your year' }).count()) > 0, 'The sidebar has a "Your year" tab');
  await page.getByRole('link', { name: 'Your year' }).first().click();
  await h1();
  const yearSwitch = page.getByRole('radiogroup', { name: 'Year' });
  check(await poll(async () => (await yearSwitch.getByRole('radio', { name: String(Y) }).getAttribute('aria-checked')) === 'true'), `Opens on ${Y} (next year in December, else this year)`);
  check((await yearSwitch.getByRole('radio').count()) === 2, 'The switch offers this year and next year');
  check((await page.getByRole('heading', { level: 1 }).count()) === 1, 'Exactly one h1');
  // a year that has not begun: the pixel grid is one line ("Starts 1 January") with the grid one button away, never 12 empty rows
  const ahead = page.getByRole('region', { name: `${Y} in pixels` });
  if (Y > thisYear) {
    check(await poll(async () => (await ahead.getByText(/^Starts (1 January|January 1)/).count()) === 1), 'A year that has not begun collapses the pixels to "Starts 1 January"');
    check((await ahead.locator('.wrap.collapsed').evaluate((el) => el.getBoundingClientRect().height)) <= 100, 'The collapsed grid is a small preview, not twelve empty rows');
    await ahead.getByRole('button', { name: 'Preview the grid' }).click();
    check((await ahead.locator('.wrap.collapsed').count()) === 0, '"Preview the grid" opens it');
    await ahead.getByRole('button', { name: 'Hide the grid' }).click();
  }

  // ---------------------------------------------------------------- word, intention, quarter focus
  await page.getByRole('group', { name: 'Words to start from' }).getByRole('button', { name: 'Steady' }).click();
  check(await poll(async () => (await meta(`year:${Y}`))?.word === 'Steady'), `A suggestion sets the word (meta year:${Y})`);
  check((await page.getByRole('group', { name: 'Words to start from' }).count()) === 0, 'The suggestions step aside once a word is chosen');
  const intent = page.getByLabel(`Your intention for ${Y}`);
  await intent.fill('Fewer things, done well.');
  await intent.press('Enter');
  check(await poll(async () => (await meta(`year:${Y}`))?.intention === 'Fewer things, done well.'), 'The intention is saved on Enter');
  const q1 = page.getByLabel(`Focus for Q1 ${Y}`);
  await q1.fill('Build the morning habit');
  await q1.press('Enter');
  check(await poll(async () => (await meta(`year:${Y}`))?.quarters?.q1 === 'Build the morning habit'), 'A quarter focus is saved');
  await page.reload();
  await h1();
  check(await poll(async () => (await page.getByLabel(`Your word for ${Y}`).inputValue()) === 'Steady'), 'The word is still there after a reload');
  check((await page.getByLabel(`Focus for Q1 ${Y}`).inputValue()) === 'Build the morning habit', 'The quarter focus is still there after a reload');

  // ---------------------------------------------------------------- a goal for a quarter
  await page.getByRole('button', { name: 'Add a goal for Q2' }).click();
  const dlg = page.locator('dialog[open]');
  await dlg.waitFor();
  check(await poll(async () => (await dlg.locator('input[type="date"]').first().inputValue()) === `${Y}-06-30`), '"Add a goal for Q2" presets the deadline to 30 June');
  await page.keyboard.press('Escape');
  await closed();

  // ---------------------------------------------------------------- countdowns + the year at a glance
  const examDay = addDays(todayKey, 9);
  const at = new Date().toISOString();
  await putEvent({ id: 'ev-e2e-exam', title: 'Chemistry final', date: examDay, allDay: true, startTime: null, endTime: null, notes: '', color: '#6c78b8', kind: 'exam', projectId: null, createdAt: at, updatedAt: at });
  await page.reload();
  await h1();
  const cd = page.getByRole('region', { name: /Counting down/ });
  check(await poll(async () => (await cd.getByText('Chemistry final').count()) === 1), 'An exam shows in "Counting down"');
  check((await cd.getByText('in 9 days').count()) === 1, 'It counts down honestly: "in 9 days"');

  if (examDay.slice(0, 4) !== String(Y)) await yearSwitch.getByRole('radio', { name: examDay.slice(0, 4) }).click();
  const glance = page.getByRole('region', { name: `${examDay.slice(0, 4)} at a glance` });
  await glance.waitFor();
  const dayBtn = glance.locator(`button[data-d="${examDay}"]`);
  check(/Exam Chemistry final/.test((await dayBtn.getAttribute('aria-label')) ?? ''), 'The exam day is marked and labelled in the year at a glance');
  await dayBtn.click();
  check(await poll(async () => (await glance.getByText('Chemistry final').count()) > 0), 'Choosing a day reads it back underneath');
  await page.keyboard.press('ArrowRight');
  check((await glance.locator('button[aria-pressed="true"]').getAttribute('data-d')) === examDay, 'Arrow keys only move the focus: the chosen day stays chosen until Enter or Space');
  check((await glance.getByRole('button', { name: 'Add an event' }).count()) === 1, 'A chosen day offers "Add an event"');

  // ---------------------------------------------------------------- year in pixels
  await yearSwitch.getByRole('radio', { name: String(thisYear) }).click();
  const px = page.getByRole('region', { name: `${thisYear} in pixels` });
  await px.waitFor();
  check((await px.getByRole('group', { name: new RegExp(`${thisYear} in pixels`) }).count()) === 1, 'Year in pixels is a labelled group of days');
  // keyboard: every day is a named button on one roving stop; arrows only move the focus, and the day is read back
  check((await px.locator('button.px[tabindex="0"]').count()) === 1, 'The pixel grid is one keyboard stop');
  await px.locator('button.px[tabindex="0"]').focus();
  const before = await px.locator('button.px:focus').getAttribute('data-d');
  await page.keyboard.press('ArrowRight');
  const after = await px.locator('button.px:focus').getAttribute('data-d');
  check(!!before && !!after && before !== after && addDays(before, 1) === after, 'Arrow keys move the focus one day along', `${before} -> ${after}`);
  check(((await px.locator('.peek').innerText()) ?? '').length > 5 && (await px.locator('button.px:focus').getAttribute('aria-label'))?.length > 5, 'A focused day is named and read back underneath');
  check((await px.locator('.px').count()) === ((thisYear % 4 === 0 && thisYear % 100 !== 0) || thisYear % 400 === 0 ? 366 : 365), 'One square for every day of the year');
  await px.getByRole('radio', { name: 'Activity' }).click();
  check((await px.getByRole('radio', { name: 'Activity' }).getAttribute('aria-checked')) === 'true', 'Pixels switch to Activity');
  await px.getByRole('radio', { name: 'Mood' }).click();
  check((await px.locator('table caption').innerText()).includes('mood'), 'The hidden table follows the mode');
  check((await page.getByRole('heading', { level: 2, name: `${thisYear} at a glance` }).count()) === 1, `Switching to ${thisYear} shows ${thisYear} at a glance`);

  // ---------------------------------------------------------------- command palette
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.keyboard.press('Control+k');
  const pal = page.locator('dialog[aria-label="Command palette"]');
  await pal.locator('input').first().fill('word of the year');
  await sleep(300);
  await page.keyboard.press('Enter');
  await h1();
  check(await poll(async () => page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? '').startsWith('Your word for'))), 'Palette "Set your word of the year" opens the page with the word focused');

  // ---------------------------------------------------------------- phone
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`${base}#/year`);
  await h1();
  await sleep(1200);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(o <= 0, 'Phone 360px: no horizontal scrolling on Your year', `${o}px`);
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
