// Builds the customer download for Life OS 3.0 into ../etsy-delivery-v3/delivery/: Windows / Mac / Android folders + zips + the two guide PDFs.
// Nothing in etsy-delivery or etsy-delivery-v2 is touched.
//   node scripts/agency/package-v3.mjs        (needs dist/index.html built, _download/LifeOS.apk, and the app screenshots in _assets)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FONT_CSS, OUT, ROOT, ensure } from './lib.mjs';

const V = '3.0';
const D = path.join(OUT, 'delivery');
const V2 = path.join(ROOT, 'etsy-delivery-v2');
const A = path.join(OUT, '_assets');
fs.rmSync(D, { recursive: true, force: true });
for (const f of ['Windows', 'Mac', 'Android']) ensure(path.join(D, f));

// ------------------------------------------------------------------ files
const html = path.join(ROOT, 'dist', 'index.html');
if (!fs.existsSync(html)) throw new Error('dist/index.html missing — run npm run build');
const apk = path.join(OUT, '_download', 'LifeOS.apk');
if (!fs.existsSync(apk)) throw new Error('_download/LifeOS.apk missing');
for (const f of ['Windows', 'Mac']) fs.copyFileSync(html, path.join(D, f, 'Life OS.html'));
fs.copyFileSync(path.join(V2, 'Windows', 'Install Desktop App.vbs'), path.join(D, 'Windows', 'Install Desktop App.vbs'));
fs.copyFileSync(path.join(V2, 'Windows', 'Life OS.ico'), path.join(D, 'Windows', 'Life OS.ico'));
fs.copyFileSync(apk, path.join(D, 'Android', 'Life OS.apk'));

fs.writeFileSync(path.join(D, 'Windows', 'Quick Start.txt'), `LIFE OS ${V} — WINDOWS QUICK START

OPTION A — Desktop app (recommended)
1. Double-click "Install Desktop App.vbs" in this folder.
   Windows may show a security warning because the file came from the internet — this is normal for a script in a downloaded zip. Click "Run" (or "Yes").
2. Click through the one setup message. It adds a "Life OS" shortcut to your Desktop and Start Menu. Nothing else on your PC changes, and you can delete the .vbs afterwards.
3. Open Life OS from either shortcut. It opens in its own window with its own icon — no tabs or address bar.

OPTION B — Just open the file
1. Double-click "Life OS.html". It opens in your default browser (Edge, Chrome or Firefox).
2. If Windows shows a "keep this file?" warning, click Keep. Life OS is a single web page, not a program, so it cannot install anything or run in the background.

Both options use the same file and the same browser, so your data is identical either way.

FIRST TIME
Follow the one-minute setup: pick a starting point, choose your areas, a look and your name. You can change everything later in Settings.

REMINDERS
On Windows, reminders ring while Life OS is open (in front, behind other windows or minimized). Closing the window stops them. Home-screen widgets and reminders that ring with the app closed are part of the Android app.

UPDATING FROM AN EARLIER LIFE OS?
Back up first (Settings > Back up now), then replace the old "Life OS.html" with this one in the same folder and open it in the SAME browser you used before. Your data is picked up automatically. Details are in the BACKUP & UPDATES guide.

Your data stays on this PC, inside that browser, and nowhere else. Use the SAME browser every time you open Life OS.
`);
fs.writeFileSync(path.join(D, 'Mac', 'Quick Start.txt'), `LIFE OS ${V} — MAC QUICK START

1. Double-click "Life OS.html" in this folder. It opens in your default browser (Safari or Chrome both work).
2. If macOS shows a warning, that's normal for any file downloaded from the internet — Life OS is a single web page, not an app, so it cannot install anything or run in the background.
3. Follow the one-minute setup the first time: pick a starting point, your areas, a look and your name.

TIP: press Cmd+K inside Life OS to search or jump anywhere, and to add something new without touching the mouse.

REMINDERS
On Mac, reminders ring while Life OS is open. Home-screen widgets and reminders that ring with the app closed are part of the Android app.

UPDATING FROM AN EARLIER LIFE OS?
Back up first (Settings > Back up now), then replace the old "Life OS.html" with this one in the same folder and open it in the SAME browser you used before. Your data is picked up automatically. Details are in the BACKUP & UPDATES guide.

Your data stays on this Mac, inside that browser, and nowhere else. Use the SAME browser every time you open Life OS.
`);
fs.writeFileSync(path.join(D, 'Android', 'Install Guide.txt'), `LIFE OS ${V} — ANDROID INSTALL GUIDE

Life OS isn't on the Google Play Store, so your phone asks for one extra permission the first time. This is normal for apps sold directly, and it only needs to be done once.

STEP 1 — Get the file onto your phone
Copy "Life OS.apk" (in this folder) to your phone any way you like: a USB cable, emailing it to yourself, or a cloud drive (Google Drive, Dropbox).

STEP 2 — Allow the install
Tap the APK file. Your phone will probably block it the first time with a message like "your phone is not allowed to install unknown apps from this source".
  - Tap Settings on that message.
  - Turn on "Allow from this source" (the wording varies a little between Samsung, Pixel and other phones).
  - Go back and tap the APK file again.

STEP 3 — Install
Tap Install. Life OS appears in your app drawer like any other app, full screen with no browser bar.

STEP 4 — Turn on reminders (once)
Open Life OS. When it asks to send notifications, tap Allow — that lets reminders ring even when the app is closed. If reminders ever arrive late, open Life OS > Settings > Reminders & notifications > Health check and follow what it says (it can point you to "Allow exact alarms" and to set Battery to Unrestricted for Life OS).

STEP 5 — Add widgets (optional)
Press and hold an empty spot on your home screen > Widgets > Life OS. Choose Today, Reminders, Habits, Agenda, Money or Quick add. Widgets use the look (theme) you picked inside the app.

UPDATING FROM AN EARLIER LIFE OS
Install this APK the same way. Android treats it as an update and keeps your data when the app was signed with the same key. For peace of mind, make a backup first (Settings > Back up now). If you see "App not installed", uninstall the old copy first (back up first!) and install this one.

TROUBLESHOOTING
"App not installed" — usually an older, differently-signed copy is already on your phone. Back up, uninstall it (Settings > Apps > Life OS > Uninstall), then install the one from this folder.
"Play Protect says this app is unsafe" — Play Protect flags apps it does not know yet, simply because they are not from the Play Store. Life OS stores everything on your phone only. Tap "Install anyway".

Still stuck? See Troubleshooting in the START HERE guide.
`);

