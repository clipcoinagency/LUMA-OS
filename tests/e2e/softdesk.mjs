// Soft (pink) look e2e on the BUILT file from file://: Home desk (tear-off calendar + pinboard), Focus Mode
// (growing tree / kitchen timer, forest), Library bookshelf. Seeds real rows straight into IndexedDB, so
// nothing here relies on typing through the add dialogs. Ends with "no console errors".
import { chromium } from 'playwright';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
const channel = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'msedge';

let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) { failed++; if (process.env.GITHUB_ACTIONS) console.log(`::error title=e2e check failed::${name}${detail ? ' — ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : ''}`); } console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`); };
const poll = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch { /* retry */ } await new Promise((r) => setTimeout(r, 120)); } return false; };
const errors = [];

console.log(`▶ ${channel}`);
const ctx = await chromium.launchPersistentContext(path.join(os.tmpdir(), `lifeos-softdesk-${channel}-${Date.now()}`), { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);

// ---------------------------------------------------------------- onboarding (Reader, so Study & Read is on; Soft is the default look)
await page.getByRole('button', { name: /Set up my workspace/ }).click();
await page.getByRole('heading', { name: 'Where would you like to start?' }).waitFor();
await page.getByRole('radio', { name: /Reader & learner/ }).click();
const next = () => page.getByRole('button', { name: 'Continue', exact: true });
for (const h of ['Where would you like to start?', 'Fine-tune your areas', 'Pick your look']) { await page.getByRole('heading', { name: h }).waitFor(); await next().click(); }
await page.getByLabel('What should we call you?').fill('Maya'); await next().click();
await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
await page.getByRole('button', { name: /Open my workspace/ }).click();
await page.locator('main h1').first().waitFor();
check((await page.evaluate(() => document.documentElement.dataset.theme)) === 'soft', 'The default look is Soft');

// ---------------------------------------------------------------- seed
const todayKey = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await page.evaluate((D) => new Promise((res, rej) => {
  const r = indexedDB.open('lifeos');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const db = r.result; const now = new Date().toISOString();
    const st = (o) => ({ createdAt: now, updatedAt: now, ...o });
    const rows = {
      notes: [st({ id: 'sn1', title: 'Gift ideas for mum', content: 'Silk scarf and the tea set.', date: D, pinned: true, tags: [] }), st({ id: 'sn2', title: 'Weekend plan', content: 'Market, pottery, call grandma.', date: D, pinned: false, tags: [] })],
      events: [st({ id: 'se1', title: 'Pottery class', date: D, allDay: false, startTime: '15:00', endTime: '17:00', notes: '', color: '#d63a78' })],
      books: [['sb1', 'Atomic Habits', 'reading', 320, 140, '#d63a78'], ['sb2', 'The Midnight Library', 'want', 304, 0, '#7a5cf0'], ['sb3', 'Pride and Prejudice', 'finished', 432, 432, '#18a97a'], ['sb4', 'Circe', 'reading', 393, 90, '#5b3fb0']]
        .map(([id, title, status, total, progress, color]) => st({ id, title, author: 'Someone', kind: 'book', status, total, progress, rating: null, startedOn: null, finishedOn: null, subjectId: null, color, notes: '', highlights: [], createdOn: D })),
      focus_sessions: [1500, 600, 2700].map((secs, i) => { const d = new Date(Date.now() - 3600_000 * (i + 1)); return { id: 'sf' + i, date: D, startedAt: d.toISOString(), endedAt: new Date(d.getTime() + secs * 1000).toISOString(), seconds: secs, plannedMin: 25, taskId: null, projectId: null, label: 'Study', createdAt: now }; }),
    };
    const names = Object.keys(rows); const tx = db.transaction(names, 'readwrite');
    for (const n of names) for (const row of rows[n]) tx.objectStore(n).put(row);
    tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
  };
}), todayKey);
await page.reload();
await page.locator('main h1').first().waitFor();

// ---------------------------------------------------------------- Home desk: tear-off calendar
const cal = page.getByRole('region', { name: 'Tear-off calendar' });
check(await cal.isVisible(), 'Home has a tear-off calendar');
const dayNum = () => cal.locator('.leaf.top .num').innerText().then((t) => Number(t.trim()));
const expectToday = await page.evaluate(() => new Date().getDate());
const expectTomorrow = await page.evaluate(() => new Date(Date.now() + 86400000).getDate());
check((await dayNum()) === expectToday, "The calendar opens on today's date", String(await dayNum()));
check(await cal.getByText('Pottery class').isVisible(), "Today's page lists today's plans");
await cal.getByRole('button', { name: 'Tear off this page' }).click();
check(await poll(async () => (await dayNum()) === expectTomorrow), 'Tearing off the page shows tomorrow');
check(await cal.getByText('A blank page — nothing planned.').isVisible(), 'A day without plans reads as a blank page');
await cal.getByRole('button', { name: 'Back to today' }).click();
check(await poll(async () => (await dayNum()) === expectToday), 'Back to today returns to the current page');
await cal.getByRole('button', { name: 'Put back a page' }).click();
check(await poll(async () => (await dayNum()) !== expectToday), 'Putting a page back shows the day before');

// ---------------------------------------------------------------- Home desk: pinboard
const board = page.getByRole('region', { name: 'Pinboard' });
check(await board.isVisible(), 'Home has a pinboard');
check((await board.getByRole('button', { name: /Gift ideas for mum/ }).count()) === 1 && (await board.getByRole('button', { name: /Weekend plan/ }).count()) === 1, 'The pinboard pins the latest notes as stickies');
await board.getByRole('button', { name: 'Add sticky note' }).click();
check(await poll(async () => (await page.locator('dialog[open]').count()) > 0), '"Add sticky note" opens the new-note form');
await page.keyboard.press('Escape');
await poll(async () => (await page.locator('dialog[open]').count()) === 0);

// ---------------------------------------------------------------- Focus: forest, tree, kitchen timer
await page.getByRole('button', { name: /Start focus/ }).first().click();
const forest = page.getByRole('region', { name: 'Your forest' });
await forest.waitFor();
check((await forest.innerText()).includes('3 trees this week'), 'The forest grows one tree per logged session', (await forest.innerText()).replace(/\s+/g, ' '));
await page.getByPlaceholder('Deep work, reading, study…').fill('Study for the exam');
await page.getByRole('button', { name: /Start 25-minute focus/ }).click();
check(await poll(async () => (await page.locator('svg.scene.tree').count()) === 1), 'A session starts with the blossom tree');
check(await page.getByRole('timer', { name: 'Time remaining' }).isVisible(), 'The countdown is still shown and exposed as a timer');
await page.getByRole('button', { name: 'Timer', exact: true }).click();
check(await poll(async () => (await page.locator('svg.scene.timer').count()) === 1 && (await page.locator('svg.scene.tree').count()) === 0), 'The kitchen timer can replace the tree');
check((await page.evaluate(() => localStorage.getItem('lifeos.soft.focusSkin'))) === 'timer', 'The chosen picture is remembered');
await page.getByRole('button', { name: 'Tree', exact: true }).click();
await page.getByRole('button', { name: 'Discard session' }).click();
check(await poll(async () => (await page.locator('dialog[open]').count()) === 0), 'Discarding closes the focus room');

// ---------------------------------------------------------------- Library: bookshelf
await page.goto(url + '#/study');
await page.getByRole('radio', { name: 'Library' }).click();
await page.getByRole('radio', { name: /^All/ }).click();
const shelf = page.getByRole('list', { name: 'Books' });
await shelf.waitFor();
check((await shelf.getByRole('listitem').count()) === 4, 'The library is a shelf with one spine per book');
check(await shelf.getByRole('button', { name: /^Atomic Habits.*Reading, 44%/ }).count() === 1, 'Each spine is a button that names the book, its status and its progress');
check((await shelf.locator('.ribbon').count()) === 2, 'Books being read carry a bookmark ribbon');
await shelf.getByRole('button', { name: /^Atomic Habits/ }).click();
check(await poll(async () => await page.locator('dialog[open]').getByText('140 / 320 pages').isVisible()), 'Pressing a spine opens the book');
await page.keyboard.press('Escape');

check(errors.length === 0, 'No console/page errors', [...new Set(errors)].slice(0, 4).join(' | '));
await ctx.close();
console.log(`\n${failed ? `${failed} FAILED` : 'All passed'}.`);
process.exit(failed ? 1 : 0);
