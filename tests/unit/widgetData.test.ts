import { describe, expect, it } from 'vitest';
import { badgeCount, buildWidgetSnapshot, isStale, orderTasks, summaryLine } from '../../src/lib/domain/widgetData';
import type { HomeSnapshot } from '../../src/lib/domain/home';
import type { NowInput } from '../../src/lib/domain/nowcard';
import type { Task } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const DAY = '2026-11-28' as DateKey;
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: DAY, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: '2026-11-01' as DateKey, createdAt: '2026-11-01T00:00:00Z', updatedAt: '', ...over });
const home = (over: Partial<HomeSnapshot> = {}): HomeSnapshot => ({
  day: DAY, minutes: 10 * 60, weekday: 6, name: 'Alex', enabled: ['tasks', 'habits', 'calendar'],
  tasks: { today: [], overdue: [], doneToday: 0 }, habits: [], goals: [], events: [], focus: { minutes: 0, target: 120 }, wellness: null, finance: null, reset: null, ...over,
});

describe('widget snapshot', () => {
  it('lists the tasks in the order to do them and says what is late or timed', () => {
    const s = buildWidgetSnapshot(home({ tasks: { today: [task('plain'), task('urgent', { priority: 'high' }), task('timed', { dueTime: '10:30' })], overdue: [task('late', { dueDate: '2026-11-20' as DateKey })], doneToday: 2 } }), { safeDaily: '$41.00 a day' });
    expect(s.tasks.map((t) => t.title)).toEqual(['timed', 'urgent', 'late', 'plain']);   // the next pick first, then priority, then overdue
    expect(s.tasks.find((t) => t.title === 'late')).toMatchObject({ late: true });
    expect(s.tasks[0]).toMatchObject({ when: expect.stringMatching(/10:30/) });
    expect(s.counts).toEqual({ open: 4, done: 2, overdue: 1 });
    expect(s.safe).toBe('$41.00 a day');
    expect(s.next).toMatchObject({ kind: 'task', title: 'timed' });
  });
  it('caps the lists so a widget never has to scroll', () => {
    const many = Array.from({ length: 12 }, (_, i) => task('t' + i));
    const ev = Array.from({ length: 6 }, (_, i) => ({ id: 'e' + i, title: 'E' + i, date: DAY, startTime: `${13 + i}:00`, allDay: false }));
    const s = buildWidgetSnapshot(home({ tasks: { today: many, overdue: [], doneToday: 0 }, events: ev }), { safeDaily: null });
    expect(s.tasks).toHaveLength(5); expect(s.events).toHaveLength(3); expect(s.counts.open).toBe(12);
  });
  it('shows only today’s events that have not started', () => {
    const s = buildWidgetSnapshot(home({ minutes: 14 * 60, events: [{ id: 'a', title: 'Done', date: DAY, startTime: '09:00', allDay: false }, { id: 'b', title: 'Soon', date: DAY, startTime: '15:30', allDay: false }, { id: 'c', title: 'Tomorrow', date: '2026-11-29' as DateKey, startTime: '16:00', allDay: false }, { id: 'd', title: 'Holiday', date: DAY, startTime: null, allDay: true }] }), { safeDaily: null });
    expect(s.events).toEqual([{ title: 'Soon', at: expect.stringMatching(/3:30/) }]);
  });
  it('counts habits that are due today, and omits the line when none are', () => {
    const habit = (id: string, dueToday: boolean, doneToday: boolean) => ({ id, name: id, color: '#000', current: 0, unit: 'day' as const, dueToday, doneToday, weekCount: 0 });
    expect(buildWidgetSnapshot(home({ habits: [habit('a', true, true), habit('b', true, false), habit('c', false, false)] }), { safeDaily: null }).habits).toEqual({ done: 1, total: 2 });
    expect(buildWidgetSnapshot(home({ habits: [habit('c', false, false)] }), { safeDaily: null }).habits).toBeNull();
  });
  it('leaves tasks out when the Tasks area is off, and rounds focus time', () => {
    const s = buildWidgetSnapshot(home({ enabled: ['calendar'], tasks: { today: [task('hidden')], overdue: [], doneToday: 0 }, focus: { minutes: 24.6, target: 120 } }), { safeDaily: null });
    expect(s.tasks).toEqual([]); expect(s.focus).toEqual({ minutes: 25, target: 120 });
  });
  it('is stamped and versioned', () => {
    const s = buildWidgetSnapshot(home(), { safeDaily: null, now: new Date('2026-11-28T10:00:00Z') });
    expect(s).toMatchObject({ v: 1, updatedAt: '2026-11-28T10:00:00.000Z', day: DAY });
  });
});

