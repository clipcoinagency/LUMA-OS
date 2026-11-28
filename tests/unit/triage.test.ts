import { describe, expect, it } from 'vitest';
import { emptyTally, summarize, tally, triageQueue, triageReason, TRIAGE_KEYS } from '../../src/lib/domain/triage';
import type { Task } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const DAY = '2026-11-28' as DateKey;
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: DAY, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: '2026-11-01' as DateKey, createdAt: '2026-11-01T00:00:00Z', updatedAt: '', ...over });

describe('triage queue', () => {
  it('lists overdue tasks (longest overdue first), then undated ones (oldest first)', () => {
    const q = triageQueue([
      task('undated-new', { dueDate: null, createdAt: '2026-11-20T00:00:00Z' }), task('late-3', { dueDate: '2026-11-25' as DateKey }),
      task('undated-old', { dueDate: null, createdAt: '2026-10-01T00:00:00Z' }), task('late-20', { dueDate: '2026-11-08' as DateKey }),
    ], DAY);
    expect(q.map((t) => t.id)).toEqual(['late-20', 'late-3', 'undated-old', 'undated-new']);
  });
  it('leaves out tasks that are fine: due today or later, and finished ones', () => {
    const q = triageQueue([task('today'), task('tomorrow', { dueDate: '2026-11-29' as DateKey }), task('done', { dueDate: null, done: true }), task('doneLate', { dueDate: '2026-11-01' as DateKey, done: true })], DAY);
    expect(q).toEqual([]);
  });
  it('says why a task is there', () => {
    expect(triageReason({ dueDate: null }, DAY)).toBe('No date yet');
    expect(triageReason({ dueDate: '2026-11-27' as DateKey }, DAY)).toBe('Overdue since yesterday');
    expect(triageReason({ dueDate: '2026-11-18' as DateKey }, DAY)).toBe('Overdue by 10 days');
  });
  it('has one key per action, no clashes', () => {
    const keys = TRIAGE_KEYS.map((k) => k.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(TRIAGE_KEYS.map((k) => k.action)).toEqual(['today', 'tomorrow', 'week', 'later', 'someday', 'done', 'skip']);
  });
  it('tallies and words the outcome', () => {
    let t = emptyTally();
    for (const a of ['today', 'someday', 'done', 'delete', 'skip', 'skip'] as const) t = tally(t, a);
    expect(t).toEqual({ moved: 2, done: 1, deleted: 1, skipped: 2 });
    expect(summarize(t)).toBe('2 rescheduled · 1 done · 1 deleted · 2 skipped');
    expect(summarize(emptyTally())).toBe('Nothing changed');
  });
});
