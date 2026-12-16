// The Line at Day / Days zoom (DESIGN §5.9–5.13, §5.17, §6.1, §8.2, §8.6): pure helpers for the time grid — the
// visible minute range, the vertical scale, which date a pager step lands on, the range title, lens recession,
// where a dragged card lands (15-minute snap, energy magnet, fixed-block overlap), live capacity while dragging,
// nudge / resize bounds, keyboard order and the spoken description of a block. No DOM, no store.
import { addDays, addMonths, diffDays, startOfWeek, type DateKey } from '../../../../lib/util/dates';
import type { Lens, MItem, Zoom } from '../../types';
import type { BlockState, DayBlock } from '../../logic/day';
import { isHeavy } from '../../logic/areas';
import { isLowEnergySlot, snapToEnergy, type Curve } from '../../logic/energy';
import { clamp, fmtDur, hm, MONTHS_LONG, MONTHS_SHORT, SNAP, unionMinutes, weekdayLong } from '../../logic/time';

export const DAY_PX_PER_HOUR = 96;
export const PHONE_PX_PER_HOUR = 116;
export const DAYS_MIN_PX_PER_HOUR = 36;
export const DAYS_MAX_PX_PER_HOUR = 64;
export const MIN_DAYS = 3;
export const MAX_DAYS = 14;

// ---------------------------------------------------------------- range and scale

/** The minutes the grid shows: the waking window widened to whole hours, and widened again to fit any timed item. */
export function gridRange(wake: number, sleep: number, spans: { start: number; end: number }[] = []): { from: number; to: number } {
  let lo = wake, hi = sleep;
  for (const s of spans) { if (s.end > s.start) { lo = Math.min(lo, s.start); hi = Math.max(hi, s.end); } }
  const from = clamp(Math.floor(lo / 60) * 60, 0, 1380);
  const to = clamp(Math.ceil(hi / 60) * 60, from + 60, 1440);
  return { from, to };
}

/** Days zoom (§3.4): fit the range into the available height, between 36 and 64 px per hour. */
export function fitPxPerHour(availPx: number, from: number, to: number, min = DAYS_MIN_PX_PER_HOUR, max = DAYS_MAX_PX_PER_HOUR): number {
  const hours = Math.max(1, (to - from) / 60);
  if (!(availPx > 0)) return min;
  return clamp(Math.floor((availPx / hours) * 4) / 4, min, max);
}

// ---------------------------------------------------------------- dates shown, paging, titles

/** The first date a Days view of `n` columns shows when it should contain `d`: the Monday for a week or longer,
 *  otherwise the day before (so yesterday's surveyed ground stays in view). */
export function firstForDays(d: DateKey, n: number): DateKey {
  if (n >= 7) return startOfWeek(d, 1);
  return n >= 3 ? addDays(d, -1) : d;
}

/** One pager step (J/K, ←/→, ‹ ›) at a zoom level. */
export function stepAnchor(zoom: Zoom, anchor: DateKey, days: number, dir: 1 | -1): DateKey {
  switch (zoom) {
    case 1: return addDays(anchor, dir);
    case 2: return addDays(anchor, dir * days);
    case 3: return addMonths(anchor, dir);
    case 4: return addMonths(anchor, dir * 3);
    default: return addMonths(anchor, dir * 12);
  }
}

const dn = (d: DateKey) => Number(d.slice(8, 10));
const mi = (d: DateKey) => Number(d.slice(5, 7)) - 1;
const yr = (d: DateKey) => d.slice(0, 4);

