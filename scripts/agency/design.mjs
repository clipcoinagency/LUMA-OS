// The look of the marketing material: type, colour, device frames, widget/notification mock-ups. Used by images.mjs and videos.mjs.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FONT_CSS, OUT, ROOT } from './lib.mjs';

export const asset = (name) => pathToFileURL(path.join(OUT, '_assets', `${name}.png`)).href;
export const LOGO = pathToFileURL(path.join(ROOT, 'packaging', 'pwa', 'favicon.svg')).href;

// palettes: [page background (css), ink, muted, accent, accent2]
export const PAL = {
  midnight: { bg: 'radial-gradient(60% 50% at 82% 8%, rgba(124,92,255,.55), transparent 70%), radial-gradient(55% 45% at 6% 96%, rgba(53,208,255,.32), transparent 70%), radial-gradient(40% 30% at 55% 55%, rgba(255,92,200,.14), transparent 70%), #070816', ink: '#F4F5FF', mute: '#AEB4DA', accent: '#9A8CFF', accent2: '#5CD3FF', card: 'rgba(255,255,255,.07)', line: 'rgba(190,180,255,.28)' },
  cream: { bg: 'radial-gradient(60% 50% at 88% 6%, rgba(236,174,206,.62), transparent 70%), radial-gradient(55% 45% at 4% 98%, rgba(190,196,255,.55), transparent 70%), #F8F1EA', ink: '#2A2025', mute: '#6E5C66', accent: '#A24F69', accent2: '#8A6FD1', card: 'rgba(255,255,255,.72)', line: 'rgba(162,79,105,.25)' },
  paper: { bg: '#E9E1D1', ink: '#1A1814', mute: '#5E574B', accent: '#C23B17', accent2: '#1A1814', card: 'rgba(250,246,236,.85)', line: 'rgba(26,24,20,.35)' },
  sky: { bg: 'radial-gradient(60% 50% at 90% 4%, rgba(120,170,255,.55), transparent 70%), radial-gradient(50% 40% at 4% 96%, rgba(180,150,255,.4), transparent 70%), #F3F6FF', ink: '#15183A', mute: '#5B6190', accent: '#5B4BFF', accent2: '#00A3E0', card: 'rgba(255,255,255,.8)', line: 'rgba(91,75,255,.25)' },
};

const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

export const BASE_CSS = `${FONT_CSS}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden}
body{font-family:'InterV','Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased;position:relative}
.h{font-family:'Sora','InterV',sans-serif;font-weight:800;letter-spacing:-.035em;line-height:1.02}
.serif{font-family:'FrauncesV',Georgia,serif;font-style:italic;font-weight:500;letter-spacing:-.02em}
.mono{font-family:'MonoV',ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;font-weight:700}
.abs{position:absolute}
.grain{position:absolute;inset:0;background-image:${GRAIN};opacity:.07;mix-blend-mode:multiply;pointer-events:none}
.chip{display:inline-flex;align-items:center;gap:.5em;padding:.55em 1.1em;border-radius:99px;font-weight:700;white-space:nowrap}
.phone{position:absolute;aspect-ratio:390/844;border-radius:calc(var(--w)*.155);background:linear-gradient(145deg,#2c2c34,#0a0a0e 40%,#1b1b22);padding:calc(var(--w)*.026);box-shadow:0 calc(var(--w)*.16) calc(var(--w)*.34) rgba(0,0,0,.45),0 0 0 1.5px rgba(255,255,255,.14) inset,0 0 calc(var(--w)*.4) var(--glow,transparent)}
.phone .scr{position:relative;width:100%;height:100%;border-radius:calc(var(--w)*.13);overflow:hidden;background:#000}
.phone .scr img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.phone .isl{position:absolute;top:calc(var(--w)*.05);left:50%;width:27%;height:calc(var(--w)*.065);border-radius:99px;background:#000;transform:translateX(-50%);z-index:3}
.phone::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(115deg,rgba(255,255,255,.2),transparent 28%,transparent 70%,rgba(255,255,255,.05));pointer-events:none}
.win{position:absolute;border-radius:calc(var(--w)*.018);background:#101018;box-shadow:0 calc(var(--w)*.05) calc(var(--w)*.12) rgba(0,0,0,.45),0 0 0 1.5px rgba(255,255,255,.12) inset,0 0 calc(var(--w)*.2) var(--glow,transparent);overflow:hidden}
.win .bar{height:calc(var(--w)*.032);background:linear-gradient(#2a2a33,#1d1d25);display:flex;align-items:center;gap:calc(var(--w)*.008);padding-left:calc(var(--w)*.014)}
.win .bar i{width:calc(var(--w)*.0095);height:calc(var(--w)*.0095);border-radius:50%;background:#ff5f57}.win .bar i:nth-child(2){background:#febc2e}.win .bar i:nth-child(3){background:#28c840}
.win img{display:block;width:100%;aspect-ratio:1440/900;object-fit:cover}
`;