// ------------------------------------------------------------------ guides (US Letter PDFs)
const browser = await chromium.launch({ channel: 'msedge' });
const tool = await browser.newPage();
const URIS = {};
for (const n of fs.readdirSync(A).filter((x) => x.endsWith('.png')).map((x) => x.slice(0, -4))) {
  const maxW = n.startsWith('d-') ? 1300 : 380;
  const b64 = fs.readFileSync(path.join(A, n + '.png')).toString('base64');
  URIS[n] = await tool.evaluate(async ({ b64, maxW }) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const k = Math.min(1, maxW / im.width); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); }, { b64, maxW });
}
await tool.close();
const img = (n) => { if (!URIS[n]) throw new Error('missing asset ' + n); return URIS[n]; };
const logo = fs.readFileSync(path.join(ROOT, 'packaging', 'pwa', 'favicon.svg'), 'utf8').replace('width="512" height="512"', 'width="36" height="36"');
const CSS = `${FONT_CSS}
@page{size:Letter;margin:0}*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff;font-family:Inter,system-ui,sans-serif;color:#1a1f3a;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:816px;height:1056px;position:relative;overflow:hidden;page-break-after:always;background:#f6f7fd;padding:52px 56px 48px}.page:last-child{page-break-after:auto}
.cover{background:radial-gradient(60% 40% at 88% 0%,rgba(120,96,255,.55),transparent 70%),radial-gradient(55% 40% at 0% 100%,rgba(70,130,255,.42),transparent 70%),#04050d;color:#eef0ff;padding:60px}
h1,h2,h3{font-family:Sora,Inter,sans-serif;letter-spacing:-.025em;line-height:1.1}
.brand{display:flex;align-items:center;gap:12px;font-family:Sora;font-weight:700;font-size:21px}
.topbar{display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;padding-bottom:14px;border-bottom:2px solid #e3e6f6}.topbar .t{font-family:Sora;font-weight:700;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#6a5cf0}
.step{display:flex;align-items:center;gap:14px;margin:4px 0 14px}.num{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;font-family:Sora;font-weight:700;font-size:20px;color:#fff;background:linear-gradient(135deg,#7a6bff,#4aa8ff);box-shadow:0 8px 20px rgba(110,100,255,.35)}
h2{font-size:28px}h3{font-size:17px;margin-bottom:6px}p,li{font-size:13.5px;line-height:1.55;color:#3a4064}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}.card{background:#fff;border-radius:18px;border:1.5px solid #e3e6f6;box-shadow:0 8px 24px rgba(40,50,120,.06);overflow:hidden}
.card .hd{padding:11px 18px;color:#fff;font-family:Sora;font-weight:700;font-size:15px}.card .bd{padding:14px 18px 16px}.card ol,.card ul{padding-left:20px}.card li{margin-bottom:5px}
.note{border-radius:16px;padding:13px 18px;background:linear-gradient(135deg,#ece9ff,#e3f1ff);border:1.5px solid #d6d2ff;font-size:13px;line-height:1.5;color:#2c2f66}.warn{background:#fff6e0;border-color:#f2dc9c;color:#6b4a00}
.pill{display:inline-block;padding:4px 12px;border-radius:999px;background:#ebe9ff;color:#4b3fd0;font-weight:700;font-size:11.5px;margin:0 6px 6px 0}
.feat{display:flex;gap:12px;align-items:flex-start;margin-bottom:13px}.feat .ic{flex:none;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:16px;background:linear-gradient(135deg,#7a6bff,#4aa8ff)}
.feat>div>b:first-child{font-family:Sora;font-size:14.5px;display:block;margin-bottom:2px;color:#1a1f3a}
.qa{margin-bottom:12px}.qa>b:first-child{display:block;color:#1a1f3a;font-size:13.5px;margin-bottom:3px}
.foot{position:absolute;left:56px;right:56px;bottom:24px;display:flex;justify-content:space-between;font-size:11px;color:#8a90b4}
code{background:#ebe9ff;padding:1px 6px;border-radius:6px;font-size:12.5px;color:#3d33b8}
.shot{border-radius:14px;overflow:hidden;border:1.5px solid #dcdff3;box-shadow:0 12px 30px rgba(40,50,120,.16)}.shot img{display:block;width:100%}
.ph{width:150px;border-radius:26px;overflow:hidden;border:5px solid #12142b;box-shadow:0 14px 30px rgba(30,30,90,.28);background:#12142b}.ph img{display:block;width:100%}`;
const top = (t) => `<div class="topbar"><div class="brand" style="color:#1a1f3a">${logo}Life OS</div><div class="t">${t}</div></div>`;
const foot = (n, of, name) => `<div class="foot"><span>Life OS ${V} · ${name}</span><span>${n} / ${of}</span></div>`;
const pill = (t) => `<span class="pill" style="background:rgba(154,140,255,.2);color:#d9d4ff">${t}</span>`;

