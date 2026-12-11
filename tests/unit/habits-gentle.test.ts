import { describe, expect, it } from 'vitest';
import { gentleStreaksOn, habitStats } from '../../src/lib/domain/habits';
import { addDays } from '../../src/lib/util/dates';
import type { Habit } from '../../src/lib/db/schema';

const at = '2026-01-01T00:00:00.000Z';
const habit = (frequency: Habit['frequency'], createdOn = '2026-08-01'): Habit =>
  ({ id: 'h', name: 'H', frequency, color: '', icon: '', archived: false, order: 0, createdOn, createdAt: at, updatedAt: at });
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
const without = (list: string[], ...drop: string[]) => new Set(list.filter((d) => !drop.includes(d)));
const daily = habit({ kind: 'daily' });
const today = '2026-09-26'; // Saturday
const G = { gentle: true };

describe('gentle streaks: the setting', () => {
  it('is on unless it is explicitly false', () => {
    expect(gentleStreaksOn(undefined)).toBe(true);
    expect(gentleStreaksOn(null)).toBe(true);
    expect(gentleStreaksOn({})).toBe(true);
    expect(gentleStreaksOn({ gentleStreaks: true })).toBe(true);
    expect(gentleStreaksOn({ gentleStreaks: false })).toBe(false);
  });

  it('the pure function stays strict unless asked (and still takes a window number)', () => {
    const done = without(days('2026-09-10', 16), '2026-09-20'); // 10..25 minus the 20th
    expect(habitStats(daily, done, today).current).toBe(5);
    expect(habitStats(daily, done, today, 1, 30).current).toBe(5);
    expect(habitStats(daily, done, today).gentle).toBe(false);
    expect(habitStats(daily, done, today).restDays).toEqual([]);
  });
});

describe('gentle streaks: daily', () => {
  it('one missed day is a rest day: the streak carries on (the rest day is not counted)', () => {
    const done = without(days('2026-09-10', 16), '2026-09-20');
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(15);
    expect(s.best).toBe(15);
    expect(s.restDays).toEqual(['2026-09-20']);
    expect(s.recentRest).toBe('2026-09-20');
    expect(s.gentle).toBe(true);
  });

  it('two misses within 7 days still break it', () => {
    const done = without(days('2026-09-10', 16), '2026-09-18', '2026-09-22');
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(6); // 23..25, rest on the 22nd, 19..21 — then the 18th is only 4 days earlier: stop
    expect(s.restDays).toEqual(['2026-09-22']);
  });

  it('two misses 7+ days apart are both rest days', () => {
    const done = without(days('2026-09-01', 25), '2026-09-10', '2026-09-17');
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(23);
    expect(s.restDays).toEqual(['2026-09-17', '2026-09-10']);
    expect(s.recentRest).toBe(null); // the 17th is 9 days ago: a fresh rest day is available again
  });

  it('two missed days in a row break it', () => {
    const done = without(days('2026-09-10', 16), '2026-09-20', '2026-09-21');
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(4);
    expect(s.restDays).toEqual([]);
  });

  it('yesterday missed and today not done yet: the streak is alive on a rest day', () => {
    const done = new Set(days('2026-09-15', 10)); // 15..24, 25 missed
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(10);
    expect(s.recentRest).toBe('2026-09-25');
    expect(habitStats(daily, done, today).current).toBe(0); // strict: broken
  });

  it('misses before the first completion are never rest days', () => {
    const done = new Set(days('2026-09-24', 2)); // created 08-01, only 24..25 done
    const s = habitStats(daily, done, today, 1, G);
    expect(s.current).toBe(2);
    expect(s.restDays).toEqual([]);
    expect(s.recentRest).toBe(null);
  });

  it('nothing done at all: no streak and no rest day', () => {
    const s = habitStats(daily, new Set(), today, 1, G);
    expect(s.current).toBe(0);
    expect(s.restDays).toEqual([]);
  });

  it('best streak uses the same rule', () => {
    // 1..20 with the 8th missed, then a break (22, 23 missed), then 24..25
    const done = without(days('2026-09-01', 25), '2026-09-08', '2026-09-21', '2026-09-22', '2026-09-23');
    const s = habitStats(daily, done, today, 1, G);
    expect(s.best).toBe(19);
    expect(s.current).toBe(2);
    expect(habitStats(daily, done, today).best).toBe(12); // strict: 9..20
  });

  it('the completion rate is never softened', () => {
    const done = without(days('2026-09-17', 9), '2026-09-20');
    const strict = habitStats(habit({ kind: 'daily' }, '2026-09-17'), done, today);
    const gentle = habitStats(habit({ kind: 'daily' }, '2026-09-17'), done, today, 1, G);
    expect(gentle.rate).toBe(strict.rate);
    expect(gentle.rate).toBeCloseTo(8 / 9);
  });
});

