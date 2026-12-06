import { describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFY, atLocal, idFor, planNotifications, type PlanInput } from '../../src/lib/domain/notifyPlan';
import type { DateKey } from '../../src/lib/util/dates';

// Wednesday 25 Nov 2026, 07:00 local
const NOW = new Date(2026, 10, 25, 7, 0, 0);
const D = (s: string) => s as DateKey;

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    now: NOW, fromMs: NOW.getTime(), toMs: NOW.getTime() + 7 * 86_400_000,
    prefs: { ...DEFAULT_NOTIFY, enabled: true }, tasksOn: true, weekStartsOn: 1, name: 'Alex',
    tasks: [], events: [], habitsActive: false, habitsOpenToday: [], headlineToday: '2 things to do today.',
    resetDoneThisWeek: false, focus: null, timeLabel: (hm) => hm, ...over,
  };
}

describe('notification plan', () => {
  it('rings a task reminder at its own time, once', () => {
    const t = { id: 't1', title: 'Call the bank', done: false, reminder: true, dueDate: D('2026-11-25'), dueTime: '09:30', remindedOn: null };
    const plan = planNotifications(input({ tasks: [t, { ...t, id: 't2', done: true }, { ...t, id: 't3', reminder: false }, { ...t, id: 't4', remindedOn: D('2026-11-25') }] }));
    const tasks = plan.filter((p) => p.key.startsWith('task|'));
    expect(tasks).toHaveLength(1);
    expect(tasks[0]!.at).toBe(atLocal(D('2026-11-25'), '09:30'));
    expect(tasks[0]!.body).toBe('Call the bank');
  });

  it('keeps task reminders even with the master switch off when tasksOn (old installs)', () => {
    const t = { id: 't1', title: 'Pay rent', done: false, reminder: true, dueDate: D('2026-11-25'), dueTime: '10:00', remindedOn: null };
    const plan = planNotifications(input({ prefs: { ...DEFAULT_NOTIFY, enabled: false }, tasks: [t], events: [{ id: 'e', title: 'Dentist', date: D('2026-11-25'), startTime: '11:00', allDay: false }] }));
    expect(plan.map((p) => p.key.split('|')[0])).toEqual(['task']);
  });

  it('warns before events by the chosen lead time and skips all-day ones', () => {
    const plan = planNotifications(input({ prefs: { ...DEFAULT_NOTIFY, enabled: true, eventLeadMin: 15 }, events: [
      { id: 'e1', title: 'Dentist', date: D('2026-11-25'), startTime: '11:00', allDay: false },
      { id: 'e2', title: 'Holiday', date: D('2026-11-26'), startTime: null, allDay: true },
    ] }));
    const ev = plan.filter((p) => p.key.startsWith('event|'));
    expect(ev).toHaveLength(1);
    expect(ev[0]!.at).toBe(atLocal(D('2026-11-25'), '11:00') - 15 * 60_000);
    expect(ev[0]!.title).toBe('Dentist');
  });

  it('only nudges about habits today when some are still open', () => {
    const none = planNotifications(input({ habitsActive: true, habitsOpenToday: [], toMs: NOW.getTime() + 86_400_000 / 2 }));
    expect(none.some((p) => p.key === 'habits|2026-11-25')).toBe(false);
    const some = planNotifications(input({ habitsActive: true, habitsOpenToday: ['Read', 'Journal', 'Walk'] }));
    const today = some.find((p) => p.key === 'habits|2026-11-25')!;
    expect(today.title).toBe('3 habits still open');
    expect(today.body).toBe('Read, Journal and 1 more — still time today.');
  });

  it('uses the real headline for today’s morning briefing only', () => {
    const plan = planNotifications(input({ now: new Date(2026, 10, 25, 6, 0), fromMs: new Date(2026, 10, 25, 6, 0).getTime() }));
    const mornings = plan.filter((p) => p.key.startsWith('morning|'));
    expect(mornings[0]!.body).toBe('2 things to do today.');
    expect(mornings[0]!.title).toBe('Good morning, Alex');
    expect(mornings[1]!.body).not.toBe('2 things to do today.');
  });

  it('puts the Weekly Reset on the evening before the week starts, unless it is already done', () => {
    const monFirst = planNotifications(input()).filter((p) => p.key.startsWith('reset|'));
    expect(monFirst.map((p) => p.key)).toEqual(['reset|2026-11-29']); // Sunday
    const sunFirst = planNotifications(input({ weekStartsOn: 0 })).filter((p) => p.key.startsWith('reset|'));
    expect(sunFirst.map((p) => p.key)).toEqual(['reset|2026-11-28']); // Saturday
    const satNow = new Date(2026, 10, 28, 9, 0);
    const done = planNotifications(input({ now: satNow, fromMs: satNow.getTime(), toMs: satNow.getTime() + 7 * 86_400_000, resetDoneThisWeek: true })).filter((p) => p.key.startsWith('reset|'));
    expect(done).toHaveLength(0);
  });

  it('respects each switch and the window', () => {
    const off = planNotifications(input({ prefs: { ...DEFAULT_NOTIFY, enabled: true, morning: false, events: false, habits: false, reset: false, focus: false, evening: false }, habitsActive: true, habitsOpenToday: ['Read'] }));
    expect(off).toEqual([]);
    const narrow = planNotifications(input({ toMs: NOW.getTime() + 60_000 }));
    expect(narrow).toEqual([]);
  });

  it('makes stable positive integer ids for Android', () => {
    expect(idFor('morning|2026-11-25')).toBe(idFor('morning|2026-11-25'));
    expect(idFor('a')).not.toBe(idFor('b'));
    for (const k of ['x', 'task|abc|2026-11-25|09:30', '']) { const id = idFor(k); expect(Number.isInteger(id) && id > 0 && id <= 0x7fffffff).toBe(true); }
  });
});