/** Toolbar range (§5.17): "14 – 20 December 2026 · 7 days", "Tuesday 15 December 2026", "December 2026"… */
export function rangeTitle(zoom: Zoom, anchor: DateKey, days: number): string {
  if (zoom === 1) return `${weekdayLong(anchor)} ${dn(anchor)} ${MONTHS_LONG[mi(anchor)]} ${yr(anchor)}`;
  if (zoom === 3) return `${MONTHS_LONG[mi(anchor)]} ${yr(anchor)}`;
  if (zoom === 4) {
    const q = Math.floor(mi(anchor) / 3);
    return `Q${q + 1} ${yr(anchor)} · ${MONTHS_SHORT[q * 3]} – ${MONTHS_SHORT[q * 3 + 2]}`;
  }
  if (zoom === 5) return yr(anchor);
  const end = addDays(anchor, days - 1);
  let span: string;
  if (yr(anchor) !== yr(end)) span = `${dn(anchor)} ${MONTHS_SHORT[mi(anchor)]} ${yr(anchor)} – ${dn(end)} ${MONTHS_SHORT[mi(end)]} ${yr(end)}`;
  else if (mi(anchor) !== mi(end)) span = `${dn(anchor)} ${MONTHS_SHORT[mi(anchor)]} – ${dn(end)} ${MONTHS_SHORT[mi(end)]} ${yr(end)}`;
  else span = `${dn(anchor)} – ${dn(end)} ${MONTHS_LONG[mi(end)]} ${yr(end)}`;
  return `${span} · ${days} days`;
}

/** Phone top bar sub-title: "December, week 51". */
export function phoneSubtitle(d: DateKey, isoWeekNo: number): string {
  return `${MONTHS_LONG[mi(d)]}, week ${isoWeekNo}`;
}

/** The seven dates of the phone day ticker (Monday first) around `d`. */
export function tickerWeek(d: DateKey): DateKey[] {
  const mon = startOfWeek(d, 1);
  return Array.from({ length: 7 }, (_, k) => addDays(mon, k));
}

/** Is `d` inside the `n` columns that start at `first`? */
export const inView = (d: DateKey, first: DateKey, n: number): boolean => { const k = diffDays(first, d); return k >= 0 && k < n; };

// ---------------------------------------------------------------- lenses (§5.17) and the Show filter (§5.9)

const DEEP = /\b(deep|focus|write|writing|study|draft|design|build|code|research)\b/i;
/** A deep-work block for the Focus lens: a focus session, or ≥ 45m of Work/Mind whose title says deep work. */
export const isDeepWork = (it: Pick<MItem, 'title' | 'area' | 'sourceKind'>, durMin: number): boolean =>
  it.sourceKind === 'focus' || ((it.area === 'work' || it.area === 'mind') && (DEEP.test(it.title) || durMin >= 90));

/** Does a block keep its full style under `lens`? (Everything else recedes.) */
export function keepsFull(lens: Lens, it: Pick<MItem, 'title' | 'area' | 'sourceKind'>, durMin: number): boolean {
  if (lens === 'time') return true;
  if (lens === 'money') return it.area === 'money';
  if (lens === 'body') return it.area === 'body' || it.sourceKind === 'workout' || it.sourceKind === 'habit';
  return isDeepWork(it, durMin);
}

export type ShowMode = 'plan' | 'lived' | 'both';
/** Which blocks the Show filter keeps. Plan: no lived fills (the snapshot is drawn instead). Lived: no future outlines. */
export function showsBlock(mode: ShowMode, state: BlockState): boolean {
  if (mode === 'both') return true;
  if (mode === 'plan') return state === 'ahead-fixed' || state === 'ahead-flexible' || state === 'buffer' || state === 'skipped' || state === 'missed';
  return state === 'lived' || state === 'running' || (state === 'buffer');
}

/** Focus lens header figure: deep-work minutes planned that day (union, so overlaps count once). */
export function focusMinutes(blocks: Pick<DayBlock, 'item' | 'start' | 'end' | 'state'>[]): number {
  return unionMinutes(blocks.filter((b) => b.state !== 'skipped' && isDeepWork(b.item, b.end - b.start)).map((b) => ({ start: b.start, end: b.end })));
}

// ---------------------------------------------------------------- dragging and landing (§8.6)

export interface Obstacle { id: string; title: string; start: number; end: number; flexible: boolean }

export interface LandingIn {
  /** the snapped start under the pointer */
  start: number;
  dur: number;
  from: number;
  to: number;
  /** blocks already on that day (the dragged item itself is skipped by id) */
  obstacles: Obstacle[];
  excludeId?: string | null;
  /** the dragged thing is flexible (Shelf items and flexible blocks) */
  flexible: boolean;
  curve: Curve;
  area: MItem['area'];
}
export interface Landing {
  /** where it lands if dropped now */
  start: number;
  end: number;
  /** where the shadow is drawn (equals start unless it sits over a fixed block) */
  shownStart: number;
  /** the fixed block it overlaps: drop places it immediately after (§8.6 step 7) */
  overlap: { title: string; end: number } | null;
  /** heavy work in a learned low-energy slot (§5.9) */
  low: boolean;
}

