// Year Ribbon painting (DESIGN §5.24). The ribbon is painted as a tiny bitmap — one pixel column per day, one pixel
// row per night quarter-hour and four per waking quarter-hour (00–06 at ¼ scale) — and then drawn scaled with
// nearest-neighbour sampling, so 365 × 96 cells cost one putImageData + one drawImage (a few ms).
// Colours come from the .lb-root tokens (read with getComputedStyle by the component), never from literals here.
import { CELL, CELLS_PER_DAY } from '../../logic/ribbon';
import type { YearLens } from '../../types';
import type { YearModel } from './year';

export const NIGHT_CELLS = 24;      // 00:00–06:00
export const NIGHT_PX = 1;
export const DAY_PX = 4;
/** Bitmap rows for one stripe: 24 × 1 + 72 × 4. */
export const STRIPE_PX = NIGHT_CELLS * NIGHT_PX + (CELLS_PER_DAY - NIGHT_CELLS) * DAY_PX;

/** First bitmap row of quarter-hour `q` (0–95) along the compressed time axis. */
export const cellRow = (q: number): number => (q < NIGHT_CELLS ? q * NIGHT_PX : NIGHT_CELLS * NIGHT_PX + (q - NIGHT_CELLS) * DAY_PX);
export const cellRows = (q: number): number => (q < NIGHT_CELLS ? NIGHT_PX : DAY_PX);

export type Rgb = [number, number, number];

export interface Palette {
  sheet: Rgb; page: Rgb; page3: Rgb; ink: Rgb; ink2: Rgb; ink3: Rgb; ink4: Rgb; rule: Rgb; rule2: Rgb; course: Rgb; courseT: Rgb; sleep: Rgb;
  /** by CELL code 1–6 */
  area: Record<number, Rgb>;
}

/** "#286892", "#abc" or "rgb(40, 104, 146)" → [r, g, b] (black when unreadable). */
export function parseColor(s: string): Rgb {
  const t = s.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) { const v = parseInt(m[1]!, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [...m[1]!].map((c) => parseInt(c + c, 16)) as Rgb;
  const r = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(t);
  if (r) return [Number(r[1]), Number(r[2]), Number(r[3])];
  return [0, 0, 0];
}

/** `t` of colour a over (1 − t) of b. */
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((k) => Math.round(a[k]! * t + b[k]! * (1 - t))) as Rgb;
export const css = (c: Rgb): string => `rgb(${c[0]},${c[1]},${c[2]})`;

/** Read the palette from the element's computed custom properties (call once per redraw / colour-scheme change). */
export function readPalette(get: (name: string) => string): Palette {
  const c = (n: string) => parseColor(get(`--lb-${n}`));
  return {
    sheet: c('sheet'), page: c('page'), page3: c('page-3'), ink: c('ink'), ink2: c('ink-2'), ink3: c('ink-3'), ink4: c('ink-4'),
    rule: c('rule'), rule2: c('rule-2'), course: c('course'), courseT: c('course-t'), sleep: c('sleep'),
    area: { [CELL.work]: c('a-work'), [CELL.body]: c('a-body'), [CELL.money]: c('a-money'), [CELL.home]: c('a-home'), [CELL.mind]: c('a-mind'), [CELL.buffer]: c('a-buf') },
  };
}

/** The five shades a step lens uses (index 0 = step 1). */
export function lensShades(p: Palette, lens: Exclude<YearLens, 'lived' | 'habits'>): Rgb[] {
  switch (lens) {
    case 'busy': return [0.2, 0.36, 0.52, 0.7, 0.88].map((t) => mix(p.ink, p.sheet, t));
    case 'spend': return [0.22, 0.4, 0.58, 0.76, 0.94].map((t) => mix(p.area[CELL.money]!, p.sheet, t));
    case 'mood': return [0, 0.25, 0.5, 0.75, 1].map((t) => mix(p.ink, p.ink3, t));
    case 'accuracy': return [0, 0.25, 0.5, 0.75, 1].map((t) => mix(p.course, p.courseT, t));
  }
}

export interface Bitmap { width: number; height: number; data: Uint8ClampedArray }

/** Paint the ribbon for `lens` into an RGBA bitmap. Normal: width = days, height = STRIPE_PX (time runs down).
 *  Rotated (phone): width = STRIPE_PX (time runs across), height = days. */
export function paintRibbon(y: YearModel, lens: YearLens, p: Palette, rotated = false): Bitmap {
  const days = y.dates.length;
  const width = rotated ? STRIPE_PX : days, height = rotated ? days : STRIPE_PX;
  const data = new Uint8ClampedArray(width * height * 4);
  const put = (day: number, row: number, c: Rgb) => {
    const x = rotated ? row : day, yy = rotated ? day : row;
    const o = (yy * width + x) * 4;
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  };
  const tint: Record<number, Rgb> = {};
  for (const code of Object.keys(p.area)) tint[Number(code)] = mix(p.area[Number(code)]!, p.sheet, 0.3);
  const shades = lens === 'lived' || lens === 'habits' ? [] : lensShades(p, lens);
  const rows = y.habitRows.length;

  for (let d = 0; d < days; d++) {
    const ahead = d > y.todayIx;
    if (lens === 'lived' || lens === 'busy') {
      const step = lens === 'busy' ? y.steps.busy[d]! : 0;
      for (let q = 0; q < CELLS_PER_DAY; q++) {
        const k = d * CELLS_PER_DAY + q, code = y.cells[k]!;
        let c: Rgb;
        if (code === CELL.empty) c = p.sheet;
        else if (code === CELL.sleep) c = p.sleep;
        else if (lens === 'busy') c = y.planMask[k] ? mix(shades[Math.max(0, step - 1)]!, p.sheet, 0.45) : shades[Math.max(0, step - 1)]!;
        else c = y.planMask[k] ? tint[code]! : p.area[code]!;
        for (let r = cellRow(q), e = r + cellRows(q); r < e; r++) put(d, r, c);
      }
    } else if (lens === 'habits') {
      for (let r = 0; r < STRIPE_PX; r++) {
        let c = p.sheet;
        if (rows && !ahead) {
          const band = STRIPE_PX / rows, h = Math.min(rows - 1, Math.floor(r / band)), inBand = r - h * band;
          if (inBand < 1 && h > 0) c = p.rule2;
          else if (y.habitRows[h]!.days[d] && inBand >= band * 0.2 && inBand <= band * 0.8) c = p.area[CELL.body]!;
        }
        put(d, r, c);
      }
    } else {
      const step = y.steps[lens][d]!;
      const c = step > 0 ? shades[step - 1]! : p.sheet;
      for (let r = 0; r < STRIPE_PX; r++) put(d, r, c);
    }
  }
  return { width, height, data };
}

/** Pixel x of day `ix` in a ribbon `w` wide showing `days` stripes (stripes touch). */
export const dayX = (ix: number, days: number, w: number): number => (ix * w) / days;
/** Day index under pixel x (clamped). */
export const dayAt = (x: number, days: number, w: number): number => Math.min(days - 1, Math.max(0, Math.floor((x / w) * days)));
