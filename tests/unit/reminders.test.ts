import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot } from '../../src/lib/db/defaults';
import { closeDB, getAll } from '../../src/lib/db/idb';
import { addReminder, atLocal, rolledForward, completed, deleteReminder, groupReminders, listReminders, nextDate, occurrences, restoreReminder, ringAt, saveReminder, snoozed, snoozedToTomorrow, updateReminder, upcomingReminders, validate, whenLabel } from '../../src/lib/domain/reminders';
import type { Reminder } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const rem = (over: Partial<Reminder> = {}): Reminder => ({
  id: 'r1', title: 'Call the bank', notes: '', date: D('2026-11-30'), time: '15:00', repeat: 'none', anchor: D('2026-11-30'), done: false, doneOn: null, snoozedUntil: null,
  createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', ...over,
});

describe('repeat rules', () => {
  it('moves daily, weekly and weekday reminders forward', () => {
    expect(nextDate(rem({ repeat: 'daily' }), D('2026-11-30'))).toBe('2026-12-01');
    expect(nextDate(rem({ repeat: 'weekly' }), D('2026-11-30'))).toBe('2026-12-07');
    expect(nextDate(rem({ repeat: 'weekdays' }), D('2026-11-27'))).toBe('2026-11-30');   // Friday → Monday
    expect(nextDate(rem({ repeat: 'weekdays' }), D('2026-11-30'))).toBe('2026-12-01');
  });
  it('keeps "the 31st" from drifting after a short month', () => {
    const r = rem({ repeat: 'monthly', anchor: D('2026-01-31'), date: D('2026-01-31') });
    expect(nextDate(r, D('2026-01-31'))).toBe('2026-02-28');
    expect(nextDate(r, D('2026-02-28'))).toBe('2026-03-31');
  });
});

describe('when a reminder rings', () => {
  it('rings at its date and time, or at its snooze time', () => {
    expect(ringAt(rem())).toBe(atLocal(D('2026-11-30'), '15:00'));
    expect(ringAt(rem({ snoozedUntil: '2026-11-30T16:00:00.000Z' }))).toBe(Date.parse('2026-11-30T16:00:00.000Z'));
  });
  it('lists every occurrence of a repeating reminder inside a window', () => {
    const r = rem({ repeat: 'daily', date: D('2026-11-28') });
    const from = atLocal(D('2026-11-29'), '00:00'), to = atLocal(D('2026-12-02'), '00:00');
    expect(occurrences(r, from, to)).toEqual([atLocal(D('2026-11-29'), '15:00'), atLocal(D('2026-11-30'), '15:00'), atLocal(D('2026-12-01'), '15:00')]);
  });
  it('a one-off rings once; a finished one never; a snoozed one-off only at the snooze time', () => {
    const from = atLocal(D('2026-11-29'), '00:00'), to = atLocal(D('2026-12-05'), '00:00');
    expect(occurrences(rem(), from, to)).toEqual([atLocal(D('2026-11-30'), '15:00')]);
    expect(occurrences(rem({ done: true }), from, to)).toEqual([]);
    const snooze = atLocal(D('2026-11-30'), '15:10');
    expect(occurrences(rem({ snoozedUntil: new Date(snooze).toISOString() }), from, to)).toEqual([snooze]);
  });
  it('a repeating reminder that was never ticked off still rings years later', () => {
    const from = atLocal(D('2026-11-30'), '00:00'), to = atLocal(D('2026-12-03'), '00:00');
    const daily = occurrences(rem({ repeat: 'daily', date: D('2024-01-05'), anchor: D('2024-01-05') }), from, to);
    expect(daily).toEqual([atLocal(D('2026-11-30'), '15:00'), atLocal(D('2026-12-01'), '15:00'), atLocal(D('2026-12-02'), '15:00')]);
    const weekly = occurrences(rem({ repeat: 'weekly', date: D('2024-01-01'), anchor: D('2024-01-01') }), from, atLocal(D('2026-12-08'), '00:00'));
    expect(weekly).toEqual([atLocal(D('2026-11-30'), '15:00'), atLocal(D('2026-12-07'), '15:00')]);   // Mondays, like 1 Jan 2024
    const weekdays = occurrences(rem({ repeat: 'weekdays', date: D('2024-01-02'), anchor: D('2024-01-02') }), atLocal(D('2026-12-04'), '00:00'), atLocal(D('2026-12-09'), '00:00'));
    expect(weekdays).toEqual([atLocal(D('2026-12-04'), '15:00'), atLocal(D('2026-12-07'), '15:00'), atLocal(D('2026-12-08'), '15:00')]);   // Fri, Mon, Tue — never the weekend
  });
  it('a snoozed repeating reminder rings at the snooze time and then carries on', () => {
    const snooze = atLocal(D('2026-11-30'), '15:10');
    const r = rem({ repeat: 'daily', snoozedUntil: new Date(snooze).toISOString() });
    const got = occurrences(r, atLocal(D('2026-11-30'), '15:05'), atLocal(D('2026-12-02'), '00:00'));
    expect(got).toEqual([snooze, atLocal(D('2026-12-01'), '15:00')]);
  });
});

