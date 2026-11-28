import { describe, expect, it } from 'vitest';
import { autoSchedule, busySlots, durationLabel, estimateOf, freeSlots, mergeSlots, toHM, toMin, type PlanInput } from '../../src/lib/domain/dayplan';
import type { Task } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const DAY = '2026-11-28';
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: DAY as DateKey, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: DAY as DateKey, createdAt: '2026-11-01T00:00:00Z', updatedAt: '', estimateMin: 30, ...over });
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ nowMin: 0, workStart: 9 * 60, workEnd: 18 * 60, events: [], tasks: [], day: DAY, ...over });
const ev = (id: string, start: string, end: string | null) => ({ id, title: id, startTime: start, endTime: end, allDay: false });

describe('day plan: time maths', () => {
  it('converts and labels minutes', () => {
    expect(toMin('09:30')).toBe(570); expect(toHM(570)).toBe('09:30'); expect(toHM(5)).toBe('00:05');
    expect(durationLabel(30)).toBe('30 min'); expect(durationLabel(120)).toBe('2 h'); expect(durationLabel(210)).toBe('3 h 30 min');
    expect(estimateOf({ estimateMin: null })).toBe(30); expect(estimateOf({ estimateMin: 45 })).toBe(45); expect(estimateOf({ estimateMin: 0 })).toBe(30);
  });
  it('merges overlapping and touching intervals', () => {
    expect(mergeSlots([{ start: 60, end: 120 }, { start: 100, end: 180 }, { start: 180, end: 200 }, { start: 300, end: 310 }])).toEqual([{ start: 60, end: 200 }, { start: 300, end: 310 }]);
    expect(mergeSlots([{ start: 10, end: 10 }])).toEqual([]);
  });
  it('treats events as busy (an hour when there is no end) and ignores all-day ones', () => {
    const busy = busySlots({ day: DAY, tasks: [], events: [ev('a', '10:00', '11:30'), ev('b', '14:00', null), { id: 'c', title: 'c', startTime: null, endTime: null, allDay: true }] });
    expect(busy).toEqual([{ start: 600, end: 690 }, { start: 840, end: 900 }]);
  });
  it('finds the gaps inside a window', () => {
    expect(freeSlots([{ start: 600, end: 660 }], 540, 720)).toEqual([{ start: 540, end: 600 }, { start: 660, end: 720 }]);
    expect(freeSlots([], 540, 600)).toEqual([{ start: 540, end: 600 }]);
    expect(freeSlots([{ start: 500, end: 800 }], 540, 720)).toEqual([]);
  });
});

describe('day plan: auto-schedule', () => {
  it('puts the most important task first, in the earliest gap that fits', () => {
    const p = autoSchedule(input({ tasks: [task('low', { priority: 'low' }), task('urgent', { priority: 'high', estimateMin: 60 })] }));
    expect(p.blocks.map((b) => [b.taskId, toHM(b.start), toHM(b.end)])).toEqual([['urgent', '09:00', '10:00'], ['low', '10:05', '10:35']]);
    expect(p.unscheduled).toEqual([]);
  });
  it('plans around events and never overlaps them', () => {
    const p = autoSchedule(input({ events: [ev('standup', '09:00', '10:00')], tasks: [task('a', { estimateMin: 45 })] }));
    expect(toHM(p.blocks[0]!.start)).toBe('10:00');
    const tight = autoSchedule(input({ events: [ev('x', '09:00', '09:40'), ev('y', '10:00', '12:00')], tasks: [task('big', { estimateMin: 60 })] }));
    expect(toHM(tight.blocks[0]!.start)).toBe('12:00');               // the 20-minute gap is too small
  });
  it('keeps tasks that already have a time where they are, and plans around them', () => {
    const fixed = task('fixed', { dueTime: '09:00', estimateMin: 60 });
    const p = autoSchedule(input({ tasks: [fixed, task('free', { estimateMin: 30 })] }));
    expect(p.blocks.map((b) => b.taskId)).toEqual(['free']);
    expect(toHM(p.blocks[0]!.start)).toBe('10:00');
    expect(p.plannedMin).toBe(60 + 30);
  });
  it('starts from now, rounded up, never in the past', () => {
    const p = autoSchedule(input({ nowMin: 13 * 60 + 7, tasks: [task('a')] }));
    expect(toHM(p.blocks[0]!.start)).toBe('13:10');
    expect(p.windowStart).toBe(13 * 60 + 10);
  });
  it('says what does not fit instead of squeezing it in', () => {
    const p = autoSchedule(input({ workStart: 9 * 60, workEnd: 10 * 60, tasks: [task('a', { estimateMin: 45 }), task('b', { estimateMin: 45 })] }));
    expect(p.blocks).toHaveLength(1);
    expect(p.unscheduled.map((t) => t.id)).toEqual(['b']);
    expect(p.freeMin).toBe(60);
  });
  it('is empty after the working day, with no free time', () => {
    const p = autoSchedule(input({ nowMin: 19 * 60, tasks: [task('a')] }));
    expect(p.blocks).toEqual([]);
    expect(p.unscheduled).toHaveLength(1);
    expect(p.freeMin).toBe(0);
  });
  it('puts overdue work ahead of equal-priority work due today, and skips finished tasks', () => {
    const p = autoSchedule(input({ tasks: [task('today'), task('late', { dueDate: '2026-11-20' as DateKey }), task('done', { done: true })] }));
    expect(p.blocks.map((b) => b.taskId)).toEqual(['late', 'today']);
  });
  it('uses a default length for tasks without an estimate', () => {
    const p = autoSchedule(input({ tasks: [task('a', { estimateMin: null })] }));
    expect(p.blocks[0]!.end - p.blocks[0]!.start).toBe(30);
  });
});

import { beforeEach } from 'vitest';
import { closeDB, getAll } from '../../src/lib/db/idb';
import { createTask, updateTasks } from '../../src/lib/domain/tasks';

describe('day plan: saving', () => {
  beforeEach(async () => { await closeDB(); indexedDB.deleteDatabase('lifeos'); });
  it('writes several tasks in one go, skips ids that no longer exist, and keeps everything else', async () => {
    const a = await createTask({ title: 'A', dueDate: '2026-11-28' as DateKey }), b = await createTask({ title: 'B', dueDate: '2026-11-28' as DateKey, priority: 'high' });
    const n = await updateTasks([{ id: a.id, patch: { dueTime: '09:00', estimateMin: 45 } }, { id: b.id, patch: { dueTime: '10:00' } }, { id: 'gone', patch: { dueTime: '11:00' } }]);
    expect(n).toBe(2);
    const rows = await getAll('tasks');
    expect(rows.find((t) => t.id === a.id)).toMatchObject({ dueTime: '09:00', estimateMin: 45, title: 'A' });
    expect(rows.find((t) => t.id === b.id)).toMatchObject({ dueTime: '10:00', priority: 'high' });
    expect(await updateTasks([])).toBe(0);
  });
  it('stores a task estimate from the start', async () => {
    const t = await createTask({ title: 'Write', estimateMin: 90 });
    expect((await getAll('tasks')).find((x) => x.id === t.id)?.estimateMin).toBe(90);
  });
});
