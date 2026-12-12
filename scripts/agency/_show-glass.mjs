// Dev helper (not shipped): screenshots of every look from the built file, desktop + phone.  node scripts/agency/_show-glass.mjs <outdir>
import { chromium } from 'playwright';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const url = pathToFileURL(path.resolve('dist/index.html')).href;
const profile = path.join(os.tmpdir(), 'lifeos-show-' + Date.now());
const ctx = await chromium.launchPersistentContext(profile, { channel: 'msedge', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US' });
const page = ctx.pages()[0];
if (process.env.SHOW_TIME) await page.clock.install({ time: new Date(process.env.SHOW_TIME) });
await page.goto(url);
await page.getByRole('button', { name: /Set up my workspace/ }).click();
for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
await page.getByRole('button', { name: /Open my workspace/ }).click();
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
await page.goto(url + '#/dev/data');
await page.getByRole('button', { name: /Add 90 days of sample data/ }).click();
await page.getByText(/Added sample history/).waitFor();
// a believable day for the ribbon (only when SHOW_DAY is set)
const fillDay = async () => {
  // straight into IndexedDB (the screenshot clock is faked, so typing races the app's timers)
  await page.evaluate(() => new Promise((res) => {
    const d = new Date(); const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const at = d.toISOString();
    const rows = [['Deep work on Q1 plan', '09:00', 90, true], ['Team standup', '11:00', 15, true], ['Lunch with Sam', '13:00', 60, false], ['Design review', '14:30', 60, false], ['Dentist', '16:30', 45, false], ['Cook dinner', '19:30', 60, false]];
    const r = indexedDB.open('lifeos');
    r.onsuccess = () => { const tx = r.result.transaction('tasks', 'readwrite'); const st = tx.objectStore('tasks');
      rows.forEach(([title, time, est, done], i) => st.put({ id: 'task_show' + i, title, notes: '', priority: 'none', dueDate: day, dueTime: time, reminder: false, remindedOn: null, tags: [], projectId: null, estimateMin: est, done, completedOn: done ? day : null, createdOn: day, createdAt: at, updatedAt: at }));
      tx.oncomplete = () => { r.result.close(); res(1); }; };
  }));
};
const SHOW_DAY = !!process.env.SHOW_DAY;
const setTheme = async (t) => { await page.evaluate((t) => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const tx = r.result.transaction('settings', 'readwrite'); const st = tx.objectStore('settings'); const g = st.get('settings'); g.onsuccess = () => st.put({ ...g.result, theme: t, reduceMotion: false }); tx.oncomplete = () => { r.result.close(); res(1); }; }; }), t); await page.goto(url + '#/dashboard'); await page.reload(); await page.locator('main h1').first().waitFor(); await page.waitForTimeout(1200); };
const go = async (h) => { await page.goto(url + '#/' + h); await page.locator('main h1').first().waitFor(); await page.waitForTimeout(2600); };
if (SHOW_DAY) await fillDay();
const looks = (process.argv[3] || 'glass,soft,light,dark,paper,ink,nebula').split(',');
for (const t of looks) {
  await setTheme(t);
  for (const [vw, vh, tag] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
    await page.setViewportSize({ width: vw, height: vh });
    await go('dashboard'); await page.screenshot({ path: path.join(out, `${tag}-${t}-home.png`) });
    if (t === 'glass') { for (const h of ['year', 'close', 'habits', 'settings']) { await go(h); if (h === 'year') { await page.getByRole('button', { name: /^Steady$/ }).first().click().catch(() => {}); await page.waitForTimeout(1200); } await page.screenshot({ path: path.join(out, `${tag}-${t}-${h}.png`) }); } }
    if (t === 'glass' || t === 'soft') { await go('year'); await page.screenshot({ path: path.join(out, `${tag}-${t}-year.png`) }); await go('tasks'); await page.screenshot({ path: path.join(out, `${tag}-${t}-tasks.png`) }); }
  }
}
// Glass brain dump + create sheet + settings
await setTheme('glass');
await page.setViewportSize({ width: 390, height: 844 });
await go('dashboard');
await page.getByRole('button', { name: 'Create', exact: true }).first().click().catch(() => {});
await page.waitForTimeout(500);
await page.keyboard.type('Gym with Sam tomorrow 7am for 1 hour #health');
await page.waitForTimeout(900); await page.screenshot({ path: path.join(out, 'phone-glass-create.png') });
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 1440, height: 900 });
await go('dashboard');
await page.getByRole('button', { name: /^New$/ }).first().click().catch(() => {});
await page.waitForTimeout(500);
await page.keyboard.type('Dinner with Mia Friday 8pm for 2 hours !high');
await page.waitForTimeout(900); await page.screenshot({ path: path.join(out, 'desktop-glass-create.png') });
await page.keyboard.press('Escape');
await go('dashboard');
await page.getByRole('button', { name: /Brain dump/ }).first().click().catch(async () => { await page.getByRole('button', { name: /^New$/ }).first().click(); await page.getByRole('button', { name: /Brain dump/ }).first().click(); });
await page.waitForTimeout(500);
await page.keyboard.type('Call mum tomorrow 6pm\nRenew passport next month\nIdeas for the trip #travel\nBook dentist !high\nremind me to water plants 5pm\nBuy a birthday present for Sam');
await page.waitForTimeout(900); await page.screenshot({ path: path.join(out, 'desktop-glass-braindump.png') });
await ctx.close();
console.log('done', fs.readdirSync(out).length);
