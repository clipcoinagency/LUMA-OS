// Day Dial geometry (DESIGN §5.25): a 24-hour face with NOON AT THE TOP and midnight at the bottom.
// Pure: angles, points and SVG path strings, plus the dial's text alternative. Unit-tested in labs-dial.test.ts.
import type { Area } from '../types';
import { fmtDur, mergeSpans } from '../logic/time';

export const DAY = 1440;

/** Degrees clockwise from 12 o'clock for a minute of the day (noon = 0°, 18:00 = 90°, midnight = 180°, 06:00 = 270°). */
export function dialAngle(min: number): number {
  const a = ((min / DAY) * 360 + 180) % 360;
  return a < 0 ? a + 360 : a;
}

/** The point at radius `r` and angle `deg` (clockwise from the top) around (cx, cy). */
export function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const t = ((deg - 90) * Math.PI) / 180;
  return { x: round(cx + r * Math.cos(t)), y: round(cy + r * Math.sin(t)) };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** A ring sector (annulus slice) from minute `start` to `end` between radii r0 < r1. r0 = 0 gives a wedge.
 *  A full day (≥ 1440 minutes) is drawn as two halves so the arc flags stay valid. */
export function sectorPath(cx: number, cy: number, r0: number, r1: number, start: number, end: number): string {
  const span = Math.max(0, Math.min(DAY, end - start));
  if (span <= 0) return '';
  if (span >= DAY) return sectorPath(cx, cy, r0, r1, start, start + DAY / 2) + ' ' + sectorPath(cx, cy, r0, r1, start + DAY / 2, start + DAY);
  const a0 = dialAngle(start), a1 = a0 + (span / DAY) * 360;
  const large = span > DAY / 2 ? 1 : 0;
  const o0 = polar(cx, cy, r1, a0), o1 = polar(cx, cy, r1, a1);
  if (r0 <= 0) return `M${cx} ${cy}L${o0.x} ${o0.y}A${r1} ${r1} 0 ${large} 1 ${o1.x} ${o1.y}Z`;
  const i1 = polar(cx, cy, r0, a1), i0 = polar(cx, cy, r0, a0);
  return `M${o0.x} ${o0.y}A${r1} ${r1} 0 ${large} 1 ${o1.x} ${o1.y}L${i1.x} ${i1.y}A${r0} ${r0} 0 ${large} 0 ${i0.x} ${i0.y}Z`;
}

/** An open arc at radius r from `start` to `end` (for stroked rings). */
export function arcPath(cx: number, cy: number, r: number, start: number, end: number): string {
  const span = Math.max(0, Math.min(DAY, end - start));
  if (span <= 0) return '';
  if (span >= DAY) return arcPath(cx, cy, r, start, start + DAY / 2) + ' ' + arcPath(cx, cy, r, start + DAY / 2, start + DAY);
  const a0 = dialAngle(start), a1 = a0 + (span / DAY) * 360;
  const p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1);
  return `M${p0.x} ${p0.y}A${r} ${r} 0 ${span > DAY / 2 ? 1 : 0} 1 ${p1.x} ${p1.y}`;
}

/** 24 hour ticks: every hour, `major` every 3 hours (labelled 00/03/…/21). */
export function hourTicks(): { min: number; hour: number; major: boolean; label: string }[] {
  return Array.from({ length: 24 }, (_, h) => ({ min: h * 60, hour: h, major: h % 3 === 0, label: String(h).padStart(2, '0') }));
}

export interface DialSeg { start: number; end: number; area: Area | 'sleep'; style?: 'fixed' | 'flexible' | 'buffer' }

/** Clip segments to the day and drop empty ones; merge OVERLAPPING segments of the same area and style (touching blocks stay separate). */
export function cleanSegs(segs: DialSeg[]): DialSeg[] {
  const out: DialSeg[] = [];
  const sorted = segs
    .map((s) => ({ ...s, start: Math.max(0, s.start), end: Math.min(DAY, s.end) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && last.area === s.area && last.style === s.style && s.start < last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

/** Planned time as merged spans (the 28px glyph's single ink-4 arc). Buffers and sleep are not planned work. */
export function plannedSpans(segs: DialSeg[]): { start: number; end: number }[] {
  return mergeSpans(segs.filter((s) => s.area !== 'sleep' && s.area !== 'buffer').map((s) => ({ start: s.start, end: s.end })));
}

/** The dial's text alternative ("Tue: 7h 10m planned, 2h 40m lived, over by 1h 10m, 82% kept"). */
export function dialSummary(i: { weekday: string; plannedMin: number; livedMin: number; overMin?: number; keptPct?: number | null; closed?: boolean }): string {
  const parts = [`${fmtDur(i.plannedMin)} planned`, `${fmtDur(i.livedMin)} lived`];
  if (i.overMin && i.overMin > 0) parts.push(`over by ${fmtDur(i.overMin)}`);
  if (i.keptPct != null) parts.push(`${i.keptPct}% kept`);
  if (i.closed) parts.push('closed');
  return `${i.weekday}: ${parts.join(', ')}`;
}