describe('lists for the Reminders, Habits, Agenda and Money widgets', () => {
  it('carries the reminders it is given (capped) and how many are open', () => {
    const rs = Array.from({ length: 9 }, (_, i) => ({ title: 'R' + i, when: 'Today, 3:00 PM' }));
    const s = buildWidgetSnapshot(home(), { safeDaily: null, reminders: rs, remindersOpen: 9 });
    expect(s.reminders).toHaveLength(6); expect(s.remindersOpen).toBe(9);
    expect(buildWidgetSnapshot(home(), { safeDaily: null }).reminders).toEqual([]);
  });
  it('lists today’s habits with what is done', () => {
    const h = (name: string, dueToday: boolean, doneToday: boolean) => ({ id: name, name, color: '#000', current: 0, unit: 'day' as const, dueToday, doneToday, weekCount: 0 });
    const s = buildWidgetSnapshot(home({ habits: [h('Read', true, true), h('Water', true, false), h('Gym', false, false)] }), { safeDaily: null });
    expect(s.habitList).toEqual([{ name: 'Read', done: true }, { name: 'Water', done: false }]);
  });
  it('builds an agenda of the next events across days, without the ones already over', () => {
    const e = (id: string, date: string, startTime: string | null, allDay = false) => ({ id, title: id, date: date as DateKey, startTime, allDay });
    const s = buildWidgetSnapshot(home({ minutes: 14 * 60, events: [e('past', '2026-11-28', '09:00'), e('soon', '2026-11-28', '15:30'), e('holiday', '2026-11-28', null, true), e('tomorrow', '2026-11-29', '08:00')] }), { safeDaily: null });
    expect(s.agenda.map((a) => a.title)).toEqual(['holiday', 'soon', 'tomorrow']);
    expect(s.agenda[0]).toMatchObject({ day: 'Today', at: 'All day' });
    expect(s.agenda[2]!.day).toBe('Tomorrow');
  });
  it('passes the money summary through, or null when Finance is off', () => {
    const money = { safe: '$20 safe to spend a day', bills: [{ name: 'Rent', due: 'due in 3 days', amount: '$900' }] };
    expect(buildWidgetSnapshot(home(), { safeDaily: null, money }).money).toEqual(money);
    expect(buildWidgetSnapshot(home(), { safeDaily: null }).money).toBeNull();
  });
});

describe('widget helpers', () => {
  it('orders tasks like the right-now card picks them', () => {
    const i: NowInput = { day: DAY, minutes: 600, tasksOn: true, overdue: [], today: [task('a', { priority: 'low' }), task('b', { priority: 'high' })], doneToday: 0, events: [] };
    expect(orderTasks(i).map((t) => t.id)).toEqual(['b', 'a']);
  });
  it('words the summary line and the badge', () => {
    expect(summaryLine({ counts: { open: 5, done: 2, overdue: 1 } })).toBe('5 to do · 2 done · 1 overdue');
    expect(summaryLine({ counts: { open: 0, done: 0, overdue: 0 } })).toBe('All clear');
    expect(badgeCount({ counts: { open: 7, done: 0, overdue: 0 } })).toBe(7);
    expect(badgeCount({ counts: { open: -1, done: 0, overdue: 0 } })).toBe(0);
  });
  it('knows when a snapshot is too old to present as current', () => {
    const now = new Date('2026-11-28T12:00:00Z');
    expect(isStale({ updatedAt: '2026-11-28T11:00:00Z' }, now)).toBe(false);
    expect(isStale({ updatedAt: '2026-11-27T11:00:00Z' }, now)).toBe(true);
    expect(isStale({ updatedAt: 'nonsense' }, now)).toBe(true);
  });
});
