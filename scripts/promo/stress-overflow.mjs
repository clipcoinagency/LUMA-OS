// Stress test: sample data, then every title/name replaced by very long text, then every page at phone widths and
// larger text sizes. Prints, per page, whether it scrolls sideways and which elements stick out.
// Usage: node scripts/promo/_stress.mjs [width] [fontScalePercent] [themes]
import { chromium } from 'playwright';
const U = 'file:///C:/Users/samiu/OneDrive/Desktop/ETSY/app%20planner%20L1/dist/index.html';
const WIDTH = Number(process.argv[2] ?? 360);
const SCALE = process.argv[3] ?? '100';
const THEMES = (process.argv[4] ?? 'Soft').split(',');
const PAGES = (process.argv[5] ?? 'dashboard,tasks,calendar,goals,habits,finance,notes,wellness,insights,reset,settings,work,study,projects,reminders').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = 'An extremely long title that keeps going and going so that it cannot possibly fit on one line of a phone';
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
await page.goto(U + '#/dev/data');
await page.getByRole('button', { name: /sample data/i }).click();
await sleep(6000);

// make every record's text field very long (every other one gets one unbroken word)
const changed = await page.evaluate(([LONG, WORD]) => new Promise((resolve) => {
  const r = indexedDB.open('lifeos');
  r.onsuccess = () => {
    const db = r.result; const names = [...db.objectStoreNames].filter((n) => !['meta', 'settings', 'workspace'].includes(n));
    let n = 0;
    const tx = db.transaction(names, 'readwrite');
    for (const s of names) {
      const st = tx.objectStore(s); const g = st.getAll();
      g.onsuccess = () => { g.result.forEach((rec, i) => { let ch = false; for (const k of ['title', 'name', 'person', 'description', 'label', 'merchant', 'note']) if (typeof rec[k] === 'string' && rec[k].length) { rec[k] = (i % 2 ? WORD : LONG) + ' ' + rec[k]; ch = true; } if (ch) { st.put(rec); n++; } }); };
    }
    tx.oncomplete = () => resolve(n);
  };
}), [LONG, WORD]);
console.log('records made long:', changed);
await page.setViewportSize({ width: WIDTH, height: 780 });

let bad = 0;
for (const theme of THEMES) {
  await page.goto(U + '#/settings'); await page.locator('main h1').first().waitFor();
  await page.evaluate((l) => [...document.querySelectorAll('[role=radio]')].find((b) => b.querySelector('.name')?.textContent.trim() === l)?.click(), theme); await sleep(600);
  for (const p of PAGES) {
    await page.goto(U + '#/' + p); await page.reload(); await page.locator('main h1').first().waitFor().catch(() => {}); await sleep(1200);
    const r = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const over = document.documentElement.scrollWidth - vw;
      const out = [];
      const clipped = (el) => { for (let q = el.parentElement; q && q !== document.body; q = q.parentElement) { const o = getComputedStyle(q); if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) return true; } return false; };
      if (over > 0) for (const el of document.querySelectorAll('body *')) {
        if (el.closest('.aurora') || clipped(el)) continue;
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.right > vw + 1) out.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ').slice(0, 2).join('.') + ' r=' + Math.round(b.right));
      }
      return { over, out: [...new Set(out)].slice(0, 5) };
    });
    if (r.over > 0) bad++;
    console.log(`${theme.padEnd(6)} ${p.padEnd(10)} ${r.over > 0 ? 'OVERFLOW ' + r.over + 'px  ' + r.out.join(' | ') : 'ok'}`);
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
