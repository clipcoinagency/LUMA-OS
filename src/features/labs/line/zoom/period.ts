// Line periods for every zoom level (DESIGN §5.17, §5.19): the dates a level shows, the pager step (J/K, ‹ ›) and the
// toolbar range text. Pure, so LinePage's pager and the zoom views agree on what "previous period" means.
import { addDays, addMonths, daysInMonth, endOfMonth, startOfMonth, startOfWeek, type DateKey } from '../../../../lib/util/dates';
import type { Zoom } from '../../types';
import { MONTHS_LONG, MONTHS_SHORT, dayNum } from '../../logic/time';

const yearOf = (d: DateKey) => Number(d.slice(0, 4));
const monthIx = (d: DateKey) => Number(d.slice(5, 7)) - 1;
const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` as DateKey;

/** Monday-first weeks (rows of 7 dates) from the week holding `from` to the week holding `to`. */
export function weeksBetween(from: DateKey, to: DateKey): DateKey[][] {
  const rows: DateKey[][] = [];
  for (let d = startOfWeek(from, 1); d <= to; d = addDays(d, 7)) rows.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  return rows;
}

/** The weeks that cover `anchor`'s calendar month (4–6 rows). */
export function monthWeeks(anchor: DateKey): DateKey[][] {
  return weeksBetween(startOfMonth(anchor), endOfMonth(anchor));
}

/** The calendar quarter holding `anchor`: Q1 = Jan–Mar … */
export function quarterOf(anchor: DateKey): { q: 1 | 2 | 3 | 4; year: number; from: DateKey; to: DateKey; months: number[] } {
  const y = yearOf(anchor), m0 = Math.floor(monthIx(anchor) / 3) * 3;
  return { q: (m0 / 3 + 1) as 1 | 2 | 3 | 4, year: y, from: key(y, m0, 1), to: key(y, m0 + 2, daysInMonth(y, m0 + 2)), months: [m0, m0 + 1, m0 + 2] };
}

/** The week rows of the quarter (13 or 14). */
export function quarterWeeks(anchor: DateKey): DateKey[][] {
  const q = quarterOf(anchor);
  return weeksBetween(q.from, q.to);
}

/** First and last date a zoom level shows around `anchor` (for loading data). Days zoom starts at the anchor. */
export function periodRange(zoom: Zoom, anchor: DateKey, daysCount = 7): { from: DateKey; to: DateKey } {
  switch (zoom) {
    case 1: return { from: anchor, to: anchor };
    case 2: return { from: anchor, to: addDays(anchor, Math.max(1, daysCount) - 1) };
    case 3: { const w = monthWeeks(anchor); return { from: w[0]![0]!, to: w[w.length - 1]![6]! }; }
    case 4: { const w = quarterWeeks(anchor); return { from: w[0]![0]!, to: w[w.length - 1]![6]! }; }
    case 5: return { from: key(yearOf(anchor), 0, 1), to: key(yearOf(anchor), 11, 31) };
  }
}

/** The anchor one period earlier (dir −1) or later (+1): a day, the Days width, a month, a quarter, a year.
 *  Month steps keep the day of month where possible (31 Jan → 28 Feb). */
export function periodShift(zoom: Zoom, anchor: DateKey, dir: -1 | 1, daysCount = 7): DateKey {
  switch (zoom) {
    case 1: return addDays(anchor, dir);
    case 2: return addDays(anchor, dir * Math.max(1, daysCount));
    case 3: return addMonths(anchor, dir);
    case 4: return addMonths(anchor, dir * 3);
    case 5: return addMonths(anchor, dir * 12);
  }
}

/** Toolbar range text: "14 – 20 December 2026 · 7 days", "December 2026", "Q4 2026 · October – December", "1 Jan – 31 Dec 2026". */
export function periodLabel(zoom: Zoom, anchor: DateKey, daysCount = 7): string {
  const y = yearOf(anchor);
  switch (zoom) {
    case 1: return `${dayNum(anchor)} ${MONTHS_LONG[monthIx(anchor)]} ${y}`;
    case 2: {
      const end = addDays(anchor, Math.max(1, daysCount) - 1);
      const n = `${daysCount} ${daysCount === 1 ? 'day' : 'days'}`;
      if (monthIx(end) === monthIx(anchor) && yearOf(end) === y) return `${dayNum(anchor)} – ${dayNum(end)} ${MONTHS_LONG[monthIx(anchor)]} ${y} · ${n}`;
      if (yearOf(end) === y) return `${dayNum(anchor)} ${MONTHS_SHORT[monthIx(anchor)]} – ${dayNum(end)} ${MONTHS_SHORT[monthIx(end)]} ${y} · ${n}`;
      return `${dayNum(anchor)} ${MONTHS_SHORT[monthIx(anchor)]} ${y} – ${dayNum(end)} ${MONTHS_SHORT[monthIx(end)]} ${yearOf(end)} · ${n}`;
    }
    case 3: return `${MONTHS_LONG[monthIx(anchor)]} ${y}`;
    case 4: { const q = quarterOf(anchor); return `Q${q.q} ${y} · ${MONTHS_LONG[q.months[0]!]} – ${MONTHS_LONG[q.months[2]!]}`; }
    case 5: return `1 Jan – 31 Dec ${y}`;
  }
}

/** Where to put the anchor when stepping to another zoom level: Month/Quarter/Year keep the date; going back to Days
 *  from a coarser level starts the Days range on the Monday of the anchor's week (so the anchor day is visible). */
export function anchorForZoom(from: Zoom, to: Zoom, anchor: DateKey, focus: DateKey): DateKey {
  if (to === 1) return focus;
  if (to === 2 && from >= 3) return startOfWeek(focus, 1);
  return from <= 2 && to >= 3 ? focus : anchor;
}

/** True when `d` is in the same calendar month as `anchor`. */
export const inMonth = (d: DateKey, anchor: DateKey): boolean => d.slice(0, 7) === anchor.slice(0, 7);
