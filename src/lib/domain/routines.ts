// Routines: a guided sequence of steps with minutes ("Morning reset"), run one step at a time with a timer. Pure rules first
// (unit-tested), then the few database functions. A routine is "done" for a day when you finish a run; its streak counts
// consecutive days it was due and done.
import { addDays, nowIso, today, weekday, type DateKey } from '../util/dates';
import { newId } from '../util/ids';
import { get, getAll, put, remove } from '../db/idb';
import { bump } from '../db/changes.svelte';
import type { Routine, RoutineStep } from '../db/schema';

export const MAX_STEPS = 20;
export const MAX_STEP_MIN = 120;
const KEEP_RUNS = 120;

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const clampMin = (n: number) => Math.max(1, Math.min(MAX_STEP_MIN, Math.round(Number.isFinite(n) ? n : 1)));

export const totalMinutes = (r: Pick<Routine, 'steps'>): number => r.steps.reduce((a, s) => a + s.minutes, 0);

/** "7 steps · 25 min" */
export function summary(r: Pick<Routine, 'steps'>): string {
  const n = r.steps.length, m = totalMinutes(r);
  return `${n} step${n === 1 ? '' : 's'} · ${m} min`;
}

/** Is this routine meant for that day? (no days chosen = every day) */
export function isDueOn(r: Pick<Routine, 'days'>, day: DateKey): boolean {
  return r.days.length === 0 || r.days.includes(weekday(day));
}

/** "Every day" / "Weekdays" / "Weekends" / "Mon, Wed, Fri" */
export function daysLabel(days: number[]): string {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (d.length === 0 || d.length === 7) return 'Every day';
  if (d.join() === '1,2,3,4,5') return 'Weekdays';
  if (d.join() === '0,6') return 'Weekends';
  return [...d.filter((x) => x >= 1), ...d.filter((x) => x === 0)].map((x) => DAY_NAMES[x]).join(', ');
}

export const doneOn = (r: Pick<Routine, 'runs'>, day: DateKey): boolean => r.runs.includes(day);

/** Consecutive due days completed, counting back from today (today does not break the streak until it has passed). */
export function streak(r: Pick<Routine, 'runs' | 'days'>, on: DateKey): number {
  const done = new Set(r.runs);
  let d = on, n = 0;
  if (!done.has(d)) d = addDays(d, -1);          // today still open: look from yesterday
  for (let i = 0; i < 400; i++) {
    if (!isDueOn(r, d)) { d = addDays(d, -1); continue; }   // a day it was not meant for neither counts nor breaks
    if (!done.has(d)) break;
    n++; d = addDays(d, -1);
  }
  return n;
}

/** Runs completed in the 7 days up to and including `on`. */
export const runsThisWeek = (r: Pick<Routine, 'runs'>, on: DateKey): number => r.runs.filter((d) => d > addDays(on, -7) && d <= on).length;

// ---------------------------------------------------------------- the guided run

export interface RunState {
  index: number;               // the step being done
  left: number;                // seconds left on that step
  done: boolean[];             // per step: finished (not skipped)
  skipped: boolean[];
  paused: boolean;
  finished: boolean;
  elapsed: number;             // seconds spent in the run
}

export function startRun(steps: RoutineStep[]): RunState {
  return { index: 0, left: (steps[0]?.minutes ?? 1) * 60, done: steps.map(() => false), skipped: steps.map(() => false), paused: false, finished: steps.length === 0, elapsed: 0 };
}

/** Move the clock on by `dt` seconds. A step that runs out waits for the person (it never moves on by itself). */
export function tick(s: RunState, dt: number): RunState {
  if (s.finished || s.paused || dt <= 0) return s;
  return { ...s, left: Math.max(0, s.left - dt), elapsed: s.elapsed + dt };
}

/** Mark the current step done (or skipped) and go to the next; finishes after the last. */
export function advance(s: RunState, steps: RoutineStep[], how: 'done' | 'skip' = 'done'): RunState {
  if (s.finished) return s;
  const done = [...s.done], skipped = [...s.skipped];
  if (how === 'done') done[s.index] = true; else skipped[s.index] = true;
  const next = s.index + 1;
  if (next >= steps.length) return { ...s, done, skipped, finished: true, left: 0 };
  return { ...s, done, skipped, index: next, left: steps[next]!.minutes * 60 };
}

