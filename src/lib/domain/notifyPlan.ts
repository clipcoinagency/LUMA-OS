// What should ring, and when — pure and unit-tested. One plan feeds both engines in
// lib/notifications.svelte.ts: the in-page one (fires what just came due while the app is open) and
// the Android one (hands the next few days to the OS alarm scheduler so they fire with the app closed).
// Facts only: a reminder's text comes from the user's own data, never invented.
import type { CalendarEvent, NotifyPrefs, Reminder, Task } from '../db/schema';
import { occurrences } from './reminders';
import { isDueOn } from './habits';
import type { Habit } from '../db/schema';
import type { DateKey } from '../util/dates';

export const DEFAULT_NOTIFY: NotifyPrefs = {
  enabled: false, tasks: true, events: true, eventLeadMin: 10,
  habits: true, habitTime: '20:00', morning: true, morningTime: '08:00', reset: true, focus: true, debts: true,
  reminders: true, evening: true, eveningTime: '21:30', routines: true,
};

export interface Planned { key: string; at: number; title: string; body: string; route: string }

export interface PlanInput {
  now: Date;
  fromMs: number;                 // include items at/after this moment …
  toMs: number;                   // … and before this one
  prefs: NotifyPrefs;
  tasksOn: boolean;               // task reminders become notifications (kept separate for old installs)
  weekStartsOn: 0 | 1;
  name: string;
  tasks: Pick<Task, 'id' | 'title' | 'done' | 'reminder' | 'dueDate' | 'dueTime' | 'remindedOn'>[];
  events: Pick<CalendarEvent, 'id' | 'title' | 'date' | 'startTime' | 'allDay'>[];
  habitsActive: boolean;          // the user tracks at least one habit
  habitsOpenToday: string[];      // names due today and not yet done
  /** open habits with a daily streak of 3+ days (the longest first): the nudge names the one most worth saving */
  streakAtRisk?: { name: string; streak: number }[];
  headlineToday: string;          // home.ts buildHeadline — the same sentence Home shows
  resetDoneThisWeek: boolean;
  focus: { endsAt: number; label: string; key: string } | null;
  /** open debts that have a due date; `amount` is already formatted ("$50.00") */
  debts?: { id: string; person: string; direction: 'owe' | 'owed'; dueDate: DateKey; amount: string }[];
  /** active bills; `amount` is already formatted */
  bills?: { id: string; name: string; dueDate: DateKey; amount: string }[];
  /** habits with their own reminder time; `doneToday` silences today's nudge once it is ticked */
  habitReminders?: (Pick<Habit, 'id' | 'name' | 'frequency'> & { reminderTime: string; doneToday: boolean })[];
  /** routines with a time of their own; `doneToday` silences today's nudge once the run is finished */
  routineNudges?: { id: string; name: string; steps: number; minutes: number; time: string; days: number[]; doneToday: boolean }[];
  /** stand-alone reminders (the Reminders tab) */
  reminders?: Reminder[];
  /** what the evening check-in looks at: tasks dated today / tomorrow (done or not), and reminders already past due */
  planning?: { todayTotal: number; tomorrowTotal: number; overdueReminders: number };
  timeLabel: (hm: string) => string;
}

