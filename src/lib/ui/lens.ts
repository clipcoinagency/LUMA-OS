// Clear Glass refraction engine (Glass theme only).
// API (stable, used by shell / home / year / brain dump):
//   initLens()                 call once at app start (the action also calls it lazily): decides the tier and sets html
//                              classes 'has-lens' | 'no-lens' and, on roomy desktops, 'lens-xl'. Re-decides whenever the
//                              look, Clarity, Calmer visuals or reduced transparency change.
//   use:lens={{ bezel, disp, ca?, radius?, circle?, mag?, xl? }}
//                              Svelte action: adds class 'lens' (and 'lens-xl' when xl) to the node, builds/reuses an SVG
//                              displacement filter sized to the node and sets --lens: url(#lf-…) on it. CSS then writes
//                              `backdrop-filter: var(--lens, ) blur(…)`. Re-measures on resize (debounced). No-op (only the
//                              classes) when the tier is 'no-lens', the theme is not Glass, or 5 lenses are already live.
//
// Tiers
//   T0 'no-lens'  blur + rim + caustic only: non-Chromium (no url() in backdrop-filter), Android WebView by default,
//                 deviceMemory < 4, reduced transparency, Clarity = Frosted, Calmer visuals. ?lens=0 forces it.
//   T1 'has-lens' Chromium desktop: edge-band refraction on the floating chrome. Android can opt in with Clarity =
//                 Clear, after a one-frame benchmark (≤ 8 ms over the frame budget).
//   T2 'lens-xl'  ≥ 8 cores + a fine pointer: adds chromatic aberration (ca ≤ .25, three channels), full core
//                 magnification and the lenses marked { xl: true } (the segmented thumb).
//
// The map: a squircle bezel profile (kube.io's convex squircle, h(x) = (1-(1-x)^4)^(1/4)), refracted through n = 1.5.
// Displacement exists only in an edge band 8–14% of the short side, so the centre is undistorted; an optional uniform
// core magnification (mag) turns a capsule into a loupe. Maps are cached by size rounded to 8px; the filter itself is
// sized to the element exactly. Maps are never rebuilt per frame: dragging moves the element, the map stays.
import { dur } from '../motion';

export interface LensOpts { bezel?: number; disp?: number; ca?: number; radius?: number; circle?: boolean; mag?: number; xl?: boolean }
export type LensTier = 0 | 1 | 2;

const NS = 'http://www.w3.org/2000/svg';
const MAX_LIVE = 5;      // chrome lenses on screen at once (sidebar, add bar, tab bar, open sheet, NOW lens)
const MAX_XL = 3;        // T2-only extras ({ xl }: segmented thumbs) have their own small budget
let tier: LensTier = 0;
let inited = false;
let defs: SVGSVGElement | null = null;
let uid = 0;
let benchOk: boolean | null = null;
let benchRunning = false;

interface Entry { node: HTMLElement; opts: LensOpts; visible: boolean; key: string; fkey: string; timer: ReturnType<typeof setTimeout> | null; seen: boolean }
const entries = new Set<Entry>();
const byNode = new WeakMap<Element, Entry>();
const maps = new Map<string, { url: string; dmax: number }>();
const filters = new Map<string, { id: string; el: SVGFilterElement; refs: number }>();

const isGlass = () => document.documentElement.dataset.style === 'glass';
export const lensTier = (): LensTier => tier;

// ------------------------------------------------------------------------------------------------ tier

function query(): URLSearchParams { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } }

function isChromium(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } };
  const brands = nav.userAgentData?.brands;
  if (brands?.length) return brands.some((b) => /Chromium|Google Chrome|Microsoft Edge|Opera|Brave/i.test(b.brand));
  const ua = navigator.userAgent;
  return /Chrome\/\d+/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** Pure decision, exported for tests. */