describe('debt reminders', () => {
  const debts = [
    { id: 'a', person: 'Sam', direction: 'owe' as const, dueDate: D('2026-11-27'), amount: '$50.00' },
    { id: 'b', person: 'Priya', direction: 'owed' as const, dueDate: D('2026-11-25'), amount: '$200.00' },
  ];
  it('rings on the due date at the morning-briefing time, in plain words', () => {
    const plan = planNotifications(input({ debts }));
    const d = plan.filter((p) => p.key.startsWith('debt|'));
    expect(d).toHaveLength(2);
    expect(d[0]).toMatchObject({ key: 'debt|b|2026-11-25', at: atLocal(D('2026-11-25'), '08:00'), body: 'Priya owes you $200.00 — due today.', route: '#/finance' });
    expect(d[1]!.body).toBe('You owe Sam $50.00 — due on this day.');
  });
  it('stays quiet when switched off, or when notifications are off', () => {
    expect(planNotifications(input({ debts, prefs: { ...DEFAULT_NOTIFY, enabled: true, debts: false } })).some((p) => p.key.startsWith('debt|'))).toBe(false);
    expect(planNotifications(input({ debts, prefs: { ...DEFAULT_NOTIFY, enabled: false } })).some((p) => p.key.startsWith('debt|'))).toBe(false);
  });
  it('treats an older saved setting (no debts flag) as on', () => {
    const { debts: _omit, ...old } = DEFAULT_NOTIFY;
    expect(planNotifications(input({ debts, prefs: { ...old, enabled: true } })).filter((p) => p.key.startsWith('debt|'))).toHaveLength(2);
  });
});

