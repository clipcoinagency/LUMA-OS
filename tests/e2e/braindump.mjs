// Brain dump + journal prompts + gentle streaks e2e on the BUILT file from file://:
//  • Quick actions → Brain dump → type lines → each line is previewed with chips and a Today / Later / Drop choice →
//    "Sort N things" creates tasks (today / undated / a named future day) and reminders in one go → Undo takes them all
//    back and keeps the list as a draft → closing the sheet by accident loses nothing → 100 lines → empty = disabled.
//  • Journal prompts: the journal form offers today's prompt; tapping it fills the title; "Another prompt" changes it.
//  • Gentle streaks: the Habits page switch, a rest-day mark for a habit with one missed day, strict when turned off.
//  • Phone 360px: the sheet never scrolls sideways. No console errors.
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
const profile = path.join(os.tmpdir(), `lifeos-braindump-${channel}-${Date.now()}`);
const ctx = await chromium.launchPersistentContext(profile, { channel, viewport: { width: 1360, height: 900 }, colorScheme: 'light', locale: 'en-US' });
const page = ctx.pages()[0];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const poll = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(150); } return false; };
const all = (store) => page.evaluate((s) => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; g.onerror = () => res([]); }; r.onerror = () => res([]); }), store);
const putAll = (store, rows) => page.evaluate(([s, rs]) => new Promise((res, rej) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const t = r.result.transaction(s, 'readwrite'); for (const x of rs) t.objectStore(s).put(x); t.oncomplete = () => { r.result.close(); res(true); }; t.onerror = () => rej(t.error); }; }), [store, rows]);
const closed = () => page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 10000 });
const todayKey = () => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

