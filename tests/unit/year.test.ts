import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot } from '../../src/lib/db/defaults';
import { closeDB, get, put } from '../../src/lib/db/idb';
import {
  billDueDates, countdowns, currentQuarter, daysInYear, daysLabel, defaultYear, emptyPlan, hasReview, isLeapYear, loadPlan, loadYear,
  longestRun, markKinds, monthWeeks, moodByDay, normalizePlan, planKey, quarterOf, quarterRange, reviewStats, reviewYearFor, savePlan,
  topMood, weekdayLabels, yearDays, yearMarks, yearStatus, type ReviewSource,
} from '../../src/lib/domain/year';
import type { DateKey } from '../../src/lib/util/dates';
import type { Goal } from '../../src/lib/db/schema';

const D = (s: string) => s as DateKey;

describe('year: which year and its quarters', () => {
  it('opens on this year, and on next year once December arrives', () => {
    expect(defaultYear(D('2026-11-30'))).toBe(2026);
    expect(defaultYear(D('2026-12-01'))).toBe(2027);
    expect(defaultYear(D('2026-12-31'))).toBe(2027);
    expect(defaultYear(D('2027-01-01'))).toBe(2027);
  });
  it('finds the quarter boundaries, including a leap February', () => {
    expect(quarterOf(D('2027-03-31'))).toBe(1);
    expect(quarterOf(D('2027-04-01'))).toBe(2);
    expect(quarterOf(D('2027-09-30'))).toBe(3);
    expect(quarterOf(D('2027-10-01'))).toBe(4);
    expect(quarterRange(2027, 1)).toEqual({ from: '2027-01-01', to: '2027-03-31' });
    expect(quarterRange(2027, 2)).toEqual({ from: '2027-04-01', to: '2027-06-30' });
    expect(quarterRange(2027, 3)).toEqual({ from: '2027-07-01', to: '2027-09-30' });
    expect(quarterRange(2027, 4)).toEqual({ from: '2027-10-01', to: '2027-12-31' });
    expect(currentQuarter(2026, D('2026-12-10'))).toBe(4);
    expect(currentQuarter(2027, D('2026-12-10'))).toBeNull();
  });
  it('knows leap years (and the century rule)', () => {
    expect([2024, 2028, 2000].map(isLeapYear)).toEqual([true, true, true]);
    expect([2026, 2027, 1900, 2100].map(isLeapYear)).toEqual([false, false, false, false]);
    expect(daysInYear(2027)).toBe(365);
    expect(daysInYear(2028)).toBe(366);
    expect(yearDays(2028)).toHaveLength(366);
    expect(yearDays(2028)).toContain('2028-02-29');
    expect(yearDays(2027)).not.toContain('2027-02-29');
    expect(yearDays(2027)[0]).toBe('2027-01-01');
    expect(yearDays(2027).at(-1)).toBe('2027-12-31');
  });
  it('counts down to the year ahead and through the year in progress', () => {
    expect(yearStatus(2027, D('2026-12-10'))).toEqual({ kind: 'ahead', days: 22 });
    expect(yearStatus(2026, D('2026-12-10'))).toEqual({ kind: 'now', day: 344, total: 365, left: 21 });
    expect(yearStatus(2025, D('2026-12-10'))).toEqual({ kind: 'past' });
  });
});

