// Routines e2e on the BUILT file from file://: the tab → start from a template → the new routine shows on Home → run it step by step
// (pause, +1 min, skip, done) → it records today and shows a streak → edit it → a very long name never makes the page or the run view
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
const profile = path.join(os.tmpdir(), `lifeos-routines-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const routines = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const g = r.result.transaction('routines').objectStore('routines').getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; g.onerror = () => res([]); }; r.onerror = () => res([]); }));
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });

try {
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();

  // ---------------------------------------------------------------- the tab and a template
  check((await page.getByRole('link', { name: 'Routines' }).count()) > 0, 'The sidebar has a Routines tab');
  await page.getByRole('link', { name: 'Routines' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Routines' }).waitFor();
  check(await poll(async () => (await page.locator('.tplgrid button').count()) === 4), 'Routines: starts with four templates');
  await page.getByRole('button', { name: /Morning reset/ }).click();
  const dlg = page.locator('dialog[open]');
  await dlg.getByLabel('Name').waitFor();
  check((await dlg.getByLabel('Name').inputValue()) === 'Morning reset' && (await dlg.locator('input[aria-label^="Step "]').count()) === 4, 'A template fills the form with its name and four steps');
  await dlg.getByRole('button', { name: 'Create routine' }).click();
  await closed();
  check(await poll(async () => (await routines()).length === 1), 'The routine is saved');
  const r1 = (await routines())[0];
  check(r1?.name === 'Morning reset' && r1.steps.length === 4 && r1.time === '07:30', 'Saved with its steps and its 7:30 time', JSON.stringify(r1));
  check(await page.getByText('4 steps · 15 min').first().isVisible(), 'The card says "4 steps · 15 min"');

  // ---------------------------------------------------------------- Home offers it
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  check(await poll(async () => (await page.getByRole('region', { name: 'Routines for today' }).count()) > 0), 'Home: lists the routine due today');

  // ---------------------------------------------------------------- run it
  await page.getByRole('button', { name: 'Start Morning reset' }).click();
  const run = page.getByRole('dialog', { name: 'Routine: Morning reset' });
  await run.getByText('Step 1 of 4').waitFor();
  check((await run.getByLabel('Time left').innerText()).trim() === '2:00', 'Run: step 1 shows its 2:00');
  await run.getByRole('button', { name: '1 min' }).click();
  check((await run.getByLabel('Time left').innerText()).trim() === '3:00', 'Run: +1 min adds a minute');
  await run.getByRole('button', { name: 'Pause' }).click();
  check((await run.getByRole('button', { name: 'Resume' }).count()) === 1, 'Run: pause turns into resume');
  await run.getByRole('button', { name: 'Resume' }).click();
  await run.getByRole('button', { name: 'Done', exact: true }).click();
  await run.getByText('Step 2 of 4').waitFor();
  await run.getByRole('button', { name: 'Skip' }).click();
  await run.getByText('Step 3 of 4').waitFor();
  await run.getByRole('button', { name: 'Back' }).click();
  await run.getByText('Step 2 of 4').waitFor();
  check(true, 'Run: skip moves on and back returns');
  await run.getByRole('button', { name: 'Done', exact: true }).click();
  await run.getByRole('button', { name: 'Done', exact: true }).click();
  await run.getByRole('button', { name: 'Finish' }).click();
  await run.getByText('Routine complete').waitFor();
  check(true, 'Run: finishing shows "Routine complete"');
  check(await poll(async () => ((await routines())[0]?.runs ?? []).length === 1), 'Finishing records today');
  check(await run.getByText(/steps · .* min · planned 15 min/).isVisible(), 'The summary says how many steps were done');
  await run.getByRole('button', { name: 'Done', exact: true }).click();
  await closed();

  // ---------------------------------------------------------------- after the run
  await page.goto(`${base}#/routines`);
  await page.getByRole('heading', { level: 1, name: 'Routines' }).waitFor();
  check(await poll(async () => (await page.locator('.streak').count()) > 0), 'The card shows a streak after the first run');
  check((await page.getByRole('button', { name: 'Run again' }).count()) === 1, 'The button now says "Run again"');
  await page.goto(`${base}#/dashboard`);
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await sleep(800);
  check((await page.getByRole('region', { name: 'Routines for today' }).count()) === 0, 'Home no longer offers a routine that is done today');

  // ---------------------------------------------------------------- edit
  await page.goto(`${base}#/routines`);
  await page.getByRole('button', { name: 'Edit Morning reset' }).click();
  await dlg.getByLabel('Name').fill('Morning boost');
  await dlg.getByRole('button', { name: 'Add a step' }).click();
  await dlg.locator('input[aria-label="Step 5"]').fill('Sunlight, 3 minutes');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await closed();
  check(await poll(async () => { const r = (await routines())[0]; return r?.name === 'Morning boost' && r.steps.length === 5; }), 'Editing renames it and adds a step');

  // ---------------------------------------------------------------- search + phone
  await page.keyboard.press('Control+k');
  const pal = page.locator('dialog[aria-label="Command palette"]');
  await pal.locator('input').first().fill('boost');
  check(await poll(async () => (await pal.getByText('Routine · start').count()) > 0), 'Search (Ctrl+K) finds routines');
  await page.keyboard.press('Escape');
  await closed();

  await page.getByRole('button', { name: 'New routine' }).first().click();
  await dlg.getByLabel('Name').fill('An extremely long routine name ' + 'Supercalifragilisticexpialidocious_'.repeat(4));
  await dlg.locator('input[aria-label="Step 1"]').fill('A step with a really long unbroken word ' + 'Pneumonoultramicroscopic'.repeat(3));
  await dlg.getByRole('button', { name: 'Create routine' }).click();
  await closed();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const h of ['routines', 'dashboard']) {
    await page.goto(`${base}#/${h}`);
    await sleep(1200);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(o <= 0, `Phone 360px: no horizontal scrolling on ${h} (very long name)`, `${o}px`);
  }
  await page.goto(`${base}#/routines`);
  await page.getByRole('button', { name: /^Start An extremely long/ }).first().click().catch(async () => { await page.locator('.card .btns button').nth(1).click(); });
  await sleep(900);
  const ro = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.scrollWidth - d.clientWidth : -1; });
  check(ro <= 0, 'Phone 360px: the run view does not scroll sideways', `${ro}px`);
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
