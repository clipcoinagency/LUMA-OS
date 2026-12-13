// Month and Quarter cells (DESIGN §5.19): the stacked day bar, the fixed-item lines, money markers and the Money-lens
// runway line. Pure: built from DayModel (logic/day.ts) and the money facts of the loaded LifeView.
import { addDays, endOfMonth, type DateKey } from '../../../../lib/util/dates';
import type { DayBlock, DayModel } from '../../logic/day';
import type { Area, Lens, ShowFilter } from '../../types';
import { LIFE_AREAS } from '../../types';

export type BarKind = 'lived' | 'plan';
export interface BarSeg { area: Exclude<Area, 'buffer'>; kind: BarKind; min: number }
export interface DayBar {
  segs: BarSeg[];
  /** the minutes the full bar width stands for: capacity, or more when the day is over */
  scaleMin: number;
  livedMin: number;
  planMin: number;
}

type RealArea = Exclude<Area, 'buffer'>;
const real = (a: Area): a is RealArea => a !== 'buffer';

/** Lived and still-planned minutes per area for one day. Buffers and skipped items are not planned work; a missed
 *  item counts as planned (outline), a running one splits at now. Free timers (unplanned lived time) count as lived. */
export function dayBar(day: DayModel, show: ShowFilter = 'both', nowMin = 0): DayBar {
  const lived = new Map<RealArea, number>(), plan = new Map<RealArea, number>();
  const add = (m: Map<RealArea, number>, a: RealArea, v: number) => { if (v > 0) m.set(a, (m.get(a) ?? 0) + v); };
  for (const b of day.blocks) {
    if (b.state === 'buffer' || b.state === 'skipped' || !real(b.item.area)) continue;
    const dur = Math.max(0, b.end - b.start);
    if (show === 'plan') { add(plan, b.item.area, dur); continue; }
    if (b.state === 'lived') add(lived, b.item.area, dur);
    else if (b.state === 'running') { add(lived, b.item.area, Math.round(dur * b.progress)); add(plan, b.item.area, dur - Math.round(dur * b.progress)); }
    else add(plan, b.item.area, dur);
  }
  if (show !== 'plan') for (const u of day.unplanned) {
    if (!real(u.area)) continue;
    const end = u.end ?? (day.isToday ? Math.max(u.start, nowMin) : u.start);
    add(lived, u.area, Math.max(0, end - u.start));
  }
  if (show === 'lived') plan.clear();
  const segs: BarSeg[] = [];
  for (const a of LIFE_AREAS) {
    const l = lived.get(a) ?? 0, p = plan.get(a) ?? 0;
    if (l > 0) segs.push({ area: a, kind: 'lived', min: l });
    if (p > 0) segs.push({ area: a, kind: 'plan', min: p });
  }
  const livedMin = [...lived.values()].reduce((s, v) => s + v, 0);
  const planMin = [...plan.values()].reduce((s, v) => s + v, 0);
  return { segs, livedMin, planMin, scaleMin: Math.max(day.capacity.capacityMin, livedMin + planMin, 1) };
}

/** Does a lens keep this area at full strength? (Others recede, §5.17.) */
export function lensKeeps(lens: Lens, area: Area): boolean {
  if (lens === 'body') return area === 'body';
  if (lens === 'money') return area === 'money';
  if (lens === 'focus') return area === 'work' || area === 'mind';
  return true;
}

/** The fixed items of a day, for the "13:00 Quarterly review" lines (fixed = not flexible, not buffers/skipped). */
export function fixedLines(day: DayModel, max = 2): { shown: DayBlock[]; more: number } {
  const fixed = day.blocks.filter((b) => !b.item.flexible && b.state !== 'buffer' && b.state !== 'skipped');
  return { shown: fixed.slice(0, max), more: Math.max(0, fixed.length - max) };
}

/** Focus minutes (Focus lens header): lived work/mind time plus what is still planned for it. */
export function focusMin(bar: DayBar): number {
  return bar.segs.filter((s) => s.area === 'work' || s.area === 'mind').reduce((n, s) => n + s.min, 0);
}

export interface MoneyMark { out: { name: string; amountMinor: number }[]; in: { name: string; amountMinor: number }[]; outMinor: number; inMinor: number }

/** Bills due and income on each date (header ▼ / ▲ markers). */
export function moneyMarks(money: { billsDue: { name: string; date: DateKey; amountMinor: number; currency: string }[]; income: { date: DateKey; amountMinor: number; note: string }[]; currency: string } | null | undefined): Map<DateKey, MoneyMark> {
  const out = new Map<DateKey, MoneyMark>();
  if (!money) return out;
  const at = (d: DateKey) => out.get(d) ?? out.set(d, { out: [], in: [], outMinor: 0, inMinor: 0 }).get(d)!;
  for (const b of money.billsDue) {
    if (b.currency !== money.currency) continue;
    const m = at(b.date); m.out.push({ name: b.name, amountMinor: b.amountMinor }); m.outMinor += b.amountMinor;
  }
  for (const i of money.income) { const m = at(i.date); m.in.push({ name: i.note || 'Income', amountMinor: i.amountMinor }); m.inMinor += i.amountMinor; }
  return out;
}

export interface RunwayPoint { date: DateKey; valueMinor: number; billMinor: number; below: boolean }

/** The Money-lens runway (§5.19): what is left to spend at each day's end after the bills still to come, from today to
 *  the end of this month (Life OS only knows this month's income). `availableMinor` is Life OS's forecast figure: income
 *  − spent − saved − bills still due this month, so the line starts at available + those bills and steps down on each
 *  bill's due date, ending at `availableMinor`. Null when Finance has no income this month (nothing honest to draw). */
export function runway(today: DateKey, money: { availableMinor: number | null; billsDue: { date: DateKey; amountMinor: number; currency: string }[]; currency: string } | null | undefined): RunwayPoint[] | null {
  if (!money || money.availableMinor === null) return null;
  const last = endOfMonth(today);
  const bills = money.billsDue.filter((b) => b.currency === money.currency && b.date >= today && b.date <= last);
  let value = money.availableMinor + bills.reduce((s, b) => s + b.amountMinor, 0);
  const out: RunwayPoint[] = [];
  for (let d = today; d <= last; d = addDays(d, 1)) {
    const billMinor = bills.filter((b) => b.date === d).reduce((s, b) => s + b.amountMinor, 0);
    value -= billMinor;
    out.push({ date: d, valueMinor: value, billMinor, below: value < 0 });
  }
  return out;
}

/** Kept % shown on closed days ("82% kept"): the Close record wins, else the day's own diff. */
export function keptOf(day: DayModel, closedKept: number | null | undefined): number | null {
  if (!day.closed) return null;
  if (closedKept !== null && closedKept !== undefined) return closedKept;
  return day.diff.keptPct ?? null;
}
