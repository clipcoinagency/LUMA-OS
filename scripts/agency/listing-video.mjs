// The Etsy listing video, "screen recording" style: the REAL app on a laptop-sized window, a cursor, short captions, ~45 seconds.
//   node scripts/agency/listing-video.mjs      (needs the seeded profile from shots.mjs --seed)
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { APP_URL, FFMPEG, OUT, PROFILE, ensure, makeMusic, sleep } from './lib.mjs';

const dir = ensure(path.join(OUT, 'videos', 'etsy-listing'));
const tmp = path.join(os.tmpdir(), 'lifeos-listing-rec');
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });

const T0 = Date.now();
const ctx = await chromium.launchPersistentContext(PROFILE, {
  channel: 'msedge', headless: true, viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', reducedMotion: 'no-preference',
  recordVideo: { dir: tmp, size: { width: 1600, height: 900 } },
});
const page = ctx.pages()[0];
await page.addInitScript(() => {
  const mk = () => {
    if (document.getElementById('rec-cur')) return;
    const s = document.createElement('style');
    s.textContent = `#rec-cur{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,255,255,.28);border:3px solid #fff;box-shadow:0 4px 18px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:transform .12s}
    #rec-cur.dn{transform:scale(.75)} .rec-rip{position:fixed;z-index:2147483646;border-radius:50%;border:4px solid rgba(255,255,255,.9);pointer-events:none;animation:rip .6s ease-out forwards}
    @keyframes rip{from{width:20px;height:20px;margin:-10px 0 0 -10px;opacity:.95}to{width:110px;height:110px;margin:-55px 0 0 -55px;opacity:0}}
    #rec-cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%) translateY(20px);opacity:0;z-index:2147483647;pointer-events:none;padding:16px 30px;border-radius:999px;background:rgba(12,14,36,.86);color:#fff;font:700 28px/1.1 Inter,'Segoe UI',system-ui,sans-serif;letter-spacing:-.01em;box-shadow:0 14px 44px rgba(0,0,0,.4);border:1px solid rgba(190,180,255,.45);transition:opacity .35s,transform .35s;white-space:nowrap}
    #rec-cap.on{opacity:1;transform:translateX(-50%)} #rec-cap b{color:#b9b0ff}`;
    document.head.appendChild(s);
    const c = document.createElement('div'); c.id = 'rec-cur'; document.body.appendChild(c);
    const cap = document.createElement('div'); cap.id = 'rec-cap'; document.body.appendChild(cap);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => { c.classList.add('dn'); const r = document.createElement('i'); r.className = 'rec-rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
    addEventListener('mouseup', () => c.classList.remove('dn'), true);
  };
  if (document.body) mk(); else addEventListener('DOMContentLoaded', mk);
});
const caption = async (html) => page.evaluate((h) => { const c = document.getElementById('rec-cap'); if (!c) return; c.innerHTML = h; c.classList.add('on'); }, html);
const uncap = () => page.evaluate(() => document.getElementById('rec-cap')?.classList.remove('on'));
const glide = async (target, steps = 28) => {
  const loc = typeof target === 'string' ? page.locator(target).first() : target;
  await loc.scrollIntoViewIfNeeded({ timeout: 8000 });
  await sleep(250);
  const box = await loc.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
};
const click = async (loc, wait = 600) => { const l = typeof loc === 'string' ? page.locator(loc).first() : loc; await glide(l); await sleep(180); await page.mouse.down(); await sleep(70); await page.mouse.up(); await sleep(wait); };
const marks = {};
const now = () => (Date.now() - T0) / 1000;
const step = async (name, fn) => { marks[name] = now(); try { await fn(); } catch (e) { console.log('step skipped:', name, String(e.message).split('\n')[0]); } };

await page.goto(APP_URL + '#/dashboard');
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('lifeos'); r.onsuccess = () => { const tx = r.result.transaction('settings', 'readwrite'); const st = tx.objectStore('settings'); const g = st.get('settings'); g.onsuccess = () => st.put({ ...g.result, theme: 'soft', reduceMotion: false }); tx.oncomplete = () => { r.result.close(); res(1); }; }; }));
await page.reload(); await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
await page.mouse.move(800, 450);
await sleep(900);
const START = now();

await step('home', async () => { await caption('Your whole day, <b>at a glance</b>'); await sleep(3200); });

