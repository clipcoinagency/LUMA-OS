// Stand-alone reminders ("call the bank at 3", "take the vitamin every day at 9"). Pure rules first (unit-tested),
// then the few database functions. A reminder rings at its date + time (or at its snooze time); completing a repeating
// one moves it to its next occurrence, completing a one-off marks it done.
import { addDays, addMonths, fromDateKey, nowIso, today, toDateKey, weekday, type DateKey } from '../util/dates';
import { newId } from '../util/ids';
import { get, getAll, put, remove } from '../db/idb';
import { bump } from '../db/changes.svelte';
import type { Reminder, ReminderRepeat } from '../db/schema';

export const REPEAT_LABEL: Record<ReminderRepeat, string> = { none: 'Once', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week', monthly: 'Every month' };
export const REPEATS = Object.keys(REPEAT_LABEL) as ReminderRepeat[];

/** Local wall-clock date + "HH:MM" → epoch ms. */
export function atLocal(day: DateKey, hm: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const [h = 0, min = 0] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0).getTime();
}

/** The moment a reminder next rings: its snooze time when it has one, otherwise its date and time. */
export function ringAt(r: Pick<Reminder, 'date' | 'time' | 'snoozedUntil'>): number {
  if (r.snoozedUntil) { const t = Date.parse(r.snoozedUntil); if (!Number.isNaN(t)) return t; }
  return atLocal(r.date, r.time);
}

/** The first date strictly after `current` that the repeat rule allows (monthly keeps the original day: 31st → 28th → 31st). */
export function nextDate(r: Pick<Reminder, 'repeat' | 'anchor'>, current: DateKey): DateKey {
  switch (r.repeat) {
    case 'daily': return addDays(current, 1);
    case 'weekly': return addDays(current, 7);
    case 'weekdays': { let d = addDays(current, 1); while ([0, 6].includes(weekday(d))) d = addDays(d, 1); return d; }
    case 'monthly': {
      const a = fromDateKey(r.anchor), c = fromDateKey(current);
      let n = (c.getFullYear() - a.getFullYear()) * 12 + (c.getMonth() - a.getMonth());
      let next = addMonths(r.anchor, n);
      while (next <= current) next = addMonths(r.anchor, ++n);
      return next;
    }
    default: return current;
  }
}

/** A repeating reminder nobody ever ticked off can be years behind: jump close to `fromMs` instead of stepping there. */
function skipTo(r: Pick<Reminder, 'repeat' | 'date' | 'time' | 'anchor'>, fromMs: number): DateKey {
  let d = r.date;
  const behind = Math.floor((fromMs - atLocal(d, r.time)) / 86_400_000) - 2;
  if (behind > 7 && (r.repeat === 'daily' || r.repeat === 'weekdays' || r.repeat === 'weekly')) {
    d = addDays(d, r.repeat === 'weekly' ? 7 * Math.floor(behind / 7) : behind);
    if (r.repeat === 'weekdays') while ([0, 6].includes(weekday(d))) d = addDays(d, 1);
  }
  return d;
}

/**
 * What to show for a repeating reminder that was missed for more than a day and a half: its next ring, not a date from
 * last month. (Display only — nothing is changed in storage, and it keeps ringing on schedule either way.)
 */
export function rolledForward(r: Reminder, nowMs: number): Reminder {
  if (r.repeat === 'none' || r.snoozedUntil) return r;
  const keepFrom = nowMs - 36 * 3_600_000;
  if (atLocal(r.date, r.time) >= keepFrom) return r;
  let d = skipTo(r, keepFrom);
  for (let i = 0; i < 800 && atLocal(d, r.time) < keepFrom; i++) d = nextDate(r, d);
  return d === r.date ? r : { ...r, date: d };
}

/** Every time this reminder rings inside [fromMs, toMs): one for a one-off, one per occurrence for a repeating one. */
export function occurrences(r: Reminder, fromMs: number, toMs: number, cap = 400): number[] {
  if (r.done && r.repeat === 'none') return [];
  const out = new Set<number>();
  if (r.snoozedUntil) { const t = ringAt(r); if (t >= fromMs && t < toMs) out.add(t); }
  // a snoozed one-off rings only at its snooze time; everything else rings on its own schedule
  if (!(r.snoozedUntil && r.repeat === 'none')) {
    let d = skipTo(r, fromMs);
    for (let i = 0; i < cap; i++) {
      const t = atLocal(d, r.time);
      if (t >= toMs) break;
      if (t >= fromMs) out.add(t);
      if (r.repeat === 'none') break;
      d = nextDate(r, d);
    }
  }
  return [...out].sort((x, y) => x - y);
}

export type ReminderGroup = 'overdue' | 'today' | 'upcoming' | 'done';
export interface ReminderGroups { overdue: Reminder[]; today: Reminder[]; upcoming: Reminder[]; done: Reminder[] }

const byTime = (a: Reminder, b: Reminder) => ringAt(a) - ringAt(b) || a.title.localeCompare(b.title);