/** A landing as a day column draws it (plus the lifted card's words and grab offset). */
export interface ColumnLanding extends Landing { title: string; area: MItem['area']; dur: number; /** the lifted card's top inside the column (px); null = at the landing (keyboard placement) */ cardY: number | null; from: 'shelf' | 'item' }

/** Where a card lands: clamp to the grid, prefer a higher-energy start inside the same free stretch (a gentle
 *  magnet, never across a fixed block), and push past a fixed block it would overlap. */
export function landingFor(i: LandingIn): Landing {
  const dur = Math.max(SNAP, i.dur);
  const maxStart = Math.max(i.from, i.to - dur);
  let start = clamp(Math.round(i.start / SNAP) * SNAP, i.from, maxStart);
  const fixed = i.obstacles.filter((o) => o.id !== i.excludeId && !o.flexible && o.end > o.start).sort((a, b) => a.start - b.start);
  const hit = fixed.find((o) => o.start < start + dur && o.end > start);
  if (hit) {
    let after = Math.ceil(hit.end / SNAP) * SNAP;
    // chain past back-to-back fixed blocks
    for (const o of fixed) if (o.start < after + dur && o.end > after) after = Math.ceil(o.end / SNAP) * SNAP;
    const end = Math.min(1440, after + dur);
    return { start: after, end, shownStart: start, overlap: { title: hit.title, end: hit.end }, low: isHeavy(i.area, dur) && isLowEnergySlot(i.curve, after, end) };
  }
  // the free stretch around `start` (between fixed neighbours) bounds the energy magnet
  const before = fixed.filter((o) => o.end <= start).pop();
  const next = fixed.find((o) => o.start >= start + dur);
  const gapStart = Math.max(i.from, before?.end ?? i.from), gapEnd = Math.min(i.to, next?.start ?? i.to);
  if (i.flexible) start = snapToEnergy(i.curve, start, dur, gapStart, gapEnd);
  return { start, end: start + dur, shownStart: start, overlap: null, low: isHeavy(i.area, dur) && isLowEnergySlot(i.curve, start, start + dur) };
}

/** Planned minutes on a day if `add` were placed there and `excludeId` taken away (the live header while dragging,
 *  §8.6 step 5). Spans are the day's countable blocks (no buffers, no skipped). */
export function projectedPlanned(spans: { id: string; start: number; end: number }[], excludeId: string | null, add: { start: number; end: number } | null): number {
  const keep = spans.filter((s) => s.id !== excludeId).map((s) => ({ start: s.start, end: s.end }));
  if (add) keep.push(add);
  return unionMinutes(keep);
}

/** Nudge ([ ]) or resize (Shift+[ ]) by `delta` minutes, keeping the block inside the day and at least 15m long. */
export function nudge(start: number, end: number, delta: number): { start: number; end: number } {
  const dur = end - start;
  const s = clamp(start + delta, 0, 1440 - dur);
  return { start: s, end: s + dur };
}
export function resizeEnd(start: number, end: number, delta: number): { start: number; end: number } {
  return { start, end: clamp(end + delta, start + SNAP, 1440) };
}
export function resizeStart(start: number, end: number, delta: number): { start: number; end: number } {
  return { start: clamp(start + delta, 0, end - SNAP), end };
}

/** Snapped minute at a pixel offset inside the column. */
export const minuteAt = (offsetPx: number, from: number, pxPerMin: number): number => Math.round((from + offsetPx / pxPerMin) / SNAP) * SNAP;

// ---------------------------------------------------------------- keyboard order (↑/↓) and words