describe('bill reminders', () => {
  const bills = [{ id: 'r', name: 'Rent', dueDate: D('2026-11-27'), amount: '$1,450.00' }];
  it('rings on the due date at the morning-briefing time', () => {
    const b = planNotifications(input({ bills })).filter((p) => p.key.startsWith('bill|'));
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ key: 'bill|r|2026-11-27', at: atLocal(D('2026-11-27'), '08:00'), title: 'Rent is due', body: '$1,450.00 — open Finance to mark it paid.', route: '#/finance' });
  });
  it('shares the debts switch, and stays quiet when notifications are off', () => {
    expect(planNotifications(input({ bills, prefs: { ...DEFAULT_NOTIFY, enabled: true, debts: false } })).some((p) => p.key.startsWith('bill|'))).toBe(false);
    expect(planNotifications(input({ bills, prefs: { ...DEFAULT_NOTIFY, enabled: false } })).some((p) => p.key.startsWith('bill|'))).toBe(false);
  });
});

describe('stand-alone reminders', () => {
  const r = (over = {}) => ({ id: 'r1', title: 'Take vitamin', notes: '', date: D('2026-11-25'), time: '09:07', repeat: 'none' as const, anchor: D('2026-11-25'), done: false, doneOn: null, snoozedUntil: null, createdAt: '', updatedAt: '', ...over });
  it('rings at the exact minute, even with the master switch off', () => {
    const plan = planNotifications(input({ prefs: { ...DEFAULT_NOTIFY, enabled: false }, reminders: [r()] }));
    const got = plan.filter((p) => p.key.startsWith('rem|'));
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ at: atLocal(D('2026-11-25'), '09:07'), body: 'Take vitamin', route: '#/reminders' });
  });
  it('plans every occurrence of a repeating reminder in the window and skips finished ones', () => {
    const daily = planNotifications(input({ reminders: [r({ repeat: 'daily' }), r({ id: 'r2', done: true })] })).filter((p) => p.key.startsWith('rem|'));
    expect(daily).toHaveLength(7);
    expect(new Set(daily.map((p) => p.key)).size).toBe(7);
  });
  it('can be switched off', () => {
    expect(planNotifications(input({ prefs: { ...DEFAULT_NOTIFY, enabled: true, reminders: false }, reminders: [r()] })).some((p) => p.key.startsWith('rem|'))).toBe(false);
  });
});

describe('the evening check-in (before midnight)', () => {
  const evening = (over: Partial<PlanInput>) => planNotifications(input(over)).filter((p) => p.key.startsWith('evening|'));
  it('says what is actually missing today', () => {
    const [today] = evening({ planning: { todayTotal: 0, tomorrowTotal: 0, overdueReminders: 2 } });
    expect(today!.at).toBe(atLocal(D('2026-11-25'), '21:30'));
    expect(today!.body).toMatch(/nothing was planned for today/i);
    expect(today!.body).toMatch(/tomorrow is still empty/i);
    expect(today!.body).toMatch(/2 reminders are still waiting/i);
  });
  it('stays quiet today when everything is in order', () => {
    const plan = evening({ planning: { todayTotal: 3, tomorrowTotal: 2, overdueReminders: 0 } });
    expect(plan.some((p) => p.key === 'evening|2026-11-25')).toBe(false);
  });
  it('sends a gentle generic one for the days ahead (the app may not be opened on them)', () => {
    const plan = evening({ planning: { todayTotal: 3, tomorrowTotal: 2, overdueReminders: 0 } });
    expect(plan.map((p) => p.key)).toEqual(['evening|2026-11-26', 'evening|2026-11-27', 'evening|2026-11-28', 'evening|2026-11-29', 'evening|2026-11-30', 'evening|2026-12-01']);
    expect(plan[0]!.body).toMatch(/plan tomorrow/i);
  });
  it('mentions open habits only when the separate habit nudge is off', () => {
    const base = { habitsActive: true, habitsOpenToday: ['Read', 'Water'], planning: { todayTotal: 1, tomorrowTotal: 1, overdueReminders: 0 } };
    expect(evening({ ...base }).some((p) => p.key === 'evening|2026-11-25')).toBe(false);
    const b = evening({ ...base, prefs: { ...DEFAULT_NOTIFY, enabled: true, habits: false } }).find((p) => p.key === 'evening|2026-11-25');
    expect(b!.body).toMatch(/2 habits still open/);
  });
  it('can be switched off or moved', () => {
    expect(evening({ prefs: { ...DEFAULT_NOTIFY, enabled: true, evening: false } })).toEqual([]);
    expect(evening({ prefs: { ...DEFAULT_NOTIFY, enabled: true, eveningTime: '23:15' } })[0]!.at).toBe(atLocal(D('2026-11-26'), '23:15'));
  });
});