try {
  await page.goto(url);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  const today = await todayKey();
  const tasksBefore = (await all('tasks')).length;

  // ---------------------------------------------------------------- open it
  const qa = page.getByRole('region', { name: 'Quick actions' });
  check(await poll(async () => (await qa.getByRole('button', { name: 'Brain dump' }).count()) === 1), 'Quick actions: a "Brain dump" button');
  await qa.getByRole('button', { name: 'Brain dump' }).click();
  const dlg = page.getByRole('dialog', { name: 'Brain dump' });
  const box = dlg.getByLabel('Empty your head — one thing per line');
  await box.waitFor();
  check(await box.evaluate((el) => el === document.activeElement), 'The big box has focus');
  const sortBtn = dlg.getByRole('button', { name: /^Sort/ });
  check(await sortBtn.isDisabled(), 'Nothing typed: the Sort button is disabled');

  // ---------------------------------------------------------------- live preview
  await box.fill('- Call mom tomorrow 6pm #family !high\nbuy stamps\npay rent today\nremind me to water plants 11:59pm\nold idea\n\n');
  const list = dlg.getByRole('list', { name: 'Sorted preview' });
  check(await poll(async () => (await list.getByRole('listitem').count()) === 5), 'Five lines → five preview items (bullets and blanks ignored)');
  const first = list.getByRole('listitem').first();
  check((await first.innerText()).includes('Call mom') && /Tomorrow/.test(await first.innerText()) && /6:00/.test(await first.innerText()) && /High/.test(await first.innerText()) && /family/.test(await first.innerText()), 'Chips: date, time, priority and tag are shown', await first.innerText());
  check((await dlg.getByRole('radiogroup', { name: /pay rent/ }).getByRole('radio', { name: 'Today' }).getAttribute('aria-checked')) === 'true', '"pay rent today" is suggested for Today');
  check((await dlg.getByRole('radiogroup', { name: /buy stamps/ }).getByRole('radio', { name: 'Later' }).getAttribute('aria-checked')) === 'true', '"buy stamps" is suggested for Later');
  await dlg.getByRole('radiogroup', { name: /buy stamps/ }).getByRole('radio', { name: 'Today' }).click();
  await dlg.getByRole('radiogroup', { name: /old idea/ }).getByRole('radio', { name: 'Drop' }).click();
  check(await poll(async () => /Sort 4 things/.test(await sortBtn.innerText())), 'Dropping one: the button says "Sort 4 things"');

  // ---------------------------------------------------------------- closing by accident keeps everything
  await page.keyboard.press('Escape');
  await closed();
  await qa.getByRole('button', { name: 'Brain dump' }).click();
  await box.waitFor();
  check((await box.inputValue()).includes('remind me to water plants'), 'Closed by accident: the text is still there');
  check((await dlg.getByRole('radiogroup', { name: /old idea/ }).getByRole('radio', { name: 'Drop' }).getAttribute('aria-checked')) === 'true', '…and so are the choices');
  await page.reload();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await qa.getByRole('button', { name: 'Brain dump' }).click();
  await box.waitFor();
  check((await box.inputValue()).includes('buy stamps'), 'Reloaded: the draft is kept for the session');

  // ---------------------------------------------------------------- sort
  await sortBtn.click();
  await closed();
  check(await poll(async () => (await all('tasks')).length === tasksBefore + 3), 'Sorting creates three tasks', String((await all('tasks')).length - tasksBefore));
  const tasks = await all('tasks');
  const t = (title) => tasks.find((x) => x.title === title);
  check(t('buy stamps')?.dueDate === today, '"buy stamps" (Today) is due today', JSON.stringify(t('buy stamps')));
  check(t('pay rent')?.dueDate === today, '"pay rent" is due today');
  check(!!t('Call mom') && t('Call mom').dueDate > today && t('Call mom').dueTime === '18:00' && t('Call mom').priority === 'high' && t('Call mom').tags.includes('family'), '"Call mom" (Later) keeps its future day, time, priority and tag', JSON.stringify(t('Call mom')));
  check(!tasks.some((x) => x.title === 'old idea'), 'The dropped line is not saved');
  const rems = await all('reminders');
  check(rems.some((r) => r.title === 'water plants' && r.time === '23:59'), 'The "remind me to" line becomes a reminder at its time', JSON.stringify(rems));
  const toastEl = page.locator('.toaster');
  check(await poll(async () => /Sorted 4 things/.test(await toastEl.innerText())), 'A toast says what was sorted');

  // ---------------------------------------------------------------- undo
  await toastEl.getByRole('button', { name: 'Undo' }).click();
  check(await poll(async () => (await all('tasks')).length === tasksBefore && !(await all('reminders')).some((r) => r.title === 'water plants')), 'Undo removes every task and reminder it created');
  await qa.getByRole('button', { name: 'Brain dump' }).click();
  await box.waitFor();
  check((await box.inputValue()).includes('Call mom'), 'After Undo the list comes back as a draft');

  // ---------------------------------------------------------------- lines that were not sorted stay in the box
  await box.fill('Water the garden\ntomorrow\n#tag');
  check(await poll(async () => (await list.getByRole('listitem').count()) === 1), 'A line that is only a date and one that is only a tag are not previewed');
  await sortBtn.click();
  check(await poll(async () => (await all('tasks')).some((x) => x.title === 'Water the garden')), 'The sortable line is saved');
  check(await poll(async () => (await box.inputValue()) === 'tomorrow\n#tag'), 'The unsorted lines stay in the box (nothing vanishes)', await box.inputValue());
  check((await dlg.count()) === 1 && /stayed in the box/.test(await dlg.innerText()), 'The sheet stays open and says what stayed');
  const tallyText = await dlg.locator('.tally').count();
  check(tallyText === 0, 'Only unsorted lines left: no tally');

  // ---------------------------------------------------------------- 100 lines, then empty
  await box.fill(Array.from({ length: 100 }, (_, i) => `thing number ${i + 1}`).join('\n'));
  check(await poll(async () => (await list.getByRole('listitem').count()) === 100), '100 lines → 100 preview items');
  await dlg.getByRole('button', { name: 'All later' }).click();
  check(/Sort 100 things/.test(await sortBtn.innerText()), '"All later" keeps all 100');
  await box.fill('');
  check(await poll(() => sortBtn.isDisabled()), 'Emptied: the Sort button is disabled again');

  // ---------------------------------------------------------------- phone
  await page.setViewportSize({ width: 360, height: 780 });
  await box.fill('A very long line with an unbroken word ' + 'Pneumonoultramicroscopic'.repeat(4) + ' tomorrow 9am\nshort one');
  await sleep(500);
  const ro = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.scrollWidth - d.clientWidth : -1; });
  check(ro <= 0, 'Phone 360px: the sheet does not scroll sideways', `${ro}px`);
  const fit = await box.evaluate((el) => { const cs = getComputedStyle(el); return { h: el.clientHeight, need: 5 * parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) }; });
  check(fit.h >= fit.need - 1, 'Phone: the box is tall enough for five full lines', JSON.stringify(fit));
  await box.fill('');
  await page.keyboard.press('Escape');
  await closed();
  await page.setViewportSize({ width: 1360, height: 900 });

  // ---------------------------------------------------------------- journal prompts
  if ((await qa.getByRole('button', { name: 'Journal' }).count()) > 0) {
    await qa.getByRole('button', { name: 'Journal' }).click();
    const j = page.getByRole('dialog', { name: 'New journal entry' });
    const pr = j.getByRole('group', { name: 'Writing prompt' });
    await pr.waitFor();
    const q = pr.locator('.q');
    const before = await q.innerText();
    await pr.getByRole('button', { name: 'Another prompt' }).click();
    check(await poll(async () => (await q.innerText()) !== before), '"Another prompt" shows a different prompt');
    const text = await q.innerText();
    await pr.locator('button.pt').click();
    check((await j.getByLabel('Title').inputValue()) === text, 'Tapping the prompt makes it the entry title');
    await page.keyboard.press('Escape');
    await closed();
  } else check(true, 'Journal quick action not enabled in this workspace — prompt check skipped');

  // ---------------------------------------------------------------- gentle streaks
  const at = new Date().toISOString();
  const day = (n) => page.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const created = await day(-12);
  await putAll('habits', [{ id: 'habit_e2e_rest', name: 'Stretch', frequency: { kind: 'daily' }, color: '#5b8def', icon: 'repeat', archived: false, order: 99, createdOn: created, createdAt: at, updatedAt: at }]);
  const logs = [];
  for (let k = -10; k <= 0; k++) if (k !== -3) { const d = await day(k); logs.push({ id: `habit_e2e_rest|${d}`, habitId: 'habit_e2e_rest', date: d, createdAt: at }); }
  await putAll('habit_logs', logs);
  await page.goto(`${base}#/habits`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  const sw = page.getByRole('switch', { name: 'Gentle streaks' });
  check(await poll(async () => (await sw.count()) === 1), 'Habits: a "Gentle streaks" switch');
  check((await sw.getAttribute('aria-checked')) === 'true', 'Gentle streaks are on by default');
  const card = page.locator('li', { hasText: 'Stretch' }).first();
  check(await poll(async () => /10 days/.test(await card.innerText()) && /Rest day/.test(await card.innerText())), 'One missed day: the streak carries on (10 days) with a "Rest day" mark', await card.innerText());
  await sw.click();
  check(await poll(async () => /3 days/.test(await card.innerText()) && !/Rest day/.test(await card.innerText())), 'Switched off: strict streaks (3 days), no rest mark', await card.innerText());
  check(await poll(async () => (await all('settings'))[0]?.gentleStreaks === false), 'The choice is saved');
  await sw.click();
} catch (e) {
  check(false, 'Flow threw', e.message.split('\n')[0]);
}

check(errors.length === 0, 'No console/page errors', errors.slice(0, 3).join(' | '));
await ctx.close();
console.log(failed ? `\n${failed} FAILED.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
