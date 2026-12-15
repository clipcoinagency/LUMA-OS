// The read adapter: Life OS records → Meridian items. READ-ONLY except the two allowed write-backs at the bottom
// (tick a task done/undone, add a task), which go through the existing domain writers so they call bump().
// Reads use the same domain readers / read helpers the Life OS pages use; nothing here writes to "lifeos".
//
// Split in two so the mapping is testable without IndexedDB:
//   fetchLife(from, to)      — I/O: raw Life OS records for a date range
//   buildLife(raw, labs, …)  — pure: normalised MItems, lived spans, Shelf candidates, money and rhythm facts
import { get, getAll, getRange } from '../../../lib/db/idb';
import type { Bill, CalendarEvent, Goal, Habit, HabitLog, Note, Reminder, Routine, Task, Transaction, WellnessDay, Workout, FocusSession } from '../../../lib/db/schema';
import { createTask, listTasks, setTaskDone } from '../../../lib/domain/tasks';
import { listHabits, logsInRange, isDueOn as habitDueOn } from '../../../lib/domain/habits';
import { listReminders, occurrences } from '../../../lib/domain/reminders';
import { listRoutines, isDueOn as routineDueOn, totalMinutes } from '../../../lib/domain/routines';
import { nextOccurrence } from '../../../lib/domain/bills';
import { sessionsInRange } from '../../../lib/domain/focus';
import { wellnessRange, workoutsRange } from '../../../lib/domain/daily';
import { listGoals } from '../../../lib/domain/goals';
import { transactionsInRange } from '../../../lib/domain/finance';
import { buildForecast } from '../../../lib/domain/forecast';
import { addDays, eachDay, endOfMonth, startOfMonth, today as todayKey, toDateKey, type DateKey } from '../../../lib/util/dates';
import type { Area, LivedSpan, MItem, Placement, ShelfItem, TimerSession } from '../types';
import { inferArea } from '../logic/areas';
import { minuteOfIsoOn, parseHM } from '../logic/time';
import type { ProofSource } from '../logic/proof';
import type { EchoSource } from '../logic/echoes';

/** Minute of `date` for an ISO instant, clamped to the day (null when unreadable). */
const minOn = (iso: string | null | undefined, date: DateKey): number | null => {
  if (!iso) return null;
  const m = minuteOfIsoOn(iso, date);
  return Number.isFinite(m) ? Math.min(1440, Math.max(0, Math.round(m))) : null;
};

/** Raw Life OS records for a range (plus the few unranged lists Meridian needs). */
export interface LifeRaw {
  from: DateKey;
  to: DateKey;
  currency: string;
  weekStartsOn: 0 | 1;
  tasks: Task[];
  events: CalendarEvent[];
  reminders: Reminder[];
  routines: Routine[];
  habits: Habit[];
  habitLogs: HabitLog[];
  bills: Bill[];
  focus: FocusSession[];
  workouts: Workout[];
  wellness: WellnessDay[];
  notes: Note[];
  goals: Goal[];
  /** transactions for the range AND the current month (for safe-to-spend) */
  txns: Transaction[];
  /** Life OS meta: when it was last reset / restored (Meridian self-clears after either) */
  lastResetAt: string | null;
  lastRestoreAt: string | null;
}

const safe = async <T>(p: Promise<T>, fallback: T): Promise<T> => { try { return await p; } catch { return fallback; } };

