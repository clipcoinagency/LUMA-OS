// The motion-graphics videos: 1 marketing film (16:9), 4 Pinterest videos and 6 Reels (9:16). Frame-by-frame, deterministic, H.264 + a
// generated soft music bed. Needs the screenshots from shots.mjs.
//   node scripts/agency/videos.mjs [--only=marketing,pv-routine,r-pov]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, ensure, makeMusic, renderVideo } from './lib.mjs';
import { BASE_CSS, LOGO, PAL, WIDGET_SETS, notif, widget } from './design.mjs';

const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const ASSETS = path.join(OUT, '_assets');
const assets = Object.fromEntries(fs.readdirSync(ASSETS).filter((f) => f.endsWith('.png')).map((f) => [f.slice(0, -4), pathToFileURL(path.join(ASSETS, f)).href]));
const RUNTIME = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'runtime.js'), 'utf8');

const TOOLS = [['Tasks', 'Today, board, plan-my-day', '#a24f69'], ['Reminders', 'Exact minute, repeat, snooze', '#b0875c'], ['Routines', 'Guided steps with timers', '#8a6fd1'], ['Habits', 'Streaks and weekly goals', '#4f8f75'],
  ['Goals', 'Milestones and progress', '#b0875c'], ['Calendar', 'Month, week, day history', '#6c78b8'], ['Focus', 'A timer that logs time', '#8a6fd1'], ['Notes', 'Links and backlinks', '#9a7a5a'],
  ['Money', 'Budget, bills, safe-to-spend', '#7a6bb0'], ['Study', 'Flashcards and reading', '#c0764e'], ['Wellness', 'Water, sleep, mood', '#4f98a8'], ['Insights', 'Weekly reset, patterns', '#3f8f8a']];
const THEMES = [['Soft', 'p-home-soft'], ['Light', 'p-home-light'], ['Dark', 'p-home-dark'], ['Paper', 'p-home-paper'], ['Night Ink', 'p-home-ink'], ['Nebula', 'p-home-nebula']];
const APPS = ['Notes', 'To-do list', 'Habit tracker', 'Calendar', 'Budget app', 'Timer', 'Reminders'];
const CTA = { title: 'Life OS', sub: 'Your entire life. One system.', chips: ['Private', 'Works offline', 'One-time purchase'], note: 'Find it on Etsy' };

const wd = (th, key, o = {}) => widget(th, { ...WIDGET_SETS[key], w: 880, h: 500, ...o });
const wl = (th, key, o = {}) => widget(th, { ...WIDGET_SETS[key], w: 520, h: 300, ...o });
const nt = (th, w, title, body, time) => notif(th, { title, body, time, w });

