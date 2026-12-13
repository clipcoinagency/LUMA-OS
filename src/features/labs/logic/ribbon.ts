// Year Ribbon aggregation (§5.24) and the night-compressed time axis shared with the Day Strip (§5.5).
// One stripe per day, 96 quarter-hour cells; cell values are area codes. Lens metrics are bucketed to 5 steps.
import { addDays, diffDays, type DateKey } from '../../../lib/util/dates';
import type { Area } from '../types';

/** Area codes in a cell. 0 = nothing recorded. */
export const CELL = { empty: 0, work: 1, body: 2, money: 3, home: 4, mind: 5, buffer: 6, sleep: 7 } as const;
export type CellCode = (typeof CELL)[keyof typeof CELL];
export const areaCode = (a: Area): CellCode => CELL[a];
export const CELLS_PER_DAY = 96;

export interface RibbonSpan { date: DateKey; start: number; end: number; area: Area | 'sleep' }

/** Fill a year (or any range) of quarter-hour cells. The span covering the larger part of a cell wins; sleep only
 *  fills cells nothing else claimed. Returns one Uint8Array of `days × 96`, row-major by day. */
export function ribbonCells(from: DateKey, to: DateKey, spans: RibbonSpan[]): { days: number; cells: Uint8Array } {
  const days = diffDays(from, to) + 1;
  const cells = new Uint8Array(Math.max(0, days) * CELLS_PER_DAY);
  const cover = new Float32Array(cells.length);
  for (const s of spans) {
    const d = diffDays(from, s.date);
    if (d < 0 || d >= days) continue;
    const code = s.area === 'sleep' ? CELL.sleep : CELL[s.area];
    const a = Math.max(0, s.start), b = Math.min(1440, s.end);
    for (let q = Math.floor(a / 15); q < Math.ceil(b / 15) && q < CELLS_PER_DAY; q++) {
      const cov = Math.min(b, (q + 1) * 15) - Math.max(a, q * 15);
      const idx = d * CELLS_PER_DAY + q;
      if (cov <= 0) continue;
      if (code === CELL.sleep) { if (cells[idx] === CELL.empty) { cells[idx] = code; cover[idx] = cov; } continue; }
      if (cells[idx] === CELL.sleep || cov > cover[idx]!) { cells[idx] = code; cover[idx] = cov; }
    }
  }
  return { days, cells };
}

/** Five-step buckets for a lens metric (0 = no data, 1–5 = quantiles of the non-zero values). */
export function quantize5(values: (number | null)[]): number[] {
  const nz = values.filter((v): v is number => v !== null && v > 0).sort((a, b) => a - b);
  if (!nz.length) return values.map(() => 0);
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))]!;
  const cuts = [q(0.2), q(0.4), q(0.6), q(0.8)];
  return values.map((v) => (v === null || v <= 0 ? 0 : 1 + cuts.filter((c) => v > c).length));
}

/** Night-compressed axis: from 00:00 to `nightEnd` time is drawn at `factor` scale (default ¼ up to 06:00).
 *  Maps a minute to a 0–1 position along the axis. */
export function compressedPos(minute: number, nightEnd = 360, factor = 0.25): number {
  const total = nightEnd * factor + (1440 - nightEnd);
  const m = Math.min(1440, Math.max(0, minute));
  const v = m <= nightEnd ? m * factor : nightEnd * factor + (m - nightEnd);
  return v / total;
}

/** Inverse of compressedPos (for pointer → minute). */
export function compressedMinute(pos: number, nightEnd = 360, factor = 0.25): number {
  const total = nightEnd * factor + (1440 - nightEnd);
  const v = Math.min(1, Math.max(0, pos)) * total;
  return v <= nightEnd * factor ? v / factor : nightEnd + (v - nightEnd * factor);
}

/** The dates of a calendar year. */
export function yearDates(year: number): DateKey[] {
  const out: DateKey[] = [];
  for (let d = `${year}-01-01` as DateKey; d.startsWith(String(year)); d = addDays(d, 1)) out.push(d);
  return out;
}

/** Month starts as day offsets from Jan 1 (for the month axis). */
export function monthOffsets(year: number): { month: number; offset: number }[] {
  return Array.from({ length: 12 }, (_, m) => ({ month: m, offset: diffDays(`${year}-01-01`, `${year}-${String(m + 1).padStart(2, '0')}-01`) }));
}
