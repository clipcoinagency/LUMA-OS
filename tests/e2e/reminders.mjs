// Reminders tab e2e on the BUILT file from file://: the tab is in the sidebar → add a reminder with a time that is NOT a
// multiple of five (typed in the time picker) → the minute wheel offers every minute → it is listed and stored at that exact
// minute → Home shows it → complete / snooze / repeat → Settings has the new switches → a very long title never makes the page
// scroll sideways on a phone → no console errors.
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

console.log(`▶ ${channel}`);
const profile = path.join(os.tmpdir(), `lifeos-reminders-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const reminders = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const g = r.result.transaction('reminders').objectStore('reminders').getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; g.onerror = () => res([]); }; r.onerror = () => res([]); }));
const tp = () => page.locator('[aria-label="Time picker"]:visible');
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });

try {
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();

  // ---------------------------------------------------------------- the tab
  check((await page.getByRole('link', { name: 'Reminders' }).count()) > 0, 'The sidebar has a Reminders tab');
  await page.getByRole('link', { name: 'Reminders' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor();
  check(await page.getByText('No reminders yet').isVisible(), 'Reminders: starts with a friendly empty state');

  // ---------------------------------------------------------------- add one at 9:07 (not a multiple of 5), daily
  await page.getByRole('button', { name: 'New reminder' }).first().click();
  const dlg = page.locator('dialog[open]');
  await dlg.getByLabel('Remind me to…').fill('Take vitamins');
  await dlg.getByRole('button', { name: 'Tomorrow 9:00' }).click();
  await dlg.getByRole('button', { name: 'Open time picker' }).click();
  const minuteWheel = tp().getByRole('spinbutton', { name: 'Minute' });
  await minuteWheel.waitFor();
  check((await minuteWheel.getAttribute('aria-valuemax')) === '59', 'Time picker: the minute wheel has all 60 minutes, not just multiples of five');
  await tp().getByLabel('Or enter it').fill('9:07 am');
  await tp().getByRole('button', { name: 'Set', exact: true }).click();
  check(await dlg.getByText('9:07 AM').first().isVisible(), 'Time picker: a typed time (9:07 AM) is accepted');
  await dlg.getByLabel('Repeat').selectOption('daily');
  await dlg.getByRole('button', { name: 'Set reminder' }).click();
  await closed();
  check(await poll(async () => (await reminders()).length === 1), 'Reminder is saved');
  const r1 = (await reminders())[0];
  check(r1?.time === '09:07' && r1?.repeat === 'daily' && r1?.title === 'Take vitamins', 'Saved at exactly 09:07, repeating daily', JSON.stringify(r1));
  const rowText = await page.locator('li', { hasText: 'Take vitamins' }).first().innerText().catch(() => '');
  check(/Take vitamins/.test(rowText) && /Tomorrow, 9:07 am/i.test(rowText), 'It is listed with its time ("Tomorrow, 9:07 AM")', rowText);
  check((await page.getByText('Every day').count()) > 0, 'It shows that it repeats');

  // typing an invalid time shows a message and does not change the time
  await page.getByRole('button', { name: 'New reminder' }).first().click();
  await dlg.getByLabel('Remind me to…').fill('Call the bank');
  await dlg.getByRole('button', { name: 'Open time picker' }).click();
  await tp().getByLabel('Or enter it').fill('25:99');
  await tp().getByRole('button', { name: 'Set', exact: true }).click();
  check(await tp().getByText(/doesn.t look like a time/).isVisible(), 'Time picker: an invalid typed time says so');
  await tp().getByLabel('Or enter it').fill('23:46');
  await tp().getByRole('button', { name: 'Set', exact: true }).click();
  await dlg.getByRole('button', { name: 'Set reminder' }).click();
  await closed();
  check(await poll(async () => (await reminders()).some((r) => r.title === 'Call the bank' && r.time === '23:46')), 'A 24-hour time (23:46) is saved exactly');

  // ---------------------------------------------------------------- Home
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  check(await poll(async () => (await page.getByRole('region', { name: 'Upcoming reminders' }).count()) > 0), 'Home: shows the upcoming reminders');

  // ---------------------------------------------------------------- complete + snooze
  await page.goto(`${base}#/reminders`);
  await page.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor();
  await page.getByRole('checkbox', { name: 'Mark done: Take vitamins' }).click();
  check(await poll(async () => { const r = (await reminders()).find((x) => x.title === 'Take vitamins'); return r && r.done === false && r.date > r1.date; }), 'Completing a repeating reminder moves it to its next day (it does not disappear)');
  await page.getByRole('group', { name: 'Snooze Call the bank' }).getByRole('button', { name: '+1h' }).click();
  check(await poll(async () => !!(await reminders()).find((x) => x.title === 'Call the bank')?.snoozedUntil), 'Snooze +1h is saved');
  await page.getByRole('checkbox', { name: 'Mark done: Call the bank' }).click();
  check(await poll(async () => (await reminders()).find((x) => x.title === 'Call the bank')?.done === true), 'Completing a one-off reminder marks it done');
  check(await poll(async () => (await page.getByRole('button', { name: /^Done 1/ }).count()) > 0), 'It moves to the Done list');

  // ---------------------------------------------------------------- Home quick capture: "remind me to …"
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  const cap = page.getByPlaceholder(/Add anything/);
  await cap.fill('remind me to call mum every day 4:07pm');
  check(await poll(async () => (await page.getByText('Reminder · Every day').count()) > 0), 'Quick capture: shows that it understood a repeating reminder');
  await cap.press('Enter');
  check(await poll(async () => (await reminders()).some((r) => r.title === 'call mum' && r.repeat === 'daily' && r.time === '16:07')), 'Quick capture: "remind me to … every day 4:07pm" creates a daily reminder at 16:07', JSON.stringify((await reminders()).map((r) => r.title + '@' + r.time)));

  // ---------------------------------------------------------------- a reminder that comes due while the app is open
  await page.evaluate(() => new Promise((res) => {
    const d = new Date(Date.now() - 2 * 60_000), p = (n) => String(n).padStart(2, '0');
    const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const r = indexedDB.open('lifeos');
    r.onsuccess = () => {
      const tx = r.result.transaction('reminders', 'readwrite');
      tx.objectStore('reminders').put({ id: 'rem_due', title: 'Water the garden', notes: '', date: key, time: `${p(d.getHours())}:${p(d.getMinutes())}`, repeat: 'none', anchor: key, done: false, doneOn: null, snoozedUntil: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      tx.oncomplete = () => { r.result.close(); res(1); };
    };
  }));
  check(await poll(async () => (await page.getByRole('button', { name: 'Snooze 10 min' }).count()) > 0, 50000), 'A reminder that comes due while the app is open shows a toast with a snooze button');
  await page.getByRole('button', { name: 'Snooze 10 min' }).click();
  check(await poll(async () => !!(await reminders()).find((x) => x.id === 'rem_due')?.snoozedUntil), 'Snoozing from the toast moves the reminder 10 minutes on');

  // ---------------------------------------------------------------- keyboard shortcut R
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.locator('body').click({ position: { x: 700, y: 6 } }).catch(() => {});
  await page.keyboard.press('r');
  await page.locator('dialog[open]').waitFor({ timeout: 10000 });
  check(await page.getByRole('heading', { name: 'New reminder' }).isVisible(), 'Shortcut: R opens a new reminder');
  await page.keyboard.press('Escape');
  await closed();

  // ---------------------------------------------------------------- Calendar shows reminders on the days they ring
  await page.goto(`${base}#/calendar`);
  await page.locator('main h1').first().waitFor();
  await page.getByRole('button', { name: 'Next day' }).click();   // a daily reminder rings tomorrow whatever today is
  check(await poll(async () => (await page.locator('ul[aria-label="Reminders"]').getByText('call mum').count()) > 0), 'Calendar: the selected day lists the reminders that ring on it');

  // ---------------------------------------------------------------- search finds reminders
  await page.keyboard.press('Control+k');
  const pal = page.locator('dialog[aria-label="Command palette"]');
  await pal.locator('input').first().fill('call mum');
  check(await poll(async () => (await pal.getByText('Reminder', { exact: true }).count()) > 0), 'Search (Ctrl+K) finds reminders');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });

  // ---------------------------------------------------------------- Settings
  await page.goto(`${base}#/settings`);
  await page.locator('main h1').first().waitFor();
  check((await page.getByText('Reminders tab').count()) > 0, 'Settings: a switch for the Reminders tab');
  // the evening check-in lives behind the master switch, so just check the label exists in the page text
  check((await page.getByText('Before-midnight check-in').count()) > 0, 'Settings: the before-midnight check-in is there');

  // ---------------------------------------------------------------- phone: a very long title must not push the page sideways
  await page.goto(`${base}#/reminders`);
  await page.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor();
  await page.getByRole('button', { name: 'New reminder' }).first().click();
  await dlg.getByLabel('Remind me to…').fill('An extremely long reminder title ' + 'Supercalifragilisticexpialidocious_'.repeat(4) + ' that keeps going');
  await dlg.getByRole('button', { name: 'Set reminder' }).click();
  await closed();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const h of ['reminders', 'dashboard']) {
    await page.goto(`${base}#/${h}`);
    await sleep(1200);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(o <= 0, `Phone 360px: no horizontal scrolling on ${h} (very long title)`, `${o}px`);
  }
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
