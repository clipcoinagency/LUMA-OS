// Year Ribbon painting (DESIGN §5.24). The ribbon is painted as a tiny bitmap — one pixel column per day, one pixel
// row per night quarter-hour and four per waking quarter-hour (00–06 at ¼ scale) — and then drawn scaled with
// nearest-neighbour sampling, so 365 × 96 cells cost one putImageData + one drawImage (a few ms).
// Colours come from the .lb-root tokens (read with getComputedStyle by the component), never from literals here.
// Glass: "nothing" (an empty quarter-hour, a step-0 day) is painted fully transparent, so the ribbon's glass well shows
// through; everything else is opaque. Translucent tokens are flattened over the opaque --lb-glass-solid first.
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
  /** the interaction colour (selection, the loupe's month); ink when absent */
  accent?: Rgb;
  /** CSS colour of an empty loupe slot (a translucent glass well); `sheet` when absent */
  well?: string;
}

/** "#286892", "#abc" or "rgb(40, 104, 146)" → [r, g, b] (black when unreadable). Alpha is ignored. */
export function parseColor(s: string): Rgb {
  return parseRgba(s).rgb;
}

/** Like parseColor, plus the alpha of "rgba(…, .5)", "rgb(… / 50%)", "#rrggbbaa" or "#rgba" (1 when absent). */
export function parseRgba(s: string): { rgb: Rgb; a: number } {
  const t = s.trim();
  let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(t);
  if (m) { const v = parseInt(m[1]!, 16); return { rgb: [(v >> 16) & 255, (v >> 8) & 255, v & 255], a: m[2] ? parseInt(m[2], 16) / 255 : 1 }; }
  // short forms: "#abc" and "#abcd" (the build's CSS minifier rewrites rgba(255,255,255,.6) to "#fff9")
  m = /^#([0-9a-f]{3})([0-9a-f])?$/i.exec(t);
  if (m) return { rgb: [...m[1]!].map((c) => parseInt(c + c, 16)) as Rgb, a: m[2] ? parseInt(m[2] + m[2], 16) / 255 : 1 };
  const r = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?/i.exec(t);
  if (r) {
    const a = r[4] === undefined ? 1 : Number(r[4]) / (r[5] ? 100 : 1);
    return { rgb: [Number(r[1]), Number(r[2]), Number(r[3])], a: Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1 };
  }
  return { rgb: [0, 0, 0], a: 1 };
}