/** Go back one step (to redo it). */
export function back(s: RunState, steps: RoutineStep[]): RunState {
  if (s.index === 0 || s.finished) return s;
  const done = [...s.done], skipped = [...s.skipped];
  done[s.index - 1] = false; skipped[s.index - 1] = false;
  return { ...s, done, skipped, index: s.index - 1, left: steps[s.index - 1]!.minutes * 60 };
}

/** Add a few minutes to the current step. */
export const addTime = (s: RunState, seconds: number): RunState => (s.finished ? s : { ...s, left: s.left + seconds });

export const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- ready-made routines (the person's to edit)

export interface Preset { name: string; time: string | null; days: number[]; steps: [string, number][] }
export const PRESETS: Preset[] = [
  { name: 'Morning reset', time: '07:30', days: [], steps: [['Drink a glass of water', 2], ['Stretch or walk', 5], ['Make your bed', 3], ['Look at today’s plan', 5]] },
  { name: 'Evening wind-down', time: '21:30', days: [], steps: [['Tidy one surface', 5], ['Prepare tomorrow’s bag and clothes', 5], ['Screens off, lights low', 2], ['Write down 3 things from today', 5]] },
  { name: 'Deep work start', time: null, days: [1, 2, 3, 4, 5], steps: [['Clear the desk', 2], ['Phone away', 1], ['Pick the one task', 2], ['Write the first step', 3]] },
  { name: 'Weekly tidy', time: '10:00', days: [6], steps: [['Laundry on', 5], ['Quick clean: kitchen and bathroom', 20], ['Plan the week', 15], ['Check bills and subscriptions', 10]] },
];

// ---------------------------------------------------------------- input checks + database

export interface RoutineInput { name: string; steps: { title: string; minutes: number }[]; time: string | null; days: number[] }

export function validate(i: RoutineInput): string | null {
  if (!i.name.trim()) return 'Give the routine a name.';
  const steps = i.steps.filter((s) => s.title.trim());
  if (steps.length === 0) return 'Add at least one step.';
  if (steps.length > MAX_STEPS) return `A routine can have up to ${MAX_STEPS} steps.`;
  if (i.time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time)) return 'Pick a valid time, or leave it empty.';
  return null;
}

const cleanSteps = (steps: RoutineInput['steps']): RoutineStep[] =>
  steps.filter((s) => s.title.trim()).slice(0, MAX_STEPS).map((s) => ({ id: newId('step'), title: s.title.trim().slice(0, 120), minutes: clampMin(s.minutes) }));
const cleanDays = (d: number[]) => [...new Set(d.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort((a, b) => a - b);

export const listRoutines = async (): Promise<Routine[]> => (await getAll('routines')).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export async function addRoutine(i: RoutineInput): Promise<Routine> {
  const at = nowIso();
  const r: Routine = { id: newId('rtn'), name: i.name.trim().slice(0, 80), steps: cleanSteps(i.steps), time: i.time || null, days: cleanDays(i.days), runs: [], createdAt: at, updatedAt: at };
  await put('routines', r); bump();
  return r;
}

export async function updateRoutine(id: string, i: RoutineInput): Promise<Routine | undefined> {
  const cur = await get('routines', id);
  if (!cur) return undefined;
  // keep the ids of steps that were only edited, so nothing else depends on them being new
  const r: Routine = { ...cur, name: i.name.trim().slice(0, 80), steps: cleanSteps(i.steps), time: i.time || null, days: cleanDays(i.days), updatedAt: nowIso() };
  await put('routines', r); bump();
  return r;
}

export async function deleteRoutine(id: string): Promise<Routine | undefined> {
  const cur = await get('routines', id);
  if (!cur) return undefined;
  await remove('routines', id); bump();
  return cur;
}

export async function restoreRoutine(r: Routine): Promise<void> { await put('routines', r); bump(); }

/** Record a finished run for a day (once per day). */
export async function completeRun(id: string, day: DateKey = today()): Promise<Routine | undefined> {
  const cur = await get('routines', id);
  if (!cur) return undefined;
  if (cur.runs.includes(day)) return cur;
  const r: Routine = { ...cur, runs: [...cur.runs, day].sort().slice(-KEEP_RUNS), updatedAt: nowIso() };
  await put('routines', r); bump();
  return r;
}

/** Take back today's run (the Undo on "Routine done"). */
export async function undoRun(id: string, day: DateKey = today()): Promise<void> {
  const cur = await get('routines', id);
  if (!cur) return;
  await put('routines', { ...cur, runs: cur.runs.filter((d) => d !== day), updatedAt: nowIso() }); bump();
}