/** Ids in time order across the visible days (date, then start). */
export function timeOrder(days: { date: DateKey; blocks: { item: { id: string }; start: number }[] }[]): string[] {
  return days.slice().sort((a, b) => a.date.localeCompare(b.date)).flatMap((d) => d.blocks.slice().sort((a, b) => a.start - b.start).map((b) => b.item.id));
}
/** The id after/before `cur` in `order` (first/last when nothing is selected). */
export function stepSelection(order: string[], cur: string | null, dir: 1 | -1): string | null {
  if (!order.length) return null;
  const i = cur ? order.indexOf(cur) : -1;
  if (i === -1) return dir === 1 ? order[0]! : order[order.length - 1]!;
  return order[clamp(i + dir, 0, order.length - 1)]!;
}

const STATE_WORD: Record<BlockState, string> = {
  lived: 'lived', running: 'running', 'ahead-fixed': 'fixed', 'ahead-flexible': 'flexible', buffer: 'buffer', skipped: 'skipped', missed: 'not recorded',
};
const minutesWords = (m: number) => { const h = Math.floor(Math.abs(m) / 60), r = Math.round(Math.abs(m) % 60); return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', r ? `${r} minute${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ') || '0 minutes'; };

/** §9: "Deep work, 09:50 to 11:30, running, 20 minutes late, 50 minutes left". */
export function blockAria(b: Pick<DayBlock, 'item' | 'state' | 'start' | 'end' | 'drift' | 'overrun'>, nowMin: number): string {
  const parts = [b.item.title, `${hm(b.start)} to ${hm(b.end)}`, STATE_WORD[b.state]];
  if (b.drift !== null && b.drift !== 0) parts.push(`${minutesWords(b.drift)} ${b.drift > 0 ? 'late' : 'early'}`);
  if (b.overrun !== null && b.overrun > 0) parts.push(`ran ${minutesWords(b.overrun)} over`);
  if (b.state === 'running') parts.push(`${minutesWords(Math.max(0, b.end - nowMin))} left`);
  return parts.join(', ');
}

/** The drift chip text (§5.9): "20m late" on a running block, "+20" / "−10" for a start drift, "+45" for an overrun. */
export function driftChip(b: Pick<DayBlock, 'state' | 'drift' | 'overrun'>): string | null {
  if (b.overrun !== null && b.overrun > 0) return `+${Math.round(b.overrun)}`;
  if (b.drift === null || b.drift === 0) return null;
  if (b.state === 'running' && b.drift > 0) return `${Math.round(b.drift)}m late`;
  return b.drift > 0 ? `+${Math.round(b.drift)}` : `−${Math.round(-b.drift)}`;
}

/** "day becomes 7h 30m of 8h 05m" (status bar while dragging) — and whether that is over. */
export function becomes(plannedMin: number, capacityMin: number): { text: string; over: boolean; overMin: number } {
  const overMin = Math.max(0, plannedMin - capacityMin);
  return { text: `day becomes ${fmtDur(plannedMin)} of ${fmtDur(capacityMin)}`, over: overMin > 0, overMin };
}

/** Energy level words for the Inspector. */
export const ENERGY_WORD = ['', 'Dip', 'Low', 'Steady', 'High', 'Peak'] as const;

// ---------------------------------------------------------------- points, gaps, phone, scrolling

/** Reminders and other things with a start but no end are drawn as pins at their start (§5.12). They are not
 *  planned work (no capacity), so they come from the day's `untimed` list. */
export function pointBlocks(untimed: MItem[], nowMin: number, when: { isToday: boolean; isPast: boolean; closed: boolean }): DayBlock[] {
  return untimed.filter((it) => !it.allDay && it.start !== null && (it.end === null || it.end <= it.start)).map((it) => {
    const start = it.start!;
    const passed = when.isPast || (when.isToday && start <= nowMin);
    const state: BlockState = it.done || passed ? 'lived' : 'ahead-fixed';
    return { item: it, state, start, end: start + 5, lived: null, progress: state === 'lived' ? 1 : 0, drift: null, overrun: null, bracket: null, added: false, pressed: when.closed && state === 'lived', assumed: passed && !it.done };
  });
}

/** Things on the day with no time at all (all-day events, tasks due with no time). Money items show in the header. */
export const untimedStrip = (untimed: MItem[]): MItem[] => untimed.filter((it) => it.area !== 'money' && (it.allDay || it.start === null));

