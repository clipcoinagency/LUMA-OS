// Widgets, quick actions and the share target e2e on the BUILT file from file://:
//  the app publishes "your day" (the widget snapshot) → the Today window (#/widget): next-up card, tick a task off,
//  add one → the "Open the Today window" button (small-window fallback and the floating window when the browser has it)
//  → icon shortcuts (#/do/add-task, #/do/plan) → "Share to Life OS" (?title=&text=&url=) fills a task → Settings card
//  → phone 360 → no console errors.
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
const profile = path.join(os.tmpdir(), `lifeos-widgets-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const meta = (key) => page.evaluate((k) => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onerror = () => res(null); r.onsuccess = () => { const g = r.result.transaction('meta').objectStore('meta').get(k); g.onsuccess = () => { r.result.close(); res(g.result ? g.result.value : null); }; g.onerror = () => res(null); }; }), key);
const openTasks = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const g = r.result.transaction('tasks').objectStore('tasks').getAll(); g.onsuccess = () => { r.result.close(); res(g.result.map((t) => ({ title: t.title, done: t.done }))); }; }; }));

try {
  // ---------------------------------------------------------------- onboarding + three tasks
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  const cap = page.getByPlaceholder(/Add anything/);
  for (const line of ['Write report !high', 'Call the bank', 'Book dentist']) { await cap.fill(line); await cap.press('Enter'); await sleep(500); }

  // ---------------------------------------------------------------- the day is published for widgets
  check(await poll(async () => { const s = await meta('widgetSnapshot'); return !!s && s.counts?.open === 3; }, 25000), 'The app publishes today’s summary for widgets (3 to do)', JSON.stringify(await meta('widgetSnapshot')).slice(0, 200));
  const snap = await meta('widgetSnapshot');
  check(snap?.v === 1 && Array.isArray(snap?.tasks) && snap.tasks[0]?.title === 'Write report', 'The summary lists the high-priority task first', JSON.stringify(snap?.tasks));
  check(JSON.stringify(snap).length < 8000, 'The summary is small (no copy of the user’s data)', String(JSON.stringify(snap).length));

  // ---------------------------------------------------------------- the Today window
  await page.goto(`${base}#/widget`);
  await page.getByRole('main', { name: 'Today' }).waitFor();
  check((await page.locator('main[aria-label="Today"] .list li').count()) === 3, 'Today window: shows the three tasks');
  check(await page.locator('main[aria-label="Today"] h1').innerText() !== '', 'Today window: shows what is next');
  check((await page.locator('aside, nav[aria-label]').count()) === 0, 'Today window: has no sidebar or app chrome');
  await page.getByRole('button', { name: 'Mark done: Write report' }).click();
  check(await poll(async () => (await openTasks()).find((t) => t.title === 'Write report')?.done === true), 'Today window: ticking a task saves it as done');
  check(await poll(async () => (await page.locator('main[aria-label="Today"] .list li').count()) === 2), 'Today window: the ticked task leaves the list');
  await page.getByLabel('Add a task').fill('Water the plants');
  await page.getByLabel('Add a task').press('Enter');
  check(await poll(async () => (await openTasks()).some((t) => t.title === 'Water the plants')), 'Today window: adding a task saves it');
  check(await poll(async () => (await page.locator('main[aria-label="Today"] .list li').count()) === 3), 'Today window: the new task appears');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(over <= 0, 'Today window: nothing sticks out sideways', `${over}px`);

  // ---------------------------------------------------------------- two windows stay in step
  const second = await ctx.newPage();
  await second.goto(`${base}#/tasks`);
  await second.locator('main h1').first().waitFor();
  await second.getByText('Call the bank').first().waitFor();
  await page.getByRole('button', { name: 'Mark done: Call the bank' }).click();
  // the Tasks list in the other window must update by itself (no reload): the finished task leaves the open list
  check(await poll(async () => (await second.getByText('Call the bank').count()) === 0 || (await second.getByText('Call the bank').first().evaluate((el) => !!el.closest('li, tr, article')?.querySelector('input:checked, [aria-checked="true"], .done'))), 15000), 'Two windows: a task finished in one updates the other without reloading');
  await second.close();

  // ---------------------------------------------------------------- Settings card + the pop-out button
  await page.goto(`${base}#/settings`);
  await page.locator('main h1').first().waitFor();
  const card = page.getByRole('heading', { name: 'Widgets & quick access' });
  await card.scrollIntoViewIfNeeded();
  check(await card.isVisible(), 'Settings: has the “Widgets & quick access” card');
  check((await page.getByText(/Apple doesn.t allow web apps|Windows 11/).count()) > 0, 'Settings: says plainly what this device can and cannot do');
  // the floating window (Chromium desktop keeps it above everything): themed, shows the tasks, ticking works inside it
  if (await page.evaluate(() => 'documentPictureInPicture' in window)) {
    await page.getByRole('button', { name: 'Open the Today window' }).click();
    check(await poll(async () => page.evaluate(() => !!window.documentPictureInPicture?.window?.document.querySelector('.list li')), 15000), 'Floating window: opens above other windows with the task list');
    check(await page.evaluate(() => window.documentPictureInPicture.window.document.documentElement.getAttribute('data-theme') === document.documentElement.getAttribute('data-theme')), 'Floating window: uses the same look as the app');
    const before = (await openTasks()).filter((t) => !t.done).length;
    await page.evaluate(() => window.documentPictureInPicture.window.document.querySelector('.box').click());
    check(await poll(async () => (await openTasks()).filter((t) => !t.done).length === before - 1), 'Floating window: ticking a task inside it saves it');
    await page.evaluate(() => window.documentPictureInPicture.window.close());
  }
  // the small-window fallback (what Firefox/Safari/phones get): force it by hiding the floating-window API
  await page.evaluate(() => { Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true }); });
  const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 15000 }), page.getByRole('button', { name: 'Open the Today window' }).click()]);
  await popup.waitForLoadState();
  check(/#\/widget$/.test(popup.url()), 'Pop-out: opens the Today window as a small window', popup.url());
  await popup.getByRole('main', { name: 'Today' }).waitFor({ timeout: 15000 });
  check(true, 'Pop-out: the small window shows the Today view');
  await popup.close();

  // ---------------------------------------------------------------- icon shortcuts
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.evaluate(() => { location.hash = '#/do/add-task'; });
  await page.locator('dialog[open]').waitFor({ timeout: 15000 });
  check(await page.getByRole('heading', { name: /New task/ }).isVisible().catch(() => false) || (await page.locator('dialog[open] input').count()) > 0, 'Shortcut: #/do/add-task opens the new-task form');
  check(await page.evaluate(() => location.hash) === '#/dashboard', 'Shortcut: the address settles back on Home');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
  await page.evaluate(() => { location.hash = '#/do/plan'; });
  await page.locator('dialog[open]').waitFor({ timeout: 15000 });
  check(await page.getByRole('heading', { name: /^Plan (my day|tomorrow)$/ }).isVisible(), 'Shortcut: #/do/plan opens Plan my day');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
  await page.evaluate(() => { location.hash = '#/do/format-disk'; });
  await sleep(600);
  check((await page.locator('dialog[open]').count()) === 0, 'Shortcut: an unknown action does nothing');

  // ---------------------------------------------------------------- Share to Life OS
  await page.goto(`${base}?title=${encodeURIComponent('Read this article')}&text=${encodeURIComponent('Worth a look on Friday')}&url=${encodeURIComponent('https://example.com/post')}#/dashboard`);
  await page.locator('dialog[open]').waitFor({ timeout: 20000 });
  const titleVal = await page.locator('dialog[open] input').first().inputValue();
  check(titleVal === 'Read this article', 'Share: a shared title becomes the task name', titleVal);
  const notesVal = await page.locator('dialog[open] textarea').first().inputValue().catch(() => '');
  check(/Worth a look/.test(notesVal) && /example\.com\/post/.test(notesVal), 'Share: the shared text and link go into the notes', notesVal);
  check(!/[?&]title=/.test(page.url()), 'Share: the share parameters are removed from the address', page.url());

  // ---------------------------------------------------------------- phone
  await page.setViewportSize({ width: 360, height: 780 });
  for (const h of ['widget', 'settings']) {
    await page.goto(`${base}#/${h}`);
    await sleep(900);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(o <= 0, `Phone 360px: no horizontal scrolling on ${h}`, `${o}px`);
  }
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
