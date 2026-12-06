// Etsy listing images (2668x2000) and Pinterest pins (2000x3000), composed from real screenshots of the app (run shots.mjs first).
//   node scripts/agency/images.mjs [--only=listing|pins]
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, ensure } from './lib.mjs';
import { LOGO, PAL, notif, page as wrap, phone, widget, WIDGET_SETS, win } from './design.mjs';

const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7);
const LIST = ensure(path.join(OUT, 'listing-images'));
const PINS = ensure(path.join(OUT, 'pinterest', 'images'));

const brand = (pal, label = 'LIFE OS') => `<div class="abs" style="left:64px;top:56px;display:flex;align-items:center;gap:14px"><img src="${LOGO}" style="width:46px;height:46px;border-radius:12px"><span class="mono" style="font-size:15px;color:${pal.mute}">${label}</span></div>`;
const chip = (t, pal, extra = '') => `<span class="chip" style="background:${pal.card};border:1px solid ${pal.line};color:${pal.ink};font-size:20px;${extra}">${t}</span>`;
const em = (t, pal) => `<span class="serif" style="color:${pal.accent};font-weight:500">${t}</span>`;
const check = (pal) => `<svg width="30" height="30" viewBox="0 0 24 24" style="flex:none"><circle cx="12" cy="12" r="12" fill="${pal.accent}"/><path d="M7 12.5l3.3 3.3L17 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ================================================================ ETSY LISTING IMAGES (1334x1000 @2x)
const L = [];

// 1 · hero
{ const p = PAL.midnight;
  L.push(['01-hero', wrap(1334, 1000, p, `
  ${brand(p)}
  <div class="abs" style="left:64px;top:190px;width:640px">
    <div class="mono" style="font-size:16px;color:${p.accent2};margin-bottom:22px">The all-in-one planner app</div>
    <h1 class="h" style="font-size:90px">Your entire life. ${em('One', p)} system.</h1>
    <p style="font-size:27px;line-height:1.4;color:${p.mute};margin-top:30px;width:560px">Tasks, reminders, routines, habits, money and focus — in one private app that is yours to keep.</p>
    <div style="display:flex;gap:12px;margin-top:34px;flex-wrap:wrap">${['Windows', 'Mac', 'Android', 'iPhone & iPad'].map((t) => chip(t, p)).join('')}</div>
  </div>
  ${win('d-home-dark', 700, 'left:660px;top:150px;transform:perspective(2200px) rotateY(-9deg) rotateX(3deg) rotateZ(-1.5deg)', 'rgba(124,92,255,.5)')}
  ${phone('p-home-soft', 270, 'left:1040px;top:420px;transform:rotate(5deg)', 'rgba(255,150,200,.45)')}
  ${phone('p-routines-nebula', 240, 'left:800px;top:600px;transform:rotate(-6deg)', 'rgba(124,92,255,.5)')}
  <div class="abs" style="left:64px;bottom:54px;width:640px;display:flex;flex-wrap:wrap;gap:14px 28px;font-size:21px;font-weight:600;color:${p.ink}">${['One-time purchase', 'Works offline', 'Private — on your device'].map((t) => `<span style="display:flex;gap:10px;align-items:center">${check(p)}${t}</span>`).join('')}</div>`)]); }

// 2 · everything inside
{ const p = PAL.cream;
  const T = [['Tasks', 'Today list, board and plan-my-day', '#a24f69'], ['Reminders', 'Exact minute, repeat, snooze', '#b0875c'], ['Routines', 'Guided steps with timers', '#8a6fd1'], ['Habits', 'Streaks and weekly goals', '#4f8f75'],
    ['Goals', 'Milestones and progress', '#b0875c'], ['Calendar', 'Month, week and day history', '#6c78b8'], ['Focus', 'A timer that logs your time', '#8a6fd1'], ['Notes', 'Links and backlinks', '#9a7a5a'],
    ['Money', 'Budget, bills, debts, safe-to-spend', '#7a6bb0'], ['Study', 'Flashcards and reading list', '#c0764e'], ['Wellness', 'Water, sleep, mood, workouts', '#4f98a8'], ['Insights', 'Weekly reset and patterns', '#3f8f8a']];
  L.push(['02-everything-inside', wrap(1334, 1000, p, `
  ${brand(p)}
  <h1 class="h abs" style="left:64px;top:126px;font-size:92px">Twelve tools. ${em('One', p)} app.</h1>
  <p class="abs" style="left:68px;top:238px;font-size:25px;color:${p.mute}">Everything you need to run your days — nothing to stitch together.</p>
  <div class="abs" style="left:64px;top:310px;width:1206px;display:grid;grid-template-columns:repeat(4,1fr);gap:18px">
    ${T.map(([n, d, c], i) => `<div style="position:relative;height:196px;border-radius:26px;background:${p.card};border:1px solid ${p.line};padding:22px 22px 20px 26px;box-shadow:0 14px 34px rgba(80,40,60,.10);overflow:hidden">
      <i style="position:absolute;left:0;top:0;bottom:0;width:7px;background:${c}"></i>
      <div class="mono" style="font-size:13px;color:${c}">${String(i + 1).padStart(2, '0')}</div>
      <div class="h" style="font-size:36px;margin-top:20px;letter-spacing:-.03em">${n}</div>
      <div style="font-size:19px;line-height:1.3;color:${p.mute};margin-top:8px">${d}</div></div>`).join('')}
  </div>`)]); }

// 3 · themes
{ const p = PAL.midnight;
  const th = [['Soft', 'p-home-soft'], ['Light', 'p-home-light'], ['Dark', 'p-home-dark'], ['Paper', 'p-home-paper'], ['Night Ink', 'p-home-ink'], ['Nebula', 'p-home-nebula']];
  L.push(['03-six-looks', wrap(1334, 1000, p, `
  ${brand(p)}
  <h1 class="h abs" style="left:0;right:0;top:124px;text-align:center;font-size:92px">Six looks. ${em('One', p)} planner.</h1>
  <p class="abs" style="left:0;right:0;top:238px;text-align:center;font-size:25px;color:${p.mute}">Pick the mood that suits your day — switch any time, your data stays put.</p>
  ${th.map(([n, a], i) => `${phone(a, 198, `left:${31 + i * 212}px;top:${[470, 438, 414, 414, 438, 470][i]}px;transform:rotate(${[-4, -2.5, -1, 1, 2.5, 4][i]}deg)`, 'rgba(154,140,255,.35)')}
    <div class="abs mono" style="left:${31 + i * 212}px;width:198px;text-align:center;top:${[470, 438, 414, 414, 438, 470][i] + 448}px;font-size:15px;color:${p.ink}">${n}</div>`).join('')}`)]); }

// 4 · reminders and routines
{ const p = PAL.cream;
  L.push(['04-reminders-routines', wrap(1334, 1000, p, `
  ${brand(p)}
  <div class="abs" style="left:64px;top:170px;width:600px">
    <div class="mono" style="font-size:16px;color:${p.accent};margin-bottom:20px">New in Life OS</div>
    <h1 class="h" style="font-size:90px">Never forget. ${em('Always', p)} follow through.</h1>
    <div style="margin-top:38px;display:grid;gap:18px;font-size:25px;font-weight:600">
      ${['Reminders that ring at the exact minute', 'Repeat daily, weekly or on weekdays — snooze in a tap', 'Routines: guided steps with a timer', 'Streaks that keep you going'].map((t) => `<div style="display:flex;gap:16px;align-items:center">${check(p)}<span>${t}</span></div>`).join('')}
    </div>
  </div>
  ${phone('p-reminders-soft', 270, 'left:700px;top:310px;transform:rotate(-6deg)', 'rgba(162,79,105,.35)')}
  ${phone('p-routines-soft', 310, 'left:880px;top:190px;transform:rotate(1deg);z-index:2', 'rgba(138,111,209,.4)')}
  ${phone('p-run-soft', 270, 'left:1090px;top:340px;transform:rotate(7deg)', 'rgba(162,79,105,.35)')}`)]); }

// 5 · widgets and notifications
{ const p = PAL.midnight;
  const hs = `<div class="phone" style="--w:340px;width:340px;left:90px;top:80px;position:absolute"><div class="scr" style="background:linear-gradient(160deg,#1a1450,#0a0d2e 55%,#06222e)"><i class="isl"></i>
    <div style="position:absolute;inset:0;padding:70px 14px 0;display:grid;gap:12px;align-content:start;transform-origin:0 0">
      <div style="transform:scale(.99);transform-origin:0 0;width:312px">${widget('dark', { ...WIDGET_SETS.today, w: 312, h: 232, foot: '' })}</div>
      <div style="width:312px">${widget('dark', { ...WIDGET_SETS.reminders, w: 312, h: 218 })}</div>
    </div></div></div>`;
  L.push(['05-widgets-notifications', wrap(1334, 1000, p, `
  ${brand(p)}
  <div class="abs" style="left:64px;top:186px;width:560px">
    <div class="mono" style="font-size:16px;color:${p.accent2};margin-bottom:20px">Android app</div>
    <h1 class="h" style="font-size:92px">Widgets that ${em('match', p)} your theme.</h1>
    <p style="font-size:26px;line-height:1.4;color:${p.mute};margin-top:28px">Six home-screen widgets — Today, Reminders, Habits, Agenda, Money and Quick add — in whichever look you picked.</p>
    <div style="display:flex;gap:12px;margin-top:30px;flex-wrap:wrap">${['6 widgets', 'Theme-matched', 'Reminders ring when the app is closed'].map((t) => chip(t, p, 'font-size:19px')).join('')}</div>
  </div>
  <div class="abs" style="left:640px;top:0;width:694px;height:1000px">
    <div style="position:absolute;left:0;top:0;width:694px;height:1000px"><div style="position:absolute;left:30px;top:50px;transform:scale(.98);transform-origin:0 0">${hs.replace('left:90px;top:80px', 'left:0;top:0')}</div></div>
    <div class="abs" style="left:318px;top:190px;transform:rotate(3deg)">${notif('dark', { title: 'Take vitamins', body: 'Reminder · tap to open', time: '8:07 AM', w: 340 })}</div>
    <div class="abs" style="left:300px;top:330px;transform:rotate(-2deg)">${notif('dark', { title: 'Morning reset', body: '4 steps · 15 min — tap to start', time: '7:30 AM', w: 340 })}</div>
    <div class="abs" style="left:322px;top:470px;transform:rotate(2deg)">${notif('dark', { title: 'Before the day ends', body: 'Tomorrow is still empty.', time: '9:30 PM', w: 340 })}</div>
  </div>
  <div class="abs" style="left:64px;bottom:50px;font-size:17px;color:${p.mute}">Home-screen widgets and alerts with the app closed are part of the Android app. On other devices reminders ring while Life OS is open.</div>`)]); }

// 6 · private, one-time
{ const p = PAL.paper;
  L.push(['06-yours-not-rented', wrap(1334, 1000, p, `
  ${brand(p)}
  <div class="abs" style="left:64px;top:176px;width:640px">
    <div class="mono" style="font-size:16px;color:${p.accent};margin-bottom:20px">Buy it once</div>
    <h1 class="h" style="font-size:106px">Yours. ${em('Not rented.', p)}</h1>
    <div style="margin-top:44px;display:grid;grid-template-columns:1fr 1fr;gap:16px 26px;width:620px">
      ${[['No account', 'Nothing to sign up for'], ['No subscription', 'One-time purchase'], ['Works offline', 'No internet needed'], ['Private', 'Stays on your device']].map(([a, b]) => `<div style="border-top:2px solid ${p.ink};padding-top:14px"><div class="h" style="font-size:30px;letter-spacing:-.02em">${a}</div><div style="font-size:19px;color:${p.mute};margin-top:6px">${b}</div></div>`).join('')}
    </div>
    <p style="font-size:20px;color:${p.mute};margin-top:34px;width:600px">Back up to a file any time and restore it on a new device.</p>
  </div>
  ${win('d-home-paper', 700, 'left:740px;top:240px;transform:rotate(-2deg)', 'rgba(194,59,23,.2)')}
  ${phone('p-habits-paper', 250, 'left:1070px;top:520px;transform:rotate(5deg)', 'rgba(194,59,23,.25)')}`)]); }

// 7 · how it works / what you get
{ const p = PAL.sky;
  const steps = [['1', 'Download', 'Instant files after purchase'], ['2', 'Open', 'Double-click, install the app or add to your home screen'], ['3', 'Plan', 'Start with a template or a blank page']];
  const inc = [['Windows & Mac', 'one file that opens in your browser — works offline'], ['Android', 'the app (.apk) with widgets and closed-app reminders'], ['iPhone & iPad', 'open in Safari, then Add to Home Screen'], ['Start-here guide', 'PDF — set up in minutes'], ['Backup & updates guide', 'PDF — keep your data safe']];
  L.push(['07-how-it-works', wrap(1334, 1000, p, `
  ${brand(p)}
  <h1 class="h abs" style="left:64px;top:120px;font-size:88px">Download. Open. ${em('Done.', p)}</h1>
  <div class="abs" style="left:64px;top:262px;width:1206px;display:grid;grid-template-columns:repeat(3,1fr);gap:18px">
    ${steps.map(([n, a, b]) => `<div style="border-radius:26px;background:${p.card};border:1px solid ${p.line};padding:26px;box-shadow:0 14px 34px rgba(60,60,160,.12)"><div class="h" style="font-size:60px;color:${p.accent}">${n}</div><div class="h" style="font-size:34px;margin-top:6px;letter-spacing:-.02em">${a}</div><div style="font-size:19px;color:${p.mute};margin-top:8px;line-height:1.3">${b}</div></div>`).join('')}
  </div>
  <div class="abs" style="left:64px;top:536px;width:700px"><div class="mono" style="font-size:15px;color:${p.accent};margin-bottom:18px">What is in the download</div>
    <div style="display:grid;gap:13px">${inc.map(([a, b]) => `<div style="display:flex;gap:14px;align-items:flex-start;font-size:21px;line-height:1.3">${check(p)}<span><b>${a}</b> — <span style="color:${p.mute}">${b}</span></span></div>`).join('')}</div></div>
  ${phone('p-home-light', 250, 'left:1050px;top:540px;transform:rotate(4deg)', 'rgba(91,75,255,.3)')}
  ${win('d-routines-soft', 430, 'left:800px;top:680px;transform:rotate(-2deg);z-index:2', 'rgba(0,163,224,.25)')}`)]); }

// ================================================================ PINTEREST PINS (1000x1500 @2x)
const PIN = [];
const pinHead = (pal, lab, headline, extra = '') => `<div class="abs mono" style="left:64px;top:70px;font-size:17px;color:${pal.accent}">${lab}</div>
  <h1 class="h abs" style="left:64px;top:118px;width:872px;font-size:${extra || 112}px">${headline}</h1>`;
const pinFoot = (pal, t = 'Life OS · Digital planner app') => `<div class="abs" style="left:0;right:0;bottom:46px;display:flex;justify-content:center"><span class="chip" style="background:${pal.ink};color:${pal.bg.startsWith('#') ? pal.bg : '#fff'};font-size:23px;padding:.8em 1.6em"><img src="${LOGO}" style="width:30px;height:30px;border-radius:8px">${t}</span></div>`;

// P1 · stop juggling
{ const p = PAL.paper;
  const apps = ['Notes', 'To-do list', 'Habit tracker', 'Calendar', 'Budget', 'Timer', 'Reminders'];
  PIN.push(['pin-1-stop-juggling', wrap(1000, 1500, p, `${pinHead(p, 'Declutter your phone', `Stop juggling ${em('seven', p)} apps.`)}
  <div class="abs" style="left:64px;top:520px;width:380px;display:grid;gap:14px">${apps.map((a, i) => `<div style="padding:14px 20px;border-radius:16px;background:${p.card};border:1.5px solid ${p.line};font-size:26px;font-weight:700;text-decoration:line-through;text-decoration-color:${p.accent};text-decoration-thickness:3px;transform:rotate(${(i % 2 ? 1.2 : -1.2)}deg)">${a}</div>`).join('')}</div>
  <div class="abs h" style="left:430px;top:760px;font-size:90px;color:${p.accent}">→</div>
  ${phone('p-home-paper', 360, 'left:560px;top:470px;transform:rotate(4deg)', 'rgba(194,59,23,.3)')}
  ${pinFoot(p)}`)]); }

// P2 · nudges
{ const p = PAL.cream;
  PIN.push(['pin-2-nudges', wrap(1000, 1500, p, `${pinHead(p, 'Reminders that work', `The planner that ${em('nudges', p)} you.`, 108)}
  ${phone('p-reminders-soft', 370, 'left:70px;top:520px;transform:rotate(-5deg)', 'rgba(162,79,105,.35)')}
  <div class="abs" style="left:380px;top:560px;transform:rotate(3deg)">${notif('soft', { title: 'Take vitamins', body: 'Reminder · every day', time: '8:07 AM', w: 560 })}</div>
  <div class="abs" style="left:350px;top:720px;transform:rotate(-2deg)">${notif('soft', { title: 'Before the day ends', body: 'Nothing planned for tomorrow yet. Take a minute in Life OS.', time: '9:30 PM', w: 560 })}</div>
  <div class="abs" style="left:420px;top:900px;transform:rotate(2deg)">${notif('soft', { title: 'Morning reset', body: '4 steps · 15 min — tap to start your routine.', time: '7:30 AM', w: 540 })}</div>
  ${pinFoot(p)}`)]); }

// P3 · routine
{ const p = PAL.sky;
  PIN.push(['pin-3-routine', wrap(1000, 1500, p, `${pinHead(p, 'Guided routines', `A morning routine you’ll ${em('actually', p)} follow.`, 100)}
  ${phone('p-run-soft', 390, 'left:470px;top:490px;transform:rotate(3deg);z-index:2', 'rgba(91,75,255,.35)')}
  <div class="abs" style="left:50px;top:640px;width:380px;display:grid;gap:14px">${['Water · 2 min', 'Stretch · 5 min', 'Make the bed · 3 min', 'Plan the day · 5 min'].map((t, i) => `<div style="padding:14px 18px;border-radius:18px;background:${p.card};border:1px solid ${p.line};font-weight:700;font-size:21px;box-shadow:0 10px 24px rgba(60,60,160,.12);transform:translateX(${i * 10}px)"><span class="mono" style="font-size:12px;color:${p.accent};display:block;margin-bottom:4px">Step ${i + 1}</span>${t}</div>`).join('')}</div>
  ${pinFoot(p)}`)]); }

// P4 · themes
{ const p = PAL.midnight;
  PIN.push(['pin-4-themes', wrap(1000, 1500, p, `${pinHead(p, 'Make it yours', `Six aesthetic ${em('themes', p)}.`, 112)}
  ${phone('p-home-soft', 290, 'left:40px;top:560px;transform:rotate(-7deg)', 'rgba(255,150,200,.4)')}
  ${phone('p-home-nebula', 330, 'left:335px;top:480px;transform:rotate(0deg);z-index:2', 'rgba(124,92,255,.55)')}
  ${phone('p-home-paper', 290, 'left:670px;top:560px;transform:rotate(7deg)', 'rgba(194,59,23,.35)')}
  <div class="abs" style="left:0;right:0;top:1262px;text-align:center;display:flex;justify-content:center;gap:14px">${['#a24f69', '#5B4BFF', '#9A8CFF', '#C23B17', '#1a1814', '#B79CFF'].map((c) => `<i style="width:46px;height:46px;border-radius:50%;background:${c};display:block;border:3px solid rgba(255,255,255,.7)"></i>`).join('')}</div>
  ${pinFoot({ ...p, bg: '#070816', ink: '#F4F5FF' })}`)]); }

// P5 · money
{ const p = PAL.cream;
  PIN.push(['pin-5-money', wrap(1000, 1500, p, `${pinHead(p, 'Money, calmly', `Know what’s ${em('safe', p)} to spend today.`, 98)}
  ${phone('p-finance-soft', 380, 'left:70px;top:520px;transform:rotate(-4deg)', 'rgba(138,111,209,.35)')}
  <div class="abs" style="left:520px;top:640px;width:420;display:grid;gap:22px;width:420px">${[['Safe to spend', 'a number for every day'], ['Bills counted first', 'before you spend a thing'], ['Debts tracked too', 'see what is left to pay']].map(([a, b], i) => `<div style="padding:22px 26px;border-radius:24px;background:${p.card};border:1px solid ${p.line};box-shadow:0 14px 34px rgba(80,40,60,.12);transform:rotate(${[2, -1.5, 1.5][i]}deg)"><div class="h" style="font-size:36px;letter-spacing:-.03em">${a}</div><div style="font-size:22px;color:${p.mute};margin-top:6px">${b}</div></div>`).join('')}</div>
  ${pinFoot(p)}`)]); }

// P6 · widgets
{ const p = PAL.midnight;
  PIN.push(['pin-6-widgets', wrap(1000, 1500, p, `${pinHead(p, 'Android home screen', `Widgets for your ${em('whole', p)} life.`, 104)}
  <div class="abs" style="left:60px;top:560px;transform:rotate(-3deg)">${widget('dark', { ...WIDGET_SETS.today, w: 560, h: 270, foot: 'Habits 2/4 · Focus 45m' })}</div>
  <div class="abs" style="left:640px;top:500px;transform:rotate(4deg)">${widget('paper', { ...WIDGET_SETS.habits, w: 300, h: 230 })}</div>
  <div class="abs" style="left:360px;top:870px;transform:rotate(2deg)">${widget('nebula', { ...WIDGET_SETS.reminders, w: 580, h: 250 })}</div>
  <div class="abs" style="left:60px;top:1150px;transform:rotate(-2deg)">${widget('soft', { ...WIDGET_SETS.money, w: 480, h: 220 })}</div>
  ${pinFoot({ ...p, bg: '#070816', ink: '#F4F5FF' }, 'Life OS for Android')}`)]); }

// P7 · one-time purchase
{ const p = PAL.paper;
  PIN.push(['pin-7-one-time', wrap(1000, 1500, p, `${pinHead(p, 'Skip the monthly fees', `One purchase. ${em('No', p)} subscription.`, 102)}
  ${win('d-home-paper', 780, 'left:50px;top:470px;transform:rotate(-2deg)', 'rgba(194,59,23,.2)')}
  ${phone('p-habits-paper', 270, 'left:660px;top:790px;transform:rotate(4deg);z-index:2', 'rgba(194,59,23,.3)')}
  <div class="abs" style="left:70px;top:1100px;width:560px;display:grid;gap:16px;font-size:30px;font-weight:700">${['No account', 'Works offline', 'Windows · Mac · Android', 'iPhone & iPad too'].map((t) => `<div style="display:flex;gap:14px;align-items:center">${check(p)}${t}</div>`).join('')}</div>
  ${pinFoot(p)}`)]); }

// ================================================================ render
const jobs = [...(only === 'pins' ? [] : L.map(([n, h]) => [n, h, 1334, 1000, LIST])), ...(only === 'listing' ? [] : PIN.map(([n, h]) => [n, h, 1000, 1500, PINS]))];
const browser = await chromium.launch({ channel: 'msedge' });
for (const [name, html, w, h, dir] of jobs) {
  const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const f = path.join(os.tmpdir(), `img-${name}.html`);
  fs.writeFileSync(f, html);
  await pg.goto(pathToFileURL(f).href);
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30000 });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 94 });
  await pg.close();
  console.log('image', name);
}
await browser.close();