describe('year: mini months honour the first day of the week', () => {
  it('pads March 2027 (starts on a Monday) for Monday and Sunday weeks', () => {
    const mon = monthWeeks(2027, 3, 1);
    expect(mon[0]![0]).toBe('2027-03-01');
    const sun = monthWeeks(2027, 3, 0);
    expect(sun[0]![0]).toBeNull();
    expect(sun[0]![1]).toBe('2027-03-01');
    for (const w of [...mon, ...sun]) expect(w).toHaveLength(7);
    expect(mon.flat().filter(Boolean)).toHaveLength(31);
  });
  it('February in a leap year has 29 days', () => {
    expect(monthWeeks(2028, 2, 1).flat().filter(Boolean)).toHaveLength(29);
    expect(monthWeeks(2027, 2, 1).flat().filter(Boolean)).toHaveLength(28);
  });
  it('labels weekdays in display order', () => {
    expect(weekdayLabels(1, 'en-US', 'short')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(weekdayLabels(0, 'en-US', 'short')[0]).toBe('Sun');
  });
});

describe('year: the plan', () => {
  it('normalises anything stored into a valid plan, trimming and capping text', () => {
    expect(normalizePlan(undefined)).toEqual(emptyPlan());
    const p = normalizePlan({ word: '  Steady  ', intention: 'x'.repeat(500), quarters: { q2: ' Ship it ', q9: 'no' }, pinned: ['g1', 4] });
    expect(p.word).toBe('Steady');
    expect(p.intention).toHaveLength(140);
    expect(p.quarters).toEqual({ q1: '', q2: 'Ship it', q3: '', q4: '' });
    expect(p.pinned).toEqual(['g1']);
  });
});

describe('year: marks, bills and countdowns', () => {
  const goals: Pick<Goal, 'deadline' | 'title' | 'status'>[] = [
    { title: 'Run a 10k', deadline: D('2027-05-01'), status: 'active' },
    { title: 'Old', deadline: D('2027-05-01'), status: 'archived' },
    { title: 'Done already', deadline: D('2027-01-20'), status: 'completed' },
    { title: 'Someday', deadline: null, status: 'active' },
  ];
  it('collects events, goal deadlines and bills by day, most important first', () => {
    const m = yearMarks(2027, {
      events: [{ date: D('2027-05-01'), title: 'Biology', kind: 'exam' }, { date: D('2027-05-01'), title: 'Party' }, { date: D('2026-12-31'), title: 'NYE' }],
      goals,
      bills: [{ name: 'Rent', cadence: 'monthly', anchor: D('2026-01-31'), nextDue: D('2026-12-31'), paused: false }],
    });
    expect(m.get(D('2027-05-01'))!.map((x) => x.kind)).toEqual(['goal', 'exam', 'event']);
    expect(m.has(D('2026-12-31'))).toBe(false);
    expect(m.get(D('2027-02-28'))).toEqual([{ kind: 'bill', title: 'Rent' }]);   // the 31st falls back to the 28th…
    expect(m.get(D('2027-03-31'))).toEqual([{ kind: 'bill', title: 'Rent' }]);   // …and returns to the 31st
    expect(markKinds(m.get(D('2027-05-01')))).toEqual(['goal', 'exam', 'event']);
  });
  it('bills: paused ones have no due dates; yearly ones land once', () => {
    expect(billDueDates({ cadence: 'monthly', anchor: D('2027-01-05'), nextDue: D('2027-01-05'), paused: true }, D('2027-01-01'), D('2027-12-31'))).toEqual([]);
    expect(billDueDates({ cadence: 'yearly', anchor: D('2026-06-01'), nextDue: D('2027-06-01'), paused: false }, D('2027-01-01'), D('2027-12-31'))).toEqual(['2027-06-01']);
    expect(billDueDates({ cadence: 'weekly', anchor: D('2027-01-04'), nextDue: D('2027-01-04'), paused: false }, D('2027-01-01'), D('2027-12-31'))).toHaveLength(52);
  });
  it('countdowns: only exams, deadlines and open goals from today on, soonest first, at most five', () => {
    const today = D('2026-12-10');
    const ev = [
      { date: D('2026-12-09'), title: 'Past exam', kind: 'exam' as const },
      { date: D('2026-12-10'), title: 'Essay', kind: 'deadline' as const },
      { date: D('2027-01-15'), title: 'Maths', kind: 'exam' as const },
      { date: D('2026-12-20'), title: 'Dinner', kind: 'event' as const },
      { date: D('2027-05-01'), title: 'Biology', kind: 'exam' as const },
    ];
    const c = countdowns(today, ev, goals);
    expect(c.map((x) => x.title)).toEqual(['Essay', 'Maths', 'Biology', 'Run a 10k']);
    expect(c[0]!.days).toBe(0);
    expect(c[1]!.days).toBe(36);
    expect(countdowns(today, [...ev, ...ev, ...ev], goals)).toHaveLength(5);
    expect([0, 1, 5].map(daysLabel)).toEqual(['Today', 'Tomorrow', 'in 5 days']);
  });
});

describe('year: moods', () => {
  it('a Wellness mood wins; otherwise journal moods are averaged', () => {
    const m = moodByDay(
      [{ date: D('2026-03-01'), mood: 2 }, { date: D('2026-03-02'), mood: null }],
      [
        { date: D('2026-03-01'), mood: 5, kind: 'journal' },
        { date: D('2026-03-02'), mood: 4, kind: 'journal' }, { date: D('2026-03-02'), mood: 5, kind: 'journal' },
        { date: D('2026-03-03'), mood: 1, kind: 'note' },
      ],
    );
    expect(m.get(D('2026-03-01'))).toBe(2);
    expect(m.get(D('2026-03-02'))).toBe(5);       // 4.5 rounds up
    expect(m.has(D('2026-03-03'))).toBe(false);   // plain notes don't carry a mood
  });
  it('the most common mood; ties go to the brighter one', () => {
    expect(topMood([])).toBeNull();
    expect(topMood([3, 3, 4])).toBe(3);
    expect(topMood([2, 4, 2, 4])).toBe(4);
  });
});

describe('year: review', () => {
  it('which year is reviewed', () => {
    expect(reviewYearFor(2027, D('2026-12-10'))).toEqual({ year: 2026, partial: true });
    expect(reviewYearFor(2026, D('2026-12-10'))).toEqual({ year: 2026, partial: true });
    expect(reviewYearFor(2026, D('2026-06-10'))).toEqual({ year: 2025, partial: false });
    expect(reviewYearFor(2025, D('2026-06-10'))).toBeNull();
  });
  it('longest run of days in a row, across a month end', () => {
    expect(longestRun([])).toBe(0);
    expect(longestRun([D('2026-01-31'), D('2026-02-01'), D('2026-02-02'), D('2026-02-04')])).toBe(3);
    expect(longestRun([D('2026-02-04'), D('2026-02-04')])).toBe(1);
  });
  it('totals only the year asked for, and nothing invented', () => {
    const src: ReviewSource = {
      tasks: [{ completedOn: D('2026-02-01') }, { completedOn: D('2025-12-31') }, { completedOn: null }],
      focus: [{ date: D('2026-01-02'), seconds: 3600 }, { date: D('2026-01-03'), seconds: 1800 }, { date: D('2027-01-01'), seconds: 9999 }],
      habitLogs: [
        { habitId: 'h1', date: D('2026-05-01') }, { habitId: 'h1', date: D('2026-05-02') }, { habitId: 'h1', date: D('2026-05-03') },
        { habitId: 'h2', date: D('2026-05-01') }, { habitId: 'h2', date: D('2026-05-02') },
      ],
      habits: [{ id: 'h1', name: 'Walk' }, { id: 'h2', name: 'Read' }],
      books: [{ finishedOn: D('2026-07-01'), status: 'finished' }, { finishedOn: D('2025-07-01'), status: 'finished' }, { finishedOn: null, status: 'reading' }],
      notes: [{ date: D('2026-01-01'), kind: 'journal', mood: 4 }, { date: D('2026-01-02'), kind: 'note' }],
      routines: [{ runs: [D('2025-12-30'), D('2026-01-01'), D('2026-01-02')] }],
      wellness: [{ date: D('2026-01-05'), mood: 4 }, { date: D('2026-01-06'), mood: 2 }],
    };
    const s = reviewStats(2026, src);
    expect(s.tasksDone).toBe(1);
    expect(s.focusHours).toBe(1.5);
    expect(s.habitCheckins).toBe(5);
    expect(s.longestStreak).toEqual({ days: 3, habit: 'Walk' });
    expect(s.booksFinished).toBe(1);
    expect(s.journalEntries).toBe(1);
    expect(s.routineRuns).toBe(2);
    expect(s.routineRunsCapped).toBe(false);
    expect(s.topMood).toBe(4);
    expect(s.moodDays).toBe(3);
    expect(hasReview(s)).toBe(true);
    const empty = reviewStats(2020, src);
    expect(hasReview(empty)).toBe(false);
    expect(empty.longestStreak).toBeNull();
  });
});

describe('year: storage', () => {
  beforeEach(async () => {
    await closeDB();
    globalThis.indexedDB = new IDBFactory();
    await boot();
  });
  it('saves the plan in the meta store under year:<YYYY> and reads it back', async () => {
    await savePlan(2027, { ...emptyPlan(), word: ' Bloom ', quarters: { q1: 'Move house', q2: '', q3: '', q4: '' } });
    expect((await get('meta', planKey(2027)))?.value).toMatchObject({ word: 'Bloom', quarters: { q1: 'Move house' } });
    expect((await loadPlan(2027)).word).toBe('Bloom');
    expect((await loadPlan(2028)).word).toBe('');
  });
  it('loads a year with goals, countdowns and a review of the year before', async () => {
    const at = '2026-01-01T00:00:00.000Z';
    await put('goals', { id: 'g', title: 'Run a 10k', description: '', target: 10, unit: 'km', current: 2, deadline: '2027-05-01', status: 'active', milestones: [], createdOn: '2026-11-01', completedOn: null, createdAt: at, updatedAt: at });
    await put('tasks', { id: 't', title: 'x', notes: '', priority: 'none', dueDate: null, dueTime: null, reminder: false, remindedOn: null, tags: [], done: true, completedOn: '2026-06-01', createdOn: '2026-06-01', createdAt: at, updatedAt: at });
    await put('wellness', { id: '2027-01-02', date: '2027-01-02', water: null, sleepHours: null, mood: 5, steps: null, weight: null, note: '', updatedAt: at });
    const y = await loadYear(2027, D('2026-12-10'));
    expect(y.marks.get(D('2027-05-01'))?.[0]).toEqual({ kind: 'goal', title: 'Run a 10k' });
    expect(y.countdowns[0]).toMatchObject({ title: 'Run a 10k', kind: 'goal' });
    expect(y.moods.get(D('2027-01-02'))).toBe(5);
    expect(y.ink.size).toBe(365);
    expect(y.review?.year).toBe(2026);
    expect(y.review?.tasksDone).toBe(1);
    expect(y.reviewPartial).toBe(true);
  });
});
