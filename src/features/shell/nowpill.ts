// The Glass phone's "Now" pill: one line about this minute, computed from real records only.
//   1. a timed block running now (an event, or a task with a due time + its estimate) → "Now", progress, time left
//   2. else the next timed block later today                                           → "Next", "in 25 min"
//   3. else the task worth doing next (domain/nowcard's pick)                         → "Next", no clock
//   4. else, in the evening                                                           → "Close the day"
//   5. else nothing (the pill hides itself)
import type { CalendarEvent, Task } from '../../lib/db/schema';
import type { DateKey } from '../../lib/util/dates';
import { pickTask, toMin } from '../../lib/domain/nowcard';
import { estimateOf } from '../../lib/domain/dayplan';
import { timeLabel } from '../../lib/domain/home';

export type NowPillKind = 'now' | 'next' | 'todo' | 'evening';
export interface NowPillData {
  kind: NowPillKind;
  title: string;
  /** 0..1 through the current block (0 for anything that has not started) */
  progress: number;
  /** short clock text: "33m left", "in 25m", "19:30" — or '' */
  time: string;
  /** the same, spelled out for screen readers */
  timeLong: string;
  /** the small line beside "Now" / "Next": "till 7:30 PM", "at 6:00 PM", "any time today" */
  detail: string;
  color: string;
  taskId?: string;
  eventId?: string;
}

interface Block { title: string; start: number; end: number; color: string; taskId?: string; eventId?: string }

const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const short = (m: number) => (m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`);
const long = (m: number) => (m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} minutes` : ''}`);

export function buildNowPill(i: {
  day: DateKey; minutes: number; tasks: Task[]; events: Pick<CalendarEvent, 'id' | 'title' | 'startTime' | 'endTime' | 'allDay' | 'color'>[];
}): NowPillData | null {
  const open = i.tasks.filter((t) => !t.done);
  const blocks: Block[] = [];
  for (const e of i.events) {
    if (e.allDay || !e.startTime) continue;
    const s = toMin(e.startTime);
    const end = e.endTime && toMin(e.endTime) > s ? toMin(e.endTime) : s + 60;
    blocks.push({ title: e.title, start: s, end, color: e.color || 'var(--mod-calendar)', eventId: e.id });
  }
  for (const t of open) {
    if (t.dueDate !== i.day || !t.dueTime) continue;
    const s = toMin(t.dueTime);
    blocks.push({ title: t.title, start: s, end: s + estimateOf(t), color: 'var(--mod-tasks)', taskId: t.id });
  }
  blocks.sort((a, b) => a.start - b.start || a.end - b.end);

  const cur = blocks.find((b) => b.start <= i.minutes && i.minutes < b.end);
  if (cur) {
    const left = Math.max(1, cur.end - i.minutes);
    return { kind: 'now', title: cur.title, progress: (i.minutes - cur.start) / (cur.end - cur.start), time: `${short(left)} left`, timeLong: `${long(left)} left`, detail: `till ${timeLabel(hm(cur.end))}`, color: cur.color, taskId: cur.taskId, eventId: cur.eventId };
  }
  const next = blocks.find((b) => b.start > i.minutes);
  if (next) {
    const away = next.start - i.minutes;
    return { kind: 'next', title: next.title, progress: 0, time: `in ${short(away)}`, timeLong: `in ${long(away)}`, detail: `at ${timeLabel(hm(next.start))}`, color: next.color, taskId: next.taskId, eventId: next.eventId };
  }
  const overdue = open.filter((t) => t.dueDate !== null && t.dueDate < i.day);
  const today = open.filter((t) => t.dueDate === i.day || (t.dueDate === null && t.createdOn === i.day));
  const t = pickTask({ day: i.day, minutes: i.minutes, tasksOn: true, overdue, today, doneToday: 0, events: [] });
  if (t) return { kind: 'todo', title: t.title, progress: 0, time: '', timeLong: '', detail: t.dueDate !== null && t.dueDate < i.day ? 'from an earlier day' : 'any time today', color: 'var(--mod-tasks)', taskId: t.id };
  if (i.minutes >= 19 * 60) return { kind: 'evening', title: 'Close the day', progress: 0, time: '', timeLong: '', detail: 'nothing else on the clock', color: 'var(--mod-reset)' };
  return null;
}
