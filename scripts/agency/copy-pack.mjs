// Builds the copy-paste pack: plain .txt files + one phone-friendly page with Copy buttons.
//   node scripts/agency/copy-pack.mjs
import fs from 'node:fs';
import path from 'node:path';
import { OUT, ensure } from './lib.mjs';
import { ETSY, HASHTAGS, PINS, PIN_NOTES, REELS, REEL_NOTES, REPLIES } from './copy-data.mjs';

const dir = ensure(path.join(OUT, 'COPY-PASTE'));

// ---- limits (Etsy title 140, tag 20 chars, 13 tags; Pinterest title 100, description 500)
const problems = [];
const chk = (ok, msg) => { if (!ok) problems.push(msg); };
chk(ETSY.title.length <= 140, `Etsy title ${ETSY.title.length} > 140`);
for (const t of ETSY.titleAlt) chk(t.length <= 140, `Alt title ${t.length} > 140: ${t}`);
chk(ETSY.tags.length === 13, `tags: ${ETSY.tags.length}`);
for (const t of ETSY.tags) chk(t.length <= 20, `tag too long: ${t} (${t.length})`);
for (const p of PINS) { chk(p.title.length <= 100, `pin title ${p.title.length}: ${p.title}`); chk(p.desc.length <= 500, `pin desc ${p.desc.length}`); }
if (problems.length) { console.error('LIMIT PROBLEMS:\n' + problems.join('\n')); process.exit(1); }

const pinTags = (p) => p.tags.map((t) => '#' + t).join(' ');
const pinFull = (p) => `${p.desc}\n\n${pinTags(p)}`;

// ---- plain text files
const sep = '\n\n' + '-'.repeat(48) + '\n\n';
fs.writeFileSync(path.join(dir, '1-etsy-listing.txt'), [
  'ETSY LISTING — Life OS\n(Copy each part into the matching box on Etsy.)',
  'TITLE (' + ETSY.title.length + '/140)\n' + ETSY.title,
  'TAGS (paste one by one, 13)\n' + ETSY.tags.join('\n'),
  'DESCRIPTION\n' + ETSY.description,
  'PHOTOS — upload in this order\n' + ETSY.imageOrder.map(([f, alt], i) => `${i + 1}. listing-images/${f}\n   Alt text: ${alt}`).join('\n') + '\n\n' + ETSY.photoNote,
  'VIDEO\n' + ETSY.videoNote,
  'MESSAGE TO BUYERS (Etsy → Shop Manager → Settings → Order messages)\n' + ETSY.autoMessage,
  'IF BUYERS ASK\n' + ETSY.faq.map(([q, a]) => `Q: ${q}\nA: ${a}`).join('\n\n'),
  'TITLE IDEAS TO TEST LATER\n' + ETSY.titleAlt.join('\n\n'),
].join(sep));

fs.writeFileSync(path.join(dir, '2-pinterest.txt'), ['PINTEREST — Life OS\n' + PIN_NOTES.join('\n'), ...PINS.map((p, i) => `PIN ${i + 1} (${p.kind}) — pinterest/${p.kind === 'image' ? 'images' : 'videos'}/${p.file}\nBoard: ${p.board}\n\nTitle:\n${p.title}\n\nDescription:\n${pinFull(p)}\n\nAlt text:\n${p.alt}`)].join(sep));

fs.writeFileSync(path.join(dir, '3-reels.txt'), ['REELS / TIKTOK / SHORTS — Life OS\n' + REEL_NOTES.join('\n'), ...REELS.map((r, i) => `REEL ${i + 1} — reels/${r.file}\nOn-screen hook: ${r.hook}\n\nCaption:\n${r.caption}\n\n${r.tags}\n\nFirst comment (pin it):\n${r.comment}`)].join(sep));

fs.writeFileSync(path.join(dir, '4-comment-replies.txt'), 'REPLIES TO COMMENTS AND DMs\n\n' + REPLIES.map(([q, a]) => `${q}\n${a}`).join('\n\n'));

// ---- the phone page
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let n = 0;
const block = (label, text, hint = '') => { const id = 'c' + n++; return `<div class="b"><div class="l">${esc(label)}${hint ? `<span>${esc(hint)}</span>` : ''}</div><div class="t" id="${id}">${esc(text)}</div><button data-c="${id}">Copy</button></div>`; };
const section = (id, title, intro, body) => `<section id="${id}"><h2>${title}</h2>${intro ? `<p class="intro">${intro}</p>` : ''}${body}</section>`;

const etsyHtml = section('etsy', 'Etsy listing', 'Copy each part into the matching box on Etsy, top to bottom.',
  block('Title', ETSY.title, `${ETSY.title.length}/140`) +
  block('All 13 tags in one go', ETSY.tags.join(', '), 'Etsy accepts them comma-separated') +
  `<details><summary>Or copy tags one at a time</summary>${ETSY.tags.map((t, i) => block(`Tag ${i + 1}`, t, `${t.length}/20`)).join('')}</details>` +
  block('Description', ETSY.description) +
  `<div class="b"><div class="l">Photos<span>upload in this order</span></div><div class="t">${ETSY.imageOrder.map(([f], i) => `${i + 1}. listing-images/${esc(f)}`).join('<br>')}</div></div>` +
  ETSY.imageOrder.map(([f, alt], i) => block(`Photo ${i + 1} alt text`, alt, f)).join('') +
  `<div class="b"><div class="l">Video</div><div class="t">${esc(ETSY.videoNote)}</div></div>` +
  block('Message to buyers', ETSY.autoMessage, 'Shop Manager → Settings → Order messages') +
  `<h3>If buyers ask</h3>` + ETSY.faq.map(([q, a]) => block(q, a)).join(''));

