import { describe, expect, it } from 'vitest';
import { buildNowCard, pickTask, untilLabel, type NowInput } from '../../src/lib/domain/nowcard';
import type { Task } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const DAY = '2026-11-28' as DateKey;
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: DAY, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: '2026-11-01' as DateKey, createdAt: '2026-11-01T00:00:00Z', updatedAt: '', ...over });
const input = (over: Partial<NowInput> = {}): NowInput => ({ day: DAY, minutes: 10 * 60, tasksOn: true, overdue: [], today: [], doneToday: 0, events: [], ...over });

describe('the right-now card', () => {
  it('shows the next event when it is close, with a countdown', () => {
    const c = buildNowCard(input({ minutes: 14 * 60, events: [{ id: 'e', title: 'Dentist', startTime: '14:25', allDay: false }], today: [task('a')] }));
    expect(c).toMatchObject({ kind: 'event', title: 'Dentist', chip: 'in 25 min', tone: 'accent' });
    expect(buildNowCard(input({ minutes: 14 * 60 + 20, events: [{ id: 'e', title: 'Dentist', startTime: '14:25', allDay: false }] })).tone).toBe('warn');
  });
  it('ignores all-day events and events already past', () => {
    const c = buildNowCard(input({ minutes: 15 * 60, events: [{ id: 'e', title: 'Holiday', startTime: null, allDay: true }, { id: 'f', title: 'Standup', startTime: '09:00', allDay: false }], today: [task('a')] }));
    expect(c.kind).toBe('task');
  });
  it('picks a timed task that is due about now over a higher-priority one with no time', () => {
    const timed = task('timed', { dueTime: '10:30' }), urgent = task('urgent', { priority: 'high' });
    expect(pickTask(input({ today: [urgent, timed] }))?.id).toBe('timed');
    expect(pickTask(input({ today: [urgent, task('low', { priority: 'low' })] }))?.id).toBe('urgent');
  });
  it('puts overdue work ahead of equal-priority tasks due today, and says how late', () => {
    const late = task('late', { dueDate: '2026-11-25' as DateKey });
    const c = buildNowCard(input({ overdue: [late], today: [task('fresh')] }));
    expect(c).toMatchObject({ kind: 'task', taskId: 'late', chip: '3 days late', tone: 'warn', openCount: 2 });
    expect(c.sub).toBe('Then 1 more thing on your list.');
  });
  it('counts the last task honestly', () => {
    expect(buildNowCard(input({ today: [task('only', { priority: 'medium' })] })).sub).toBe('The last thing on your list.');
    expect(buildNowCard(input({ today: [task('only', { priority: 'medium' })] })).chip).toBe('medium priority');
  });
  it('is clear by day, and nudges to close the day in the evening', () => {
    expect(buildNowCard(input({ minutes: 11 * 60 })).kind).toBe('clear');
    expect(buildNowCard(input({ minutes: 11 * 60, doneToday: 4 })).title).toBe('Everything for today is done.');
    const eve = buildNowCard(input({ minutes: 20 * 60, doneToday: 3 }));
    expect(eve).toMatchObject({ kind: 'closing', title: 'You finished 3 tasks today.' });
  });
  it('does not mention tasks when the Tasks area is switched off', () => {
    expect(buildNowCard(input({ tasksOn: false, today: [task('hidden')] })).kind).toBe('clear');
  });
  it('words a countdown plainly', () => {
    expect(untilLabel(0)).toBe('now');
    expect(untilLabel(45)).toBe('in 45 min');
    expect(untilLabel(60)).toBe('in 1 h');
    expect(untilLabel(95)).toBe('in 1 h 35 min');
  });
});
