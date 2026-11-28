// "Right now": the single most useful thing to look at this minute — the next event if it is close, otherwise
// the one task worth doing next, otherwise a clear day (or a gentle nudge to close it). Pure and honest: every
// line is computed from real records; nothing is invented.
import { addDays, type DateKey } from '../util/dates';
import { getRange } from '../db/idb';
import type { CalendarEvent, Priority, Task } from '../db/schema';
import { listTasks, splitToday } from './tasks';

export interface NowInput {
  day: DateKey;
  minutes: number;                 // minutes since local midnight
  tasksOn: boolean;
  overdue: Task[];
  today: Task[];
  doneToday: number;
  events: Pick<CalendarEvent, 'id' | 'title' | 'startTime' | 'allDay'>[];   // today's events
}

export type NowKind = 'event' | 'task' | 'closing' | 'clear';
export interface NowCardData {
  kind: NowKind;
  eyebrow: string;
  title: string;
  sub: string;
  chip?: string;
  tone: 'accent' | 'warn' | 'calm';
  taskId?: string;
  doneToday: number;
  openCount: number;
}

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };
export const toMin = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return h * 60 + m; };
export function untilLabel(mins: number): string {
  if (mins <= 0) return 'now';
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `in ${h} h ${m} min` : `in ${h} h`;
}
function clock(hm: string): string {
  const [h = 0, m = 0] = hm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
const lateLabel = (task: Task, day: DateKey) => {
  if (!task.dueDate || task.dueDate >= day) return '';
  const n = Math.round((new Date(day + 'T00:00').getTime() - new Date(task.dueDate + 'T00:00').getTime()) / 86_400_000);
  return n === 1 ? '1 day late' : `${n} days late`;
};

/** The task to do next: something timed that is due about now, else highest priority, overdue ahead of today. */
export function pickTask(i: NowInput): Task | null {
  const open = [...i.overdue, ...i.today].filter((t) => !t.done);
  if (!open.length) return null;
  const soon = open.filter((t) => t.dueDate === i.day && t.dueTime && toMin(t.dueTime) >= i.minutes - 30 && toMin(t.dueTime) <= i.minutes + 120).sort((a, b) => toMin(a.dueTime!) - toMin(b.dueTime!));
  if (soon[0]) return soon[0];
  return [...open].sort((a, b) => RANK[a.priority] - RANK[b.priority] || Number(Boolean(b.dueDate && b.dueDate < i.day)) - Number(Boolean(a.dueDate && a.dueDate < i.day)) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.createdAt.localeCompare(b.createdAt))[0]!;
}

export function buildNowCard(i: NowInput): NowCardData {
  const openCount = i.overdue.filter((t) => !t.done).length + i.today.filter((t) => !t.done).length;
  const base = { doneToday: i.doneToday, openCount };

  const next = i.events.filter((e) => !e.allDay && e.startTime && toMin(e.startTime) >= i.minutes).sort((a, b) => toMin(a.startTime!) - toMin(b.startTime!))[0];
  const away = next ? toMin(next.startTime!) - i.minutes : null;
  if (next && away !== null && away <= 90) {
    return { ...base, kind: 'event', eyebrow: 'Up next', title: next.title, sub: `Starts at ${clock(next.startTime!)}.`, chip: untilLabel(away), tone: away <= 15 ? 'warn' : 'accent' };
  }

  if (i.tasksOn) {
    const t = pickTask(i);
    if (t) {
      const late = lateLabel(t, i.day);
      const chip = late || (t.dueTime && t.dueDate === i.day ? `due ${clock(t.dueTime)}` : t.priority !== 'none' ? `${t.priority} priority` : undefined);
      const more = openCount - 1;
      return { ...base, kind: 'task', eyebrow: 'Do this next', title: t.title, sub: more > 0 ? `Then ${more} more ${more === 1 ? 'thing' : 'things'} on your list.` : 'The last thing on your list.', chip, tone: late ? 'warn' : 'accent', taskId: t.id };
    }
  }
  if (i.minutes >= 19 * 60) return { ...base, kind: 'closing', eyebrow: 'Evening', title: i.doneToday > 0 ? `You finished ${i.doneToday} ${i.doneToday === 1 ? 'task' : 'tasks'} today.` : 'The day is winding down.', sub: 'Take five quiet minutes to close it.', tone: 'calm' };
  if (next) return { ...base, kind: 'event', eyebrow: 'Later today', title: next.title, sub: `Starts at ${clock(next.startTime!)}.`, chip: untilLabel(away!), tone: 'calm' };
  return { ...base, kind: 'clear', eyebrow: 'All clear', title: i.doneToday > 0 ? 'Everything for today is done.' : 'Nothing is due right now.', sub: 'Capture something, plan tomorrow, or enjoy the space.', tone: 'calm' };
}

export async function loadNowInput(day: DateKey, minutes: number, tasksOn: boolean, calendarOn: boolean): Promise<NowInput> {
  const [tasks, events] = await Promise.all([
    tasksOn ? listTasks() : Promise.resolve([] as Task[]),
    calendarOn ? getRange('events', 'by_date', day, day) : Promise.resolve([] as CalendarEvent[]),
  ]);
  const split = splitToday(tasks, day);
  return { day, minutes, tasksOn, overdue: split.overdue, today: split.today, doneToday: split.doneToday.length, events: events.map((e) => ({ id: e.id, title: e.title, startTime: e.startTime, allDay: e.allDay })) };
}

export const tomorrowOf = (day: DateKey) => addDays(day, 1);