const START = `
<div class="page cover">
  <div class="brand" style="color:#eef0ff;font-size:26px">${logo.replace(/36/g, '46')}Life OS</div>
  <h1 style="font-size:80px;margin-top:64px;background:linear-gradient(100deg,#fff 6%,#b9b0ff 55%,#7fd6ff);-webkit-background-clip:text;background-clip:text;color:transparent">Welcome to<br>Life OS ${V}</h1>
  <p style="font-size:21px;color:#b9b6ee;margin-top:18px;max-width:560px;line-height:1.4">Your entire life. One system. Thank you for downloading &mdash; this guide gets you set up in about two minutes.</p>
  <div style="margin-top:24px">${['Tasks', 'Reminders', 'Routines', 'Habits', 'Goals', 'Focus', 'Money', 'Wellness'].map(pill).join('')}</div>
  <div style="position:absolute;left:60px;top:500px;width:600px;border-radius:20px;overflow:hidden;border:1.5px solid rgba(190,180,255,.4);box-shadow:0 40px 90px rgba(0,0,0,.6),0 0 90px rgba(120,100,255,.35)"><img src="${img('d-home-dark')}" style="display:block;width:100%"></div>
  <div style="position:absolute;right:56px;top:556px;width:190px;border-radius:34px;overflow:hidden;border:2px solid rgba(190,180,255,.45);padding:6px;background:#0a0d1c;box-shadow:0 40px 90px rgba(0,0,0,.65),0 0 80px rgba(120,100,255,.4)"><img src="${img('p-routines-nebula')}" style="display:block;width:100%;border-radius:28px"></div>
  <div style="position:absolute;left:60px;right:60px;bottom:52px;display:flex;gap:14px">${[['Private', 'Your data stays on your device'], ['No account', 'No sign-in, no subscription'], ['Works offline', 'Even in Airplane Mode']].map(([a, b]) => `<div style="flex:1;border-radius:16px;padding:14px 16px;background:rgba(255,255,255,.07);border:1.5px solid rgba(190,180,255,.25)"><div style="font-family:Sora;font-weight:700;font-size:15px">${a}</div><div style="font-size:12px;color:#b9b6ee;margin-top:2px">${b}</div></div>`).join('')}</div>
</div>

<div class="page">${top('Step 1 · Install')}
  <div class="step"><div class="num">1</div><h2>Install in two minutes</h2></div>
  <p style="margin-bottom:14px">Pick your device. There is no installer wizard and no account &mdash; the first time you open Life OS it walks you through a one-minute setup.</p>
  <div class="grid2">
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#2b6fd6,#4aa8ff)">Windows PC</div><div class="bd"><ol><li>Open the <b>Windows</b> folder.</li><li>Double-click <b>Install Desktop App.vbs</b>. It adds a <i>Life OS</i> shortcut to your Desktop and Start menu (recommended).</li><li>Prefer a browser tab? Double-click <b>Life OS.html</b> instead.</li></ol></div></div>
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#5b5f8a,#8d92c8)">Mac</div><div class="bd"><ol><li>Open the <b>Mac</b> folder.</li><li>Double-click <b>Life OS.html</b>. It opens in your default browser (Safari or Chrome).</li><li>If macOS shows a warning, that is normal for any downloaded file.</li></ol></div></div>
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#1fa36f,#4ad0a0)">Android phone or tablet</div><div class="bd"><ol><li>Open the <b>Android</b> folder and copy <b>Life OS.apk</b> to your phone.</li><li>Tap it. Allow &ldquo;install unknown apps&rdquo; once when asked.</li><li>Tap <b>Install</b>, open Life OS and tap <b>Allow</b> for notifications. Full steps are in <b>Install Guide.txt</b>.</li></ol></div></div>
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#d6489a,#ff8ab4)">iPhone &amp; iPad</div><div class="bd"><ol><li>Apple does not allow installable files, so open <b>Safari</b> and go to <code>luma-os-beta.vercel.app</code>.</li><li>Tap <b>Share</b> &rarr; <b>Add to Home Screen</b>.</li><li>It now opens like a normal app and works offline.</li></ol></div></div>
  </div>
  <div class="note" style="margin-top:16px"><b>Updating from an earlier Life OS?</b> Make a backup first (<i>Settings &rarr; Back up now</i>), then follow &ldquo;Update without losing anything&rdquo; in the <b>Backup &amp; Updates</b> guide. Your data carries over automatically.</div>
  <p style="margin-top:14px"><b>One purchase, every device.</b> Each device keeps its own private copy &mdash; use a backup file to move your data between them.</p>
  ${foot(2, 5, 'START HERE')}
</div>

<div class="page">${top('Step 2 · First five minutes')}
  <div class="step"><div class="num">2</div><h2>Your first five minutes</h2></div>
  <div class="feat"><div class="ic">1</div><div><b>Pick a starting point</b><p>Student, Founder, Professional, Reader &amp; learner, Health first, Organise my life or Keep it simple. It simply switches on the right areas &mdash; change them any time in Settings.</p></div></div>
  <div class="feat"><div class="ic">2</div><div><b>Choose your look</b><p>Six looks, each designed on its own: <b>Soft</b>, <b>Light</b>, <b>Dark</b>, <b>Paper</b>, <b>Night Ink</b> and <b>Nebula</b>. Switch any time in Settings &mdash; your data stays put.</p></div></div>
  <div style="display:flex;gap:10px;justify-content:space-between;margin:2px 0 14px">${['p-home-soft', 'p-home-light', 'p-home-dark', 'p-home-paper', 'p-home-ink', 'p-home-nebula'].map((n) => `<div class="ph" style="width:104px;border-width:4px;border-radius:20px"><img src="${img(n)}"></div>`).join('')}</div>
  <div class="feat"><div class="ic">3</div><div><b>Meet your Home</b><p>Home tells you what matters today, shows a ring for each area of life, and offers the routines due today. Use <i>Customize</i> to choose what you see.</p></div></div>
  <div class="feat"><div class="ic">4</div><div><b>Add your first things</b><p>Tap <b>New</b> (top right), or press <code>Ctrl + K</code> / <code>Cmd + K</code> to search or add anything. Type &ldquo;remind me to call mum every day 4pm&rdquo; and it becomes a reminder.</p></div></div>
  <div class="feat"><div class="ic">5</div><div><b>Try a routine</b><p>Open <b>Routines</b>, tap a template (Morning reset, Evening wind-down, Deep work start, Weekly tidy) and press <b>Start</b>. It walks you through each step with a timer.</p></div></div>
  <div class="note"><b>Tip:</b> on Sunday evening open <b>Weekly Reset</b> &mdash; a guided ten-minute review that clears loose ends and plans your next week. Nothing changes until the final step.</div>
  ${foot(3, 5, 'START HERE')}
</div>

<div class="page">${top('Reminders · Routines · Widgets')}
  <div class="step"><div class="num">3</div><h2>Reminders, routines &amp; widgets</h2></div>
  <div class="grid2" style="align-items:center;margin-bottom:12px">
    <div><h3>Reminders</h3><p>Open <b>Reminders</b> &rarr; <b>New reminder</b>. Pick the exact minute, and repeat it daily, on weekdays or weekly. When one rings, snooze it for 10 minutes, an hour or until tomorrow with one tap, or mark it done.</p>
    <p style="margin-top:8px"><b>Where do reminders ring?</b> On the <b>Android app</b> they ring at their time even when Life OS is closed. On Windows, Mac and iPhone/iPad they ring while Life OS is open.</p></div>
    <div style="display:flex;gap:12px;justify-content:center"><div class="ph"><img src="${img('p-reminders-soft')}"></div><div class="ph"><img src="${img('p-run-soft')}"></div></div>
  </div>
  <div class="grid2" style="margin-bottom:12px">
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#7a6bff,#4aa8ff)">Routines</div><div class="bd"><ul><li>Build a routine once: steps, minutes per step, days and a start time.</li><li>Press <b>Start</b>: <b>Done</b>, <b>Skip</b>, <b>Pause</b> or <b>+1 min</b> on any step.</li><li>Finish a routine to grow its <b>streak</b>.</li><li>Optional: a nudge at the routine&rsquo;s time.</li></ul></div></div>
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#1fa36f,#4ad0a0)">Android widgets</div><div class="bd"><ol><li>Press and hold an empty spot on your home screen.</li><li>Tap <b>Widgets</b> &rarr; <b>Life OS</b>.</li><li>Choose Today, Reminders, Habits, Agenda, Money or Quick add.</li></ol><p style="margin-top:6px">Widgets use the look you picked in the app.</p></div></div>
  </div>
  <h3>If a reminder is late (Android)</h3>
  <p style="margin-bottom:10px">Open Life OS &rarr; <b>Settings</b> &rarr; <b>Reminders &amp; notifications</b> &rarr; <b>Health check</b>. It shows what is allowed and offers the fix: allow notifications, allow exact alarms, and set <i>Battery</i> to <b>Unrestricted</b> for Life OS in your phone&rsquo;s app settings. Some phone makers pause apps aggressively, so this one-time step matters.</p>
  <div class="note warn"><b>Honest note:</b> home-screen widgets and reminders that ring with the app closed come with the Android app. Apple does not let web apps do this, so on iPhone/iPad reminders appear inside Life OS while it is open.</div>
  ${foot(4, 5, 'START HERE')}
</div>

<div class="page">${top('Good to know')}
  <div class="step"><div class="num">4</div><h2>Good to know</h2></div>
  <div class="grid2">
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#7a6bff,#4aa8ff)">Your data</div><div class="bd"><ul><li><b>Nothing is uploaded, ever.</b> Everything stays in your browser&rsquo;s or app&rsquo;s private storage on that device.</li><li><b>One device, one copy.</b> Phone and laptop do not sync. To move data, back up on one and restore on the other.</li><li><b>Use the same browser every time</b> (Windows/Mac). A different browser shows an empty workspace &mdash; your data is not lost, it is just not there.</li></ul></div></div>
    <div class="card"><div class="hd" style="background:linear-gradient(135deg,#d6489a,#ff8ab4)">Backups</div><div class="bd"><ul><li><b>Make your first backup today:</b> <i>Settings &rarr; Back up now</i>. Life OS reminds you every couple of weeks.</li><li>Phones: the share sheet opens &mdash; choose Save to Files or your cloud drive.</li><li>See the <b>Backup &amp; Updates</b> guide for restores and moving devices.</li></ul></div></div>
  </div>
  <h2 style="font-size:22px;margin:20px 0 10px">Troubleshooting</h2>
  <div class="qa"><b>&ldquo;My browser blocked the download&rdquo; / &ldquo;Windows says this file is not commonly downloaded.&rdquo;</b><p>Life OS is a single web page, not a program. The warning is normal for less common file types &mdash; choose Keep / More info &rarr; Run anyway. The same applies to <code>Install Desktop App.vbs</code>, which only creates two shortcuts.</p></div>
  <div class="qa"><b>&ldquo;I opened it and my data from yesterday is gone!&rdquo;</b><p>Almost always it opened in a different browser than last time. Open the browser you used first, or restore your latest backup.</p></div>
  <div class="qa"><b>&ldquo;The Android install button does not show up.&rdquo;</b><p>Your phone needs permission to install from outside the Play Store for this one file &mdash; see <b>Android/Install Guide.txt</b>.</p></div>
  <div class="qa"><b>&ldquo;I do not hear my reminder.&rdquo;</b><p>Android: run <b>Settings &rarr; Reminders &amp; notifications &rarr; Health check</b> and check the phone is not on silent or Do Not Disturb. Windows, Mac, iPhone: keep Life OS open at that time.</p></div>
  <div class="qa"><b>&ldquo;Something looks off after an update.&rdquo;</b><p>Restore the backup you made before updating. You can also re-download your files from your Etsy order any time.</p></div>
  <div class="note" style="text-align:center"><b>Enjoy Life OS</b> &mdash; build the system that fits <i>your</i> life.</div>
  ${foot(5, 5, 'START HERE')}
</div>`;

