// Review: routing, carry targets and the week review's pure helpers (DESIGN §5.26). Unit-tested in labs-review.test.ts.
import { addDays, diffDays, isDateKey, startOfWeek, weekday, type DateKey } from '../../../lib/util/dates';
import type { LifeStatus } from '../types';
import { LIFE_STATUSES } from '../types';
import type { CarryRow } from './close';
import { weekdayShort } from '../logic/time';

export type ReviewView = 'day' | 'week' | 'rhythm';
export interface ReviewRoute { view: ReviewView; date: DateKey; weekStart: DateKey }

/** #/labs/review/<arg>:
 *    (none)            Close today, or the Week review on Sundays (§5.26 "default Week on Sundays")
 *    day               Close today
 *    YYYY-MM-DD        Close for that day
 *    week              the week review for this week (Monday weeks)
 *    week-YYYY-MM-DD   the week review for the week that holds that date
 *    rhythm            Rhythm and Life status */
export function parseReviewArg(arg: string | undefined, today: DateKey): ReviewRoute {
  const wk = (d: DateKey) => startOfWeek(d, 1);
  if (arg === 'rhythm') return { view: 'rhythm', date: today, weekStart: wk(today) };
  if (arg === 'week') return { view: 'week', date: today, weekStart: wk(today) };
  if (arg?.startsWith('week-') && isDateKey(arg.slice(5))) {
    const d = arg.slice(5) as DateKey;
    return { view: 'week', date: d, weekStart: wk(d) };
  }
  if (arg && isDateKey(arg)) return { view: 'day', date: arg, weekStart: wk(arg) };
  if (arg === undefined && weekday(today) === 0) return { view: 'week', date: today, weekStart: wk(today) };
  return { view: 'day', date: today, weekStart: wk(today) };
}

/** The route arg for a view (the inverse of parseReviewArg; today's Close and this week use the short forms). */
export function reviewArg(view: ReviewView, date: DateKey, today: DateKey): string {
  if (view === 'rhythm') return 'rhythm';
  if (view === 'week') return startOfWeek(date, 1) === startOfWeek(today, 1) ? 'week' : `week-${startOfWeek(date, 1)}`;
  return date === today ? 'day' : date;
}

/** Where carried items go and what the first choice is called: the day after `date`, but never a day already past
 *  (closing yesterday today carries into today). */
export function carryTarget(date: DateKey, today: DateKey): { date: DateKey; label: string } {
  const next = addDays(date, 1);
  const t = next < today ? today : next;
  return { date: t, label: dayWord(t, today) };
}

/** "Today", "Tomorrow" or "Wed". */
export function dayWord(d: DateKey, today: DateKey): string {
  if (d === today) return 'Today';
  if (d === addDays(today, 1)) return 'Tomorrow';
  if (d === addDays(today, -1)) return 'Yesterday';
  return weekdayShort(d);
}

/** Carry into next week: the unfinished items of the week's days up to today (missed, skipped, untimed tasks; things
 *  still ahead only for today), each item once (its latest day wins). */
export function weekCarry(days: { date: DateKey; rows: CarryRow[] }[], today: DateKey): CarryRow[] {
  const byId = new Map<string, CarryRow>();
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.date > today) continue;
    for (const r of d.rows) {
      if (r.why === 'ahead' && d.date !== today) continue;
      byId.set(r.item.id, r);
    }
  }
  return [...byId.values()];
}

/** Days per Life status over some days ("Active 5 · Low 2"), in the fixed status order, zero counts left out. */
export function statusCounts(statuses: LifeStatus[]): { status: LifeStatus; days: number }[] {
  return LIFE_STATUSES.map((s) => ({ status: s, days: statuses.filter((x) => x === s).length })).filter((c) => c.days > 0);
}

/** The week masthead sentence (template, never AI). */
export function weekHeadline(i: { keptPct: number | null; best: { date: DateKey; pct: number } | null; closedDays: number; lowDays: number; plannedMin: number; livedMin: number }, fmtDur: (m: number) => string): { lead: string; rest: string } {
  const closed = i.closedDays ? ` ${i.closedDays} of 7 days closed.` : '';
  const gentle = i.lowDays ? ` ${i.lowDays} ${i.lowDays === 1 ? 'day ran' : 'days ran'} on lower capacity; no streaks were broken.` : '';
  if (i.keptPct === null) {
    if (i.livedMin > 0) return { lead: 'No plan was set this week.', rest: ` ${fmtDur(i.livedMin)} lived.${closed}${gentle}` };
    return { lead: 'A blank week.', rest: ' Nothing was planned or lived yet.' };
  }
  const best = i.best ? ` Best kept day: ${weekdayShort(i.best.date)} ${i.best.pct}%.` : '';
  return { lead: `You kept ${i.keptPct}% of the week's plan.`, rest: `${best}${closed}${gentle}` };
}

/** Slice of a 30-day (or longer) proof row that covers `dates` (oldest → newest ending `today`). null = out of range. */
export function proofSlice(days: boolean[], today: DateKey, dates: DateKey[]): (boolean | null)[] {
  return dates.map((d) => {
    const back = diffDays(d, today);
    if (back < 0) return null;                 // future
    const i = days.length - 1 - back;
    return i >= 0 ? days[i]! : null;
  });
}