export const phone = (name, w, style = '', glow = '') => `<div class="phone" style="--w:${w}px;--glow:${glow};width:${w}px;${style}"><div class="scr"><img src="${asset(name)}"></div><i class="isl"></i></div>`;
export const win = (name, w, style = '', glow = '') => `<div class="win" style="--w:${w}px;--glow:${glow};width:${w}px;${style}"><div class="bar"><i></i><i></i><i></i></div><img src="${asset(name)}"></div>`;
export const page = (w, h, pal, body, extraCss = '') => `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}body{width:${w}px;height:${h}px;background:${pal.bg};color:${pal.ink}}${extraCss}</style><body>${body}<div class="grain"></div></body>`;

// ---------------------------------------------------------------- mock-ups of the Android widgets (same layout as the real ones)
export const WIDGET_THEMES = {
  soft: { surface: '#FFFFFF', text: '#2A2025', text2: '#655560', accent: '#A24F69', on: '#FFFFFF', danger: '#B23C3C', wall: 'linear-gradient(160deg,#f5c9d6,#c9b8f0 55%,#9cc4ff)' },
  dark: { surface: '#0C1024', text: '#ECEFFD', text2: '#A9B0D2', accent: '#9A8CFF', on: '#0B0722', danger: '#FF7A73', wall: 'linear-gradient(160deg,#1a1450,#0a0d2e 55%,#06222e)' },
  paper: { surface: '#F6F1E7', text: '#1A1814', text2: '#5E574B', accent: '#C23B17', on: '#FFFFFF', danger: '#C23B17', wall: 'linear-gradient(160deg,#d9d0bd,#c7bca3)', sq: true },
  nebula: { surface: 'rgba(30,22,70,.88)', text: '#F1EEFF', text2: '#B9B1E6', accent: '#B79CFF', on: '#12062e', danger: '#FF8FA3', wall: 'linear-gradient(160deg,#3b1d8f,#16093f 55%,#0b3a55)' },
};
const wa = (hex, a) => (hex.startsWith('#') && hex.length === 7 ? hex + Math.round(a * 255).toString(16).padStart(2, '0') : hex);
/** One widget card. rows: [lead, text, tone]; tone 'late' | 'acc' | 'done' | undefined */
export function widget(th, { title, head = '', sub = '', meter = '', rows = [], add = false, w = 330, h = 250, foot = '' }) {
  const t = WIDGET_THEMES[th];
  const r = t.sq ? 0 : 24;
  return `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${r}px;background:${t.surface};overflow:hidden;color:${t.text};box-shadow:0 10px 30px rgba(0,0,0,.28);font-family:Roboto,InterV,sans-serif">
  <div style="position:absolute;top:-35px;right:-35px;width:170px;height:170px;border-radius:50%;background:radial-gradient(closest-side,${wa(t.accent, .28)},transparent)"></div>
  <div style="position:absolute;inset:0;border-radius:${r}px;border:1.5px solid ${wa(t.accent, .5)}"></div>
  <div style="position:relative;padding:16px">
    <div style="display:flex;align-items:center;gap:8px"><i style="width:3px;height:14px;border-radius:9px;background:${t.accent};display:block"></i><span style="flex:1;font:700 11px MonoV,monospace;letter-spacing:.16em;color:${t.text2}">${title}</span>${add ? `<span style="width:32px;height:32px;border-radius:50%;background:${t.accent};color:${t.on};display:grid;place-items:center;font-size:20px;font-weight:700">+</span>` : ''}</div>
    ${head ? `<div style="margin-top:8px;font-size:19px;font-weight:700;line-height:1.15">${head}</div><div style="margin-top:2px;font-size:12px;font-weight:700;color:${t.accent}">${sub}</div>` : ''}
    ${meter ? `<div style="margin-top:6px;font:11px MonoV,monospace;color:${t.accent}">${meter}</div>` : ''}
    <div style="height:1px;margin-top:8px;background:${wa(t.accent, .5)}"></div>
    ${rows.map(([l, x, tone]) => `<div style="display:flex;gap:9px;align-items:baseline;margin-top:7px;font-size:13px;white-space:nowrap"><b style="font:700 11px MonoV,monospace;color:${tone === 'late' ? t.danger : tone === 'done' ? t.text2 : t.accent}">${l}</b><span style="overflow:hidden;text-overflow:ellipsis;${tone === 'done' ? `color:${t.text2};text-decoration:line-through` : ''}">${x}</span></div>`).join('')}
    ${foot ? `<div style="margin-top:8px;font-size:11px;color:${t.text2}">${foot}</div>` : ''}
  </div></div>`;
}
export const WIDGET_SETS = {
  today: { title: 'TODAY', add: true, head: 'Send the launch invoice', sub: 'Then 3 more things on your list.', meter: '▰▰▰▱▱▱▱▱▱▱  1/4', foot: 'Habits 2/4 · Focus 45m', rows: [['10:30 AM', 'Call the dentist'], ['LATE', 'Renew passport', 'late'], ['•', 'Prepare client slides', 'acc'], ['•', 'Reply to Sam']] },
  reminders: { title: 'REMINDERS', add: true, head: '4 reminders', sub: 'next: 3:07 PM', rows: [['3:07 PM', 'Call the bank'], ['Yest 8:07 AM', 'Take vitamins', 'late'], ['Tmrw 9:00 AM', 'Renew passport'], ['Thu 6:40 AM', 'Leave for the airport']] },
  habits: { title: 'HABITS', head: '2 of 4 done', sub: '2 to go today', meter: '▰▰▰▰▰▱▱▱▱▱  2/4', rows: [['✓', 'Read 20 minutes', 'done'], ['✓', 'Drink water', 'done'], ['○', 'Workout'], ['○', 'Journal']] },
  money: { title: 'MONEY', head: '$41.00 safe to spend a day', sub: 'bills coming up', rows: [['due in 3 days', 'Netflix · $15.99'], ['due in 6 days', 'Rent · $900.00'], ['overdue', 'Phone · $29.00', 'late']] },
  agenda: { title: 'AGENDA', head: '3 events coming up', sub: 'next: Today · 3:30 PM', rows: [['3:30 PM', 'Dentist', 'acc'], ['5:00 PM', 'Team call', 'acc'], ['Tmrw 7:30 PM', 'Dinner with Sam']] },
};

/** A phone-notification card. */
export function notif(th, { title, body, time = 'now', w = 520 }) {
  const dark = th === 'dark' || th === 'nebula';
  return `<div style="width:${w}px;padding:${w * 0.036}px ${w * 0.04}px;border-radius:${w * 0.06}px;background:${dark ? 'rgba(28,28,44,.82)' : 'rgba(255,255,255,.86)'};backdrop-filter:blur(20px);color:${dark ? '#fff' : '#161418'};box-shadow:0 12px 34px rgba(0,0,0,.25);display:flex;gap:${w * 0.03}px;align-items:flex-start;font-family:InterV,sans-serif">
    <img src="${LOGO}" style="width:${w * 0.085}px;height:${w * 0.085}px;border-radius:${w * 0.02}px;flex:none">
    <div style="min-width:0"><div style="display:flex;gap:8px;font-size:${w * 0.027}px;opacity:.65"><span>Life OS</span><span>·</span><span>${time}</span></div>
    <div style="font-weight:700;font-size:${w * 0.036}px;margin-top:2px">${title}</div><div style="font-size:${w * 0.032}px;opacity:.85;margin-top:1px;line-height:1.25">${body}</div></div></div>`;
}