const V = [
  { id: 'marketing', dir: ['videos', 'marketing'], file: 'life-os-marketing-film-1920x1080', w: 1920, h: 1080, sec: 36, pal: 'midnight', root: 110, bpm: 96, mood: 'major', scenes: [
    [0, 3.6, 'hook', { text: 'Your life runs on *seven* apps.', size: 128 }],
    [3.2, 8.6, 'collapse', { names: APPS, then: 'One. *Life OS.*' }],
    [8.2, 12.8, 'desktop', { src: 'd-home-dark', title: 'Meet your *command* center.', sub: 'Today at a glance — tasks, reminders, routines and habits.', kicker: 'Life OS' }],
    [12.4, 17.4, 'phones', { srcs: ['p-reminders-dark', 'p-routines-nebula', 'p-run-dark'], title: 'Reminders. Routines. *Focus.*', kicker: 'Never fall behind' }],
    [17, 21.6, 'phone', { src: 'p-finance-dark', title: 'Know what’s *safe* to spend.', sub: 'Budget, bills and debts — without the spreadsheet.', kicker: 'Money' }],
    [21.2, 26, 'widgets', { cards: [wl('dark', 'today', { h: 330 }), wl('dark', 'reminders'), wl('dark', 'habits')], title: 'Widgets in *your* theme.', kicker: 'Android app' }],
    [25.6, 30.4, 'carousel', { items: THEMES, title: 'Six looks. *One* planner.', per: 0.78 }],
    [30, 33.2, 'hook', { text: 'Private. Offline. *Yours.*', chips: ['No account', 'No subscription', 'Your data stays on your device'], size: 110 }],
    [32.8, 36, 'cta', CTA],
  ] },
  { id: 'pv-routine', dir: ['pinterest', 'videos'], file: 'pin-video-1-morning-routine', w: 1080, h: 1920, sec: 16, pal: 'sky', root: 98, bpm: 0, mood: 'major', scenes: [
    [0, 3, 'hook', { text: 'Your morning, *on rails.*', size: 132 }],
    [2.6, 8.8, 'phone', { src: 'p-run-soft', title: 'Guided *steps.* Real timers.', sub: 'Start your routine and just follow along.', kicker: 'Routines' }],
    [8.4, 12.2, 'phones', { srcs: ['p-routines-soft', 'p-run-soft', 'p-home-soft'], title: 'Build it once. *Repeat* daily.', kicker: 'Streaks included' }],
    [11.8, 16, 'cta', CTA],
  ] },
  { id: 'pv-nudge', dir: ['pinterest', 'videos'], file: 'pin-video-2-never-forget', w: 1080, h: 1920, sec: 16, pal: 'cream', root: 123.47, bpm: 0, mood: 'major', scenes: [
    [0, 2.8, 'hook', { text: 'Never *forget* again.', size: 150 }],
    [2.4, 9.4, 'notifs', { title: 'A planner that *nudges* you.', kicker: 'Reminders', cards: [nt('soft', 880, 'Take vitamins', 'Reminder · every day', '8:07 AM'), nt('soft', 880, 'Morning reset', '4 steps · 15 min — tap to start your routine.', '7:30 AM'), nt('soft', 880, 'Before the day ends', 'Tomorrow is still empty. Take a minute in Life OS.', '9:30 PM')] }],
    [9, 12.6, 'phone', { src: 'p-reminders-soft', title: 'Exact minute. *Repeat.* Snooze.', kicker: 'Reminders tab' }],
    [12.2, 16, 'cta', CTA],
  ] },
  { id: 'pv-themes', dir: ['pinterest', 'videos'], file: 'pin-video-3-six-looks', w: 1080, h: 1920, sec: 14, pal: 'midnight', root: 98, bpm: 0, mood: 'minor', scenes: [
    [0, 2.4, 'hook', { text: 'Pick your *vibe.*', size: 150 }],
    [2, 10.6, 'carousel', { items: THEMES, title: 'Six looks. *One* planner.', per: 1.0 }],
    [10.2, 14, 'cta', CTA],
  ] },
  { id: 'pv-widgets', dir: ['pinterest', 'videos'], file: 'pin-video-4-widgets', w: 1080, h: 1920, sec: 13, pal: 'midnight', root: 110, bpm: 0, mood: 'major', scenes: [
    [0, 2.6, 'hook', { text: 'Widgets that *match* you.', size: 132 }],
    [2.2, 9, 'widgets', { cards: [wd('dark', 'today', { h: 560 }), wd('nebula', 'reminders'), wd('paper', 'habits')], title: 'Six widgets. *Your* theme.', kicker: 'Android app' }],
    [8.6, 13, 'cta', { ...CTA, note: 'Widgets are part of the Android app' }],
  ] },
  { id: 'r-pov', dir: ['reels'], file: 'reel-1-pov-organised', w: 1080, h: 1920, sec: 16, pal: 'midnight', root: 130.81, bpm: 112, mood: 'major', scenes: [
    [0, 3.3, 'hook', { text: 'POV: you finally *organised* your life.', size: 120 }],
    [3, 11.4, 'carousel', { items: [['Home', 'p-home-dark'], ['Reminders', 'p-reminders-dark'], ['Routines', 'p-routines-nebula'], ['Focus', 'p-run-dark'], ['Money', 'p-finance-dark'], ['Calendar', 'p-calendar-soft']], title: 'Everything. *One* place.', per: 0.7 }],
    [11, 16, 'cta', CTA],
  ] },
  { id: 'r-five-apps', dir: ['reels'], file: 'reel-2-stop-paying-five-apps', w: 1080, h: 1920, sec: 15, pal: 'paper', root: 98, bpm: 100, mood: 'major', scenes: [
    [0, 6.8, 'collapse', { names: APPS, then: 'One *app.*' }],
    [6.4, 11, 'phone', { src: 'p-home-paper', title: 'One purchase. *No subscription.*', sub: 'Windows · Mac · Android · iPhone & iPad', kicker: 'Life OS' }],
    [10.6, 15, 'cta', CTA],
  ] },
  { id: 'r-day', dir: ['reels'], file: 'reel-3-day-in-my-life', w: 1080, h: 1920, sec: 17.5, pal: 'cream', root: 123.47, bpm: 92, mood: 'major', scenes: [
    [0, 12.8, 'day', { title: 'A day with *Life OS.*', kicker: 'Day in my life', per: 2.5, moments: [['7:30 AM', 'Morning reset', 'p-run-soft'], ['9:00 AM', 'Plan the day', 'p-tasks-light'], ['12:00 PM', 'Everything at a glance', 'p-home-soft'], ['3:30 PM', 'Dentist reminder', 'p-reminders-soft'], ['9:30 PM', 'Evening check-in', 'p-calendar-soft']] }],
    [12.4, 17.5, 'cta', CTA],
  ] },
  { id: 'r-three', dir: ['reels'], file: 'reel-4-three-features', w: 1080, h: 1920, sec: 19, pal: 'midnight', root: 116.54, bpm: 104, mood: 'minor', scenes: [
    [0, 3, 'hook', { text: '3 features that feel *illegal.*', size: 132 }],
    [2.7, 7.2, 'phone', { src: 'p-reminders-dark', title: '1 · Reminders at the *exact minute*', kicker: 'Feature one', size: 92 }],
    [6.9, 11.4, 'phone', { src: 'p-run-dark', title: '2 · Routines that *run themselves*', kicker: 'Feature two', size: 92 }],
    [11.1, 15.6, 'phone', { src: 'p-finance-dark', title: '3 · What’s *safe* to spend today', kicker: 'Feature three', size: 92 }],
    [15.2, 19, 'cta', CTA],
  ] },
  { id: 'r-vibe', dir: ['reels'], file: 'reel-5-pick-your-vibe', w: 1080, h: 1920, sec: 15, pal: 'midnight', root: 98, bpm: 108, mood: 'minor', scenes: [
    [0, 2.3, 'hook', { text: 'Pick your *vibe.*', size: 160 }],
    [1.9, 11.4, 'carousel', { items: THEMES, title: 'Same planner. *Six* moods.', per: 0.8 }],
    [11, 15, 'cta', CTA],
  ] },
  { id: 'r-inside', dir: ['reels'], file: 'reel-6-whats-inside', w: 1080, h: 1920, sec: 16, pal: 'cream', root: 130.81, bpm: 100, mood: 'major', scenes: [
    [0, 8.8, 'tiles', { title: 'Twelve tools. *One* app.', kicker: 'What’s inside', items: TOOLS }],
    [8.4, 12.6, 'phone', { src: 'p-home-soft', title: 'Calm. Clear. *Yours.*', kicker: 'Life OS' }],
    [12.2, 16, 'cta', CTA],
  ] },
];