describe('grouping', () => {
  const now = atLocal(D('2026-11-30'), '12:00');
  it('sorts into overdue, today, upcoming and done', () => {
    const g = groupReminders([
      rem({ id: 'late', date: D('2026-11-30'), time: '09:00' }), rem({ id: 'today', time: '18:00' }), rem({ id: 'soon', date: D('2026-12-02') }),
      rem({ id: 'fin', done: true, doneOn: D('2026-11-29') }), rem({ id: 'old', date: D('2026-11-20') }),
    ], D('2026-11-30'), now);
    expect(g.overdue.map((r) => r.id)).toEqual(['old', 'late']);
    expect(g.today.map((r) => r.id)).toEqual(['today']);
    expect(g.upcoming.map((r) => r.id)).toEqual(['soon']);
    expect(g.done.map((r) => r.id)).toEqual(['fin']);
  });
  it('a snoozed reminder counts as today at its snooze time, not overdue', () => {
    const g = groupReminders([rem({ date: D('2026-11-29'), snoozedUntil: new Date(atLocal(D('2026-11-30'), '13:00')).toISOString() })], D('2026-11-30'), now);
    expect(g.today).toHaveLength(1); expect(g.overdue).toHaveLength(0);
  });
});

describe('completing and snoozing', () => {
  it('finishes a one-off and moves a repeating one to its next date', () => {
    expect(completed(rem(), D('2026-11-30'), atLocal(D('2026-11-30'), '12:00'))).toMatchObject({ done: true, doneOn: '2026-11-30', snoozedUntil: null });
    expect(completed(rem({ repeat: 'daily' }), D('2026-11-30'), atLocal(D('2026-11-30'), '12:00'))).toMatchObject({ done: false, date: '2026-12-01', doneOn: '2026-11-30' });
  });
  it('completing a repeating reminder early does not ring it again today', () => {
    expect(completed(rem({ repeat: 'daily', date: D('2026-12-05') }), D('2026-11-30'), atLocal(D('2026-11-30'), '12:00')).date).toBe('2026-12-06');
  });
  it('ticking off a missed repeating reminder keeps the ring that is still ahead today', () => {
    const at = atLocal(D('2026-11-30'), '09:00');
    expect(completed(rem({ repeat: 'daily', date: D('2026-11-29') }), D('2026-11-30'), at).date).toBe('2026-11-30');   // yesterday ticked at 09:00: today 15:00 still rings
    expect(completed(rem({ repeat: 'daily', date: D('2026-11-30') }), D('2026-11-30'), at).date).toBe('2026-12-01');   // today's own ring ticked early: next is tomorrow
    expect(completed(rem({ repeat: 'daily', date: D('2026-11-20') }), D('2026-11-30'), at).date).toBe('2026-11-30');   // many days late: skips the ones that passed
  });
  it('snoozes by minutes, or to tomorrow morning', () => {
    const s = snoozed(rem(), 10, Date.parse('2026-11-30T10:00:00.000Z'));
    expect(s.snoozedUntil).toBe('2026-11-30T10:10:00.000Z');
    expect(snoozedToTomorrow(rem(), D('2026-11-30'))).toMatchObject({ date: '2026-12-01', time: '09:00', snoozedUntil: null });
  });
});

describe('a repeating reminder that was missed', () => {
  const now = atLocal(D('2026-11-30'), '12:00');
  it('shows its next ring instead of an old date, once it is more than a day and a half late', () => {
    expect(rolledForward(rem({ repeat: 'daily', date: D('2026-11-01'), anchor: D('2026-11-01') }), now).date).toBe('2026-11-29');   // yesterday 15:00 is within a day and a half: still shown as waiting
    expect(rolledForward(rem({ repeat: 'daily', date: D('2026-11-29') }), now).date).toBe('2026-11-29');   // only yesterday: still "needs you"
    expect(rolledForward(rem({ repeat: 'weekly', date: D('2026-10-05'), anchor: D('2026-10-05') }), now).date).toBe('2026-11-30');
    expect(rolledForward(rem({ repeat: 'monthly', date: D('2026-08-31'), anchor: D('2026-08-31') }), now).date).toBe('2026-11-30');   // 30 Nov (the 31st, clamped) is still ahead today
  });
  it('leaves one-offs and snoozed ones alone, and groups the rolled date correctly', () => {
    expect(rolledForward(rem({ date: D('2026-10-01') }), now).date).toBe('2026-10-01');
    const g = groupReminders([rem({ repeat: 'daily', date: D('2026-11-01'), anchor: D('2026-11-01') })], D('2026-11-30'), now);
    expect(g.overdue).toHaveLength(1); expect(g.overdue[0]!.date).toBe('2026-11-29');   // yesterday's ring, not a date from last month
  });
});

