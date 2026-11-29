import { describe, expect, it } from 'vitest';
import { parseCapture } from '../../src/lib/domain/capture';
import type { DateKey } from '../../src/lib/util/dates';

const TODAY = '2026-11-23' as DateKey; // a Monday

describe('quick capture', () => {
  it('reads a date, a time, a tag and a priority', () => {
    expect(parseCapture('Call mom tomorrow 6pm #family !high', TODAY)).toEqual({
      title: 'Call mom', dueDate: '2026-11-24', dueTime: '18:00', reminder: true, priority: 'high', tags: ['family'], kind: 'task', repeat: null,
    });
  });
  it('keeps a plain line as the title with no date', () => {
    expect(parseCapture('Buy oat milk', TODAY)).toMatchObject({ title: 'Buy oat milk', dueDate: null, dueTime: null, reminder: false, priority: null, tags: [] });
  });
  it('understands weekdays, "next", weekends and "in N days"', () => {
    expect(parseCapture('Dentist on friday', TODAY).dueDate).toBe('2026-11-27');
    expect(parseCapture('Review monday', TODAY).dueDate).toBe('2026-11-30');          // said on a Monday → next Monday
    expect(parseCapture('Team sync next wed', TODAY).dueDate).toBe('2026-12-02');
    expect(parseCapture('Hike this weekend', TODAY).dueDate).toBe('2026-11-28');
    expect(parseCapture('Renew passport in 3 days', TODAY).dueDate).toBe('2026-11-26');
    expect(parseCapture('Plan trip in 2 weeks', TODAY).dueDate).toBe('2026-12-07');
    expect(parseCapture('Clean up next week', TODAY).dueDate).toBe('2026-11-30');
  });
  it('understands month names and rolls past dates to next year', () => {
    expect(parseCapture('Pay rent dec 1', TODAY).dueDate).toBe('2026-12-01');
    expect(parseCapture('Birthday 5th March', TODAY).dueDate).toBe('2027-03-05');
    expect(parseCapture('Report feb 30', TODAY).dueDate).toBe('2027-02-28');            // clamped, never an impossible date
    expect(parseCapture('Party dec 31', TODAY).dueDate).toBe('2026-12-31');
  });
  it('understands 24h times, "at 9", noon and parts of the day; a time alone means today', () => {
    expect(parseCapture('Standup 09:30', TODAY)).toMatchObject({ title: 'Standup', dueDate: TODAY, dueTime: '09:30', reminder: true });
    expect(parseCapture('Gym at 7', TODAY).dueTime).toBe('07:00');
    expect(parseCapture('Lunch with Sam at noon', TODAY).dueTime).toBe('12:00');
    expect(parseCapture('Read tonight', TODAY)).toMatchObject({ dueDate: TODAY, dueTime: '20:00' });
    expect(parseCapture('Call the bank tomorrow morning', TODAY)).toMatchObject({ title: 'Call the bank', dueDate: '2026-11-24', dueTime: '09:00' });
  });
  it('handles several tags, other priorities and "remind me"', () => {
    const c = parseCapture('remind me Water plants #home #weekly !low', TODAY);
    expect(c).toMatchObject({ title: 'Water plants', priority: 'low', tags: ['home', 'weekly'], reminder: true });
    expect(parseCapture('Draft report !! ', TODAY).priority).toBe('medium');
  });
  it('reads day words as dates (the preview chips show it), but leaves names that only start like one', () => {
    expect(parseCapture('Read Monday Morning Leadership', TODAY).title).toBe('Read Leadership');
    expect(parseCapture('Email Sunita', TODAY).title).toBe('Email Sunita');
  });
});

describe('reminders from quick capture', () => {
  it('"remind me to …" makes a reminder, with the time and day understood', () => {
    expect(parseCapture('remind me to call the bank tomorrow 3:07pm', TODAY)).toMatchObject({ kind: 'reminder', title: 'call the bank', dueDate: '2026-11-24', dueTime: '15:07', reminder: true });
    expect(parseCapture('Reminder: pay rent friday 9am', TODAY)).toMatchObject({ kind: 'reminder', title: 'pay rent', dueTime: '09:00' });
  });
  it('understands repeats', () => {
    expect(parseCapture('remind me to take vitamins every day 8am', TODAY)).toMatchObject({ kind: 'reminder', repeat: 'daily', title: 'take vitamins', dueTime: '08:00' });
    expect(parseCapture('remind me to stretch weekdays 10:15', TODAY)).toMatchObject({ repeat: 'weekdays', dueTime: '10:15' });
    expect(parseCapture('remind me to water plants every monday 7pm', TODAY)).toMatchObject({ repeat: 'weekly', title: 'water plants', dueTime: '19:00' });
    expect(parseCapture('remind me to pay rent monthly 1 dec', TODAY)).toMatchObject({ repeat: 'monthly', dueDate: '2026-12-01' });
  });
  it('keeps repeat words in task titles', () => {
    expect(parseCapture('Review weekly report friday', TODAY)).toMatchObject({ kind: 'task', repeat: null, title: 'Review weekly report' });
    expect(parseCapture('Daily standup notes', TODAY).title).toBe('Daily standup notes');
    expect(parseCapture('Pay monthly rent', TODAY).title).toBe('Pay monthly rent');
  });
  it('plain tasks stay tasks, even with "remind me" without "to"', () => {
    expect(parseCapture('Buy oat milk', TODAY)).toMatchObject({ kind: 'task', repeat: null });
    expect(parseCapture('remind me Water plants', TODAY)).toMatchObject({ kind: 'task', reminder: true });
    expect(parseCapture('Call mom next week', TODAY).repeat).toBeNull();
  });
});