const DAY = 86_400_000;
export const keyOf = (d: Date): DateKey => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` as DateKey;
/** Local wall-clock time on a given date → epoch ms (DST-safe: built from local parts). */
export function atLocal(day: DateKey, hm: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const [h = 0, min = 0] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0).getTime();
}
function addDays(day: DateKey, n: number): DateKey {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return keyOf(new Date(y, m - 1, d + n));
}
const listNames = (names: string[]) => names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

/** A stable 31-bit id for Android (which needs integers) from a reminder's key. */
export function idFor(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0;
  return (h & 0x7fffffff) || 1;
}

export function planNotifications(i: PlanInput): Planned[] {
  const out: Planned[] = [];
  const p = i.prefs;
  const today = keyOf(i.now);
  const days = Math.max(1, Math.ceil((i.toMs - i.now.getTime()) / DAY) + 1);
  const push = (x: Planned) => { if (x.at >= i.fromMs && x.at < i.toMs) out.push(x); };

  if (i.tasksOn) {
    for (const t of i.tasks) {
      if (!t.reminder || t.done || !t.dueDate || !t.dueTime || t.remindedOn === t.dueDate) continue;
      push({ key: `task|${t.id}|${t.dueDate}|${t.dueTime}`, at: atLocal(t.dueDate, t.dueTime), title: 'Reminder', body: t.title, route: '#/tasks' });
    }
  }
  if (p.reminders !== false) {
    for (const r of i.reminders ?? []) {
      for (const at of occurrences(r, i.fromMs, i.toMs)) {
        push({ key: `rem|${r.id}|${at}`, at, title: 'Reminder', body: r.title, route: '#/reminders' });
      }
    }
  }
  if (!p.enabled) return out.sort((a, b) => a.at - b.at);

  if (p.events) {
    for (const e of i.events) {
      if (e.allDay || !e.startTime) continue;
      const start = atLocal(e.date, e.startTime);
      const lead = Math.max(0, p.eventLeadMin);
      push({ key: `event|${e.id}|${e.date}|${e.startTime}|${lead}`, at: start - lead * 60_000, title: e.title,
        body: lead ? `Starts at ${i.timeLabel(e.startTime)} — in ${lead} minutes.` : `Starting now (${i.timeLabel(e.startTime)}).`, route: '#/calendar' });
    }
  }

  for (let n = 0; n < days; n++) {
    const day = addDays(today, n);
    const isToday = n === 0;
    if (p.morning) {
      push({ key: `morning|${day}`, at: atLocal(day, p.morningTime), title: `Good morning${i.name ? `, ${i.name}` : ''}`,
        body: isToday && i.headlineToday ? i.headlineToday : 'Your day is ready. Open Life OS for today’s plan.', route: '#/dashboard' });
    }
    if (p.debts !== false) {
      for (const d of i.debts ?? []) {
        if (d.dueDate !== day) continue;
        push({ key: `debt|${d.id}|${d.dueDate}`, at: atLocal(day, p.morningTime), title: d.direction === 'owe' ? 'A payment is due' : 'Money is due back to you',
          body: d.direction === 'owe' ? `You owe ${d.person} ${d.amount} — due ${isToday ? 'today' : 'on this day'}.` : `${d.person} owes you ${d.amount} — due ${isToday ? 'today' : 'on this day'}.`, route: '#/finance' });
      }
    }
    if (p.debts !== false) {
      for (const b of i.bills ?? []) {
        if (b.dueDate !== day) continue;
        push({ key: `bill|${b.id}|${b.dueDate}`, at: atLocal(day, p.morningTime), title: `${b.name} is due${isToday ? ' today' : ''}`, body: `${b.amount} — open Finance to mark it paid.`, route: '#/finance' });
      }
    }
    if (p.habits && i.habitsActive) {
      if (!isToday) push({ key: `habits|${day}`, at: atLocal(day, p.habitTime), title: 'Evening check-in', body: 'A minute to tick off today’s habits.', route: '#/habits' });
      else if (i.habitsOpenToday.length) {
        const n2 = i.habitsOpenToday.length;
        push({ key: `habits|${day}`, at: atLocal(day, p.habitTime), title: `${n2} habit${n2 === 1 ? '' : 's'} still open`,
          body: i.streakAtRisk?.length ? `Your ${i.streakAtRisk[0]!.streak}-day “${i.streakAtRisk[0]!.name}” streak needs today's check-in.` : `${listNames(i.habitsOpenToday)} — still time today.`, route: '#/habits' });
      }
    }
    if (p.habits !== false) {
      for (const h of i.habitReminders ?? []) {
        if (!isDueOn(h.frequency, day) || (isToday && h.doneToday)) continue;
        push({ key: `habit|${h.id}|${day}|${h.reminderTime}`, at: atLocal(day, h.reminderTime), title: h.name, body: 'Time for your habit — tap to tick it off.', route: '#/habits' });
      }
    }
    if (p.routines !== false) {
      const dow = new Date(atLocal(day, '12:00')).getDay();
      for (const r of i.routineNudges ?? []) {
        if ((r.days.length && !r.days.includes(dow)) || (isToday && r.doneToday)) continue;
        push({ key: `routine|${r.id}|${day}|${r.time}`, at: atLocal(day, r.time), title: r.name, body: `${r.steps} step${r.steps === 1 ? '' : 's'} · ${r.minutes} min — tap to start your routine.`, route: '#/routines' });
      }
    }
    // before midnight: what is still undone today (accurate for today), or a gentle generic nudge for days not seen yet
    if (p.evening !== false) {
      const at = atLocal(day, p.eveningTime ?? '21:30');
      if (isToday) {
        const parts: string[] = [];
        if (!p.habits && i.habitsActive && i.habitsOpenToday.length) parts.push(`${i.habitsOpenToday.length} habit${i.habitsOpenToday.length === 1 ? '' : 's'} still open (${listNames(i.habitsOpenToday)})`);
        if (i.planning) {
          if (i.planning.todayTotal === 0) parts.push('nothing was planned for today');
          if (i.planning.tomorrowTotal === 0) parts.push('tomorrow is still empty');
          if (i.planning.overdueReminders > 0) parts.push(`${i.planning.overdueReminders} reminder${i.planning.overdueReminders === 1 ? ' is' : 's are'} still waiting`);
        }
        if (parts.length) push({ key: `evening|${day}`, at, title: 'Before the day ends', body: `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) + ' Take a minute in Life OS.', route: '#/dashboard' });
      } else {
        const todo = ['plan tomorrow', i.habitsActive && !p.habits ? 'tick off your habits' : '', 'check your reminders'].filter(Boolean);
        push({ key: `evening|${day}`, at, title: 'Before the day ends', body: `A minute to ${todo.slice(0, -1).join(', ')}${todo.length > 1 ? ' and ' : ''}${todo[todo.length - 1]}.`, route: '#/dashboard' });
      }
    }
    // the evening before the week starts (Sunday for Monday-first weeks, Saturday for Sunday-first)
    if (p.reset && new Date(atLocal(day, '12:00')).getDay() === (i.weekStartsOn === 1 ? 0 : 6)) {
      // resetDoneThisWeek is only ever true inside the reset weekend, so it can only cover today/tomorrow
      const alreadyDone = i.resetDoneThisWeek && n <= 1;
      if (!alreadyDone) push({ key: `reset|${day}`, at: atLocal(day, '18:00'), title: 'Weekly Reset', body: 'Ten minutes to look back, clear loose ends and plan the week ahead.', route: '#/reset' });
    }
  }

  if (p.focus && i.focus) push({ key: i.focus.key, at: i.focus.endsAt, title: 'Focus session complete', body: i.focus.label || 'Nice work. Take a short break.', route: '#/dashboard' });
  return out.sort((a, b) => a.at - b.at);
}
