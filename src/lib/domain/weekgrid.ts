// The week view's maths: which days, which items go in which day, how overlapping items share the width, and
// which hours the grid needs to show. Pure — no storage, no clock.
import { addDays, startOfWeek, type DateKey } from '../util/dates';
import type { CalendarEvent, Task } from '../db/schema';
import { DEFAULT_ESTIMATE, DEFAULT_EVENT_MIN, estimateOf, toMin } from './dayplan';

export interface GridItem {
  id: string;
  kind: 'event' | 'task';
  title: string;
  date: DateKey;
  startMin: number;
  endMin: number;
  color?: string;
  done?: boolean;
}
export interface PlacedItem extends GridItem { lane: number; lanes: number }

export const weekDays = (day: DateKey, weekStartsOn: 0 | 1): DateKey[] => {
  const s = startOfWeek(day, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};

/** Timed events and timed tasks as grid items; all-day events and tasks without a time are not on the grid. */
export function toGridItems(events: Pick<CalendarEvent, 'id' | 'title' | 'date' | 'startTime' | 'endTime' | 'allDay' | 'color'>[], tasks: Pick<Task, 'id' | 'title' | 'dueDate' | 'dueTime' | 'estimateMin' | 'done'>[]): GridItem[] {
  const out: GridItem[] = [];
  for (const e of events) {
    if (e.allDay || !e.startTime) continue;
    const startMin = toMin(e.startTime);
    const endMin = e.endTime && toMin(e.endTime) > startMin ? toMin(e.endTime) : startMin + DEFAULT_EVENT_MIN;
    out.push({ id: e.id, kind: 'event', title: e.title, date: e.date, startMin, endMin: Math.min(endMin, 24 * 60), color: e.color });
  }
  for (const t of tasks) {
    if (!t.dueDate || !t.dueTime) continue;
    const startMin = toMin(t.dueTime);
    out.push({ id: t.id, kind: 'task', title: t.title, date: t.dueDate, startMin, endMin: Math.min(startMin + (t.estimateMin ? estimateOf(t) : DEFAULT_ESTIMATE), 24 * 60), done: t.done });
  }
  return out;
}

/** Items that overlap in time share the column width in lanes. */
export function placeDay(items: GridItem[]): PlacedItem[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const laneEnds: number[] = [];
  const placed = sorted.map((it) => {
    const end = Math.max(it.endMin, it.startMin + 20);       // a very short item still gets a tappable block
    let lane = laneEnds.findIndex((x) => x <= it.startMin);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(end); } else laneEnds[lane] = end;
    return { it, lane, end };
  });
  return placed.map(({ it, lane, end }) => ({ ...it, lane, lanes: Math.max(1, ...placed.filter((o) => o.it.startMin < end && o.end > it.startMin).map((o) => o.lane + 1)) }));
}

/** The hours the grid shows: at least 8 to 18, stretched to include everything on the week (an hour of margin). */
export function gridHours(items: GridItem[], minStart = 8, minEnd = 18): { start: number; end: number } {
  let start = minStart, end = minEnd;
  for (const i of items) {
    start = Math.min(start, Math.floor(i.startMin / 60));
    end = Math.max(end, Math.ceil(i.endMin / 60));
  }
  return { start: Math.max(0, start), end: Math.min(24, end) };
}

/** Minutes since midnight for a click `fraction` (0–1) of the way down a column covering [start, end) hours, snapped to 15 minutes. */
export function minutesAt(fraction: number, startHour: number, endHour: number): number {
  const f = Math.max(0, Math.min(1, fraction));
  const raw = startHour * 60 + f * (endHour - startHour) * 60;
  return Math.min(24 * 60 - 15, Math.round(raw / 15) * 15);
}
