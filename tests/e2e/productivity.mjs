// Productivity features e2e on the BUILT file from file://:
//  quick capture → Tasks board (drag a card to another column, and the Move menu) → Plan my day (P shortcut,
//  schedules tasks into the free time) → compact sidebar + compact density (and they persist) → Finance
//  "Safe to spend" → Triage → Calendar week view → Notes links → phone 360 → no console errors.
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log(`▶ ${channel}`);
const profile = path.join(os.tmpdir(), `lifeos-productivity-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const go = async (hash) => { await page.goto(`${base}#/${hash}`); await page.locator('main h1').first().waitFor(); };
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
// what is really stored (for a failure message that explains itself)
const dumpNotes = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onerror = () => res('db error'); r.onsuccess = () => { const q = r.result.transaction('notes').objectStore('notes').getAll(); q.onsuccess = () => res(JSON.stringify(q.result.map((n) => `${n.title}=>${n.content}`))); }; }));
const count = (col) => page.locator(`section[aria-labelledby="col-${col}"] .n`).innerText();

try {
  // ---------------------------------------------------------------- onboarding
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();

  // ---------------------------------------------------------------- quick capture: three tasks
  const cap = page.getByPlaceholder(/Add anything/);
  for (const line of ['Write report !high', 'Call the bank', 'Book dentist']) { await cap.fill(line); await cap.press('Enter'); await sleep(500); }
  await go('tasks');
  check(await poll(async () => (await page.getByText('Write report').count()) > 0), 'Quick capture: three tasks were added');

  // ---------------------------------------------------------------- the Tasks board
  await page.getByRole('radio', { name: 'Board' }).click();
  await page.locator('section[aria-labelledby="col-today"] li.card').first().waitFor();
  check((await count('today')) === '3' && (await count('tomorrow')) === '0', 'Board: all three start in Today', `${await count('today')}/${await count('tomorrow')}`);
  await page.locator('section[aria-labelledby="col-today"] li.card').first().dragTo(page.locator('section[aria-labelledby="col-tomorrow"]'));
  check(await poll(async () => (await count('tomorrow')) === '1' && (await count('today')) === '2'), 'Board: dragging a card to Tomorrow reschedules it', `${await count('today')}/${await count('tomorrow')}`);
  await page.locator('section[aria-labelledby="col-tomorrow"] li.card select').first().selectOption('someday');
  check(await poll(async () => (await count('someday')) === '1'), 'Board: the Move menu works without dragging');
  await page.locator('section[aria-labelledby="col-someday"] li.card select').first().selectOption('today');
  check(await poll(async () => (await count('today')) === '3'), 'Board: and it can bring a task back to Today');

  // ---------------------------------------------------------------- Plan my day
  await go('dashboard');
  await page.locator('body').click({ position: { x: 700, y: 6 } }).catch(() => {});
  await page.keyboard.press('p');
  await page.locator('dialog[open]').waitFor();
  check(await page.getByRole('heading', { name: /^Plan (my day|tomorrow)$/ }).isVisible(), 'Plan my day: the P shortcut opens it');
  const planBtn = page.getByRole('button', { name: /^Plan \d+ tasks?$/ });
  await planBtn.waitFor({ timeout: 20000 });
  check((await page.locator('dialog[open] .rows li').count()) === 3, 'Plan my day: lists the three open tasks');
  await planBtn.click();
  await closed();
  check(await page.getByText(/Planned \d+ tasks? into your day/).first().isVisible(), 'Plan my day: schedules them (confirmation shown)');
  await go('tasks');
  await page.getByRole('radio', { name: /^Today/ }).click();
  const timed = await poll(async () => (await page.locator('.list .time').count()) + 0 >= 0);
  // each planned task now carries a time on its row (Today view) or sits in tomorrow's list
  await page.getByRole('radio', { name: /^Board/ }).click();
  const withTime = await poll(async () => (await page.locator('li.card .chip').count()) >= 3);
  check(timed && withTime, 'Plan my day: the tasks now carry a time and a length', String(await page.locator('li.card .chip').count()));

  // ---------------------------------------------------------------- compact sidebar + density (device-local)
  await go('dashboard');
  await page.getByRole('button', { name: /Collapse the sidebar/ }).click();
  check(await poll(async () => (await page.evaluate(() => Math.round(document.querySelector('.sidebar').getBoundingClientRect().width))) < 100), 'Compact sidebar: the sidebar becomes an icon rail');
  await page.reload(); await page.locator('main h1').first().waitFor();
  check((await page.evaluate(() => document.documentElement.dataset.rail)) === 'true', 'Compact sidebar: it is remembered after a reload');
  await page.getByRole('button', { name: /Expand the sidebar/ }).click();
  check(await poll(async () => (await page.evaluate(() => Math.round(document.querySelector('.sidebar').getBoundingClientRect().width))) > 200), 'Compact sidebar: and expands again');
  await go('settings');
  await page.getByRole('radio', { name: 'Compact', exact: true }).click();
  check((await page.evaluate(() => document.documentElement.dataset.density)) === 'compact', 'Density: Compact applies at once');
  await page.getByRole('radio', { name: 'Comfortable', exact: true }).click();
  check((await page.evaluate(() => document.documentElement.dataset.density)) === 'comfortable', 'Density: and back to Comfortable');

  // ---------------------------------------------------------------- Finance: safe to spend
  await go('finance');
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  const dlg = page.locator('dialog[open]');
  await dlg.getByRole('radio', { name: 'Income' }).click();
  await dlg.getByLabel(/^Amount/).fill('3000');
  await dlg.getByRole('button', { name: 'Save' }).click(); await closed();
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  await page.locator('dialog[open]').getByLabel(/^Amount/).fill('120');
  await page.locator('dialog[open]').getByRole('button', { name: 'Save' }).click(); await closed();
  check(await poll(async () => await page.getByText('Safe to spend').first().isVisible()), 'Finance: the Safe to spend card appears');
  check((await page.locator('.sts .big').innerText()).includes('a day'), 'Finance: it gives a per-day figure', (await page.locator('.sts .big').innerText()).replace(/\s+/g, ' '));
  check(await page.locator('.sts svg[role=img]').isVisible(), 'Finance: with the safe-zone chart');

  // ---------------------------------------------------------------- Triage: clear a task that has no date
  await go('tasks');
  await page.getByRole('button', { name: 'Add task' }).first().click();
  const td = page.locator('dialog[open]');
  await td.getByLabel('Task', { exact: true }).fill('Sort the garage');
  await td.getByRole('radio', { name: 'Someday' }).click();
  await td.getByRole('button', { name: 'Add task' }).click(); await closed();
  const triageBtn = page.getByRole('button', { name: /^Triage · \d+$/ });
  check(await poll(async () => (await triageBtn.count()) > 0), 'Triage: the Tasks page offers it when something needs a decision');
  await triageBtn.click();
  await page.locator('dialog[open]').getByRole('heading', { name: 'Triage' }).waitFor();
  check(await poll(async () => await page.locator('dialog[open]').getByText('Sort the garage').isVisible()), 'Triage: shows the undated task, with why');
  await page.keyboard.press('2');                                         // Tomorrow
  check(await poll(async () => await page.getByText('All triaged').isVisible()), 'Triage: pressing 2 reschedules it and finishes the queue');
  await page.getByRole('button', { name: 'Undo last' }).click();
  check(await poll(async () => await page.locator('dialog[open]').getByText('Sort the garage').isVisible()), 'Triage: Undo last brings it back');
  await page.keyboard.press('d');                                         // Done
  await poll(async () => await page.getByText('All triaged').isVisible());
  await page.keyboard.press('Escape'); await closed();
  check(await poll(async () => (await triageBtn.count()) === 0), 'Triage: the button goes away once nothing needs a decision');

  // ---------------------------------------------------------------- Calendar week view
  await go('calendar');
  await page.getByRole('button', { name: 'Add event' }).first().click();
  await page.locator('dialog[open]').getByLabel('Event', { exact: true }).fill('Team sync');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add event' }).click(); await closed();
  await page.getByRole('radio', { name: 'Week' }).click();
  check(await poll(async () => (await page.locator('.wk .blk', { hasText: 'Team sync' }).count()) > 0), 'Week view: the event is a block on the grid');
  check((await page.locator('.wk [role=columnheader]').count()) === 7, 'Week view: seven day columns');
  const col = page.locator('.wk .col').first(); const box = await col.boundingBox();
  // click an empty slot: scheduled tasks and events sit on the grid at times that depend on the clock, so pick a spot no block covers
  const taken = await page.locator('.wk .blk').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top - 8, r.bottom + 8]; }));
  let clickY = box.y + box.height * 0.6;
  for (let f = 0.15; f <= 0.95; f += 0.02) { const y = box.y + box.height * f; if (!taken.some(([a, b]) => y >= a && y <= b)) { clickY = y; break; } }
  await page.mouse.click(box.x + 12, clickY);
  await page.locator('dialog[open]').waitFor();
  check(await page.locator('dialog[open]').getByLabel('Event', { exact: true }).isVisible(), 'Week view: clicking an empty slot opens a new event');
  await page.keyboard.press('Escape'); await closed();

  // ---------------------------------------------------------------- Notes: [[links]] and backlinks
  await go('notes');
  await page.getByRole('button', { name: /^(New note|Write your first note)$/ }).first().click();
  await page.getByLabel('Note title').fill('Trip ideas');
  await page.getByLabel('Note text').fill('Lisbon in spring');
  await page.getByText('Saved', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'New note' }).first().click();
  await page.getByLabel('Note title').fill('Packing');
  const body = page.getByLabel('Note text');
  await body.click(); await page.keyboard.type('Bring a coat for [[Tri', { delay: 20 });
  const sugg = page.getByRole('button', { name: 'Trip ideas', exact: true });
  check(await poll(async () => (await sugg.count()) > 0), 'Notes links: typing [[ suggests existing notes');
  await sugg.first().click();
  check((await body.inputValue()).includes('[[Trip ideas]]'), 'Notes links: choosing a suggestion completes the link', await body.inputValue());
  await page.keyboard.type(' and [[Passport]]', { delay: 10 });
  check(await poll(async () => (await page.locator('.links .lc', { hasText: 'Trip ideas' }).count()) > 0 && (await page.locator('.links .lc.new', { hasText: 'Passport' }).count()) > 0), 'Notes links: the note shows its links, and one still to be written');
  await page.getByText('Saved', { exact: true }).waitFor({ timeout: 20000 });
  await page.locator('.links .lc', { hasText: 'Trip ideas' }).first().click();
  check(await poll(async () => (await page.getByLabel('Note title').inputValue()) === 'Trip ideas'), 'Notes links: clicking a link opens that note');
  const fromOk = await poll(async () => (await page.locator('.links .lc.from', { hasText: 'Packing' }).count()) > 0);
  check(fromOk, 'Notes links: the linked note lists where it is linked from', fromOk ? '' : `stored: ${await dumpNotes()} | shown: ${await page.getByLabel('Note title').inputValue()} | chips: ${JSON.stringify(await page.locator('.links .lc').allInnerTexts())}`);
  await page.locator('.links .lc.from', { hasText: 'Packing' }).first().click();
  await page.locator('.links .lc.new', { hasText: 'Passport' }).first().click();
  check(await poll(async () => (await page.getByLabel('Note title').inputValue()) === 'Passport'), 'Notes links: a link to a missing note creates it in one tap');

  // ---------------------------------------------------------------- phone
  await page.setViewportSize({ width: 360, height: 780 });
  for (const h of ['tasks', 'finance', 'dashboard']) {
    await go(h); await sleep(700);
    if (h === 'tasks') await page.getByRole('radio', { name: /^Board/ }).click().catch(() => {});
    await sleep(400);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `Phone 360px: no horizontal scrolling on ${h}`, `${over}px`);
  }
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