const pinHtml = section('pins', 'Pinterest', PIN_NOTES.map(esc).join('<br>'),
  PINS.map((p, i) => `<div class="card"><div class="ct">Pin ${i + 1} · ${p.kind} <em>${esc(p.file)}</em></div><div class="board">Board: ${esc(p.board)}</div>${block('Title', p.title, `${p.title.length}/100`)}${block('Description + hashtags', pinFull(p), `${pinFull(p).length}/500`)}${block('Alt text', p.alt)}</div>`).join(''));

const reelHtml = section('reels', 'Reels · TikTok · Shorts', REEL_NOTES.map(esc).join('<br>'),
  REELS.map((r, i) => `<div class="card"><div class="ct">Reel ${i + 1} <em>${esc(r.file)}</em></div>${block('Caption', r.caption + '\n\n' + r.tags)}${block('First comment (pin it)', r.comment)}</div>`).join(''));

const replyHtml = section('replies', 'Replies', 'Quick answers for comments and messages.', REPLIES.map(([q, a]) => block(q, a)).join(''));

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Life OS — copy &amp; paste</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1020;color:#eef0ff;-webkit-text-size-adjust:100%}
header{position:sticky;top:0;z-index:5;background:#0f1020ee;backdrop-filter:blur(10px);padding:12px 14px 10px;border-bottom:1px solid #2a2c52}
h1{font-size:18px;margin:0 0 8px}
nav{display:flex;gap:8px;overflow-x:auto}nav a{flex:none;padding:8px 14px;border-radius:999px;background:#1d1f3d;color:#cfd0ff;text-decoration:none;font-weight:600;font-size:14px}
.link{display:flex;gap:8px;margin-top:8px}.link input{flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid #3a3d70;background:#171934;color:#fff;font-size:15px}
details{margin:10px 0}summary{padding:12px;border:1px dashed #3a3d70;border-radius:12px;color:#a79cff;font-weight:700;cursor:pointer}
main{padding:14px;max-width:760px;margin:0 auto}section{margin-bottom:34px;scroll-margin-top:130px}h2{font-size:24px;margin:8px 0 4px}h3{margin:22px 0 6px}
.intro{color:#a9acd8;margin:0 0 14px;font-size:14px}
.b{background:#171934;border:1px solid #2c2f5c;border-radius:14px;padding:12px;margin:10px 0}
.l{font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#a79cff;margin-bottom:6px;display:flex;justify-content:space-between;gap:10px}.l span{font-weight:500;text-transform:none;letter-spacing:0;color:#8f93c4}
.t{white-space:pre-wrap;word-break:break-word;font-size:15px;line-height:1.5;color:#f4f5ff;margin-bottom:10px;user-select:text}
button{width:100%;padding:13px;border:0;border-radius:11px;background:linear-gradient(135deg,#7a6bff,#4aa8ff);color:#fff;font-weight:700;font-size:16px}button.ok{background:#1fa36f}
.card{border:1px solid #2c2f5c;border-radius:18px;padding:6px 10px 10px;margin:16px 0;background:#121330}.ct{font-weight:800;padding:8px 2px 0}.ct em{display:block;font-weight:500;font-style:normal;color:#8f93c4;font-size:12px;word-break:break-all}.board{color:#a9acd8;font-size:13px;padding:2px 2px 2px}
</style></head><body>
<header><h1>Life OS — copy &amp; paste</h1>
<nav><a href="#etsy">Etsy</a><a href="#pins">Pinterest</a><a href="#reels">Reels</a><a href="#replies">Replies</a></nav>
<div class="link"><input id="lnk" placeholder="Paste your Etsy listing link once (fills in the links below)" inputmode="url" autocomplete="off"></div></header>
<main>${etsyHtml}${pinHtml}${reelHtml}${replyHtml}</main>
<script>
const RAW={};document.querySelectorAll('.t').forEach(e=>RAW[e.id]=e.textContent);
const inp=document.getElementById('lnk');inp.value=localStorage.getItem('lo_link')||'';
function fill(){const v=inp.value.trim();localStorage.setItem('lo_link',v);document.querySelectorAll('.t').forEach(e=>{if(RAW[e.id]!==undefined)e.textContent=v?RAW[e.id].split('{{LINK}}').join(v):RAW[e.id]})}
inp.addEventListener('input',fill);fill();
document.addEventListener('click',async e=>{const b=e.target.closest('button[data-c]');if(!b)return;const el=document.getElementById(b.dataset.c);const txt=el.textContent;
 try{await navigator.clipboard.writeText(txt)}catch(_){const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('copy');s.removeAllRanges()}
 const o=b.textContent;b.textContent='Copied ✓';b.classList.add('ok');setTimeout(()=>{b.textContent=o;b.classList.remove('ok')},1400)});
</script></body></html>`;
fs.writeFileSync(path.join(dir, '0-OPEN-ME-copy-paste.html'), html);
fs.writeFileSync(path.join(dir, 'README.txt'), `Open "0-OPEN-ME-copy-paste.html" on your phone or computer — every title, caption and comment has a big Copy button.\nPaste your Etsy listing link at the top once and it fills in everywhere it is needed.\n\nPlain text versions: 1-etsy-listing.txt, 2-pinterest.txt, 3-reels.txt, 4-comment-replies.txt (open in any notes app).\n`);
console.log('copy pack written to', dir, '— blocks:', n);