/** "45 min free" under an hour, "1h 30m free" above (§5.10). */
export const gapLabel = (min: number): string => (min < 60 ? `${Math.round(min)} min free` : `${fmtDur(min)} free`);

/** The date the phone shows (one column): the anchor at Day zoom; at Days zoom today if it is in the range. */
export function phoneDate(zoom: Zoom, anchor: DateKey, today: DateKey, n: number): DateKey {
  if (zoom === 1) return anchor;
  return inView(today, anchor, n) ? today : anchor;
}

/** Auto-scroll while dragging near the grid's top or bottom edge (§8.9): px per second, negative = up. */
export function edgeScrollSpeed(y: number, top: number, bottom: number, edge = 48, max = 600): number {
  if (y < top + edge) return -max * clamp((top + edge - y) / edge, 0, 1);
  if (y > bottom - edge) return max * clamp((y - (bottom - edge)) / edge, 0, 1);
  return 0;
}

/** A horizontal swipe on the day grid (§8.9): −1 previous day, +1 next day, 0 not a swipe. */
export function swipeDir(dx: number, dy: number, min = 56): -1 | 0 | 1 {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.6) return 0;
  return dx < 0 ? 1 : -1;
}

/** Monday-first weeks covering the month of `d` (the Day zoom's mini calendar). */
export function monthGrid(d: DateKey): DateKey[][] {
  const first = `${d.slice(0, 7)}-01` as DateKey;
  const rows: DateKey[][] = [];
  for (let w = startOfWeek(first, 1); w.slice(0, 7) <= d.slice(0, 7); w = addDays(w, 7)) rows.push(Array.from({ length: 7 }, (_, k) => addDays(w, k)));
  return rows;
}

/** Where the grid should scroll on first show: now a third of the way down (today in view), else the first block. */
export function initialScrollMin(opts: { todayInView: boolean; nowMin: number; firstStart: number | null; from: number; to: number; viewMin: number }): number {
  const { from, to, viewMin } = opts;
  const target = opts.todayInView ? opts.nowMin - viewMin / 3 : (opts.firstStart ?? from) - 30;
  return clamp(target, from, Math.max(from, to - viewMin));
}

/** Projected minutes for a day header while dragging: the target day gains the landing, the source day loses the
 *  dragged block. Null when the day is not involved. */
export function headerProjection(date: DateKey, spans: { id: string; start: number; end: number }[], drag: { itemId: string | null; fromDate: DateKey | null; to: { date: DateKey; start: number; end: number } | null }): number | null {
  const isTarget = drag.to?.date === date, isSource = drag.fromDate === date && !!drag.itemId;
  if (!isTarget && !isSource) return null;
  return projectedPlanned(spans, isSource ? drag.itemId : null, isTarget ? { start: drag.to!.start, end: drag.to!.end } : null);
}

/** The energy relief as a smooth vertical wave (GLASS.md §10.4, drawn down the gutter / the Day band): one point at
 *  the middle of each step, joined by cubic curves with vertical tangents, so the edge never overshoots the levels.
 *  `xOf(level)` is the wave's x for a level; `base` is the x the fill closes back to. Returns the closed fill path and
 *  the open crest path (empty strings when there are no steps). */
export function reliefWave(steps: { start: number; end: number; level: number }[], y: (m: number) => number, xOf: (level: number) => number, base: number): { fill: string; crest: string } {
  if (!steps.length) return { fill: '', crest: '' };
  const f = (n: number) => Math.round(n * 10) / 10;
  const first = steps[0]!, last = steps[steps.length - 1]!;
  const pts: [number, number][] = [[xOf(first.level), y(first.start)], ...steps.map((s) => [xOf(s.level), y((s.start + s.end) / 2)] as [number, number]), [xOf(last.level), y(last.end)]];
  let crest = `M${f(pts[0]![0])},${f(pts[0]![1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!, my = (y0 + y1) / 2;
    crest += ` C${f(x0)},${f(my)} ${f(x1)},${f(my)} ${f(x1)},${f(y1)}`;
  }
  const fill = `M${f(base)},${f(pts[0]![1])} L${crest.slice(1)} L${f(base)},${f(pts[pts.length - 1]![1])} Z`;
  return { fill, crest };
}
