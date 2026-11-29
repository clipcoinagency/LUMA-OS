// The "widget snapshot": one small, display-ready summary of the user's day. Every widget surface reads this —
// the Android home-screen widget, the Windows widgets board, the desktop pop-out — so none of them needs any app logic.
// It is built from the user's own records only, contains plain strings, and never leaves the device.
import type { Task } from '../db/schema';
import type { DateKey } from '../util/dates';
import type { HomeSnapshot } from './home';
import { buildNowCard, pickTask, toMin, untilLabel, type NowInput, type NowKind } from './nowcard';

export interface WidgetTask { title: string; when?: string; late?: boolean; priority: 'high' | 'medium' | 'low' | 'none' }
export interface WidgetSnapshot {
  v: 1;
  updatedAt: string;
  day: DateKey;
  next: { kind: NowKind; eyebrow: string; title: string; sub: string; chip?: string };
  tasks: WidgetTask[];
  counts: { open: number; done: number; overdue: number };
  events: { title: string; at: string }[];
  habits: { done: number; total: number } | null;
  focus: { minutes: number; target: number };
  safe: string | null;
}

const RANK: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2, none: 3 };
export const MAX_TASKS = 5;
export const MAX_EVENTS = 3;

function clock(hm: string): string {
  const [h = 0, m = 0] = hm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Open tasks in the order to do them: the "next" pick first, then priority, then overdue ahead of today, then by time. */
export function orderTasks(i: NowInput): Task[] {
  const open = [...i.overdue, ...i.today].filter((t) => !t.done);
  const first = pickTask(i);
  const rest = open.filter((t) => t.id !== first?.id).sort((a, b) =>
    RANK[a.priority] - RANK[b.priority]
    || Number(Boolean(b.dueDate && b.dueDate < i.day)) - Number(Boolean(a.dueDate && a.dueDate < i.day))
    || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99')
    || a.createdAt.localeCompare(b.createdAt));
  return first ? [first, ...rest] : rest;
}

export interface WidgetExtras { safeDaily: string | null; now?: Date }

/** What the "right now" card works from, taken from the Home snapshot. */
export function nowInputOf(s: HomeSnapshot): NowInput {
  return { day: s.day, minutes: s.minutes, tasksOn: s.enabled.includes('tasks'), overdue: s.tasks.overdue, today: s.tasks.today, doneToday: s.tasks.doneToday, events: s.events.filter((e) => e.date === s.day) };
}

export function buildWidgetSnapshot(s: HomeSnapshot, x: WidgetExtras): WidgetSnapshot {
  const tasksOn = s.enabled.includes('tasks');
  const todaysEvents = s.events.filter((e) => e.date === s.day);
  const input = nowInputOf(s);
  const card = buildNowCard(input);
  const ordered = tasksOn ? orderTasks(input) : [];
  const due = habitsDue(s);
  return {
    v: 1,
    updatedAt: (x.now ?? new Date()).toISOString(),
    day: s.day,
    next: { kind: card.kind, eyebrow: card.eyebrow, title: card.title, sub: card.sub, ...(card.chip ? { chip: card.chip } : {}) },
    tasks: ordered.slice(0, MAX_TASKS).map((t) => ({
      title: t.title, priority: t.priority,
      ...(t.dueDate && t.dueDate < s.day ? { late: true } : {}),
      ...(t.dueTime && t.dueDate === s.day ? { when: clock(t.dueTime) } : {}),
    })),
    counts: { open: ordered.length, done: s.tasks.doneToday, overdue: s.tasks.overdue.filter((t) => !t.done).length },
    events: todaysEvents.filter((e) => !e.allDay && e.startTime && toMin(e.startTime) >= s.minutes).sort((a, b) => toMin(a.startTime!) - toMin(b.startTime!)).slice(0, MAX_EVENTS).map((e) => ({ title: e.title, at: clock(e.startTime!) })),
    habits: due.total > 0 ? due : null,
    focus: { minutes: Math.round(s.focus.minutes), target: s.focus.target },
    safe: x.safeDaily,
  };
}

function habitsDue(s: HomeSnapshot): { done: number; total: number } {
  const due = s.habits.filter((h) => h.dueToday);
  return { done: due.filter((h) => h.doneToday).length, total: due.length };
}

/** A short line for the widget header, e.g. "5 to do · 2 done". */
export function summaryLine(w: Pick<WidgetSnapshot, 'counts'>): string {
  const { open, done, overdue } = w.counts;
  const parts = [open ? `${open} to do` : 'All clear', done ? `${done} done` : '', overdue ? `${overdue} overdue` : ''].filter(Boolean);
  return parts.join(' · ');
}

/** True when the snapshot is stale enough that a widget should say so instead of showing old facts as current. */
export function isStale(w: Pick<WidgetSnapshot, 'updatedAt'>, now: Date = new Date(), maxMin = 12 * 60): boolean {
  const t = new Date(w.updatedAt).getTime();
  return Number.isNaN(t) || (now.getTime() - t) / 60_000 > maxMin;
}

/** The number for an app-icon badge: what is still open today (overdue included). */
export const badgeCount = (w: Pick<WidgetSnapshot, 'counts'>): number => Math.max(0, w.counts.open);

export { untilLabel };