describe('habit streaks in the evening nudge', () => {
  it('names the streak that is about to break', () => {
    const plan = planNotifications(input({ habitsActive: true, habitsOpenToday: ['Read', 'Water'], streakAtRisk: [{ name: 'Read', streak: 12 }] }));
    const n = plan.find((p) => p.key === 'habits|2026-11-25')!;
    expect(n.body).toBe("Your 12-day “Read” streak needs today's check-in.");
    expect(n.title).toBe('2 habits still open');
  });
  it('keeps the plain wording when no streak is at risk', () => {
    const plan = planNotifications(input({ habitsActive: true, habitsOpenToday: ['Read'] }));
    expect(plan.find((p) => p.key === 'habits|2026-11-25')!.body).toMatch(/still time today/);
  });
});

describe('habit reminder times', () => {
  const h = (over = {}) => ({ id: 'h1', name: 'Read 20 minutes', frequency: { kind: 'daily' as const }, reminderTime: '07:45', doneToday: false, ...over });
  const got = (over: Partial<PlanInput>) => planNotifications(input(over)).filter((p) => p.key.startsWith('habit|'));
  it('rings at the habit’s own minute on each due day, and not today once it is ticked', () => {
    const all = got({ habitReminders: [h()] });
    expect(all[0]).toMatchObject({ at: atLocal(D('2026-11-25'), '07:45'), title: 'Read 20 minutes', route: '#/habits' });   // today's 07:45 is still ahead of 07:00
    expect(got({ habitReminders: [h()] })).toHaveLength(7);
    expect(got({ habitReminders: [h({ doneToday: true })] }).some((p) => p.key.includes('2026-11-25'))).toBe(false);
  });
  it('only on the chosen weekdays', () => {
    const monWed = got({ habitReminders: [h({ frequency: { kind: 'weekdays' as const, days: [1, 3] } })] });
    expect(monWed.map((p) => new Date(p.at).getDay()).every((d) => d === 1 || d === 3)).toBe(true);
  });
  it('can be switched off with the habit switch', () => {
    expect(got({ prefs: { ...DEFAULT_NOTIFY, enabled: true, habits: false }, habitReminders: [h()] })).toEqual([]);
  });
});

describe('routine nudges', () => {
  const rt = (over = {}) => ({ id: 'r1', name: 'Morning reset', steps: 4, minutes: 15, time: '07:30', days: [] as number[], doneToday: false, ...over });
  const got = (over: Partial<PlanInput>) => planNotifications(input(over)).filter((p) => p.key.startsWith('routine|'));
  it('rings at the routine’s time on each due day, and not today once it is done', () => {
    const all = got({ routineNudges: [rt()] });
    expect(all[0]).toMatchObject({ at: atLocal(D('2026-11-25'), '07:30'), title: 'Morning reset', route: '#/routines' });
    expect(all[0]!.body).toMatch(/4 steps · 15 min/);
    expect(got({ routineNudges: [rt({ doneToday: true })] }).some((p) => p.key.includes('2026-11-25'))).toBe(false);
  });
  it('only on the chosen days (25 Nov 2026 is a Wednesday)', () => {
    const fri = got({ routineNudges: [rt({ days: [5] })] });
    expect(fri.every((p) => new Date(p.at).getDay() === 5)).toBe(true);
    expect(fri).toHaveLength(1);
  });
  it('can be switched off', () => {
    expect(got({ prefs: { ...DEFAULT_NOTIFY, enabled: true, routines: false }, routineNudges: [rt()] })).toEqual([]);
  });
});