const BACKUP = `
<div class="page">${top('Backup &amp; Updates')}
  <h1 style="font-size:38px;margin-bottom:8px">Backups, restores &amp; updates</h1>
  <p style="margin-bottom:16px">Life OS keeps everything on your device and never uploads it, so backups are something <i>you</i> do. This guide covers everything you will need.</p>
  <div class="step"><div class="num">1</div><h2 style="font-size:23px">Back up</h2></div>
  <ol style="padding-left:22px;margin-bottom:12px"><li>Open Life OS and go to <b>Settings</b>.</li><li>Tap <b>Back up now</b>. A file like <code>LifeOS-Backup-2026-12-07.json</code> is saved: on Windows/Mac it lands in your <b>Downloads</b> folder; on Android and iPhone/iPad the share sheet opens &mdash; choose <b>Save to Files</b>, Google Drive or iCloud.</li><li>Keep that file somewhere safe: a cloud drive, a USB stick, or emailed to yourself.</li></ol>
  <div class="note" style="margin-bottom:16px"><b>How often?</b> Life OS gently reminds you every couple of weeks (you can change this in Settings). For anything you would hate to lose, back up right after you enter it.</div>
  <div class="step"><div class="num">2</div><h2 style="font-size:23px">Restore</h2></div>
  <p style="margin-bottom:8px">Use this on a <b>new device</b>, or after your browser data was cleared.</p>
  <ol style="padding-left:22px;margin-bottom:12px"><li>Fresh install? On the Welcome screen tap <b>I have a backup</b>. Already set up? Go to <b>Settings &rarr; Restore from backup</b>.</li><li>Pick your backup file. Life OS shows what is inside before changing anything.</li><li>Confirm. Everything returns exactly as it was.</li></ol>
  <div class="note warn"><b>Heads-up:</b> restoring <i>replaces</i> what is on that device with the backup. If you added things since your last backup, back up again first.</div>
  ${foot(1, 2, 'Backup & Updates')}
</div>
<div class="page">${top('Backup &amp; Updates')}
  <div class="step"><div class="num">3</div><h2 style="font-size:23px">Update without losing anything</h2></div>
  <p style="margin-bottom:10px">Etsy downloads do not update themselves, so here is how to move to a new version safely:</p>
  <ol style="padding-left:22px;margin-bottom:12px"><li><b>Back up first</b> &mdash; always, even though updating is normally safe.</li><li>Re-download your files from your Etsy order (your download link does not expire).</li><li><b>Windows &amp; Mac:</b> replace the old <code>Life OS.html</code> with the new one in the same folder, and keep using the <b>same browser</b>. Your data lives in the browser, not in the file, so the new file simply sees it.</li><li><b>Android:</b> install the new APK over the old one. Android treats it as an update and keeps your data. If it says &ldquo;App not installed&rdquo;, back up, uninstall the old copy, then install the new one and restore.</li><li><b>iPhone &amp; iPad:</b> nothing to do &mdash; the Home Screen app updates itself the next time you are online.</li></ol>
  <div class="note" style="margin-bottom:16px"><b>Coming from an earlier Life OS?</b> Same steps. Life OS upgrades your existing data automatically the first time you open it, and an older backup file restores into the new version without any conversion. Tasks, goals, habits, calendar, notes, wellness and finance all come with you.</div>
  <div class="step"><div class="num">4</div><h2 style="font-size:23px">Move to a new device</h2></div>
  <ol style="padding-left:22px;margin-bottom:16px"><li>On the old device: <b>Settings &rarr; Back up now</b>, then send the file to yourself.</li><li>On the new device: install Life OS (Step 1 of the START HERE guide).</li><li>On the Welcome screen tap <b>I have a backup</b> and choose the file.</li></ol>
  <div class="step"><div class="num">5</div><h2 style="font-size:23px">Start fresh or clear one area</h2></div>
  <p style="margin-bottom:16px">In <b>Settings</b> you can reset a single area (for example just Finance) or delete everything and start over. Life OS keeps a private safety copy before any reset so a mis-tap can be recovered, and you always have to confirm.</p>
  <div class="grid2"><div class="qa"><b>Does Life OS sync between my devices?</b><p>No &mdash; there is no account or server. That is what keeps your data private. Use backups to move data.</p></div><div class="qa"><b>Can I use two browsers?</b><p>Each browser has its own separate copy. Pick one for daily use.</p></div><div class="qa"><b>Where is my data stored?</b><p>In your browser&rsquo;s (or the Android app&rsquo;s) private storage on that device &mdash; never on a server.</p></div><div class="qa"><b>I cleared my browser data.</b><p>Restore your latest backup; that is exactly what it is for.</p></div></div>
  ${foot(2, 2, 'Backup & Updates')}
</div>`;