describe('gentle streaks: weekdays', () => {
  const mwf: Habit['frequency'] = { kind: 'weekdays', days: [1, 3, 5] };
  it('a missed due day is a rest day; non-due days still never count', () => {
    // Mon 14, Wed 16, (Fri 18 missed), Mon 21, Wed 23, Fri 25
    const done = new Set(['2026-09-14', '2026-09-16', '2026-09-21', '2026-09-23', '2026-09-25']);
    const s = habitStats(habit(mwf), done, today, 1, G);
    expect(s.current).toBe(5);
    expect(s.restDays).toEqual(['2026-09-18']);
    expect(habitStats(habit(mwf), done, today).current).toBe(3);
  });
  it('the same weekday missed two weeks running is 7 days apart: both are rest days', () => {
    const done = new Set(['2026-09-09', '2026-09-11', '2026-09-16', '2026-09-18', '2026-09-23', '2026-09-25']); // Mondays 14 and 21 missed
    const s = habitStats(habit(mwf), done, today, 1, G);
    expect(s.current).toBe(6);
    expect(s.restDays).toEqual(['2026-09-21', '2026-09-14']);
  });
});

describe('gentle streaks: times per week', () => {
  const f = { kind: 'times-per-week', times: 3 } as const;
  // weeks (Mon): 08-24, 08-31, 09-07, 09-14, current 09-21
  it('a past week one check-in short is a rest week', () => {
    const done = new Set(['2026-08-24', '2026-08-25', '2026-08-26', '2026-08-31', '2026-09-01', '2026-09-02', '2026-09-07', '2026-09-08', '2026-09-09', /* 09-14 week: only 2 */ '2026-09-14', '2026-09-15']);
    const s = habitStats(habit(f), done, today, 1, G);
    expect(s.unit).toBe('week');
    expect(s.current).toBe(3);
    expect(s.restDays).toEqual(['2026-09-14']);
    expect(s.recentRest).toBe('2026-09-14');
    expect(habitStats(habit(f), done, today, 1).current).toBe(0);
  });
  it('a week two check-ins short still breaks it', () => {
    const done = new Set(['2026-08-31', '2026-09-01', '2026-09-02', '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-14']);
    expect(habitStats(habit(f), done, today, 1, G).current).toBe(0);
  });
  it('two short weeks within 4 weeks break it', () => {
    const done = new Set(['2026-08-24', '2026-08-25', '2026-08-26', '2026-08-31', '2026-09-01', '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-14', '2026-09-15']);
    const s = habitStats(habit(f), done, today, 1, G);
    expect(s.current).toBe(1); // 09-14 rest, 09-07 met, 08-31 short again within 4 weeks → stop
    expect(s.restDays).toEqual(['2026-09-14']);
  });
  it('the week in progress never needs a rest week', () => {
    const done = new Set(['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-22']);
    const s = habitStats(habit(f), done, today, 1, G);
    expect(s.current).toBe(1);
    expect(s.restDays).toEqual([]);
  });
});

describe('gentle streaks: every consumer uses the same rule', () => {
  it('the week report counts a streak bridged by a rest day only when gentle is on', async () => {
    const { computeWeekReport } = await import('../../src/lib/domain/weekReport');
    const habitLogs = [...without(days('2026-09-10', 18), '2026-09-20')].map((d) => ({ id: `h|${d}`, habitId: 'h', date: d, createdAt: at }));
    const raw = { start: '2026-09-21', weekStartsOn: 1 as const, enabled: ['habits' as const], currency: 'USD', tasks: [], habits: [daily], habitLogs, sessions: [], workouts: [], wellness: [], transactions: [], goals: [], goalProgress: [] };
    // the report ends Sunday 09-27: 21..27 done = 7 strict; gentle bridges the 20th: 17 days (10..27 minus the 20th)
    expect(computeWeekReport(raw).streaks[0]?.current).toBe(7);
    expect(computeWeekReport({ ...raw, gentleStreaks: true }).streaks[0]?.current).toBe(17);
  });
});
