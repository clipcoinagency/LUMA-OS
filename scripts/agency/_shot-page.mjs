import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const [file, out, w = '390', h = '844', full = ''] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, isMobile: +w < 600, hasTouch: +w < 600 });
await p.goto(pathToFileURL(file).href);
await p.waitForTimeout(500);
await p.screenshot({ path: out, fullPage: !!full });
await b.close();