export function decideTier(env: {
  forced?: string | null; noLens?: boolean; chromium: boolean; android: boolean; deviceMemory?: number; cores?: number;
  finePointer: boolean; reducedTransparency: boolean; clarity?: string; calm: boolean; androidBenchOk?: boolean | null;
}): LensTier {
  if (env.noLens) return 0;
  if (env.forced === '0' || env.forced === '1' || env.forced === '2') return +env.forced as LensTier;
  if (!env.chromium) return 0;
  if (env.reducedTransparency || env.clarity === 'frosted' || env.calm) return 0;
  if (typeof env.deviceMemory === 'number' && env.deviceMemory > 0 && env.deviceMemory < 4) return 0;
  if (env.android) return env.clarity === 'clear' && env.androidBenchOk ? 1 : 0;
  const cores = env.cores ?? 4;
  if (cores >= 8 && env.finePointer && (env.deviceMemory ?? 8) >= 8) return 2;
  return 1;
}

function readTier(): LensTier {
  const root = document.documentElement;
  const q = query();
  const nav = navigator as Navigator & { deviceMemory?: number };
  let rt = false, fine = false;
  try { rt = matchMedia('(prefers-reduced-transparency: reduce)').matches; fine = matchMedia('(pointer: fine)').matches; } catch { /* no matchMedia */ }
  return decideTier({
    forced: q.get('lens'), noLens: q.has('nolens'), chromium: isChromium(), android: /Android/i.test(navigator.userAgent),
    deviceMemory: nav.deviceMemory, cores: navigator.hardwareConcurrency, finePointer: fine,
    reducedTransparency: rt || root.dataset.reduceTransparency === 'true', clarity: root.dataset.clarity,
    calm: root.dataset.calm === 'true', androidBenchOk: benchOk,
  });
}

function applyTier(t: LensTier) {
  const cl = document.documentElement.classList;
  cl.toggle('no-lens', t === 0);
  cl.toggle('has-lens', t >= 1);
  cl.toggle('lens-xl', t === 2);
  document.documentElement.dataset.lensTier = String(t);
}

function retier() {
  const t = readTier();
  if (t !== tier) { tier = t; applyTier(t); }
  else applyTier(t);
  // Android opted in (Clarity = Clear) but not measured yet: measure one frame, then decide
  if (benchOk === null && !benchRunning && /Android/i.test(navigator.userAgent) && document.documentElement.dataset.clarity === 'clear' && isGlass()) void bench();
  refreshAll();
}

