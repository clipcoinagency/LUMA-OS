import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot } from '../../src/lib/db/defaults';
import { closeDB } from '../../src/lib/db/idb';
import {
  addRoutine, addTime, advance, back, clock, completeRun, daysLabel, deleteRoutine, doneOn, isDueOn, listRoutines, PRESETS, restoreRoutine, runsThisWeek,
  startRun, streak, summary, tick, totalMinutes, undoRun, updateRoutine, validate,
} from '../../src/lib/domain/routines';
import type { Routine, RoutineStep } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const step = (title: string, minutes: number): RoutineStep => ({ id: title, title, minutes });
const routine = (over: Partial<Routine> = {}): Routine => ({ id: 'r1', name: 'Morning', steps: [step('Water', 2), step('Stretch', 5), step('Plan', 3)], time: '07:30', days: [], runs: [], createdAt: '2026-12-01T00:00:00Z', updatedAt: '', ...over });

describe('routine basics', () => {
  it('adds up the time and words the summary', () => {
    expect(totalMinutes(routine())).toBe(10);
    expect(summary(routine())).toBe('3 steps · 10 min');
    expect(summary(routine({ steps: [step('One', 1)] }))).toBe('1 step · 1 min');
  });
  it('knows which days it is for', () => {
    expect(isDueOn(routine(), D('2026-12-06'))).toBe(true);                       // every day
    const weekdays = routine({ days: [1, 2, 3, 4, 5] });
    expect(isDueOn(weekdays, D('2026-12-07'))).toBe(true);                         // Monday
    expect(isDueOn(weekdays, D('2026-12-06'))).toBe(false);                        // Sunday
    expect(daysLabel([])).toBe('Every day'); expect(daysLabel([1, 2, 3, 4, 5])).toBe('Weekdays'); expect(daysLabel([6, 0])).toBe('Weekends');
    expect(daysLabel([3, 1, 5])).toBe('Mon, Wed, Fri'); expect(daysLabel([0, 1])).toBe('Mon, Sun');
  });
});

describe('streaks', () => {
  it('counts consecutive done days and does not break until today has passed', () => {
    const r = routine({ runs: [D('2026-12-04'), D('2026-12-05'), D('2026-12-06')] });
    expect(streak(r, D('2026-12-06'))).toBe(3);        // done today
    expect(streak(r, D('2026-12-07'))).toBe(3);        // not yet today: still alive
    expect(streak(r, D('2026-12-08'))).toBe(0);        // a whole day was missed
  });
  it('skips days the routine is not meant for', () => {
    const r = routine({ days: [1, 3, 5], runs: [D('2026-12-02'), D('2026-12-04'), D('2026-12-07')] });   // Wed, Fri, Mon
    expect(streak(r, D('2026-12-07'))).toBe(3);
    expect(streak(r, D('2026-12-06'))).toBe(2);        // Sunday: not due, last due day Fri was done
  });
  it('counts runs in the last seven days', () => {
    const r = routine({ runs: [D('2026-11-29'), D('2026-12-02'), D('2026-12-06')] });
    expect(runsThisWeek(r, D('2026-12-06'))).toBe(2);
    expect(doneOn(r, D('2026-12-06'))).toBe(true); expect(doneOn(r, D('2026-12-05'))).toBe(false);
  });
});