await step('reminder', async () => {
  await caption('Say it, and it’s a <b>reminder</b>');
  await click(page.getByPlaceholder(/Add anything/), 300);
  await page.keyboard.type('remind me to call mum every day 4:07pm', { delay: 62 });
  await sleep(1200);
  await page.keyboard.press('Enter');
  await sleep(1500);
});

await step('reminders page', async () => {
  await caption('Reminders that ring at the <b>exact minute</b>');
  await click(page.getByRole('link', { name: 'Reminders' }).first(), 1700);
  await click(page.getByRole('checkbox', { name: /Mark done: Take vitamins/ }), 1500);
});

await step('routines', async () => {
  await caption('Guided <b>routines</b> with timers');
  await click(page.getByRole('link', { name: 'Routines' }).first(), 1700);
  await click(page.locator('.card .btns button').first(), 1800);
  await click(page.getByRole('button', { name: '1 min' }), 900);
  await click(page.getByRole('button', { name: 'Done', exact: true }), 1100);
  await click(page.getByRole('button', { name: 'Done', exact: true }), 1100);
  await click(page.getByRole('button', { name: 'Close routine' }), 900);
});

await step('tasks', async () => {
  await caption('Tasks, boards and <b>plan my day</b>');
  await click(page.getByRole('link', { name: 'Tasks' }).first(), 1500);
  await click(page.getByRole('radio', { name: 'Board' }), 2200);
});

await step('calendar', async () => {
  await caption('Month, week and <b>day history</b>');
  await click(page.getByRole('link', { name: 'Calendar' }).first(), 1500);
  await click(page.getByRole('radio', { name: 'Week' }), 2200);
});

await step('money', async () => {
  await caption('Know what’s <b>safe to spend</b>');
  await click(page.getByRole('link', { name: 'Finance' }).first(), 3000);
});

await step('themes', async () => {
  await caption('Six looks — <b>switch any time</b>');
  await click(page.getByRole('link', { name: 'Settings' }).first(), 1200);
  for (const name of ['Dark', 'Nebula', 'Paper', 'Soft']) {
    const radio = page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: new RegExp(name) }).first();
    await click(radio, 1500);
  }
});

await step('end', async () => {
  await click(page.getByRole('link', { name: 'Home' }).first(), 800);
  await caption('<b>Life OS</b> — your entire life, one system');
  await sleep(3600);
  await uncap();
  await sleep(500);
});

const vpath = await page.video().path();
await ctx.close();
const raw = vpath;
const dur = 70; // upper bound; ffmpeg stops at the shorter stream
const music = await makeMusic(path.join(OUT, '_assets', 'music-listing.m4a'), 150, { root: 110, bpm: 0, mood: 'major' });
const out = path.join(dir, 'life-os-etsy-listing-video-1920x1080.mp4');
await new Promise((res, rej) => {
  const p = spawn(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(Math.max(0, START - 0.2)), '-i', raw, '-i', music, '-map', '0:v', '-map', '1:a', '-vf', 'scale=1920:1080:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
});
console.log('listing video:', out);

// a 15-second cut for the Etsy listing (Etsy asks for short videos): the best moment of each step
const m = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, v - START + 0.2]));
const seg = [[m.home + 0.3, 2.2], [m.reminder + 0.6, 3.6], [m.routines + 1.0, 3.0], [m.tasks + 0.6, 2.0], [m.themes + 0.8, 2.6], [m.end + 0.1, 1.6]];
const out15 = path.join(dir, 'life-os-etsy-listing-video-15s.mp4');
const parts = seg.map(([a, d], i) => '[0:v]trim=start=' + a.toFixed(2) + ':duration=' + d + ',setpts=PTS-STARTPTS[v' + i + ']').join(';');
const fc = parts + ';' + seg.map((_, i) => '[v' + i + ']').join('') + 'concat=n=' + seg.length + ':v=1:a=0[v]';
await new Promise((res, rej) => {
  const p = spawn(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', out, '-i', music, '-filter_complex', fc, '-map', '[v]', '-map', '1:a', '-t', '15', '-af', 'afade=t=out:st=13.6:d=1.4', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out15], { stdio: ['ignore', 'ignore', 'inherit'] });
  p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg15 ' + c))));
});
console.log('listing video (15 s cut):', out15, JSON.stringify(m));