/** Read everything Meridian shows for [from, to] from Life OS. Failures in one module never blank the others. */
export async function fetchLife(from: DateKey, to: DateKey, day: DateKey = todayKey()): Promise<LifeRaw> {
  const mFrom = from < startOfMonth(day) ? from : startOfMonth(day);
  const mTo = to > endOfMonth(day) ? to : endOfMonth(day);
  const [settings, tasks, events, reminders, routines, habits, habitLogs, bills, focus, workouts, wellness, notes, goals, txns, reset, restore] = await Promise.all([
    safe(get('settings', 'settings'), undefined),
    safe(listTasks(), [] as Task[]),
    safe(getRange('events', 'by_date', from, to), [] as CalendarEvent[]),
    safe(listReminders(), [] as Reminder[]),
    safe(listRoutines(), [] as Routine[]),
    safe(listHabits(), [] as Habit[]),
    safe(logsInRange(from, to), [] as HabitLog[]),
    safe(getAll('bills'), [] as Bill[]),
    safe(sessionsInRange(from, to), [] as FocusSession[]),
    safe(workoutsRange(from, to), [] as Workout[]),
    safe(wellnessRange(from, to), [] as WellnessDay[]),
    safe(getRange('notes', 'by_date', from, to), [] as Note[]),
    safe(listGoals(), [] as Goal[]),
    safe(transactionsInRange(mFrom, mTo), [] as Transaction[]),
    safe(get('meta', 'lastResetAt'), undefined),
    safe(get('meta', 'lastRestoreAt'), undefined),
  ]);
  return {
    from, to, currency: settings?.currency ?? 'USD', weekStartsOn: settings?.weekStartsOn ?? 1,
    tasks, events, reminders, routines, habits, habitLogs, bills, focus, workouts, wellness, notes, goals, txns,
    lastResetAt: (reset?.value as string | undefined) ?? null,
    lastRestoreAt: (restore?.value as string | undefined) ?? null,
  };
}

/** Meridian's own records that shape the Line. */
export interface LabsLayer {
  placements: Placement[];
  shelf: ShelfItem[];
  timers: TimerSession[];
}

/** An open Life OS task without a date (or overdue): a Shelf candidate. */
export interface ShelfCandidate {
  itemId: string;
  taskId: string;
  title: string;
  area: Area;
  durationMin: number | null;
  priority: boolean;
  /** 'carried' = overdue (with its old due date), 'task' = no date at all */
  kind: 'carried' | 'task';
  dueDate: DateKey | null;
  createdOn: DateKey;
}

export interface HabitDay { habitId: string; name: string; date: DateKey; due: boolean; done: boolean }

export interface MoneyFacts {
  currency: string;
  financeActive: boolean;
  safeDailyMinor: number | null;
  todayLeftMinor: number | null;
  availableMinor: number | null;
  /** bill occurrences in range (also present as MItems) */
  billsDue: { billId: string; name: string; date: DateKey; amountMinor: number; currency: string }[];
  /** income received in range (shown as "payday" money items) */
  income: { date: DateKey; amountMinor: number; note: string }[];
  /** the figures come from the sample week (Meridian only), not from Life OS Finance */
  sample?: boolean;
}

export interface LifeView {
  from: DateKey;
  to: DateKey;
  items: MItem[];
  lived: LivedSpan[];
  shelf: ShelfCandidate[];
  habits: HabitDay[];
  money: MoneyFacts;
  /** dated things found in Life OS in the range (drives the blank-sheet / sample offer) */
  datedCount: number;
  wellness: WellnessDay[];
  workouts: Workout[];
  notes: Note[];
  goals: Goal[];
  focus: FocusSession[];
}

const DEFAULT_TASK_MIN = 30;
const DEFAULT_EVENT_MIN = 60;
const priorityOf = (t: Task) => t.priority === 'high';
const eventEnd = (start: number, endHM: string | null) => {
  const e = parseHM(endHM);
  return e !== null && e > start ? e : Math.min(1440, start + DEFAULT_EVENT_MIN);
};

