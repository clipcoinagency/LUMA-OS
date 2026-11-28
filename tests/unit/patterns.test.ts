import { describe, expect, it } from 'vitest';
import { buildDayRows, evaluate, findPatterns, pearson, PAIRS, tStat, type DayRow } from '../../src/lib/domain/patterns';
import { computeInsights, type InsightsData } from '../../src/lib/domain/insights';
import { addDays, type DateKey } from '../../src/lib/util/dates';
import type { Task, WellnessDay, Workout } from '../../src/lib/db/schema';

const TODAY = '2026-10-01' as DateKey;
const row = (date: string, over: Partial<DayRow> = {}): DayRow => ({ date: date as DateKey, sleep: null, mood: null, water: null, steps: null, workoutMin: 0, focusMin: 0, tasksDone: 0, habitsDone: 0, ...over });
const pair = (id: string) => PAIRS.find((p) => p.id === id)!;
// a deterministic pseudo-random wobble, so "noise" is repeatable
const wobble = (i: number) => ((i * 7919) % 100) / 100;

describe('patterns: statistics', () => {
  it('pearson finds a perfect line and refuses a flat series', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
    expect(pearson([1, 2, 3], [5, 5, 5])).toBeNull();
    expect(pearson([1, 2], [1, 2])).toBeNull();
  });
  it('t grows with a stronger correlation and a bigger sample', () => {
    expect(tStat(0.5, 30)).toBeGreaterThan(tStat(0.5, 12));
    expect(tStat(0.2, 12)).toBeLessThan(2);
  });
});

describe('patterns: finding relationships', () => {
  it('finds sleep → mood when it is really there, and words it as a tendency', () => {
    const rows = Array.from({ length: 40 }, (_, i) => { const s = 5 + (i % 5); return row(addDays('2026-08-01' as DateKey, i), { sleep: s, mood: Math.min(5, Math.max(1, Math.round(s - 3 + wobble(i) - 0.5))) }); });
    const f = evaluate(rows, pair('sleep-mood'));
    expect(f).not.toBeNull();
    expect(f!.r).toBeGreaterThan(0.6);
    expect(f!.avgMore).toBeGreaterThan(f!.avgLess);
    expect(f!.nMore).toBeGreaterThanOrEqual(5);
  });

  it('stays silent when there is no relationship', () => {
    const rows = Array.from({ length: 60 }, (_, i) => row(addDays('2026-08-01' as DateKey, i), { sleep: 5 + wobble(i) * 4, mood: 1 + Math.floor(wobble(i * 13 + 5) * 5) }));
    expect(evaluate(rows, pair('sleep-mood'))).toBeNull();
  });

  it('needs at least 12 days where both sides were recorded', () => {
    const rows = Array.from({ length: 11 }, (_, i) => row(addDays('2026-08-01' as DateKey, i), { sleep: 4 + i * 0.5, mood: 1 + (i % 5) * 1 }));
    expect(evaluate(rows, pair('sleep-mood'))).toBeNull();
  });

  it('treats a missing entry as "not recorded", never as zero', () => {
    // mood is only recorded on the 6 days that happen to be low-sleep → nothing to compare
    const rows = Array.from({ length: 40 }, (_, i) => row(addDays('2026-08-01' as DateKey, i), { sleep: i < 6 ? 4 : 8, mood: i < 6 ? 2 : null }));
    expect(evaluate(rows, pair('sleep-mood'))).toBeNull();
  });

  it('looks at the NEXT day for lagged pairs (workout → tomorrow’s mood)', () => {
    const rows = Array.from({ length: 50 }, (_, i) => row(addDays('2026-08-01' as DateKey, i), { workoutMin: i % 2 === 0 ? 40 : 0, mood: i % 2 === 1 ? 4 : 2 })); // mood is high the day AFTER a workout
    const f = evaluate(rows, pair('workout-mood-next'));
    expect(f).not.toBeNull();
    expect(f!.avgMore).toBeGreaterThan(f!.avgLess + 1.5);
    // the same-day version of that data is not a pattern (mood is low on workout days)
    expect(evaluate(rows.map((r) => ({ ...r })), { ...pair('workout-mood-next'), lag: 0 })?.r ?? -1).toBeLessThan(0);
  });

  it('splits zero vs non-zero for things that are often zero (workouts)', () => {
    const rows = Array.from({ length: 40 }, (_, i) => row(addDays('2026-08-01' as DateKey, i), { workoutMin: i % 3 === 0 ? 30 : 0, mood: i % 3 === 0 ? 4 : 3 }));
    const f = evaluate(rows.map((r, i) => ({ ...r, mood: i > 0 && (i - 1) % 3 === 0 ? 4.5 : 3 })), pair('workout-mood-next'));
    expect(f?.nMore).toBeGreaterThanOrEqual(5);
  });

  it('ranks by strength and returns at most four', () => {
    const rows = Array.from({ length: 60 }, (_, i) => { const s = 5 + (i % 5); return row(addDays('2026-08-01' as DateKey, i), { sleep: s, mood: Math.min(5, Math.max(1, s - 3)), water: s, focusMin: s * 10, steps: s * 1000, habitsDone: s, tasksDone: s }); });
    const found = findPatterns(rows);
    expect(found.length).toBeLessThanOrEqual(4);
    expect(found.map((f) => f.score)).toEqual([...found.map((f) => f.score)].sort((a, b) => b - a));
  });
});

describe('patterns: from real records', () => {
  const task = (i: number, done: string): Task => ({ id: 't' + i, title: 't', notes: '', priority: 'none', dueDate: done, dueTime: null, reminder: false, remindedOn: null, tags: [], done: true, completedOn: done as DateKey, createdOn: '2026-07-01' as DateKey, createdAt: '', updatedAt: '' });
  const well = (date: string, sleep: number, mood: number): WellnessDay => ({ id: date, date: date as DateKey, water: null, sleepHours: sleep, mood: mood as WellnessDay['mood'], steps: null, weight: null, note: '', updatedAt: '' });
  const base = (over: Partial<InsightsData>): InsightsData => ({ today: TODAY, weekStartsOn: 1, enabled: ['tasks', 'wellness'], currency: 'USD', tasks: [], habits: [], habitLogs: [], sessions: [], workouts: [], wellness: [], transactions: [], categories: [], goals: [], goalProgress: [], ...over });

  it('rows end yesterday, start at the first record, and never invent days', () => {
    const d = base({ wellness: [well('2026-09-20', 7, 4)], tasks: [] });
    const rows = buildDayRows(d);
    expect(rows[0]!.date).toBe('2026-09-20');
    expect(rows.at(-1)!.date).toBe('2026-09-30');
    expect(rows.find((r) => r.date === '2026-09-25')!.sleep).toBeNull();
  });

  it('surfaces a real pattern as an Insight with the honest note, and nothing from an empty app', () => {
    expect(computeInsights(base({})).ready.filter((i) => i.area === 'patterns')).toEqual([]);
    const wellness: WellnessDay[] = [], workouts: Workout[] = [];
    for (let i = 0; i < 45; i++) { const date = addDays('2026-08-10' as DateKey, i); const s = 5 + (i % 5); wellness.push(well(date, s, Math.min(5, Math.max(1, s - 3)))); }
    const r = computeInsights(base({ wellness, workouts, tasks: [task(1, '2026-09-01')] }));
    const p = r.ready.find((i) => i.id === 'pattern-sleep-mood');
    expect(p).toBeDefined();
    expect(p!.note).toMatch(/not proof of cause/);
    expect(p!.series).toHaveLength(2);
    expect(p!.headline).toMatch(/tends to be higher/);
  });
});
