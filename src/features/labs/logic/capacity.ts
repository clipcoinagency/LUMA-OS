// Capacity is a hard rule (synthesis §3.2): planned time vs open time per day, the "over" state, and Fit %.
// Planned time is the UNION of planned intervals (two overlapping blocks never count twice), so a day can
// never read "25h 15m of 24h". Buffers and skipped items are not planned work.
import type { LifeStatus } from '../types';
import { capacityUnder } from './status';
import { mergeSpans, unionMinutes } from './time';

export interface CapItem { start: number | null; end: number | null; buffer?: boolean; skipped?: boolean; flexible?: boolean; allDay?: boolean }
export interface CapLived { start: number; end: number | null }

export interface CapacityInput {
  items: CapItem[];
  lived?: CapLived[];
  /** Capacity before the status (day type or default), minutes. */
  baseMin: number;
  status?: LifeStatus;
  /** "now" in minutes for today; null for other days (past days: everything is in the past; future: nothing is). */
  nowMin?: number | null;
  /** true for days before today */
  past?: boolean;
}

export interface Capacity {
  capacityMin: number;
  plannedMin: number;
  livedMin: number;
  /** planned time still ahead of now (today), all of it for future days, 0 for past days */
  aheadMin: number;
  freeMin: number;
  overMin: number;
  over: boolean;
  /** planned / capacity × 100, rounded (can exceed 100) */
  fitPct: number;
  /** the status that changed capacity, if any (for "6h 00m · Low") */
  reason: LifeStatus | null;
  fixedMin: number;
}

const timed = (i: CapItem): i is CapItem & { start: number; end: number } =>
  !i.allDay && i.start !== null && i.end !== null && i.end > i.start && !i.buffer && !i.skipped;

export function capacity(i: CapacityInput): Capacity {
  const items = i.items.filter(timed);
  const plannedMin = unionMinutes(items);
  const fixedMin = unionMinutes(items.filter((x) => !x.flexible));
  const status = i.status ?? 'active';
  const capacityMin = Math.max(0, capacityUnder(status, i.baseMin, fixedMin));
  const now = i.nowMin ?? null;
  const livedMin = unionMinutes((i.lived ?? []).map((l) => ({ start: l.start, end: l.end ?? now ?? l.start })));
  let aheadMin: number;
  if (i.past) aheadMin = 0;
  else if (now === null) aheadMin = plannedMin;
  else aheadMin = unionMinutes(mergeSpans(items).map((s) => ({ start: Math.max(s.start, now), end: s.end })));
  const overMin = Math.max(0, plannedMin - capacityMin);
  return {
    capacityMin, plannedMin, livedMin, aheadMin, fixedMin,
    freeMin: Math.max(0, capacityMin - plannedMin),
    overMin, over: overMin > 0,
    fitPct: capacityMin > 0 ? Math.round((plannedMin / capacityMin) * 100) : plannedMin > 0 ? 999 : 0,
    reason: status === 'active' ? null : status,
  };
}

/** The Ctrl K consequence line: what the day becomes with one more item of `addMin` minutes. */
export function withExtra(c: Capacity, addMin: number): { plannedMin: number; capacityMin: number; overMin: number; leftMin: number } {
  const planned = c.plannedMin + Math.max(0, addMin);
  return { plannedMin: planned, capacityMin: c.capacityMin, overMin: Math.max(0, planned - c.capacityMin), leftMin: Math.max(0, c.capacityMin - planned) };
}

/** Default capacity from a waking window: half of it (meals, travel, rest and slack take the rest), on the 15-minute grid. */
export function defaultCapacity(wakeMin: number, sleepMin: number): number {
  const w = Math.max(0, sleepMin - wakeMin);
  return Math.round((w * 0.5) / 15) * 15;
}
