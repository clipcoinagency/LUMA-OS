// Build guard: the product must be ONE file with zero external references (works offline, from file://).
import fs from 'node:fs';
const html = fs.readFileSync('dist/index.html', 'utf8');
const problems = [];
if (/<script[^>]+\bsrc=/i.test(html)) problems.push('external <script src>');
if (/<link[^>]+rel=["']?(stylesheet|modulepreload|preload)/i.test(html)) problems.push('external stylesheet/preload');
if (/url\(\s*["']?(https?:)?\/\//i.test(html)) problems.push('remote url() in CSS');
if (/\b(fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|cdnjs)/i.test(html)) problems.push('CDN reference');
if (/\bimport\s*\(\s*["'`][./]/.test(html)) problems.push('dynamic import of a sibling file');
if (/\bfetch\s*\(\s*["'`][./]/.test(html)) problems.push('fetch() of a sibling file');
// Meridian (preview) fonts: each embedded face must be inlined, and together they stay inside 140 KB (docs/labs/DESIGN.md §3.3)
const labsFonts = (fs.readFileSync('src/features/labs/fonts.ts', 'utf8').match(/'[^']+\.woff2'/g) ?? []).map((s) => s.slice(1, -1)).filter((s) => !s.startsWith('@'));
let labsBytes = 0;
for (const f of new Set(labsFonts)) {
  const b64 = fs.readFileSync(`node_modules/@fontsource/${f}`).toString('base64');
  if (!html.includes(b64)) problems.push(`Meridian font not inlined: ${f}`);
  labsBytes += b64.length;
}
if (labsBytes > 140 * 1024) problems.push(`Meridian fonts are ${(labsBytes / 1024).toFixed(1)} KB inlined (budget 140 KB)`);
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
if (problems.length) { console.error(`✖ dist/index.html is not self-contained: ${problems.join(', ')}`); process.exit(1); }
console.log(`✔ dist/index.html is self-contained (${kb} KB)`);