describe('the guided run', () => {
  const steps = [step('Water', 2), step('Stretch', 5), step('Plan', 3)];
  it('starts on the first step with its time', () => {
    const s = startRun(steps);
    expect(s).toMatchObject({ index: 0, left: 120, finished: false, paused: false });
    expect(startRun([]).finished).toBe(true);
  });
  it('counts down, never below zero, and waits for the person at zero', () => {
    let s = tick(startRun(steps), 90);
    expect(s.left).toBe(30); expect(s.elapsed).toBe(90);
    s = tick(s, 500);
    expect(s.left).toBe(0); expect(s.index).toBe(0);   // does not move on by itself
  });
  it('does not count while paused', () => {
    const s = tick({ ...startRun(steps), paused: true }, 60);
    expect(s.left).toBe(120);
  });
  it('moves through the steps, marking done and skipped, and finishes after the last', () => {
    let s = advance(startRun(steps), steps);
    expect(s).toMatchObject({ index: 1, left: 300 }); expect(s.done).toEqual([true, false, false]);
    s = advance(s, steps, 'skip');
    expect(s).toMatchObject({ index: 2, left: 180 }); expect(s.skipped).toEqual([false, true, false]);
    s = advance(s, steps);
    expect(s.finished).toBe(true); expect(s.done).toEqual([true, false, true]);
    expect(advance(s, steps)).toBe(s);
  });
  it('can go back to redo a step, and add time', () => {
    let s = advance(startRun(steps), steps);
    s = back(s, steps);
    expect(s).toMatchObject({ index: 0, left: 120 }); expect(s.done[0]).toBe(false);
    expect(back(s, steps)).toBe(s);
    expect(addTime(s, 60).left).toBe(180);
  });
  it('writes the clock as m:ss', () => { expect(clock(0)).toBe('0:00'); expect(clock(65)).toBe('1:05'); expect(clock(600)).toBe('10:00'); });
});

describe('checks and presets', () => {
  it('validates what the form gives it', () => {
    expect(validate({ name: ' ', steps: [{ title: 'a', minutes: 1 }], time: null, days: [] })).toMatch(/name/);
    expect(validate({ name: 'x', steps: [{ title: ' ', minutes: 1 }], time: null, days: [] })).toMatch(/step/);
    expect(validate({ name: 'x', steps: [{ title: 'a', minutes: 1 }], time: '25:00', days: [] })).toMatch(/time/);
    expect(validate({ name: 'x', steps: [{ title: 'a', minutes: 1 }], time: '07:05', days: [] })).toBeNull();
  });
  it('ships four sensible presets', () => {
    expect(PRESETS).toHaveLength(4);
    for (const p of PRESETS) { expect(p.steps.length).toBeGreaterThan(2); expect(validate({ name: p.name, steps: p.steps.map(([title, minutes]) => ({ title, minutes })), time: p.time, days: p.days })).toBeNull(); }
  });
});

describe('storage', () => {
  beforeEach(async () => { await closeDB(); globalThis.indexedDB = new IDBFactory(); await boot(); });
  it('adds, edits, runs, undoes, deletes and restores', async () => {
    const r = await addRoutine({ name: '  Morning reset ', steps: [{ title: 'Water', minutes: 2 }, { title: '  ', minutes: 4 }, { title: 'Stretch', minutes: 999 }], time: '07:30', days: [3, 1, 1, 9] });
    expect(r).toMatchObject({ name: 'Morning reset', time: '07:30', days: [1, 3], runs: [] });
    expect(r.steps.map((s) => [s.title, s.minutes])).toEqual([['Water', 2], ['Stretch', 120]]);   // blank step dropped, minutes capped
    const e = await updateRoutine(r.id, { name: 'Morning', steps: [{ title: 'Water', minutes: 3 }], time: null, days: [] });
    expect(e).toMatchObject({ name: 'Morning', time: null, days: [] });
    await completeRun(r.id, D('2026-12-06'));
    await completeRun(r.id, D('2026-12-06'));   // once per day
    expect((await listRoutines())[0]!.runs).toEqual(['2026-12-06']);
    await undoRun(r.id, D('2026-12-06'));
    expect((await listRoutines())[0]!.runs).toEqual([]);
    const gone = await deleteRoutine(r.id);
    expect(await listRoutines()).toHaveLength(0);
    await restoreRoutine(gone!);
    expect(await listRoutines()).toHaveLength(1);
  });
  it('keeps only the last 120 run days', async () => {
    const r = await addRoutine({ name: 'x', steps: [{ title: 'a', minutes: 1 }], time: null, days: [] });
    for (let i = 1; i <= 130; i++) { const d = new Date(2026, 0, i); await completeRun(r.id, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` as DateKey); }
    expect((await listRoutines())[0]!.runs).toHaveLength(120);
  });
});
