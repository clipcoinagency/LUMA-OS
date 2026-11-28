// Plan my day: fit your tasks into the free time around your events (time-blocking). Pure maths on minutes since
// midnight — no clock, no storage. The scheduler never moves an event or a task you already gave a time, only places
// untimed tasks into gaps, most important first, and says plainly what does not fit.
import type { CalendarEvent, Priority, Task } from '../db/schema';

export interface Slot { start: number; end: number }
export const DEFAULT_ESTIMATE = 30;            // minutes, for a task with no estimate
export const DEFAULT_EVENT_MIN = 60;           // an event with no end time
export const GRID = 5;                         // blocks start on 5-minute marks

export interface PlanInput {
  nowMin: number;                              // minutes since midnight (use 0 for a future day)
  workStart: number;
  workEnd: number;
  events: Pick<CalendarEvent, 'id' | 'title' | 'startTime' | 'endTime' | 'allDay'>[];
  /** open tasks that belong to this day (due today, or overdue) */
  tasks: Task[];
  day: string;
  breakMin?: number;                           // a small gap after each block
}
export interface Block { taskId: string; start: number; end: number }
export interface Plan {
  blocks: Block[];
  unscheduled: Task[];
  freeMin: number;                             // free time in the window before placing anything
  plannedMin: number;                          // minutes placed + minutes of tasks that were already timed
  windowStart: number;
  windowEnd: number;
}

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };
export const toMin = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return h * 60 + m; };
export const toHM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const estimateOf = (t: Pick<Task, 'estimateMin'>) => (t.estimateMin && t.estimateMin > 0 ? t.estimateMin : DEFAULT_ESTIMATE);
const roundUp = (m: number, g = GRID) => Math.ceil(m / g) * g;

/** Merge overlapping intervals into a sorted, non-overlapping list. */
export function mergeSlots(slots: Slot[]): Slot[] {
  const s = slots.filter((x) => x.end > x.start).sort((a, b) => a.start - b.start);
  const out: Slot[] = [];
  for (const x of s) {
    const last = out[out.length - 1];
    if (last && x.start <= last.end) last.end = Math.max(last.end, x.end); else out.push({ ...x });
  }
  return out;
}

/** What is already taken: timed events, and tasks that already have a time (for as long as their estimate). */
export function busySlots(i: Pick<PlanInput, 'events' | 'tasks' | 'day'>, timedTasks: Task[] = []): Slot[] {
  const ev = i.events.filter((e) => !e.allDay && e.startTime).map((e) => {
    const start = toMin(e.startTime!);
    const end = e.endTime && toMin(e.endTime) > start ? toMin(e.endTime) : start + DEFAULT_EVENT_MIN;
    return { start, end };
  });
  const tk = timedTasks.filter((t) => t.dueTime && t.dueDate === i.day && !t.done).map((t) => ({ start: toMin(t.dueTime!), end: toMin(t.dueTime!) + estimateOf(t) }));
  return mergeSlots([...ev, ...tk]);
}

export function freeSlots(busy: Slot[], from: number, to: number): Slot[] {
  const out: Slot[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.end <= cursor) continue;
    if (b.start >= to) break;
    if (b.start > cursor) out.push({ start: cursor, end: Math.min(b.start, to) });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < to) out.push({ start: cursor, end: to });
  return out;
}

export function autoSchedule(i: PlanInput): Plan {
  const windowStart = Math.max(i.workStart, roundUp(i.nowMin));
  const windowEnd = i.workEnd;
  const open = i.tasks.filter((t) => !t.done);
  const timed = open.filter((t) => t.dueTime && t.dueDate === i.day);
  const untimed = open.filter((t) => !(t.dueTime && t.dueDate === i.day));
  const busy = busySlots(i, timed);
  let free = windowEnd > windowStart ? freeSlots(busy, windowStart, windowEnd) : [];
  const freeMin = free.reduce((n, s) => n + (s.end - s.start), 0);
  const alreadyMin = timed.reduce((n, t) => n + estimateOf(t), 0);

  const order = [...untimed].sort((a, b) =>
    RANK[a.priority] - RANK[b.priority]
    || Number(Boolean(b.dueDate && b.dueDate < i.day)) - Number(Boolean(a.dueDate && a.dueDate < i.day))
    || estimateOf(a) - estimateOf(b)
    || a.createdAt.localeCompare(b.createdAt));

  const blocks: Block[] = [], unscheduled: Task[] = [];
  const gap = i.breakMin ?? 5;
  for (const t of order) {
    const need = estimateOf(t);
    const idx = free.findIndex((s) => roundUp(s.start) + need <= s.end);
    if (idx === -1) { unscheduled.push(t); continue; }
    const s = free[idx]!;
    const start = roundUp(s.start), end = start + need;
    blocks.push({ taskId: t.id, start, end });
    // the rest of this gap, minus a short break, stays available
    const rest: Slot[] = [{ start: end + gap, end: s.end }].filter((x) => x.end > x.start);
    free = [...free.slice(0, idx), ...rest, ...free.slice(idx + 1)];
  }
  blocks.sort((a, b) => a.start - b.start);
  return { blocks, unscheduled, freeMin, plannedMin: alreadyMin + blocks.reduce((n, b) => n + (b.end - b.start), 0), windowStart, windowEnd };
}

/** "3 h 30 min" · "45 min" · "2 h" */
export function durationLabel(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export const ESTIMATE_CHOICES = [15, 30, 45, 60, 90, 120, 180] as const;