describe('wording and checks', () => {
  const t = (hm: string) => hm;
  it('says today, tomorrow and yesterday in words', () => {
    expect(whenLabel(rem(), D('2026-11-30'), t, (d) => d)).toBe('Today, 15:00');
    expect(whenLabel(rem({ date: D('2026-12-01') }), D('2026-11-30'), t, (d) => d)).toBe('Tomorrow, 15:00');
    expect(whenLabel(rem({ date: D('2026-11-29') }), D('2026-11-30'), t, (d) => d)).toBe('Yesterday, 15:00');
    expect(whenLabel(rem({ date: D('2026-12-09') }), D('2026-11-30'), t, (d) => `on ${d}`)).toBe('on 2026-12-09, 15:00');
  });
  it('validates what the form gives it', () => {
    expect(validate({ title: ' ', date: D('2026-11-30'), time: '09:00' })).toMatch(/name/);
    expect(validate({ title: 'x', date: D('nope'), time: '09:00' })).toMatch(/date/);
    expect(validate({ title: 'x', date: D('2026-11-30'), time: '25:00' })).toMatch(/time/);
    expect(validate({ title: 'x', date: D('2026-11-30'), time: '23:46' })).toBeNull();
  });
});

describe('storage', () => {
  beforeEach(async () => { await closeDB(); globalThis.indexedDB = new IDBFactory(); await boot(); });
  it('adds, edits, completes, deletes and restores', async () => {
    const r = await addReminder({ title: '  Take vitamin ', date: D('2026-11-30'), time: '08:07', repeat: 'daily' });
    expect(r).toMatchObject({ title: 'Take vitamin', time: '08:07', anchor: '2026-11-30', done: false });
    expect(await listReminders()).toHaveLength(1);
    const e = await updateReminder(r.id, { title: 'Take vitamins', date: D('2026-12-02'), time: '08:30', repeat: 'weekly' });
    expect(e).toMatchObject({ title: 'Take vitamins', date: '2026-12-02', repeat: 'weekly', anchor: '2026-12-02' });
    await saveReminder(completed(e!, D('2026-12-02'), atLocal(D('2026-12-02'), '12:00')));
    expect((await getAll('reminders'))[0]).toMatchObject({ date: '2026-12-09', doneOn: '2026-12-02' });
    const gone = await deleteReminder(r.id);
    expect(await listReminders()).toHaveLength(0);
    await restoreReminder(gone!);
    expect(await listReminders()).toHaveLength(1);
  });
  it('editing only the title keeps a monthly reminder on its original day', async () => {
    const r = await addReminder({ title: 'Rent', date: D('2026-01-31'), time: '09:00', repeat: 'monthly' });
    await saveReminder({ ...r, date: D('2026-02-28') });   // it moved forward after a short month
    const e = await updateReminder(r.id, { title: 'Rent (flat)', date: D('2026-02-28'), time: '09:00', repeat: 'monthly' });
    expect(e!.anchor).toBe('2026-01-31');
    const moved = await updateReminder(r.id, { title: 'Rent', date: D('2026-03-15'), time: '09:00', repeat: 'monthly' });
    expect(moved!.anchor).toBe('2026-03-15');
  });
  it('lists what still matters, soonest first, and drops finished one-offs', async () => {
    const a = await addReminder({ title: 'later', date: D('2026-12-05'), time: '10:00' });
    const b = await addReminder({ title: 'sooner', date: D('2026-12-01'), time: '10:00' });
    const c = await addReminder({ title: 'finished', date: D('2026-12-01'), time: '11:00' });
    await saveReminder(completed(c, D('2026-12-01')));
    const now = atLocal(D('2026-11-30'), '09:00');
    expect((await upcomingReminders(now)).map((r) => r.title)).toEqual(['sooner', 'later']);
    expect(a.id).not.toBe(b.id);
  });
});