/** `t` of colour a over (1 − t) of b. */
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((k) => Math.round(a[k]! * t + b[k]! * (1 - t))) as Rgb;
export const css = (c: Rgb): string => `rgb(${c[0]},${c[1]},${c[2]})`;
/** The colour at alpha `a`, for soft overlays (hover wash, glows). */
export const cssA = (c: Rgb, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Read the palette from the element's computed custom properties (call once per redraw / colour-scheme change).
 *  Glass tokens are translucent: each is flattened over the opaque glass colour, so every painted pixel is solid. */
export function readPalette(get: (name: string) => string): Palette {
  const base = parseColor(get('--lb-glass-solid') || get('--lb-page'));
  const c = (n: string): Rgb => { const { rgb, a } = parseRgba(get(`--lb-${n}`)); return a >= 1 ? rgb : mix(rgb, base, a); };
  const well = get('--lb-fill-2').trim();
  return {
    accent: c('accent'), well: well || undefined,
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
const ROW0 = Int32Array.from({ length: CELLS_PER_DAY }, (_, q) => cellRow(q));
const ROW1 = Int32Array.from({ length: CELLS_PER_DAY }, (_, q) => cellRow(q) + cellRows(q));
const LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
/** A colour packed for a Uint32 view over RGBA bytes (opaque unless `alpha` is given). */
const pack = (c: Rgb, alpha = 255): number => (LITTLE ? ((alpha << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0 : ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | alpha) >>> 0);

export function paintRibbon(y: YearModel, lens: YearLens, p: Palette, rotated = false): Bitmap {
  const days = y.dates.length;
  const width = rotated ? STRIPE_PX : days, height = rotated ? days : STRIPE_PX;
  const data = new Uint8ClampedArray(width * height * 4);
  const px = new Uint32Array(data.buffer);
  // a day's stripe is a run of STRIPE_PX pixels: contiguous when rotated, strided by `width` otherwise
  const fill = (d: number, r0: number, r1: number, c: number) => {
    if (rotated) { px.fill(c, d * width + r0, d * width + r1); return; }
    for (let o = r0 * width + d, e = r1 * width + d; o < e; o += width) px[o] = c;
  };
  // "nothing" keeps the sheet's RGB but is fully transparent, so the glass well behind the canvas shows through
  const sheet = pack(p.sheet, 0), sleep = pack(p.sleep), rule2 = pack(p.rule2), tick = pack(p.area[CELL.body]!);
  const solid: number[] = [], tint: number[] = [];
  for (const code of Object.keys(p.area)) { const k = Number(code); solid[k] = pack(p.area[k]!); tint[k] = pack(mix(p.area[k]!, p.sheet, 0.3)); }
  const shadesRgb = lens === 'lived' || lens === 'habits' ? [] : lensShades(p, lens);
  const shades = shadesRgb.map(pack), shadesPlan = shadesRgb.map((c) => pack(mix(c, p.sheet, 0.45)));
  const rows = y.habitRows.length, band = rows ? STRIPE_PX / rows : 0;

  const cells = y.cells, mask = y.planMask;
  // colour lookup by cell code (0–7) + 8 when the cell is only planned; Busyness rewrites the area entries per day
  const lut = new Uint32Array(16);
  lut[0] = lut[8] = sheet; lut[7] = lut[15] = sleep;
  for (let c = 1; c <= 6; c++) { lut[c] = solid[c] ?? sheet; lut[c + 8] = tint[c] ?? sheet; }
  const busy = lens === 'busy', timeLens = busy || lens === 'lived';
  for (let d = 0; d < days; d++) {
    if (timeLens) {
      if (busy) {
        const s = Math.max(0, y.steps.busy[d]! - 1);
        for (let c = 1; c <= 6; c++) { lut[c] = shades[s] ?? sheet; lut[c + 8] = shadesPlan[s] ?? sheet; }
      }
      const base = rotated ? d * width : d;
      for (let q = 0, k = d * CELLS_PER_DAY; q < CELLS_PER_DAY; q++, k++) {
        const c = lut[cells[k]! + (mask[k]! << 3)]!;
        if (rotated) px.fill(c, base + ROW0[q]!, base + ROW1[q]!);
        else for (let o = ROW0[q]! * width + base, e = ROW1[q]! * width + base; o < e; o += width) px[o] = c;
      }
    } else if (lens === 'habits') {
      fill(d, 0, STRIPE_PX, sheet);
      if (!rows || d > y.todayIx) continue;
      for (let h = 0; h < rows; h++) {
        const top = h * band;
        if (h > 0) fill(d, Math.round(top), Math.round(top) + 1, rule2);
        if (y.habitRows[h]!.days[d]) fill(d, Math.ceil(top + band * 0.2), Math.min(STRIPE_PX, Math.floor(top + band * 0.8) + 1), tick);
      }
    } else {
      const step = y.steps[lens][d]!;
      fill(d, 0, STRIPE_PX, step > 0 ? shades[step - 1]! : sheet);
    }
  }
  return { width, height, data };
}

/** Pixel x of day `ix` in a ribbon `w` wide showing `days` stripes (stripes touch). */
export const dayX = (ix: number, days: number, w: number): number => (ix * w) / days;
/** Day index under pixel x (clamped). */
export const dayAt = (x: number, days: number, w: number): number => Math.min(days - 1, Math.max(0, Math.floor((x / w) * days)));
