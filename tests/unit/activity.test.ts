import { describe, expect, it } from 'vitest';
import { ago, buildActivity, type ActivityData } from '../../src/lib/domain/activity';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const data = (over: Partial<ActivityData> = {}): ActivityData => ({ enabled: ['tasks', 'finance', 'habits', 'notes'], tasks: [], transactions: [], sessions: [], habits: [], habitLogs: [], notes: [], payments: [], debts: [], ...over });
const task = (id: string, title: string, at: string, done = true) => ({ id, title, notes: '', priority: 'none' as const, dueDate: null, dueTime: null, reminder: false, remindedOn: null, tags: [], done, completedOn: done ? D('2026-11-28') : null, createdOn: D('2026-11-01'), createdAt: at, updatedAt: at });
const tx = (id: string, type: 'income' | 'expense' | 'saving', amountMinor: number, at: string, note = '') => ({ id, date: D('2026-11-28'), type, amountMinor, currency: 'USD', categoryId: null, note, createdAt: at, updatedAt: at });

describe('activity feed', () => {
  it('lists the latest things across modules, newest first', () => {
    const items = buildActivity(data({
      tasks: [task('a', 'Write report', '2026-11-28T10:00:00Z'), task('b', 'Open', '2026-11-28T12:00:00Z', false)],
      transactions: [tx('x', 'expense', 1250, '2026-11-28T11:00:00Z', 'Lunch'), tx('y', 'income', 400000, '2026-11-27T09:00:00Z')],
    }));
    expect(items.map((i) => i.title)).toEqual(['Spent $12.50', 'Finished “Write report”', 'Received $4,000.00']);
    expect(items[0]!.detail).toBe('Lunch');
  });
  it('only shows tasks that are actually finished', () => {
    expect(buildActivity(data({ tasks: [task('b', 'Open', '2026-11-28T12:00:00Z', false)] }))).toEqual([]);
  });
  it('hides modules that are switched off', () => {
    const items = buildActivity(data({ enabled: ['tasks'], tasks: [task('a', 'A', '2026-11-28T10:00:00Z')], transactions: [tx('x', 'expense', 100, '2026-11-28T11:00:00Z')] }));
    expect(items.map((i) => i.kind)).toEqual(['task']);
  });
  it('names repayments by direction, skips ones whose debt is gone, and words focus time', () => {
    const debts = [{ id: 'd1', person: 'Sam', direction: 'owe' as const, amountMinor: 5000, currency: 'USD', date: D('2026-11-01'), dueDate: null, note: '', settledOn: null, createdAt: '', updatedAt: '' }, { id: 'd2', person: 'Priya', direction: 'owed' as const, amountMinor: 5000, currency: 'USD', date: D('2026-11-01'), dueDate: null, note: '', settledOn: null, createdAt: '', updatedAt: '' }];
    const payments = [{ id: 'p1', debtId: 'd1', date: D('2026-11-28'), amountMinor: 2000, note: '', createdAt: '2026-11-28T09:00:00Z' }, { id: 'p2', debtId: 'd2', date: D('2026-11-28'), amountMinor: 1000, note: '', createdAt: '2026-11-28T08:00:00Z' }, { id: 'p3', debtId: 'gone', date: D('2026-11-28'), amountMinor: 1, note: '', createdAt: '2026-11-28T07:00:00Z' }];
    const sessions = [{ id: 's', date: D('2026-11-28'), startedAt: '', endedAt: '2026-11-28T13:00:00Z', seconds: 1500, plannedMin: 25, taskId: null, projectId: null, label: 'Deep work', createdAt: '' }];
    const items = buildActivity(data({ payments, debts, sessions }));
    expect(items.map((i) => i.title)).toEqual(['Focused for 25 min', 'Paid Sam $20.00', 'Priya paid you $10.00']);
  });
  it('caps the list', () => {
    const tasks = Array.from({ length: 30 }, (_, i) => task('t' + i, 'T' + i, `2026-11-${String(10 + (i % 18)).padStart(2, '0')}T10:00:00Z`));
    expect(buildActivity(data({ tasks }), 8)).toHaveLength(8);
  });
});

describe('ago', () => {
  const now = new Date('2026-11-28T12:00:00Z');
  it('words time plainly', () => {
    expect(ago('2026-11-28T11:59:40Z', now)).toBe('Just now');
    expect(ago('2026-11-28T11:48:00Z', now)).toBe('12 min ago');
    expect(ago('2026-11-28T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-11-27T09:00:00Z', now)).toBe('Yesterday');
    expect(ago('2026-11-24T09:00:00Z', now)).toBe('4 days ago');
    expect(ago('nonsense', now)).toBe('');
  });
});
