// Habit rules — pure functions (unit-tested) + thin storage helpers.
//
// Streak semantics (honest, no gamification tricks):
//  • A streak counts consecutive DUE periods that were completed.
//  • Today not being done yet does not break the streak — the day isn't over.
//  • daily / weekdays: the period is a due day.
//  • times-per-week: the period is a week (weekStartsOn) with at least `times` check-ins;
//    the current week counts once its target is met and never breaks the streak while in progress.
//
// Gentle streaks (settings.gentleStreaks, on unless it is false — callers pass { gentle: gentleStreaksOn(settings) }):
//  • daily / weekdays: ONE missed due day is forgiven as a "rest day" when no other rest day lies within the
//    7 days before or after it — rest days are at least REST_GAP_DAYS (7) calendar days apart, so there is at
//    most one in any rolling 7 days. Two misses inside 7 days still break the streak.
//  • times-per-week: a finished week that fell short by exactly ONE check-in is a "rest week", at most one in any
//    rolling REST_GAP_WEEKS (4) weeks. A week short by two or more still breaks it; this week, still in
//    progress, never needs one.
//  • A rest period only bridges: it never adds to the count, and it only counts when a completed period comes
//    before it (misses before the first completion are not rest). The most recent finished period may be the rest
//    day — the user can still come back today.
//  • The completion rate is never softened: it stays the honest share of due periods done.
// With gentle off (the default of this pure function) the strict rules apply unchanged.
import { addDays, diffDays, startOfWeek, today as todayKey, weekday, nowIso, type DateKey } from '../util/dates';
import { newId } from '../util/ids';
import { get, getAll, getByIndex, getRange, put, remove, transact } from '../db/idb';
import { bump } from '../db/changes.svelte';
import type { Habit, HabitFrequency, HabitLog } from '../db/schema';

export const logId = (habitId: string, date: DateKey) => `${habitId}|${date}`;

export function isDueOn(freq: HabitFrequency, date: DateKey): boolean {
  if (freq.kind === 'daily') return true;
  if (freq.kind === 'weekdays') return freq.days.includes(weekday(date));
  return true; // times-per-week: any day can count toward the week
}

export function frequencyLabel(freq: HabitFrequency): string {
  if (freq.kind === 'daily') return 'Every day';
  if (freq.kind === 'times-per-week') return `${freq.times}× a week`;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d = [...freq.days].sort();
  if (d.join() === '1,2,3,4,5') return 'Weekdays';
  if (d.join() === '0,6') return 'Weekends';
  return d.map((i) => names[i]).join(', ');
}

/** Rest days must be at least this many calendar days apart (one in any rolling 7 days). */
export const REST_GAP_DAYS = 7;
/** Rest weeks (times-per-week habits) must be at least this many weeks apart. */
export const REST_GAP_WEEKS = 4;

/** Whether gentle streaks are on for these settings (undefined = on). */
export const gentleStreaksOn = (settings: { gentleStreaks?: boolean } | null | undefined): boolean => settings?.gentleStreaks !== false;

export interface StreakOptions {
  /** one rest day a week doesn't break a streak (see the rules at the top) — default false (strict) */
  gentle?: boolean;
  /** completion-rate window in days (default 30) */
  windowDays?: number;
}

export interface HabitStats {
  current: number;
  best: number;
  unit: 'day' | 'week';
  /** completed due periods / due periods, over the window (0–1), null if nothing was due */
  rate: number | null;
  doneToday: boolean;
  dueToday: boolean;
  weekCount: number; // check-ins in the current week
  /** whether the gentle rule was applied */
  gentle: boolean;
  /** rest days that bridge the CURRENT streak, newest first (for times-per-week: the first day of each rest week) */
  restDays: DateKey[];
  /** the newest of those still inside its window (7 days / 4 weeks): while set, another miss breaks the streak */
  recentRest: DateKey | null;
}