/** Pure: raw Life OS + Meridian layer → what Meridian draws. `day` is today (for overdue / safe-to-spend). */
export function buildLife(raw: LifeRaw, labs: LabsLayer, day: DateKey): LifeView {
  const { from, to } = raw;
  const inRange = (d: DateKey | null | undefined): d is DateKey => !!d && d >= from && d <= to;
  const items: MItem[] = [];
  const shelf: ShelfCandidate[] = [];
  const place = new Map<string, Placement>();
  for (const p of labs.placements) place.set(`${p.sourceKind}:${p.sourceId}`, p);

  /** Apply a Meridian placement (time / date / flexible / skipped) on top of a Life OS item. */
  const withPlacement = (it: MItem): MItem | null => {
    const p = place.get(it.id);
    if (!p) return it;
    return { ...it, date: p.date, start: p.start, end: p.end, allDay: false, flexible: p.flexible, skipped: p.skipped, placementId: p.id, area: p.area ?? it.area };
  };
  const push = (it: MItem | null) => { if (it && inRange(it.date)) items.push(it); };

  // ---- tasks
  for (const t of raw.tasks) {
    const id = `task:${t.id}`;
    const area = inferArea({ title: t.title, sourceKind: 'task', tags: t.tags });
    const placed = place.get(id);
    if (!t.done && !placed && (!t.dueDate || t.dueDate < day)) {
      shelf.push({ itemId: id, taskId: t.id, title: t.title, area, durationMin: t.estimateMin ?? null, priority: priorityOf(t), kind: t.dueDate ? 'carried' : 'task', dueDate: t.dueDate, createdOn: t.createdOn });
      continue;
    }
    const date = t.dueDate ?? t.completedOn;
    if (!date && !placed) continue;
    const start = parseHM(t.dueTime);
    const dur = t.estimateMin ?? DEFAULT_TASK_MIN;
    push(withPlacement({
      id, sourceKind: 'task', sourceId: t.id, title: t.title, area, date: (date ?? placed!.date) as DateKey,
      start, end: start !== null ? Math.min(1440, start + dur) : null, allDay: false, flexible: true, done: t.done,
      priority: priorityOf(t), movable: true, estimateMin: t.estimateMin ?? null,
    }));
  }

  // ---- events (fixed; Meridian never moves a Life OS event)
  for (const e of raw.events) {
    const start = e.allDay ? null : parseHM(e.startTime);
    push({
      id: `event:${e.id}`, sourceKind: 'event', sourceId: e.id, title: e.title, context: e.notes ? e.notes.split('\n')[0] : undefined,
      area: inferArea({ title: e.title, sourceKind: 'event', eventKind: e.kind }), date: e.date,
      start, end: start !== null ? eventEnd(start, e.endTime) : null, allDay: e.allDay || start === null, flexible: false, movable: false,
    });
  }

  // ---- reminders: pins (start set, end null)
  const fromMs = startMs(from), toMs = startMs(addDays(to, 1));
  for (const r of raw.reminders) {
    for (const t of safeOcc(r, fromMs, toMs)) {
      const d = toDateKey(new Date(t));
      const at = new Date(t);
      push({ id: `reminder:${r.id}@${d}`, sourceKind: 'reminder', sourceId: `${r.id}@${d}`, title: r.title, area: inferArea({ title: r.title, sourceKind: 'reminder' }), date: d, start: at.getHours() * 60 + at.getMinutes(), end: null, allDay: false, flexible: false, movable: false });
    }
  }

  // ---- routines (fixed when timed; done when run that day)
  for (const r of raw.routines) {
    const s = parseHM(r.time);
    for (const d of eachDay(from, to)) {
      if (!routineDueOn(r, d)) continue;
      const dur = Math.max(5, totalMinutes(r));
      push(withPlacement({
        id: `routine:${r.id}@${d}`, sourceKind: 'routine', sourceId: `${r.id}@${d}`, title: r.name, area: inferArea({ title: r.name, sourceKind: 'routine' }), date: d,
        start: s, end: s !== null ? Math.min(1440, s + dur) : null, allDay: false, flexible: false, movable: false, done: r.runs.includes(d), estimateMin: dur,
      }));
    }
  }

  // ---- bills (money out, untimed)
  const billsDue: MoneyFacts['billsDue'] = [];
  for (const b of raw.bills) {
    if (b.paused) continue;
    let d = b.nextDue;
    for (let g = 0; g < 400 && d < from; g++) d = nextOccurrence(b, d);
    for (let g = 0; g < 60 && d <= to; g++) {
      billsDue.push({ billId: b.id, name: b.name, date: d, amountMinor: b.amountMinor, currency: b.currency });
      push({ id: `bill:${b.id}@${d}`, sourceKind: 'bill', sourceId: `${b.id}@${d}`, title: b.name, area: 'money', date: d, start: null, end: null, allDay: true, flexible: false, movable: false, amountMinor: b.amountMinor, currency: b.currency, direction: 'out' });
      d = nextOccurrence(b, d);
    }
  }
  const income: MoneyFacts['income'] = [];
  for (const t of raw.txns) {
    if (t.type !== 'income' || !inRange(t.date)) continue;
    income.push({ date: t.date, amountMinor: t.amountMinor, note: t.note });
    push({ id: `payday:${t.id}`, sourceKind: 'payday', sourceId: t.id, title: t.note || 'Income', area: 'money', date: t.date, start: null, end: null, allDay: true, flexible: false, movable: false, amountMinor: t.amountMinor, currency: t.currency, direction: 'in' });
  }

  // ---- workouts (logged, untimed, done)
  for (const w of raw.workouts) push({ id: `workout:${w.id}`, sourceKind: 'workout', sourceId: w.id, title: w.type, context: `${w.durationMin} min`, area: 'body', date: w.date, start: null, end: null, allDay: true, flexible: false, movable: false, done: true });

  // ---- Shelf items placed on the Line (Meridian-only)
  const shelfById = new Map(labs.shelf.map((s) => [s.id, s]));
  for (const p of labs.placements) {
    if (p.sourceKind !== 'shelf' && p.sourceKind !== 'sample') continue;
    const s = p.sourceKind === 'shelf' ? shelfById.get(p.sourceId) : undefined;
    if (p.sourceKind === 'shelf' && (!s || s.dropped)) continue;
    push({
      id: `${p.sourceKind}:${p.sourceId}`, sourceKind: p.sourceKind, sourceId: p.sourceId, title: s?.title ?? p.title, area: p.area, date: p.date,
      start: p.start, end: p.end, allDay: false, flexible: p.flexible, skipped: p.skipped, done: p.livedMark, placementId: p.id, movable: true, priority: s?.priority, sample: p.sample,
    });
  }

  // ---- lived spans: Life OS focus sessions + Meridian timers
  const lived: LivedSpan[] = [];
  const itemIds = new Set(items.map((i) => i.id));
  for (const f of raw.focus) {
    if (!inRange(f.date)) continue;
    const s = minOn(f.startedAt, f.date), e = minOn(f.endedAt, f.date);
    if (s === null) continue;
    const itemId = f.taskId && itemIds.has(`task:${f.taskId}`) ? `task:${f.taskId}` : null;
    lived.push({ id: `focus:${f.id}`, itemId, date: f.date, start: s, end: Math.max(s + 1, e ?? s + Math.round(f.seconds / 60)), area: 'work', title: f.label || 'Focus', source: 'focus' });
  }
  for (const t of labs.timers) {
    if (!inRange(t.date)) continue;
    const s = minOn(t.startedAt, t.date);
    if (s === null) continue;
    const e = t.endedAt ? minOn(t.endedAt, t.date) ?? 1440 : null;
    lived.push({ id: `timer:${t.id}`, itemId: t.itemId, date: t.date, start: s, end: e, area: t.area, title: t.title, source: t.sample ? 'sample' : 'timer' });
  }

  // ---- habits per day
  const logSet = new Set(raw.habitLogs.map((l) => `${l.habitId}|${l.date}`));
  const habits: HabitDay[] = [];
  for (const h of raw.habits) {
    if (h.archived) continue;
    for (const d of eachDay(from, to)) habits.push({ habitId: h.id, name: h.name, date: d, due: habitDueOn(h.frequency, d), done: logSet.has(`${h.id}|${d}`) });
  }

  // ---- money
  const monthTx = raw.txns.filter((t) => t.date >= startOfMonth(day) && t.date <= endOfMonth(day));
  let money: MoneyFacts = { currency: raw.currency, financeActive: raw.txns.length > 0 || raw.bills.length > 0, safeDailyMinor: null, todayLeftMinor: null, availableMinor: null, billsDue, income };
  try {
    const f = buildForecast({ day, currency: raw.currency, txns: monthTx, bills: raw.bills });
    money = { ...money, safeDailyMinor: f.safeDailyMinor, todayLeftMinor: f.todayLeftMinor, availableMinor: f.availableMinor };
  } catch { /* finance not set up */ }

  const datedCount = items.filter((i) => !i.sample).length + raw.notes.length + raw.focus.length;
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title));
  return { from, to, items, lived, shelf, habits, money, datedCount, wellness: raw.wellness, workouts: raw.workouts, notes: raw.notes, goals: raw.goals, focus: raw.focus };
}