/** One-frame benchmark: a 240×64 lens surface over the page; ok when frames stay within ~8 ms over the 60 Hz budget. */
async function bench() {
  benchRunning = true;
  let cached: string | null = null;
  try { cached = sessionStorage.getItem('lifeos-lens-bench'); } catch { /* no storage */ }
  if (cached) { benchOk = cached === '1'; benchRunning = false; retier(); return; }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;left:8px;bottom:8px;width:240px;height:64px;border-radius:32px;pointer-events:none;opacity:.01;z-index:2147483647';
  document.body.appendChild(probe);
  const f = ensureFilter(240, 64, { radius: 32 }, 1);
  probe.style.setProperty('backdrop-filter', `url(#${f.id}) blur(12px) saturate(1.8)`);
  const frames: number[] = [];
  await new Promise<void>((done) => {
    let last = 0;
    const step = (t: number) => { if (last) frames.push(t - last); last = t; if (frames.length < 6) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  probe.remove();
  releaseFilter(f.key);
  frames.sort((a, b) => a - b);
  const median = frames[Math.floor(frames.length / 2)] ?? 99;
  benchOk = median <= 1000 / 60 + 8;
  try { sessionStorage.setItem('lifeos-lens-bench', benchOk ? '1' : '0'); } catch { /* no storage */ }
  benchRunning = false;
  retier();
}

// ------------------------------------------------------------------------------------------------ the map

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const N = 1.5;
/** refracted displacement of the squircle bezel at x ∈ [0,1] (0 = outer edge, 1 = inner end of the band), 0..~1.12 */
function bend(x: number): number {
  const u = clamp(1 - x, 0, 1);
  const base = 1 - u ** 4;
  if (base <= 1e-6) return Math.tan(Math.PI / 2 - Math.asin(1 / N));
  const slope = u ** 3 * base ** -0.75;
  const t1 = Math.atan(slope), t2 = Math.asin(Math.sin(t1) / N);
  return Math.tan(t1 - t2);
}
const BEND0 = bend(0);

interface MapOpts { bezel: number; disp: number; radius: number; circle: boolean; mag: number }

/** displacement map -> PNG data URL. R = x, G = y, 128 = no move. Vectors point into the glass (samples come from inside). */
function makeMap(w: number, h: number, o: MapOpts): { url: string; dmax: number } {
  const k = w * h > 260000 ? 0.5 : 1;
  const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return { url: '', dmax: 0 };
  const img = ctx.createImageData(W, H), px = img.data;
  const cx = w / 2, cy = h / 2;
  const R = Math.min(w, h) / 2;
  const r = o.circle ? R : clamp(o.radius, 0, R);
  const b = Math.max(2, Math.min(o.bezel, Math.max(r, 2)));
  const M = Math.max(1, o.mag);
  const core = (o.circle ? R : Math.max(w, h) / 2) * (1 - 1 / M);
  const dmax = Math.max(0.5, o.disp + core);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / k, y = (j + 0.5) / k;
    let vx = 0, vy = 0, nx = 0, ny = 0, dist: number;
    if (o.circle) {
      const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy) || 1e-6;
      dist = R - rr; nx = dx / rr; ny = dy / rr;
    } else {
      const qx = Math.abs(x - cx) - (cx - r), qy = Math.abs(y - cy) - (cy - r);
      const sx = x < cx ? -1 : 1, sy = y < cy ? -1 : 1;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = (qx / l) * sx; ny = (qy / l) * sy; dist = r - l; }
      else if (qx > qy) { nx = sx; dist = r - qx; } else { ny = sy; dist = r - qy; }
    }
    if (dist >= 0 && dist < b) {
      // a hair of anti-aliasing at the very rim so the band never starts on a hard pixel edge
      const m = (bend(dist / b) / BEND0) * clamp(dist / 1.25, 0, 1);
      vx = -nx * m * o.disp; vy = -ny * m * o.disp;
    }
    if (M > 1 && dist >= 0) { vx += -(x - cx) * (1 - 1 / M); vy += -(y - cy) * (1 - 1 / M); }
    const p = (j * W + i) * 4;
    px[p] = Math.round(127.5 + 127.5 * clamp(vx / dmax, -1, 1));
    px[p + 1] = Math.round(127.5 + 127.5 * clamp(vy / dmax, -1, 1));
    px[p + 2] = 128; px[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { url: cv.toDataURL('image/png'), dmax };
}

const r8 = (v: number) => Math.max(8, Math.round(v / 8) * 8);

function mapOpts(w: number, h: number, o: LensOpts, t: LensTier): MapOpts {
  const short = Math.min(w, h);
  const bezel = clamp(o.bezel ?? short * 0.11, short * 0.08, short * 0.14);
  const disp = o.disp ?? Math.min(16, bezel * 0.9);
  // magnification is the T2 treat; T1 keeps half of it, so the NOW lens still reads as a loupe
  const mag = o.mag && o.mag > 1 ? (t === 2 ? o.mag : 1 + (o.mag - 1) * 0.5) : 1;
  return { bezel, disp, radius: o.radius ?? 0, circle: !!o.circle, mag };
}

function ensureDefs(): SVGSVGElement {
  if (defs && defs.isConnected) return defs;
  defs = document.createElementNS(NS, 'svg');
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('aria-hidden', 'true'); defs.setAttribute('focusable', 'false');
  defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  defs.dataset.lens = 'defs';
  document.body.prepend(defs);
  return defs;
}

function ensureFilter(w: number, h: number, o: LensOpts, t: LensTier): { id: string; key: string; fresh: boolean } {
  const mo = mapOpts(w, h, o, t);
  const capsule = !mo.circle && mo.radius >= Math.min(w, h) / 2 - 0.5;
  const mkey = [r8(w), r8(h), mo.circle ? 'c' : capsule ? 'cap' : Math.round(mo.radius), mo.bezel.toFixed(1), mo.disp.toFixed(1), mo.mag.toFixed(3)].join('|');
  const ca = t === 2 ? clamp(o.ca ?? 0, 0, 0.25) : 0;
  const fkey = `${Math.round(w)}x${Math.round(h)}|${mkey}|${ca.toFixed(2)}`;
  const have = filters.get(fkey);
  if (have) { have.refs++; return { id: have.id, key: fkey, fresh: false }; }
  let map = maps.get(mkey);
  if (!map) {
    const W = r8(w), H = r8(h);
    map = makeMap(W, H, { ...mo, radius: mo.circle ? 0 : capsule ? Math.min(W, H) / 2 : mo.radius, bezel: mo.bezel, disp: mo.disp });
    maps.set(mkey, map);
    if (maps.size > 32) { const first = maps.keys().next().value; if (first !== undefined && first !== mkey) maps.delete(first); }
  }
  const id = `lf-${++uid}`;
  const el = document.createElementNS(NS, 'filter') as SVGFilterElement;
  el.id = id;
  for (const [a, v] of Object.entries({ filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: '0', y: '0', width: String(Math.round(w)), height: String(Math.round(h)), 'color-interpolation-filters': 'sRGB' })) el.setAttribute(a, v);
  const scale = 2 * map.dmax;
  const image = `<feImage href="${map.url}" x="0" y="0" width="${Math.round(w)}" height="${Math.round(h)}" preserveAspectRatio="none" result="m"/>`;
  const disp = (s: number, res?: string) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="${s.toFixed(2)}" data-s="${s.toFixed(2)}" xChannelSelector="R" yChannelSelector="G"${res ? ` result="${res}"` : ''}/>`;
  el.innerHTML = ca > 0
    ? image +
      disp(scale * (1 + 0.12 * ca), 'dr') + '<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cr"/>' +
      disp(scale, 'dg') + '<feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cg"/>' +
      disp(scale * (1 - 0.12 * ca), 'db') + '<feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cb"/>' +
      '<feComposite in="cr" in2="cg" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>' +
      '<feComposite in="rg" in2="cb" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>'
    : image + disp(scale);
  ensureDefs().appendChild(el);
  filters.set(fkey, { id, el, refs: 1 });
  return { id, key: fkey, fresh: true };
}

function releaseFilter(fkey: string) {
  const f = filters.get(fkey);
  if (!f) return;
  if (--f.refs <= 0) { f.el.remove(); filters.delete(fkey); }
}

/** Appear: displacement 0 → full on the spring (320 ms), so a lens settles into the glass instead of popping in. */
function rise(fkey: string) {
  const f = filters.get(fkey);
  const ms = dur(320);
  if (!f || !ms) return;
  const nodes = Array.from(f.el.querySelectorAll('feDisplacementMap'));
  const t0 = performance.now();
  const spring = (t: number) => 1 - Math.exp(-6 * t) * Math.cos(5 * t);   // ~4% overshoot, settles by t = 1
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms);
    const e = t >= 1 ? 1 : spring(t);
    for (const n of nodes) n.setAttribute('scale', (+(n.getAttribute('data-s') ?? 0) * e).toFixed(2));
    if (t < 1 && filters.get(fkey) === f) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------------------------------------ entries

function liveCount(except: Entry): number { let n = 0; for (const e of entries) if (e !== except && e.fkey && !!e.opts.xl === !!except.opts.xl) n++; return n; }

function clear(e: Entry) {
  if (e.fkey) { releaseFilter(e.fkey); e.fkey = ''; }
  e.key = '';
  e.node.style.removeProperty('--lens');
}

function build(e: Entry) {
  const n = e.node;
  if (!n.isConnected) return;
  if (tier === 0 || !isGlass() || (e.opts.xl && tier < 2) || !e.visible) { clear(e); return; }
  const w = n.offsetWidth, h = n.offsetHeight;
  if (!w || !h) { clear(e); return; }
  let radius = e.opts.radius;
  if (radius === undefined) {
    const cs = getComputedStyle(n);
    radius = parseFloat(cs.borderTopLeftRadius) || 0;
  }
  radius = Math.min(radius, Math.min(w, h) / 2);
  const key = `${w}x${h}|${radius}|${tier}|${JSON.stringify(e.opts)}`;
  if (key === e.key && e.fkey) return;
  if (!e.fkey && liveCount(e) >= (e.opts.xl ? MAX_XL : MAX_LIVE)) { clear(e); return; }
  const prev = e.fkey;
  const f = ensureFilter(w, h, { ...e.opts, radius }, tier);
  e.fkey = f.key; e.key = key;
  if (prev && prev !== f.key) releaseFilter(prev);
  else if (prev === f.key) releaseFilter(prev);   // ensureFilter took a second ref on the same filter
  n.style.setProperty('--lens', `url(#${f.id})`);
  if (f.fresh && !e.seen) rise(f.key);
  e.seen = true;
}

function schedule(e: Entry, ms = 0) {
  if (e.timer) clearTimeout(e.timer);
  e.timer = setTimeout(() => { e.timer = null; build(e); }, ms);
}

function refreshAll() {
  for (const e of entries) { if (!(tier && isGlass())) clear(e); }
  for (const e of entries) schedule(e);
}

let ro: ResizeObserver | null = null;
let io: IntersectionObserver | null = null;

// ------------------------------------------------------------------------------------------------ public

export function initLens(): void {
  if (inited || typeof window === 'undefined' || typeof document === 'undefined') return;
  inited = true;
  tier = readTier();
  applyTier(tier);
  if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver((rs) => { for (const r of rs) { const e = byNode.get(r.target); if (e) schedule(e, 120); } });
  if (typeof IntersectionObserver !== 'undefined') io = new IntersectionObserver((xs) => {
    let changed = false;
    for (const x of xs) { const e = byNode.get(x.target); if (e && e.visible !== x.isIntersecting) { e.visible = x.isIntersecting; changed = true; } }
    if (changed) { for (const e of entries) if (!e.visible) clear(e); for (const e of entries) if (e.visible) schedule(e, 16); }
  });
  // the look, Clarity, Calmer visuals or the in-app transparency switch changed: decide again
  new MutationObserver(() => retier()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-style', 'data-clarity', 'data-calm', 'data-reduce-transparency'] });
  try { matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change', retier); } catch { /* old engines */ }
  // fonts settle → sizes change; rebuild once
  void document.fonts?.ready.then(() => { for (const e of entries) { e.key = ''; schedule(e, 50); } });
}

export function lens(node: HTMLElement, opts: LensOpts = {}) {
  node.classList.add('lens');
  if (opts.xl) node.classList.add('lens-xl');
  if (typeof window === 'undefined') return { update(_o: LensOpts) {}, destroy() {} };
  initLens();
  const e: Entry = { node, opts: { ...opts }, visible: true, key: '', fkey: '', timer: null, seen: false };
  entries.add(e); byNode.set(node, e);
  ro?.observe(node); io?.observe(node);
  schedule(e);
  return {
    update(o: LensOpts = {}) {
      e.opts = { ...o };
      node.classList.toggle('lens-xl', !!o.xl);
      e.key = '';
      schedule(e);
    },
    destroy() {
      if (e.timer) clearTimeout(e.timer);
      clear(e);
      entries.delete(e); byNode.delete(node);
      ro?.unobserve(node); io?.unobserve(node);
      node.classList.remove('lens', 'lens-xl');
      // a lens slot freed up: give it to one that was waiting
      for (const x of entries) if (!x.fkey && x.visible) { schedule(x, 16); break; }
    },
  };
}
