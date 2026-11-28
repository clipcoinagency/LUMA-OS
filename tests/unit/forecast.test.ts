import { describe, expect, it } from 'vitest';
import { billsDueBetween, buildForecast, type ForecastInput } from '../../src/lib/domain/forecast';
import type { Transaction } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
let n = 0;
const tx = (date: string, type: Transaction['type'], amountMinor: number, currency = 'USD'): Transaction => ({ id: `t${++n}`, date: D(date), type, amountMinor, currency, categoryId: null, note: '', createdAt: '', updatedAt: '' });
const bill = (nextDue: string, amountMinor: number, cadence: 'weekly' | 'monthly' | 'yearly' = 'monthly', over = {}) => ({ amountMinor, currency: 'USD', cadence, anchor: D(nextDue), nextDue: D(nextDue), paused: false, ...over });
const input = (over: Partial<ForecastInput> = {}): ForecastInput => ({ day: D('2026-11-10'), currency: 'USD', txns: [], bills: [], ...over });

describe('forecast: bills still to come', () => {
  it('counts bills due from today to the end of the month, not those later', () => {
    expect(billsDueBetween([bill('2026-11-15', 1000), bill('2026-12-01', 5000), bill('2026-11-10', 300)], 'USD', D('2026-11-10'), D('2026-11-30'))).toBe(1300);
  });
  it('counts a weekly bill every time it falls due, and an overdue bill once', () => {
    expect(billsDueBetween([bill('2026-11-12', 100, 'weekly')], 'USD', D('2026-11-10'), D('2026-11-30'))).toBe(300);   // 12th, 19th, 26th
    expect(billsDueBetween([bill('2026-08-05', 700, 'monthly')], 'USD', D('2026-11-10'), D('2026-11-30'))).toBe(700);  // overdue once; the next one is 5 Dec
  });
  it('ignores paused bills, other currencies and nonsense amounts', () => {
    expect(billsDueBetween([bill('2026-11-15', 1000, 'monthly', { paused: true }), bill('2026-11-15', 1000, 'monthly', { currency: 'EUR' }), bill('2026-11-15', -5)], 'USD', D('2026-11-10'), D('2026-11-30'))).toBe(0);
  });
});

describe('forecast: safe to spend', () => {
  const base = () => [tx('2026-11-01', 'income', 400000), tx('2026-11-03', 'expense', 145000), tx('2026-11-05', 'saving', 25000), tx('2026-11-06', 'expense', 10000), tx('2026-11-08', 'expense', 5000), tx('2026-11-10', 'expense', 2000)];
  it('is income minus spent, saved and the bills still due, spread over the days left', () => {
    const f = buildForecast(input({ txns: base(), bills: [bill('2026-11-20', 30000)] }));
    expect(f).toMatchObject({ daysInMonth: 30, dayOfMonth: 10, daysLeft: 21, incomeMinor: 400000, expenseMinor: 162000, savingMinor: 25000, billsAheadMinor: 30000 });
    expect(f.availableMinor).toBe(400000 - 162000 - 25000 - 30000);
    expect(f.safeDailyMinor).toBe(Math.floor(183000 / 21));
    expect(f.spentTodayMinor).toBe(2000);
    expect(f.todayLeftMinor).toBe(Math.floor(183000 / 21) - 2000);
  });
  it('has no safe figure when no income was recorded — it says so instead of guessing', () => {
    const f = buildForecast(input({ txns: [tx('2026-11-03', 'expense', 5000)] }));
    expect(f.availableMinor).toBeNull(); expect(f.safeDailyMinor).toBeNull(); expect(f.todayLeftMinor).toBeNull(); expect(f.safeLine).toBeNull();
  });
  it('never shows a negative daily allowance, and reports being over', () => {
    const f = buildForecast(input({ txns: [tx('2026-11-01', 'income', 10000), tx('2026-11-02', 'expense', 20000)] }));
    expect(f.availableMinor).toBe(-10000);
    expect(f.safeDailyMinor).toBe(0);
    expect(f.todayLeftMinor).toBe(0);
  });
  it('ignores other currencies and other months', () => {
    const f = buildForecast(input({ txns: [tx('2026-11-01', 'income', 100000), tx('2026-11-02', 'expense', 9999, 'EUR'), tx('2026-10-30', 'expense', 7777)] }));
    expect(f.expenseMinor).toBe(0);
  });
});

describe('forecast: pace', () => {
  it('needs a few days and a few purchases before projecting', () => {
    expect(buildForecast(input({ day: D('2026-11-03'), txns: [tx('2026-11-01', 'expense', 1000), tx('2026-11-02', 'expense', 1000), tx('2026-11-03', 'expense', 1000)] })).paceProjectionMinor).toBeNull();
    expect(buildForecast(input({ txns: [tx('2026-11-02', 'expense', 1000)] })).paceProjectionMinor).toBeNull();
  });
  it('projects the month at the current daily pace and compares it with what is spendable', () => {
    const f = buildForecast(input({ txns: [tx('2026-11-01', 'income', 300000), tx('2026-11-02', 'expense', 40000), tx('2026-11-05', 'expense', 40000), tx('2026-11-09', 'expense', 40000)] }));
    expect(f.paceProjectionMinor).toBe(Math.round((120000 / 10) * 30));
    expect(f.paceStatus).toBe('over');
    expect(buildForecast(input({ txns: [tx('2026-11-01', 'income', 900000), tx('2026-11-02', 'expense', 10000), tx('2026-11-05', 'expense', 10000), tx('2026-11-09', 'expense', 10000)] })).paceStatus).toBe('under');
  });
  it('builds the running total by day and a straight safe line across the month', () => {
    const f = buildForecast(input({ txns: [tx('2026-11-01', 'income', 300000), tx('2026-11-02', 'expense', 100), tx('2026-11-04', 'expense', 200)] }));
    expect(f.cumulative).toHaveLength(10);
    expect(f.cumulative.slice(0, 5)).toEqual([0, 100, 100, 300, 300]);
    expect(f.safeLine).toHaveLength(30);
    expect(f.safeLine![29]).toBe(300000);
    expect(f.safeLine![0]).toBeLessThan(f.safeLine![29]!);
  });
});