function startMs(d: DateKey): number {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y!, m! - 1, dd!).getTime();
}
function safeOcc(r: Reminder, a: number, b: number): number[] {
  try { return occurrences(r, a, b, 200); } catch { return []; }
}

// ---------------------------------------------------------------- history reads (Day Sheet footer: Proof habits, Echoes)

/** The last `days` days of evidence for Proof habits (workouts, focus ≥ 25 min, spending, journal), read-only.
 *  Meridian timer sessions count as focus too (pass them in). */
export async function fetchProofSource(today: DateKey, days = 30, timers: TimerSession[] = []): Promise<ProofSource> {
  const from = addDays(today, -(days - 1));
  const [workouts, focus, txns, notes, bills] = await Promise.all([
    safe(workoutsRange(from, today), [] as Workout[]),
    safe(sessionsInRange(from, today), [] as FocusSession[]),
    safe(transactionsInRange(from, today), [] as Transaction[]),
    safe(getRange('notes', 'by_date', from, today), [] as Note[]),
    safe(getAll('bills'), [] as Bill[]),
  ]);
  const anyTx = txns.length > 0 || bills.length > 0 || (await safe(getAll('transactions'), [] as Transaction[])).length > 0;
  const timerFocus = timers.filter((t) => t.endedAt && t.date >= from && t.date <= today && !t.sample)
    .map((t) => ({ date: t.date, minutes: Math.round((Date.parse(t.endedAt!) - Date.parse(t.startedAt)) / 60000) }));
  return {
    workoutDates: workouts.map((w) => w.date),
    focus: [...focus.map((f) => ({ date: f.date, minutes: Math.round(f.seconds / 60) })), ...timerFocus],
    expenseDates: txns.filter((t) => t.type === 'expense').map((t) => t.date),
    financeActive: anyTx,
    journalDates: notes.filter((n) => n.kind === 'journal').map((n) => n.date),
  };
}

