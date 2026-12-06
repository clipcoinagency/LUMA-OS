// Shared bits for the marketing studio: where things live, fonts, a believable demo profile of the REAL app, screenshots of it,
// a frame-by-frame video renderer (HTML scenes → JPEG frames → H.264 MP4) and a small generated music bed.
import { chromium } from 'playwright';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = path.resolve(ROOT, '..', 'etsy-delivery-v3');
export const APP_URL = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
export const PROFILE = path.join(os.tmpdir(), 'lifeos-agency-profile');
export const FFMPEG = process.env.FFMPEG ?? 'C:/Users/samiu/AppData/Local/Temp/ffm/node_modules/ffmpeg-static/ffmpeg.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const ensure = (d) => { fs.mkdirSync(d, { recursive: true }); return d; };

// ---------------------------------------------------------------- fonts (the same files the app ships, embedded so any page can use them)
const FD = (f) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'node_modules', '@fontsource-variable', f)).toString('base64');
export const FONT_CSS = `
@font-face{font-family:'Sora';src:url('${FD('sora/files/sora-latin-wght-normal.woff2')}') format('woff2');font-weight:100 800}
@font-face{font-family:'InterV';src:url('${FD('inter/files/inter-latin-wght-normal.woff2')}') format('woff2');font-weight:100 900}
@font-face{font-family:'FrauncesV';src:url('${FD('fraunces/files/fraunces-latin-wght-italic.woff2')}') format('woff2');font-weight:100 900;font-style:italic}
@font-face{font-family:'FrauncesV';src:url('${FD('fraunces/files/fraunces-latin-wght-normal.woff2')}') format('woff2');font-weight:100 900;font-style:normal}
@font-face{font-family:'MonoV';src:url('${FD('jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')}') format('woff2');font-weight:100 800}
`;

// ---------------------------------------------------------------- the demo profile (the real app, with believable data)
const dayKey = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pad = (n) => String(n).padStart(2, '0');

