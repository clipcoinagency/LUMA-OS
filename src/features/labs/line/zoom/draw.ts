// Year Ribbon canvas drawing (DESIGN §5.24). Everything here draws onto a 2D context that is already scaled to CSS
// pixels; colours come from the Palette (read from the .lb-root tokens), never from literals.
//  - the ribbon: the painted bitmap (paint.ts) scaled up with nearest-neighbour sampling, one call;
//  - the overlay: noon line, hover column, selected day, the loupe's month bracket, "you are here";
//  - the lens strips (Spending, Plan kept, Mood, Habits) on the same x-axis;
//  - the loupe: one month's stripes at full width, sliced from the same bitmap.
// `rotated` is the phone layout: days run down, time runs across.
import { compressedPos } from '../../logic/ribbon';
import { css, lensShades, NIGHT_CELLS, NIGHT_PX, STRIPE_PX, type Bitmap, type Palette } from './paint';
import { STRIPS, stripBars, type YearModel } from './year';
import type { YearLens } from '../../types';

type Ctx = CanvasRenderingContext2D;

/** Size a canvas for `w × h` CSS pixels at the device pixel ratio; returns its context scaled to CSS pixels. */
export function fitCanvas(c: HTMLCanvasElement, w: number, h: number): Ctx | null {
  const r = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  c.style.width = `${w}px`; c.style.height = `${h}px`;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Put a painted bitmap into an offscreen canvas (the source every other draw call samples from). */
export function bitmapCanvas(bm: Bitmap, into?: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = into ?? document.createElement('canvas');
  c.width = bm.width; c.height = bm.height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(new ImageData(bm.data as Uint8ClampedArray<ArrayBuffer>, bm.width, bm.height), 0, 0);
  return c;
}

export function drawRibbon(ctx: Ctx, src: HTMLCanvasElement, w: number, h: number, p: Palette): void {
  ctx.fillStyle = css(p.sheet);
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
}

export interface OverlayState {
  days: number;
  todayIx: number;
  hover: number | null;
  selected: number | null;
  /** the loupe's month as a day range */
  bracket: [number, number] | null;
  rotated: boolean;
  /** draw the noon line (time lenses only) */
  noon: boolean;
}

/** Day `ix` → [start, length] along the day axis of a ribbon `len` long. */
const span = (ix: number, days: number, len: number): [number, number] => [(ix * len) / days, len / days];

export function drawOverlay(ctx: Ctx, w: number, h: number, p: Palette, s: OverlayState): void {
  ctx.clearRect(0, 0, w, h);
  const dayLen = s.rotated ? h : w, timeLen = s.rotated ? w : h;
  // rect along (day axis a, length al) × (time axis t, length tl)
  const rect = (a: number, al: number, t: number, tl: number): [number, number, number, number] => (s.rotated ? [t, a, tl, al] : [a, t, al, tl]);
  if (s.noon) {
    const t = Math.round(compressedPos(720) * timeLen) + 0.5;
    ctx.save();
    ctx.strokeStyle = css(p.ink4); ctx.lineWidth = 1; ctx.setLineDash([1, 3]);
    ctx.beginPath();
    if (s.rotated) { ctx.moveTo(t, 0); ctx.lineTo(t, h); } else { ctx.moveTo(0, t); ctx.lineTo(w, t); }
    ctx.stroke();
    ctx.restore();
  }
  if (s.bracket) {
    // the month in the loupe: a bracket along both edges of the ribbon (ink)
    const [a0] = span(s.bracket[0], s.days, dayLen), [a1, l1] = span(s.bracket[1], s.days, dayLen);
    const len = a1 + l1 - a0;
    ctx.fillStyle = css(p.ink);
    ctx.fillRect(...rect(a0, len, 0, 3));
    ctx.fillRect(...rect(a0, len, timeLen - 3, 3));
    ctx.fillRect(...rect(a0, 1, 0, 8)); ctx.fillRect(...rect(a0 + len - 1, 1, 0, 8));
    ctx.fillRect(...rect(a0, 1, timeLen - 8, 8)); ctx.fillRect(...rect(a0 + len - 1, 1, timeLen - 8, 8));
  }
  if (s.hover !== null && s.hover !== s.selected) {
    const [a, l] = span(s.hover, s.days, dayLen);
    ctx.strokeStyle = css(p.ink3); ctx.lineWidth = 1;
    ctx.strokeRect(...rect(a - 1.5, l + 3, 0.5, timeLen - 1));
  }
  if (s.selected !== null) {
    const [a, l] = span(s.selected, s.days, dayLen);
    ctx.strokeStyle = css(p.ink); ctx.lineWidth = 2;
    ctx.strokeRect(...rect(a - 1, l + 2, 1, timeLen - 2));
  }
  if (s.todayIx >= 0 && s.todayIx < s.days) {
    // you are here (magenta: now)
    const [a, l] = span(s.todayIx, s.days, dayLen);
    ctx.fillStyle = css(p.course);
    ctx.fillRect(...rect(a + l / 2 - 0.75, 1.5, 0, timeLen));
  }
}

export const STRIP_H = 28;

export function drawStrips(ctx: Ctx, w: number, y: YearModel, p: Palette, s: { hover: number | null; selected: number | null }): void {
  const n = y.dates.length, dw = w / n;
  const h = STRIP_H * STRIPS.length;
  ctx.clearRect(0, 0, w, h);
  const acc = lensShades(p, 'accuracy'), mood = lensShades(p, 'mood');
  const spend = stripBars(y, 'spend'), habits = stripBars(y, 'habits');
  STRIPS.forEach((st, k) => {
    const top = k * STRIP_H, base = top + STRIP_H - 4, band = STRIP_H - 9;
    ctx.fillStyle = css(p.rule2);
    ctx.fillRect(0, top + STRIP_H - 1, w, 1);
    for (let d = 0; d < n; d++) {
      const x = d * dw;
      if (st.id === 'spend' || st.id === 'habits') {
        const v = (st.id === 'spend' ? spend : habits)[d]!;
        if (v <= 0) continue;
        const bh = Math.max(1, Math.round(v * band));
        ctx.fillStyle = css(st.id === 'spend' ? p.area[3]! : p.area[2]!);
        ctx.fillRect(x, base - bh, Math.max(1, dw - (dw > 2.5 ? 1 : 0)), bh);
      } else {
        const step = y.steps[st.id][d]!;
        if (!step) continue;
        ctx.fillStyle = css((st.id === 'accuracy' ? acc : mood)[step - 1]!);
        ctx.fillRect(x, top + 5, dw + 0.5, band);
      }
    }
  });
  if (s.hover !== null && s.hover !== s.selected) { ctx.strokeStyle = css(p.ink3); ctx.lineWidth = 1; ctx.strokeRect(s.hover * dw - 1.5, 0.5, dw + 3, h - 1); }
  if (s.selected !== null) { ctx.strokeStyle = css(p.ink); ctx.lineWidth = 2; ctx.strokeRect(s.selected * dw - 1, 1, dw + 2, h - 2); }
  if (y.todayIx >= 0 && y.todayIx < n) { ctx.fillStyle = css(p.course); ctx.fillRect(y.todayIx * dw + dw / 2 - 0.75, 0, 1.5, h); }
}

/** Is a lens drawn along the time of day (so the loupe can drop the night and label hours)? */
export const timeLens = (lens: YearLens): boolean => lens === 'lived' || lens === 'busy';
/** First bitmap row the loupe shows: 06:00 for time lenses, the whole stripe otherwise. */
export const loupeFrom = (lens: YearLens): number => (timeLens(lens) ? NIGHT_CELLS * NIGHT_PX : 0);
export const LOUPE_GAP = 2;

/** The loupe's day stripe `k` of `n` along a length `len`: [start, length]. */
export function loupeSlot(k: number, n: number, len: number, gap = LOUPE_GAP): [number, number] {
  const l = (len - gap * (n - 1)) / n;
  return [k * (l + gap), l];
}

export interface LoupeState {
  /** year-day indexes shown, in order */
  ixs: number[];
  lens: YearLens;
  todayIx: number;
  nowMin: number;
  selected: number | null;
  hover: number | null;
  rotated: boolean;
}

export function drawLoupe(ctx: Ctx, src: HTMLCanvasElement, w: number, h: number, p: Palette, s: LoupeState): void {
  ctx.clearRect(0, 0, w, h);
  const n = s.ixs.length, dayLen = s.rotated ? h : w, timeLen = s.rotated ? w : h;
  const r0 = loupeFrom(s.lens), rows = STRIPE_PX - r0;
  const rect = (a: number, al: number, t: number, tl: number): [number, number, number, number] => (s.rotated ? [t, a, tl, al] : [a, t, al, tl]);
  s.ixs.forEach((ix, k) => {
    const [a, l] = loupeSlot(k, n, dayLen);
    ctx.fillStyle = css(p.sheet);
    ctx.fillRect(...rect(a, l, 0, timeLen));
    if (s.rotated) ctx.drawImage(src, r0, ix, rows, 1, 0, a, timeLen, l);
    else ctx.drawImage(src, ix, r0, 1, rows, a, 0, l, timeLen);
  });
  if (timeLens(s.lens)) {
    // noon (dotted ink-4) across the whole loupe
    const t = Math.round(((720 - 360) / (1440 - 360)) * timeLen) + 0.5;
    ctx.save(); ctx.strokeStyle = css(p.ink4); ctx.setLineDash([1, 3]); ctx.lineWidth = 1; ctx.beginPath();
    if (s.rotated) { ctx.moveTo(t, 0); ctx.lineTo(t, h); } else { ctx.moveTo(0, t); ctx.lineTo(w, t); }
    ctx.stroke(); ctx.restore();
  }
  const at = (ix: number) => s.ixs.indexOf(ix);
  if (s.hover !== null && s.hover !== s.selected && at(s.hover) >= 0) {
    const [a, l] = loupeSlot(at(s.hover), n, dayLen);
    ctx.strokeStyle = css(p.ink3); ctx.lineWidth = 1; ctx.strokeRect(...rect(a - 0.5, l + 1, 0.5, timeLen - 1));
  }
  if (s.selected !== null && at(s.selected) >= 0) {
    const [a, l] = loupeSlot(at(s.selected), n, dayLen);
    ctx.strokeStyle = css(p.ink); ctx.lineWidth = 2; ctx.strokeRect(...rect(a + 1, l - 2, 1, timeLen - 2));
  }
  if (at(s.todayIx) >= 0 && timeLens(s.lens) && s.nowMin >= 360) {
    // now on today's stripe (magenta: now)
    const [a, l] = loupeSlot(at(s.todayIx), n, dayLen);
    const t = ((s.nowMin - 360) / (1440 - 360)) * timeLen;
    ctx.fillStyle = css(p.course);
    ctx.fillRect(...rect(a - 2, l + 4, t - 1, 2));
  }
}