/** Everything Echoes may quote: notes and journal entries, workouts, finished goals (all dates; personal-scale data). */
export async function fetchEchoSource(): Promise<EchoSource> {
  const [notes, workouts, goals] = await Promise.all([
    safe(getAll('notes'), [] as Note[]), safe(getAll('workouts'), [] as Workout[]), safe(listGoals(), [] as Goal[]),
  ]);
  return {
    notes: notes.map((n) => ({ date: n.date, title: n.title, content: n.content, kind: n.kind })),
    workouts: workouts.map((w) => ({ date: w.date, type: w.type, durationMin: w.durationMin, note: w.note })),
    goalsDone: goals.filter((g) => g.status === 'completed' && g.completedOn).map((g) => ({ completedOn: g.completedOn!, title: g.title })),
  };
}

// ---------------------------------------------------------------- the ONLY two writes into Life OS

/** Tick a Life OS task done / undone (explicit user action). Goes through the domain writer → bump(). */
export async function writeTaskDone(taskId: string, done: boolean, on: DateKey = todayKey()): Promise<void> {
  await setTaskDone(taskId, done, on);
}

/** Add a Life OS task (explicit user action: Ctrl K "Add as task", Shelf "Make task"). Goes through createTask → bump(). */
export async function writeAddTask(input: { title: string; dueDate: DateKey | null; dueTime?: string | null; estimateMin?: number | null; priority?: boolean; tags?: string[] }): Promise<string> {
  const t = await createTask({ title: input.title, dueDate: input.dueDate, dueTime: input.dueTime ?? null, estimateMin: input.estimateMin ?? null, priority: input.priority ? 'high' : 'none', tags: input.tags ?? [] });
  return t.id;
}
