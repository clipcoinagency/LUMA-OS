// Phase 8 e2e: proves the Capacitor packaging fix actually works, against the real built
// dist/index.html. The single-file build can't inline the native Filesystem/Share bridge (it's
// platform-specific glue, bundled separately by packaging/android's build step into a sibling
// dist/native-capacitor.js) — src/lib/platform/platform.ts's saveTextFile() has to dynamically
// load that script the first time a save is attempted on Capacitor. This test drops a stand-in
// bridge file next to the real dist/index.html, spoofs `window.Capacitor` the way the real
// Android WebView would expose it, and checks that a real "Back up now" click actually reaches
// the bridge — not the browser-download fallback.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
const bridgePath = path.join(ROOT, 'dist', 'native-capacitor.js');
const channel = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'msedge';

let failed = 0;
const check = (ok, name, detail = '') => { if (!ok) { failed++; if (process.env.GITHUB_ACTIONS) console.log(`::error title=e2e check failed::${name}${detail ? ' — ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : ''}`); } console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`); };
const errors = [];

// Stand-in for packaging/android/bridge-src.js's esbuild output: records what it was asked to
// save instead of actually touching the filesystem/share sheet (this test only needs to prove
// platform.ts finds and calls it, not that Capacitor's own native plugins work).
const stubBridge = `window.LifeOSNative = {
  saveTextFile: async (name, text) => {
    window.__bridgeCalls = window.__bridgeCalls || [];
    window.__bridgeCalls.push({ name, text });
    return { ok: true, via: 'stub-android-share-sheet', where: 'test' };
  },
  notifications: {
    permission: async () => 'granted',
    request: async () => 'granted',
    replaceAll: async (items) => { window.__scheduled = items; },
    showNow: async () => {},
    onTap: () => {},
    exactAlarm: async () => 'granted',
    openExactAlarmSettings: async () => {},
  },
  widget: {
    update: async (json) => { window.__widgetUpdates = window.__widgetUpdates || []; window.__widgetUpdates.push(json); },
    takeRoute: async () => '',
  },
};`;

console.log(`▶ ${channel}`);
await fs.writeFile(bridgePath, stubBridge, 'utf8');

const browser = await chromium.launch({ channel });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// Spoof the Capacitor global the way the real Android WebView injects it, before any app script runs.
await page.addInitScript(() => { window.Capacitor = { getPlatform: () => 'android' }; });

await page.goto(url);
await page.getByRole('button', { name: /Set up my workspace/ }).click();
for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
await page.getByRole('button', { name: /Open my workspace/ }).click();
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();

check(await page.evaluate(() => window.Capacitor?.getPlatform?.() === 'android'), 'window.Capacitor is present (simulating the Android WebView)');
// the bridge now also feeds the home-screen widgets, so it loads in the background shortly after the app opens (once)
await page.waitForFunction(() => 'LifeOSNative' in window, null, { timeout: 15000 }).catch(() => {});
await page.waitForFunction(() => (window.__widgetUpdates?.length ?? 0) > 0, null, { timeout: 15000 }).catch(() => {});
const upd = await page.evaluate(() => window.__widgetUpdates ?? []);
check(upd.length > 0 && JSON.parse(upd[0]).v === 1 && Array.isArray(JSON.parse(upd[0]).tasks), 'The app hands the day’s summary to the Android widgets through the bridge', String(upd[0]).slice(0, 120));

await page.goto(url.split('#')[0] + '#/settings');
await page.reload();
await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor();
check((await page.getByText('Android app').count()) > 0, 'Settings "Running as" correctly reads the spoofed platform as Android app');

await page.getByRole('button', { name: 'Back up now' }).click();
await page.waitForFunction(() => (window.__bridgeCalls?.length ?? 0) > 0, null, { timeout: 5000 }).catch(() => {});
const calls = await page.evaluate(() => window.__bridgeCalls ?? []);
check(calls.length === 1, 'saveTextFile dynamically loaded native-capacitor.js and called window.LifeOSNative exactly once', JSON.stringify(calls.map((c) => c.name)));
check(!!calls[0] && /^LifeOS-Backup-\d{4}-\d{2}-\d{2}\.json$/.test(calls[0].name), 'The bridge received a correctly-named backup file', calls[0]?.name);
check(!!calls[0] && calls[0].text.includes('"format":"lifeos-backup"'), 'The bridge received real backup JSON, not an empty payload');
check(await page.evaluate(() => 'LifeOSNative' in window), 'window.LifeOSNative is now defined after the dynamic load');

// A second save must reuse the already-loaded bridge rather than injecting the <script> again.
await page.getByRole('button', { name: 'Back up now' }).click();
await page.waitForFunction(() => (window.__bridgeCalls?.length ?? 0) > 1, null, { timeout: 5000 }).catch(() => {});
const scriptTags = await page.evaluate(() => document.querySelectorAll('script[src="native-capacitor.js"]').length);
check(scriptTags === 1, 'The bridge script is only injected once across repeated saves, not re-loaded each time', String(scriptTags));

// The widgets follow the app's theme: the summary carries its colours, and switching theme sends new ones
await page.waitForFunction(() => (window.__widgetUpdates ?? []).some((u) => JSON.parse(u).theme), null, { timeout: 20000 }).catch(() => {});
const all = await page.evaluate(() => window.__widgetUpdates ?? []);
const first = JSON.parse(all.find((u) => JSON.parse(u).theme) ?? all[0] ?? '{}');
check(/^#[0-9A-F]{8}$/.test(first.theme?.surface ?? '') && /^#[0-9A-F]{8}$/.test(first.theme?.accent ?? '') && /^#[0-9A-F]{8}$/.test(first.theme?.line ?? ''), 'The summary carries the app theme colours (#AARRGGBB) for the Android widgets', JSON.stringify(first.theme) + ' / updates=' + all.length + ' keys=' + Object.keys(first).join(','));
const before = (await page.evaluate(() => window.__widgetUpdates ?? [])).length;
await page.goto(url.split('#')[0] + '#/settings');
await page.locator('main h1').first().waitFor();
await page.evaluate(() => [...document.querySelectorAll('[role=radio]')].find((b) => b.querySelector('.name')?.textContent.trim() === 'Dark')?.click());
await page.waitForFunction((n) => (window.__widgetUpdates ?? []).length > n && JSON.parse(window.__widgetUpdates.at(-1)).theme?.name === 'dark', before, { timeout: 15000 }).catch(() => {});
const last = JSON.parse((await page.evaluate(() => window.__widgetUpdates ?? [])).at(-1) ?? '{}');
check(last.theme?.name === 'dark' && last.theme?.surface !== first.theme?.surface, 'Switching the app theme sends the widgets the new colours', JSON.stringify({ was: first.theme?.surface, now: last.theme }));

// Reminders must reach Android's alarm scheduler as soon as the phone allows notifications — with NO Settings switch
// flipped first (that missing step is why reminders never rang on the Android app).
await page.goto(url.split('#')[0] + '#/reminders');
await page.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor();
await page.getByRole('button', { name: 'New reminder' }).first().click();
const dlg = page.locator('dialog[open]');
await dlg.getByLabel('Remind me to…').fill('Pay the electricity bill');
await dlg.getByRole('button', { name: 'Tomorrow 9:00' }).click();
await dlg.getByRole('button', { name: 'Open time picker' }).click();
const tp = page.locator('[aria-label="Time picker"]:visible');
await tp.getByLabel('Or enter it').fill('9:23 am');
await tp.getByRole('button', { name: 'Set', exact: true }).click();
await dlg.getByRole('button', { name: 'Set reminder' }).click();
await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
await page.waitForFunction(() => (window.__scheduled ?? []).some((i) => /electricity/.test(i.body)), null, { timeout: 15000 }).catch(() => {});
const sched = await page.evaluate(() => window.__scheduled ?? []);
const rem = sched.find((i) => /electricity/.test(i.body));
const t = rem ? new Date(rem.at) : null;
check(!!rem && t.getHours() === 9 && t.getMinutes() === 23, 'A reminder is handed to the Android alarm scheduler at its exact minute (9:23), with no Settings switch needed', JSON.stringify(rem));
check(!!rem && rem.route === '#/reminders', 'Tapping that notification opens the Reminders tab', rem?.route);
check(sched.some((i) => i.title === 'Before the day ends'), 'The before-midnight check-in is on the Android schedule for the coming days', JSON.stringify(sched.map((i) => i.title)).slice(0, 200));

await browser.close();
await fs.rm(bridgePath, { force: true });
check(errors.length === 0, 'No console/page errors', [...new Set(errors)].slice(0, 4).join(' | '));
console.log(`\n${failed ? `${failed} FAILED` : 'All passed'}.`);
process.exit(failed ? 1 : 0);