export function habitStats(habit: Habit, doneDates: Set<string>, today: DateKey, weekStartsOn: 0 | 1 = 1, opts: number | StreakOptions = {}): HabitStats {
  const o: StreakOptions = typeof opts === 'number' ? { windowDays: opts } : opts;
  const windowDays = o.windowDays ?? 30;
  const gentle = !!o.gentle;
  const f = habit.frequency;
  // History can be back-filled (e.g. "I did it yesterday, before I created the habit"), so the
  // streak window starts at the earlier of creation and the first logged day (capped at 10 years).
  let first: DateKey = habit.createdOn;
  for (const d of doneDates) if (d < first) first = d;
  const floor = addDays(today, -3650);
  const start = first > floor ? first : floor;
  const doneToday = doneDates.has(today);
  const wkStart = startOfWeek(today, weekStartsOn);
  let weekCount = 0;
  for (let d = wkStart; d <= today; d = addDays(d, 1)) if (doneDates.has(d)) weekCount++;

  if (f.kind === 'times-per-week') {
    const weekN = (ws: DateKey) => {
      let n = 0;
      for (let i = 0; i < 7; i++) if (doneDates.has(addDays(ws, i))) n++;
      return n;
    };
    const weekOk = (ws: DateKey) => weekN(ws) >= f.times;
    // a finished week one check-in short can be a rest week (gentle only)
    const nearly = (ws: DateKey) => gentle && ws !== wkStart && weekN(ws) === f.times - 1;
    const gap = REST_GAP_WEEKS * 7;
    const firstWeek = startOfWeek(start, weekStartsOn);
    // current: this week counts if met; otherwise start from last week
    let current = 0;
    let oldestMet: DateKey | null = null;
    const rest: DateKey[] = [];
    for (let w = weekOk(wkStart) ? wkStart : addDays(wkStart, -7); w >= firstWeek; w = addDays(w, -7)) {
      if (weekOk(w)) { current++; oldestMet = w; continue; }
      const newer = rest[rest.length - 1];
      if (nearly(w) && (!newer || diffDays(w, newer) >= gap)) { rest.push(w); continue; }
      break;
    }
    while (rest.length && (!oldestMet || rest[rest.length - 1]! < oldestMet)) rest.pop(); // leading misses bridge nothing
    let best = 0, run = 0;
    let lastRest: DateKey | null = null;
    for (let ws = firstWeek; ws <= wkStart; ws = addDays(ws, 7)) {
      if (weekOk(ws)) { run++; best = Math.max(best, run); }
      else if (ws === wkStart) { /* still in progress */ }
      else if (run > 0 && nearly(ws) && (!lastRest || diffDays(lastRest, ws) >= gap)) lastRest = ws;
      else { run = 0; lastRest = null; }
    }
    const weeks = Math.max(1, Math.min(Math.ceil(windowDays / 7), Math.floor(diffDays(firstWeek, wkStart) / 7)));
    let met = 0;
    for (let i = 1; i <= weeks; i++) if (weekOk(addDays(wkStart, -7 * i))) met++;
    const rate = diffDays(firstWeek, wkStart) >= 7 ? met / weeks : null;
    const recentRest = rest.find((r) => diffDays(r, wkStart) < gap) ?? null;
    return { current, best: Math.max(best, current), unit: 'week', rate, doneToday, dueToday: true, weekCount, gentle, restDays: rest, recentRest };
  }

  // daily / weekdays
  const due = (d: DateKey) => isDueOn(f, d);
  let current = 0;
  let oldestDone: DateKey | null = null;
  const rest: DateKey[] = [];
  for (let d = doneToday || !due(today) ? today : addDays(today, -1); d >= start; d = addDays(d, -1)) {
    if (!due(d)) continue;
    if (doneDates.has(d)) { current++; oldestDone = d; continue; }
    const newer = rest[rest.length - 1];
    if (gentle && (!newer || diffDays(d, newer) >= REST_GAP_DAYS)) { rest.push(d); continue; }
    break;
  }
  while (rest.length && (!oldestDone || rest[rest.length - 1]! < oldestDone)) rest.pop(); // leading misses bridge nothing
  let best = 0, run = 0;
  let lastRest: DateKey | null = null;
  for (let x = start; x <= today; x = addDays(x, 1)) {
    if (!due(x)) continue;
    if (doneDates.has(x)) { run++; best = Math.max(best, run); }
    else if (x === today) { /* the day isn't over */ }
    else if (gentle && run > 0 && (!lastRest || diffDays(lastRest, x) >= REST_GAP_DAYS)) lastRest = x;
    else { run = 0; lastRest = null; }
  }
  let dueN = 0, doneN = 0;
  const from = addDays(today, -(windowDays - 1)) > start ? addDays(today, -(windowDays - 1)) : start;
  for (let x = from; x <= today; x = addDays(x, 1)) {
    if (!due(x) || (x === today && !doneToday)) continue; // today only counts once done
    dueN++;
    if (doneDates.has(x)) doneN++;
  }
  const recentRest = rest.find((r) => diffDays(r, today) < REST_GAP_DAYS) ?? null;
  return { current, best: Math.max(best, current), unit: 'day', rate: dueN ? doneN / dueN : null, doneToday, dueToday: due(today), weekCount, gentle, restDays: rest, recentRest };
}

// ---------------------------------------------------------------- storage

/** The stored gentle-streaks setting (for loaders that are not handed the settings). */
export async function loadGentleStreaks(): Promise<boolean> {
  return gentleStreaksOn(await get('settings', 'settings'));
}

export async function listHabits(includeArchived = false): Promise<Habit[]> {
  const all = await getAll('habits');
  return all.filter((h) => includeArchived || !h.archived).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export async function logsByHabit(habitId: string): Promise<Set<string>> {
  const rows = await getByIndex('habit_logs', 'by_habit', habitId);
  return new Set(rows.map((r) => r.date));
}

export async function logsInRange(from: DateKey, to: DateKey): Promise<HabitLog[]> {
  return getRange('habit_logs', 'by_date', from, to);
}

/** Marks/unmarks a habit for a day. Returns the new state. */
export async function setHabitDone(habitId: string, date: DateKey, done: boolean): Promise<boolean> {
  if (done) await put('habit_logs', { id: logId(habitId, date), habitId, date, createdAt: nowIso() });
  else await remove('habit_logs', logId(habitId, date));
  bump();
  return done;
}

export async function saveHabit(input: Partial<Habit> & Pick<Habit, 'name' | 'frequency'>): Promise<Habit> {
  const at = nowIso();
  const existing = input.id ? (await getAll('habits')).find((h) => h.id === input.id) : undefined;
  const order = existing?.order ?? (await getAll('habits')).length;
  const habit: Habit = {
    id: existing?.id ?? newId('hab'), color: '#4f8f75', icon: 'repeat', archived: false, createdOn: input.createdOn ?? todayKey(),
    ...existing, ...input, order, createdAt: existing?.createdAt ?? at, updatedAt: at,
  } as Habit;
  await put('habits', habit);
  bump();
  return habit;
}

/** Deletes a habit AND its history in one transaction. */
export async function deleteHabit(habitId: string): Promise<void> {
  const logs = await getByIndex('habit_logs', 'by_habit', habitId);
  await transact<void>(['habits', 'habit_logs'], 'readwrite', (t) => {
    t.objectStore('habits').delete(habitId);
    const ls = t.objectStore('habit_logs');
    for (const l of logs) ls.delete(l.id);
  });
  bump();
}

