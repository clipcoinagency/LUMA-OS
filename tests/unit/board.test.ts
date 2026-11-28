import { describe, expect, it } from 'vitest';
import { buildBoard, columnOf, COLUMNS, dateFor, moveChange, weekEnd } from '../../src/lib/domain/board';
import type { Task } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const WED = D('2026-11-25');          // a Wednesday — with Monday-first weeks the week ends Sunday 29th
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: WED, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: D('2026-11-01'), createdAt: '2026-11-01T00:00:00Z', updatedAt: '', ...over });

describe('board: which column', () => {
  it('knows the end of the week for both week starts', () => {
    expect(weekEnd(WED, 1)).toBe('2026-11-29');
    expect(weekEnd(WED, 0)).toBe('2026-11-28');
  });
  it('sorts tasks into Today / Tomorrow / This week / Later / Someday', () => {
    expect(columnOf(task('a', { dueDate: D('2026-11-20') }), WED, 1)).toBe('today');            // overdue lands in Today
    expect(columnOf(task('a'), WED, 1)).toBe('today');
    expect(columnOf(task('a', { dueDate: D('2026-11-26') }), WED, 1)).toBe('tomorrow');
    expect(columnOf(task('a', { dueDate: D('2026-11-28') }), WED, 1)).toBe('week');
    expect(columnOf(task('a', { dueDate: D('2026-11-30') }), WED, 1)).toBe('later');
    expect(columnOf(task('a', { dueDate: D('2026-11-29') }), WED, 0)).toBe('later');            // Sunday-first: the 29th is next week
    expect(columnOf(task('a', { dueDate: null, createdOn: D('2026-10-01') }), WED, 1)).toBe('someday');
    expect(columnOf(task('a', { dueDate: null, createdOn: WED }), WED, 1)).toBe('someday');     // no date is Someday, even if written today — so a drop on Someday sticks
  });
  it('lists only open tasks, most pressing first inside a column', () => {
    const b = buildBoard([task('late', { dueDate: D('2026-11-20'), priority: 'low' }), task('urgent', { priority: 'high' }), task('plain'), task('done', { done: true }), task('timed', { dueTime: '09:00' })], WED, 1);
    expect(b.today.map((t) => t.id)).toEqual(['late', 'timed', 'urgent', 'plain']);
    expect(Object.values(b).flat().some((t) => t.id === 'done')).toBe(false);
    expect(COLUMNS.map((c) => c.id)).toEqual(['today', 'tomorrow', 'week', 'later', 'someday']);
  });
});

describe('board: dropping on a column', () => {
  it('sets the matching date', () => {
    expect(dateFor('today', WED, 1)).toBe('2026-11-25');
    expect(dateFor('tomorrow', WED, 1)).toBe('2026-11-26');
    expect(dateFor('week', WED, 1)).toBe('2026-11-27');
    expect(dateFor('later', WED, 1)).toBe('2026-11-30');
    expect(dateFor('someday', WED, 1)).toBeNull();
  });
  it('"This week" stays inside the week, and falls back sensibly on the last days', () => {
    expect(dateFor('week', D('2026-11-27'), 1)).toBe('2026-11-29');              // Friday → Sunday
    expect(columnOf(task('x', { dueDate: dateFor('week', D('2026-11-27'), 1) }), D('2026-11-27'), 1)).toBe('week');
    const sat = dateFor('week', D('2026-11-28'), 1);                              // Saturday: only Sunday is left, and tomorrow IS Sunday
    expect(sat).toBe('2026-11-30');                                                // …so it spills to the day after tomorrow rather than clash with Tomorrow
  });
  it('every column round-trips: dropping on it puts the task in it', () => {
    for (const day of [D('2026-11-23'), D('2026-11-25'), D('2026-11-27'), D('2026-11-29')]) for (const ws of [0, 1] as const) {
      for (const col of ['today', 'tomorrow', 'later'] as const) expect(columnOf({ dueDate: dateFor(col, day, ws), createdOn: D('2026-01-01') }, day, ws)).toBe(col);
      expect(columnOf({ dueDate: dateFor('someday', day, ws), createdOn: D('2026-01-01') }, day, ws)).toBe('someday');
    }
  });
  it('moving to Someday clears the time and the reminder that depended on a date', () => {
    expect(moveChange('someday', WED, 1)).toEqual({ dueDate: null, dueTime: null, reminder: false, remindedOn: null });
    expect(moveChange('tomorrow', WED, 1)).toEqual({ dueDate: '2026-11-26', remindedOn: null });
  });
});
