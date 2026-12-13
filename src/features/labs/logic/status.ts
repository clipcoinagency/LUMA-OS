// Life status (DESIGN.md §5.27): a status instead of a streak. It carries forward from the day it was set.
import { addDays, diffDays, type DateKey } from '../../../lib/util/dates';
import type { LifeStatus, RhythmDay } from '../types';

export const STATUS_LABEL: Record<LifeStatus, string> = { active: 'Active', low: 'Low', sick: 'Sick', away: 'Away', rest: 'Rest week' };
export const STATUS_EFFECT: Record<LifeStatus, string> = {
  active: 'Normal capacity',
  low: 'Capacity −25%, overdue counts hidden',
  sick: 'Capacity 2h, habits paused, nothing is overdue',
  away: 'Fixed items only, habits paused',
  rest: 'Capacity −40% for 7 days, goals softened',
};
/** Rest week ends by itself after this many days. */
export const REST_DAYS = 7;

/** The status in force on `date`: the latest record on or before it that set one (Rest week expires after 7 days). */
export function effectiveStatus(date: DateKey, days: Pick<RhythmDay, 'date' | 'status'>[]): { status: LifeStatus; since: DateKey | null } {
  let best: { status: LifeStatus; since: DateKey } | null = null;
  for (const d of days) {
    if (!d.status || d.date > date) continue;
    if (!best || d.date > best.since) best = { status: d.status, since: d.date };
  }
  if (!best) return { status: 'active', since: null };
  if (best.status === 'rest' && diffDays(best.since, date) >= REST_DAYS) return { status: 'active', since: addDays(best.since, REST_DAYS) };
  return best;
}

/** Capacity under a status. `fixedMin` = minutes of fixed items that day (what "Away" keeps). */
export function capacityUnder(status: LifeStatus, baseMin: number, fixedMin = 0): number {
  switch (status) {
    case 'active': return baseMin;
    case 'low': return Math.round(baseMin * 0.75);
    case 'sick': return Math.min(baseMin, 120);
    case 'away': return Math.min(baseMin, fixedMin);
    case 'rest': return Math.round(baseMin * 0.6);
  }
}

/** Habits are paused (no "not done" marks) under these statuses. */
export const habitsPaused = (s: LifeStatus): boolean => s === 'sick' || s === 'away';
/** Overdue counts are hidden under these statuses. */
export const overdueHidden = (s: LifeStatus): boolean => s === 'low' || s === 'sick';
