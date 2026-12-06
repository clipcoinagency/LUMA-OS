// Screenshots of the real app (seeded demo profile). Phone shots are 1170x2532 (390x844 @3x), desktop shots 2880x1800 (1440x900 @2x).
//   node scripts/agency/shots.mjs [--seed] [--only=p-home-soft,d-home-dark]
// Everything lands in <etsy-delivery-v3>/_assets (used by the compositors); the ten "raw" ones are copied to raw-screenshots/.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, ensure, openApp, seedProfile, sleep } from './lib.mjs';

const ASSETS = ensure(path.join(OUT, '_assets'));
const RAW = ensure(path.join(OUT, 'raw-screenshots'));
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);

const P = { width: 390, height: 844, dpr: 3, mobile: true };
const D = { width: 1440, height: 900, dpr: 2, mobile: false };

// name, device, theme, route, optional steps, "raw" file name (the ten raw screenshots)
const SHOTS = [
  ['p-home-soft', P, 'soft', 'dashboard', null, '01-home-phone-soft'],
  ['p-home-dark', P, 'dark', 'dashboard', null],
  ['p-home-nebula', P, 'nebula', 'dashboard', null],
  ['p-home-paper', P, 'paper', 'dashboard', null],
  ['p-home-light', P, 'light', 'dashboard', null],
  ['p-home-ink', P, 'ink', 'dashboard', null],
  ['p-reminders-dark', P, 'dark', 'reminders', null, '02-reminders-phone-dark'],
  ['p-reminders-soft', P, 'soft', 'reminders', null],
  ['p-routines-nebula', P, 'nebula', 'routines', null, '03-routines-phone-nebula'],
  ['p-routines-soft', P, 'soft', 'routines', null],
  ['p-run-dark', P, 'dark', 'routines', async (page) => { await page.locator('.card .btns button').first().click(); await sleep(1700); }, '04-guided-routine-phone-dark'],
  ['p-run-soft', P, 'soft', 'routines', async (page) => { await page.locator('.card .btns button').first().click(); await sleep(1700); }],
  ['p-tasks-light', P, 'light', 'tasks', null, '05-tasks-phone-light'],
  ['p-habits-paper', P, 'paper', 'habits', null],
  ['p-finance-dark', P, 'dark', 'finance', null],
  ['p-finance-soft', P, 'soft', 'finance', null],
  ['p-calendar-soft', P, 'soft', 'calendar', null],
  ['d-home-soft', D, 'soft', 'dashboard', null, '06-home-desktop-soft'],
  ['d-home-dark', D, 'dark', 'dashboard', null, '07-home-desktop-dark'],
  ['d-home-nebula', D, 'nebula', 'dashboard', null],
  ['d-home-paper', D, 'paper', 'dashboard', null, '08-home-desktop-paper'],
  ['d-reminders-light', D, 'light', 'reminders', null],
  ['d-routines-soft', D, 'soft', 'routines', null, '09-routines-desktop-soft'],
  ['d-week-dark', D, 'dark', 'calendar', async (page) => { await page.getByRole('radio', { name: 'Week' }).click(); await sleep(900); }, '10-week-planner-desktop-dark'],
  ['d-tasks-soft', D, 'soft', 'tasks', async (page) => { await page.getByRole('radio', { name: 'Board' }).click().catch(() => {}); await sleep(900); }],
  ['d-finance-nebula', D, 'nebula', 'finance', null],
  ['d-habits-light', D, 'light', 'habits', null],
  ['d-settings-soft', D, 'soft', 'settings', async (page) => { await page.getByRole('heading', { name: 'Widgets & quick access' }).scrollIntoViewIfNeeded().catch(() => {}); await sleep(500); }],
];

if (process.argv.includes('--seed')) { console.log('seeding the demo profile…'); await seedProfile(); }

for (const [name, dev, theme, route, steps, rawName] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  const { ctx, page } = await openApp({ theme, hash: route, ...dev });
  try {
    if (steps) await steps(page);
    // the phone shots are taken with the browser's own status-bar-free viewport; hide the scrollbars and focus rings
    await page.addStyleTag({ content: '*{caret-color:transparent!important} ::-webkit-scrollbar{display:none}' });
    await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur?.(); });
    await sleep(500);
    const file = path.join(ASSETS, `${name}.png`);
    await page.screenshot({ path: file });
    if (rawName) fs.copyFileSync(file, path.join(RAW, `${rawName}.png`));
    console.log('shot', name);
  } catch (e) { console.log('FAILED', name, String(e.message).split('\n')[0]); }
  await ctx.close();
}
