import { chromium } from 'playwright';
import path from 'node:path';
const OUT = path.resolve(process.argv[2]);
const THEME = process.argv[3] ?? 'Soft';
const BASE = 'http://localhost:5173/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US', reducedMotion: 'reduce' });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const clickText = (sel, src) => page.evaluate(([s, src]) => { const re = new RegExp(src); const el = [...document.querySelectorAll(s)].find((e) => re.test(e.textContent.trim()) && !e.disabled); el?.click(); return !!el; }, [sel, src]);
await page.goto(BASE);
await page.getByRole('button', { name: /Set up my workspace/ }).click(); await sleep(400);
await clickText('button, [role=radio]', '^Founder'); await sleep(300);
for (let i = 0; i < 7; i++) { if (!(await clickText('button', '^(Continue|Create workspace)$'))) break; await sleep(450); }
await clickText('button', 'Open my workspace'); await sleep(900);
await page.goto(BASE + '#/dev/data'); await page.getByRole('button', { name: /sample data/i }).click(); await sleep(6000);
await page.goto(BASE + '#/settings'); await page.locator('main h1').first().waitFor();
await page.evaluate((l) => [...document.querySelectorAll('[role=radio]')].find((b) => b.querySelector('.name')?.textContent.trim() === l)?.click(), THEME); await sleep(800);
await page.goto(BASE + '#/tasks'); await page.locator('main h1').first().waitFor(); await sleep(1200);
await page.getByRole('radio', { name: 'Board' }).click(); await sleep(1200);
await page.screenshot({ path: path.join(OUT, `board-${THEME}.png`) });
const count = (id) => page.locator(`section[aria-labelledby="col-${id}"] .n`).innerText();
const before = { today: await count('today'), tomorrow: await count('tomorrow') };
// drag the first Today card onto the Tomorrow column
await page.locator('section[aria-labelledby="col-today"] li.card').first().dragTo(page.locator('section[aria-labelledby="col-tomorrow"]'));
await sleep(1500);
const after = { today: await count('today'), tomorrow: await count('tomorrow') };
console.log('before', JSON.stringify(before), 'after', JSON.stringify(after));
// the keyboard route: the Move-to menu on a card
await page.locator('section[aria-labelledby="col-tomorrow"] li.card select').first().selectOption('someday'); await sleep(1500);
console.log('someday now:', await count('someday'));
await page.screenshot({ path: path.join(OUT, `board-after-${THEME}.png`) });
console.log(errs.join(' | ') || 'no page errors');
await browser.close();