/** Sort reminders into what needs doing now, today, later, and finished. `nowMs` decides "overdue" within today. */
export function groupReminders(list: Reminder[], day: DateKey, nowMs: number): ReminderGroups {
  const g: ReminderGroups = { overdue: [], today: [], upcoming: [], done: [] };
  for (const raw of list) {
    const r = rolledForward(raw, nowMs);
    if (r.done && r.repeat === 'none') { g.done.push(r); continue; }
    const at = ringAt(r);
    const rDay = r.snoozedUntil ? toDateKey(new Date(at)) : r.date;
    if (at < nowMs) g.overdue.push(r);
    else if (rDay === day) g.today.push(r);
    else g.upcoming.push(r);
  }
  g.overdue.sort(byTime); g.today.sort(byTime); g.upcoming.sort(byTime);
  g.done.sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? '') || b.updatedAt.localeCompare(a.updatedAt));
  return g;
}

/** What to do when the person ticks a reminder off. */
export function completed(r: Reminder, on: DateKey = today(), nowMs: number = Date.now()): Reminder {
  const base = { ...r, snoozedUntil: null, doneOn: on, updatedAt: nowIso() };
  if (r.repeat === 'none') return { ...base, done: true };
  // a repeating reminder moves to the occurrence after the one being ticked off — skipping any that have already passed,
  // but not one that is still ahead today (a missed 15:00 ticked at 09:00 still rings at 15:00)
  let d = nextDate(r, r.date);
  for (let i = 0; i < 800 && atLocal(d, r.time) <= nowMs; i++) d = nextDate(r, d);
  return { ...base, done: false, date: d };
}

/** Ring again later: `minutes` from now. */
export function snoozed(r: Reminder, minutes: number, nowMs: number = Date.now()): Reminder {
  return { ...r, done: false, snoozedUntil: new Date(nowMs + minutes * 60_000).toISOString(), updatedAt: nowIso() };
}

/** Move to the morning (default 9:00) of the next day. */
export function snoozedToTomorrow(r: Reminder, day: DateKey = today(), morning = '09:00'): Reminder {
  return { ...r, done: false, date: addDays(day, 1), time: morning, snoozedUntil: null, updatedAt: nowIso() };
}

/** "Today, 3:00 PM" / "Tomorrow, 9:00 AM" / "Mon 2 Dec, 9:00 AM" / "Yesterday, 8:00 AM". */
export function whenLabel(r: Reminder, day: DateKey, timeLabel: (hm: string) => string, dateLabel: (d: DateKey) => string): string {
  const at = ringAt(r);
  const d = r.snoozedUntil ? toDateKey(new Date(at)) : r.date;
  const hm = r.snoozedUntil ? `${String(new Date(at).getHours()).padStart(2, '0')}:${String(new Date(at).getMinutes()).padStart(2, '0')}` : r.time;
  const word = d === day ? 'Today' : d === addDays(day, 1) ? 'Tomorrow' : d === addDays(day, -1) ? 'Yesterday' : dateLabel(d);
  return `${word}, ${timeLabel(hm)}`;
}

export interface ReminderInput { title: string; date: DateKey; time: string; repeat?: ReminderRepeat; notes?: string }

export function validate(i: ReminderInput): string | null {
  if (!i.title.trim()) return 'Give the reminder a name.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return 'Pick a date.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time)) return 'Pick a time.';
  return null;
}

// ---------------------------------------------------------------- database

export const listReminders = () => getAll('reminders');

export async function addReminder(i: ReminderInput): Promise<Reminder> {
  const at = nowIso();
  const r: Reminder = {
    id: newId('rem'), title: i.title.trim().slice(0, 200), notes: (i.notes ?? '').slice(0, 2000), date: i.date, time: i.time, repeat: i.repeat ?? 'none',
    anchor: i.date, done: false, doneOn: null, snoozedUntil: null, createdAt: at, updatedAt: at,
  };
  await put('reminders', r); bump();
  return r;
}

export async function updateReminder(id: string, i: ReminderInput): Promise<Reminder | undefined> {
  const cur = await get('reminders', id);
  if (!cur) return undefined;
  const r: Reminder = { ...cur, title: i.title.trim().slice(0, 200), notes: (i.notes ?? '').slice(0, 2000), date: i.date, time: i.time, repeat: i.repeat ?? 'none', anchor: i.date !== cur.date || (i.repeat ?? 'none') !== cur.repeat ? i.date : cur.anchor, done: false, snoozedUntil: null, updatedAt: nowIso() };
  await put('reminders', r); bump();
  return r;
}

/** Replace a stored reminder with a computed one (complete / snooze / undo). */
export async function saveReminder(r: Reminder): Promise<void> { await put('reminders', r); bump(); }

export async function deleteReminder(id: string): Promise<Reminder | undefined> {
  const cur = await get('reminders', id);
  if (!cur) return undefined;
  await remove('reminders', id); bump();
  return cur;
}

export async function restoreReminder(r: Reminder): Promise<void> { await put('reminders', r); bump(); }

/** The reminders that still matter, soonest first (what the widgets and the Home card show). */
export async function upcomingReminders(nowMs: number = Date.now(), horizonDays = 14): Promise<Reminder[]> {
  const limit = nowMs + horizonDays * 86_400_000;
  return (await listReminders()).filter((r) => !(r.done && r.repeat === 'none')).map((r) => rolledForward(r, nowMs)).filter((r) => ringAt(r) < limit).sort(byTime);
}