async function pdf(name, body) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => [...document.querySelectorAll('.page')].map((p, i) => { const pb = p.getBoundingClientRect().top; const bottoms = [...p.children].filter((c) => !c.classList.contains('foot')).map((c) => c.getBoundingClientRect().bottom - pb); return (i + 1) + ':' + Math.round(Math.max(...bottoms)); }));
  console.log(name, 'content bottoms (footer at ~1000):', over.join('  '));
  const prev = ensure(path.join(OUT, '_assets', 'pdf-preview'));
  const pages = await page.locator('.page').all();
  for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(prev, `${name}-p${i + 1}.png`) });
  await page.pdf({ path: path.join(D, `LifeOS-v${V}-${name}.pdf`), width: '816px', height: '1056px', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await page.close();
}
await pdf('START-HERE', START);
await pdf('Backup-and-Updates', BACKUP);
await browser.close();

// ------------------------------------------------------------------ zips
for (const f of ['Windows', 'Mac', 'Android']) {
  const out = path.join(D, `LifeOS-v${V}-${f}.zip`);
  const r = spawnSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', out, '-C', path.join(D, f), '.'], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('zip failed for ' + f);
  console.log('zip', path.basename(out), (fs.statSync(out).size / 1024 / 1024).toFixed(1) + ' MB');
}
console.log('delivery package:', D);