const CSS = `
.scene{position:absolute;inset:0;display:none}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 6%}
.w{display:inline-block;will-change:transform,opacity}
.acc{color:var(--acc);font-weight:500}
.big{line-height:1.02}
.sub{color:var(--mute);margin-top:30px;font-weight:500;line-height:1.3;max-width:90%}
.portrait .sub{font-size:44px}.landscape .sub{font-size:34px}
.chips{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin-top:44px}
.chip{background:var(--card);border:1px solid var(--line);color:var(--ink)}
.portrait .chips .chip{font-size:34px}.landscape .chips .chip{font-size:26px}
.note{margin-top:34px;color:var(--mute);font-size:30px;font-weight:600;opacity:0}
.cloud{display:flex;flex-wrap:wrap;gap:22px;justify-content:center;max-width:92%;margin-bottom:70px}
.chip.app{font-size:48px;padding:.5em 1em}
.cap{position:absolute;color:var(--ink)}
.cap.top{left:0;right:0;top:${'6.5%'};text-align:center;padding:0 6%}
.cap.left{left:5%;top:50%;transform:translateY(-50%);width:42%;text-align:left}
.kick{font-size:26px;color:var(--acc);margin-bottom:20px}
.cap .sub{margin-top:26px}
.cap.left .sub{max-width:100%}
.tile{border-radius:26px;background:var(--card);border:1px solid var(--line);padding:22px 24px;overflow:hidden;box-shadow:0 14px 34px rgba(0,0,0,.10)}
.tsub{font-size:22px;line-height:1.25;color:var(--mute);margin-top:8px}
.portrait .tsub{font-size:25px}
.bgm{position:absolute;inset:0;overflow:hidden}
.blob{position:absolute;border-radius:50%;filter:blur(120px)}
.bul{list-style:none;margin-top:28px;display:grid;gap:14px;font-size:32px;font-weight:600}
`;

function html(v) {
  const pal = PAL[v.pal];
  const dark = v.pal === 'midnight';
  const base = pal.bg.startsWith('#') ? pal.bg : pal.bg.split(', ').pop();
  const spec = { w: v.w, h: v.h, pal: { accent: pal.accent, accent2: pal.accent2, ink: pal.ink, mute: pal.mute }, dark, assets, logo: LOGO, scenes: v.scenes };
  return `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}${CSS}
  :root{--ink:${pal.ink};--mute:${pal.mute};--acc:${pal.accent};--card:${pal.card};--line:${pal.line}}
  body{width:${v.w}px;height:${v.h}px;background:${base.includes('#') ? base.slice(base.lastIndexOf('#')) : '#070816'};color:${pal.ink}}
  #stage{position:absolute;inset:0;overflow:hidden}
  </style><body class="${v.h > v.w ? 'portrait' : 'landscape'}"><div id="stage"></div><div class="grain"></div>
  <script>window.SPEC=${JSON.stringify(spec)}</script><script>${RUNTIME}</script></body>`;
}

for (const v of V) {
  if (only.length && !only.includes(v.id)) continue;
  const dir = ensure(path.join(OUT, ...v.dir));
  const music = await makeMusic(path.join(OUT, '_assets', `music-${v.id}.m4a`), v.sec, { root: v.root, bpm: v.bpm, mood: v.mood });
  const t0 = Date.now();
  await renderVideo({ html: html(v), w: v.w, h: v.h, fps: 30, seconds: v.sec, out: path.join(dir, `${v.file}.mp4`), music });
  console.log('video', v.id, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
