// Opens every create form at phone width, types very long text into every text field, and reports any dialog (or the page)
// that becomes wider than the screen. Usage: node scripts/promo/stress-dialogs.mjs [width] [fontScalePercent]
import { chromium } from 'playwright';
const U = 'file:///C:/Users/samiu/OneDrive/Desktop/ETSY/app%20planner%20L1/dist/index.html';
const WIDTH = Number(process.argv[2] ?? 360);
const SCALE = process.argv[3] ?? '100';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WORD = 'Supercalifragilisticexpialidocious_ThisIsOneVeryLongUnbrokenWord_0123456789';

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'en-US' });
const page = await ctx.newPage();
await page.addInitScript((sc) => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = 'html{font-size:' + sc + '% !important}'; document.head.appendChild(st); }); }, SCALE);
await page.goto(U);
await page.getByRole('button', { name: /Set up my workspace/ }).click();
for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
await page.getByRole('button', { name: /Open my workspace/ }).click();
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
await page.setViewportSize({ width: WIDTH, height: 780 });

// [route, button name that opens the form]
const FORMS = [
  ['tasks', /^(New task|Add task)$/], ['reminders', /^New reminder$/], ['habits', /^New habit$/], ['goals', /^New goal$/], ['calendar', /^Add event$/],
  ['notes', /^New note$/], ['finance', /^(Add transaction|Add expense|New transaction)$/], ['wellness', /^(Log workout|Add workout|New workout)$/],
];
let bad = 0;
for (const [route, name] of FORMS) {
  await page.evaluate((r) => { location.hash = '#/' + r; }, route);
  await sleep(900);
  const btn = page.getByRole('button', { name }).first();
  if (!(await btn.count())) { console.log(`${route.padEnd(10)} (no "${name}" button — skipped)`); continue; }
  await btn.click().catch(() => {});
  await sleep(500);
  const dlg = page.locator('dialog[open]');
  if (!(await dlg.count())) { console.log(`${route.padEnd(10)} (dialog did not open — skipped)`); continue; }
  const inputs = dlg.locator('input[type=text], input:not([type]), textarea');
  const n = await inputs.count();
  for (let i = 0; i < n; i++) { const el = inputs.nth(i); if (await el.isVisible()) await el.fill(WORD + ' ' + WORD).catch(() => {}); }
  await sleep(400);
  const r = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    const vw = document.documentElement.clientWidth;
    const over = d ? d.scrollWidth - d.clientWidth : 0;
    const out = [];
    if (d) for (const el of d.querySelectorAll('*')) { const b = el.getBoundingClientRect(); if (b.width > 0 && b.right > vw + 1) out.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ').slice(0, 2).join('.') + ' r=' + Math.round(b.right)); }
    return { dlg: over, page: document.documentElement.scrollWidth - vw, out: [...new Set(out)].slice(0, 4) };
  });
  const flag = r.dlg > 0 || r.page > 0 || r.out.length > 0;
  if (flag) bad++;
  console.log(`${route.padEnd(10)} ${flag ? `OVERFLOW dialog=${r.dlg}px page=${r.page}px ${r.out.join(' | ')}` : 'ok'}`);
  await page.keyboard.press('Escape');
  await sleep(300);
}
await browser.close();
process.exit(bad ? 1 : 0);