export async function launch(opts = {}) {
  return chromium.launchPersistentContext(PROFILE, { channel: 'msedge', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', reducedMotion: 'no-preference', ...opts });
}

/** Build the profile once: onboarding, 90 days of sample data, then today's plan, reminders and routines. */
export async function seedProfile() {
  await fsp.rm(PROFILE, { recursive: true, force: true });
  const ctx = await launch();
  const page = ctx.pages()[0];
  await page.goto(APP_URL);
  await page.getByRole('button', { name: /Set up my workspace/ }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^(Continue|Create workspace)$/ }).click();
  await page.getByRole('button', { name: /Open my workspace/ }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.goto(APP_URL + '#/dev/data');
  await page.getByRole('button', { name: /sample data/i }).click();
  await sleep(7000);
  await page.goto(APP_URL + '#/dashboard');
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  // today's plan, reminders, routines and a couple of events, written straight into the app's own database
  const t = (h, m) => `${pad(h)}:${pad(m)}`;
  const now = Date.now();
  await page.evaluate(({ today, tomorrow, plus2, mk }) => new Promise((res) => {
    const r = indexedDB.open('lifeos');
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction(['tasks', 'reminders', 'routines', 'events', 'settings'], 'readwrite');
      const at = new Date().toISOString();
      const id = (p) => p + '_' + Math.random().toString(36).slice(2, 10);
      const task = (title, dueDate, dueTime, priority, reminder) => ({ id: id('task'), title, notes: '', priority, dueDate, dueTime, reminder: !!reminder, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: today, createdAt: at, updatedAt: at });
      for (const x of [
        task('Send the launch invoice', today, '10:30', 'high', true), task('Plan next week', today, null, 'medium'), task('Book the dentist', today, null, 'none'),
        task('Prepare client slides', tomorrow, '09:00', 'high', true), task('Renew passport', plus2, null, 'medium'),
      ]) tx.objectStore('tasks').put(x);
      const rem = (title, date, time, repeat) => ({ id: id('rem'), title, notes: '', date, time, repeat, anchor: date, done: false, doneOn: null, snoozedUntil: null, createdAt: at, updatedAt: at });
      for (const x of [rem('Take vitamins', today, mk.v, 'daily'), rem('Call the bank', today, mk.b, 'none'), rem('Water the plants', tomorrow, '08:07', 'weekly'), rem('Team stand-up', tomorrow, '09:45', 'weekdays')]) tx.objectStore('reminders').put(x);
      const step = (title, minutes) => ({ id: id('step'), title, minutes });
      const rt = (name, time, days, steps, runs) => ({ id: id('rtn'), name, steps, time, days, runs, createdAt: at, updatedAt: at });
      const lastDays = (n) => Array.from({ length: n }, (_, i) => mk.days[mk.days.length - n + i]);
      for (const x of [
        rt('Morning reset', '07:30', [], [step('Drink a glass of water', 2), step('Stretch or walk', 5), step('Make your bed', 3), step('Look at today’s plan', 5)], lastDays(6)),
        rt('Evening wind-down', '21:30', [], [step('Tidy one surface', 5), step('Prepare tomorrow’s bag', 5), step('Screens off, lights low', 2), step('Write down 3 good things', 5)], lastDays(4)),
        rt('Deep work start', null, [1, 2, 3, 4, 5], [step('Clear the desk', 2), step('Phone away', 1), step('Pick the one task', 2), step('Write the first step', 3)], lastDays(3)),
      ]) tx.objectStore('routines').put(x);
      const ev = (title, date, startTime, endTime) => ({ id: id('ev'), title, date, startTime, endTime, allDay: false, notes: '', color: '#6c78b8', kind: 'meeting', createdAt: at, updatedAt: at });
      for (const x of [ev('Dentist', today, '15:30', '16:15'), ev('Team call', today, '17:00', '17:30'), ev('Dinner with Sam', tomorrow, '19:30', '21:00')]) tx.objectStore('events').put(x);
      tx.oncomplete = () => { db.close(); res(1); };
    };
  }), {
    today: dayKey(0), tomorrow: dayKey(1), plus2: dayKey(2),
    mk: { v: t(new Date(now + 40 * 60000).getHours(), new Date(now + 40 * 60000).getMinutes()), b: t(new Date(now + 3 * 3600000).getHours(), new Date(now + 3 * 3600000).getMinutes()), days: [dayKey(-6), dayKey(-5), dayKey(-4), dayKey(-3), dayKey(-2), dayKey(-1)] },
  });
  await ctx.close();
}

/** Open the seeded profile in a given look and size. */
export async function openApp({ theme = 'soft', width = 1440, height = 900, dpr = 2, mobile = false, hash = 'dashboard' } = {}) {
  const ctx = await launch({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const page = ctx.pages()[0];
  await page.goto(APP_URL + '#/dashboard');
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.evaluate((th) => new Promise((res) => {
    const r = indexedDB.open('lifeos');
    r.onsuccess = () => { const tx = r.result.transaction('settings', 'readwrite'); const st = tx.objectStore('settings'); const g = st.get('settings'); g.onsuccess = () => { st.put({ ...g.result, theme: th, reduceMotion: false, almanacAuto: false }); }; tx.oncomplete = () => { r.result.close(); res(1); }; };
  }), theme);
  await page.reload();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  await page.evaluate((h) => { location.hash = '#/' + h; }, hash);
  await sleep(1400);
  // calm the toasts and any first-run cards so the picture is clean
  await page.addStyleTag({ content: '.toasts,[aria-live="polite"].toaster{display:none!important}' });
  return { ctx, page };
}

// ---------------------------------------------------------------- video: HTML scenes rendered frame by frame
/**
 * Renders `html` (which defines window.render(t) in seconds) to an MP4. Deterministic: the same frames every run.
 * `music`: a path to an audio file (or null for silence).
 */
export async function renderVideo({ html, w, h, fps = 30, seconds, out, music = null, quality = 82 }) {
  ensure(path.dirname(out));
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const file = path.join(os.tmpdir(), `scene-${path.basename(out)}.html`);
  fs.writeFileSync(file, html);
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30000 });
  const n = Math.round(seconds * fps);
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'];
  if (music) args.push('-i', music, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k', '-shortest');
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(fps), out);
  const ff = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = new Promise((res, rej) => { ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exited ' + c)))); ff.on('error', rej); });
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.render(t), i / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  await browser.close();
  return out;
}

// ---------------------------------------------------------------- generated music (original, royalty-free: synthesised here)
/** A soft evolving pad (+ optional gentle pulse). `root` in Hz; `bpm` for the pulse (0 = none). */
export async function makeMusic(out, seconds, { root = 130.81, bpm = 0, mood = 'major' } = {}) {
  ensure(path.dirname(out));
  const ratios = mood === 'minor' ? [1, 1.189, 1.498, 1.782, 2.244] : [1, 1.26, 1.498, 1.888, 2.245];
  const inputs = ratios.flatMap((r, i) => ['-f', 'lavfi', '-i', `sine=frequency=${(root * r).toFixed(2)}:sample_rate=44100:duration=${seconds}`]);
  const n = ratios.length;
  let filter = ratios.map((_, i) => `[${i}:a]volume=${(0.5 / (1 + i * 0.35)).toFixed(3)},tremolo=f=${(0.12 + i * 0.07).toFixed(2)}:d=0.55[a${i}]`).join(';');
  filter += ';' + ratios.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${n}:normalize=0,lowpass=f=1400,aecho=0.8:0.6:430|760:0.35|0.25[pad]`;
  if (bpm > 0) {
    inputs.push('-f', 'lavfi', '-i', `aevalsrc='0.55*sin(2*PI*58*t)*exp(-9*mod(t,${(60 / bpm).toFixed(4)}))+0.12*sin(2*PI*1760*t)*exp(-40*mod(t+${(30 / bpm).toFixed(4)},${(60 / bpm).toFixed(4)}))':s=44100:d=${seconds}`);
    filter += `;[${n}:a]volume=0.55[beat];[pad][beat]amix=inputs=2:normalize=0[mix]`;
  } else filter += ';[pad]anull[mix]';
  filter += `;[mix]afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, seconds - 1.6)}:d=1.6,volume=0.5,alimiter=limit=0.9[aout]`;
  await new Promise((res, rej) => {
    const p = spawn(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '[aout]', '-c:a', 'aac', '-b:a', '160k', out], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('close', (c) => (c === 0 ? res() : rej(new Error('music ffmpeg ' + c))));
  });
  return out;
}

export const b64 = (file) => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
