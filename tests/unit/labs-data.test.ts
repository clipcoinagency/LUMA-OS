// Meridian data layer: its own "lifeos-labs" database (never "lifeos"), the read adapter's mapping, the sample week.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAllLabs, clearSample, closeLabsDB, exportLabs, getMeta, lbatch, lgetAll, lgetRange, lput, LABS_DB_NAME, onLabsChange, setMeta } from '../../src/features/labs/data/db';
import { buildLife, type LifeRaw } from '../../src/features/labs/data/adapter';
import { makeSample } from '../../src/features/labs/data/sample';
import type { Placement, ShelfItem } from '../../src/features/labs/types';
import type { Bill, CalendarEvent, Task } from '../../src/lib/db/schema';

const at = '2026-12-01T00:00:00.000Z';
const listDbs = async () => ((await indexedDB.databases?.()) ?? []).map((d) => d.name);

describe('labs database', () => {
  beforeEach(async () => { await clearAllLabs(); });
  afterEach(async () => { await closeLabsDB(); });

  it('lives in its own database, never in "lifeos"', async () => {
    await lput('meta', { key: 'x', value: 1 });
    const names = await listDbs();
    expect(names).toContain(LABS_DB_NAME);
    expect(names).not.toContain('lifeos');
  });
  it('reads by index range and broadcasts local changes', async () => {
    let calls = 0;
    const off = onLabsChange((remote) => { if (!remote) calls++; });
    const p = (id: string, date: string): Placement => ({ id, sourceKind: 'shelf', sourceId: id, date, start: 540, end: 600, flexible: true, area: 'work', title: id, createdAt: at, updatedAt: at });
    await lbatch([{ store: 'placements', put: [p('a', '2026-12-14'), p('b', '2026-12-15'), p('c', '2026-12-20')] }]);
    expect((await lgetRange('placements', 'by_date', '2026-12-14', '2026-12-15')).map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(calls).toBe(1);
    off();
  });
  it('clears only sample records with "Clear sample", and everything with "Clear Meridian data"', async () => {
    const s = makeSample('2026-12-15', 640, at);
    await lbatch([{ store: 'placements', put: s.placements }, { store: 'shelf', put: s.shelf }, { store: 'timers', put: s.timers }, { store: 'rhythm', put: s.rhythm }, { store: 'meta', put: [{ key: 'sampleLoaded', value: true }] }]);
    const mine: ShelfItem = { id: 'real', title: 'Mine', raw: 'Mine', area: 'home', durationMin: 20, group: 'manual', priority: false, flexible: true, createdAt: at, updatedAt: at };
    await lput('shelf', mine);
    const removed = await clearSample();
    expect(removed).toBe(s.placements.length + s.shelf.length + s.timers.length + s.rhythm.length);
    expect((await lgetAll('shelf')).map((x) => x.id)).toEqual(['real']);
    expect(await getMeta('sampleLoaded')).toBeUndefined();
    await setMeta('lastChecked', at);
    const dump = await exportLabs();
    expect(dump.app).toBe('meridian');
    expect(dump.stores.shelf).toHaveLength(1);
    await clearAllLabs();
    expect(await lgetAll('shelf')).toEqual([]);
    expect(await getMeta('lastChecked')).toBeUndefined();
  });
});

describe('labs sample week', () => {
  const s = makeSample('2026-12-15', 640, at);
  it('covers this Monday to Sunday (and three days either side of today), every record marked sample, deterministic', () => {
    const dates = [...new Set(s.placements.map((p) => p.date))].sort();
    expect(dates).toEqual(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    for (const r of [...s.placements, ...s.shelf, ...s.timers, ...s.rhythm]) expect(r.sample).toBe(true);
    expect(makeSample('2026-12-15', 640, at)).toEqual(s);
  });
  it('looks like a real week: a distinct plan per weekday, Thursday about an hour over, a lighter weekend', () => {
    const titles = (d: string) => s.placements.filter((p) => p.date === d).map((p) => p.title).join('|');
    const wk = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].map(titles);
    expect(new Set(wk).size).toBe(5);
    const planned = (d: string) => s.placements.filter((p) => p.date === d && p.area !== 'buffer').reduce((n, p) => n + p.end - p.start, 0);
    expect(planned('2026-12-17') - 485).toBeGreaterThanOrEqual(45);
    expect(planned('2026-12-17') - 485).toBeLessThanOrEqual(90);
    expect(planned('2026-12-19')).toBeLessThanOrEqual(300);
    expect(planned('2026-12-20')).toBeLessThanOrEqual(300);
  });
  it('brings sample money, Echoes and a goal step (Meridian only), and a Shelf put together over the week', () => {
    expect(s.extras.bills.map((b) => [b.name, b.date])).toEqual([['Rent', '2026-12-16'], ['Disney+', '2026-12-19']]);
    expect(s.extras.income.map((i) => [i.note, i.date, i.amountMinor])).toEqual([['Payday', '2026-12-18', 214000]]);
    expect(s.extras.echoes).toHaveLength(2);
    expect(s.extras.goal.next).toBeTruthy();
    const days = new Set(s.shelf.map((x) => new Date(x.createdAt).getDate()));
    expect(days.size).toBeGreaterThan(1);
    expect(s.shelf.every((x) => new Date(x.createdAt) < new Date(2026, 11, 15))).toBe(true);
  });
  it('lives only in the past: timers end before now, one item skipped', () => {
    for (const t of s.timers) expect(t.date <= '2026-12-15').toBe(true);
    expect(s.placements.filter((p) => p.skipped)).toHaveLength(1);
    expect(s.timers.every((t) => t.itemId?.startsWith('sample:'))).toBe(true);
  });
});

describe('labs read adapter (pure mapping)', () => {
  const task = (id: string, extra: Partial<Task>): Task => ({ id, title: id, notes: '', priority: 'none', dueDate: null, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: '2026-12-01', createdAt: at, updatedAt: at, ...extra });
  const ev = (id: string, extra: Partial<CalendarEvent>): CalendarEvent => ({ id, title: id, date: '2026-12-15', allDay: false, startTime: '10:00', endTime: '11:00', notes: '', color: '', createdAt: at, updatedAt: at, ...extra });
  const bill: Bill = { id: 'rent', name: 'Rent', amountMinor: 125000, currency: 'USD', cadence: 'monthly', anchor: '2026-11-16', nextDue: '2026-12-16', categoryId: null, note: '', paused: false, createdAt: at, updatedAt: at };
  const raw: LifeRaw = {
    from: '2026-12-14', to: '2026-12-20', currency: 'USD', weekStartsOn: 1,
    tasks: [
      task('timed', { dueDate: '2026-12-15', dueTime: '09:30', estimateMin: 45, priority: 'high' }),
      task('untimed', { dueDate: '2026-12-16' }),
      task('overdue', { dueDate: '2026-12-10' }),
      task('nodate', {}),
      task('placed', {}),
      task('done', { dueDate: '2026-12-14', done: true, completedOn: '2026-12-14' }),
    ],
    events: [ev('meet', { title: 'Team meeting', kind: 'meeting' }), ev('allday', { allDay: true, startTime: null, endTime: null }), ev('noend', { startTime: '15:00', endTime: null })],
    reminders: [], routines: [{ id: 'run', name: 'Morning stretch', steps: [{ id: 's', title: 'Stretch', minutes: 10 }], time: '07:00', days: [], runs: ['2026-12-14'], createdAt: at, updatedAt: at }],
    habits: [{ id: 'h', name: 'Read', frequency: { kind: 'daily' }, color: '', icon: '', archived: false, order: 0, createdOn: '2026-12-01', createdAt: at, updatedAt: at }],
    habitLogs: [{ id: 'h|2026-12-14', habitId: 'h', date: '2026-12-14', createdAt: at }],
    bills: [bill],
    focus: [{ id: 'f', date: '2026-12-15', startedAt: new Date(2026, 11, 15, 9, 35).toISOString(), endedAt: new Date(2026, 11, 15, 10, 5).toISOString(), seconds: 1800, plannedMin: 25, taskId: 'timed', projectId: null, label: 'timed', createdAt: at }],
    workouts: [{ id: 'w', date: '2026-12-14', type: 'Run', durationMin: 40, intensity: null, note: '', createdAt: at, updatedAt: at }],
    wellness: [], notes: [], goals: [], txns: [], lastResetAt: null, lastRestoreAt: null,
  };
  const placement: Placement = { id: 'pl1', sourceKind: 'task', sourceId: 'placed', date: '2026-12-17', start: 600, end: 660, flexible: true, area: 'home', title: 'placed', createdAt: at, updatedAt: at };
  const v = buildLife(raw, { placements: [placement], shelf: [], timers: [] }, '2026-12-15');
  const byId = Object.fromEntries(v.items.map((i) => [i.id, i]));

  it('maps tasks: timed with estimate, untimed, done; overdue and undated go to the Shelf', () => {
    expect(byId['task:timed']).toMatchObject({ date: '2026-12-15', start: 570, end: 615, flexible: true, movable: true, priority: true });
    expect(byId['task:untimed']).toMatchObject({ start: null, end: null });
    expect(byId['task:done']).toMatchObject({ done: true, date: '2026-12-14' });
    expect(v.shelf.map((s) => [s.taskId, s.kind])).toEqual([['overdue', 'carried'], ['nodate', 'task']]);
  });
  it('applies a Meridian placement without touching the task', () => {
    expect(byId['task:placed']).toMatchObject({ date: '2026-12-17', start: 600, end: 660, area: 'home', placementId: 'pl1' });
    expect(raw.tasks.find((t) => t.id === 'placed')!.dueDate).toBeNull();
  });
  it('maps events as fixed (an hour when no end), all-day as untimed, with areas', () => {
    expect(byId['event:meet']).toMatchObject({ start: 600, end: 660, flexible: false, movable: false, area: 'work' });
    expect(byId['event:allday']).toMatchObject({ allDay: true, start: null });
    expect(byId['event:noend']).toMatchObject({ start: 900, end: 960 });
  });
  it('repeats routines per day and marks the run day done; bills become money items', () => {
    const r = v.items.filter((i) => i.sourceKind === 'routine');
    expect(r).toHaveLength(7);
    expect(byId['routine:run@2026-12-14']).toMatchObject({ done: true, start: 420, end: 430 });
    expect(byId['bill:rent@2026-12-16']).toMatchObject({ amountMinor: 125000, direction: 'out', area: 'money' });
    expect(v.money.billsDue).toHaveLength(1);
  });
  it('turns focus sessions into lived spans linked to their task', () => {
    expect(v.lived).toEqual([expect.objectContaining({ itemId: 'task:timed', start: 575, end: 605, source: 'focus' })]);
  });
  it('lists habits per day with due/done, and counts dated things', () => {
    expect(v.habits.filter((h) => h.done)).toEqual([expect.objectContaining({ date: '2026-12-14' })]);
    expect(v.datedCount).toBeGreaterThan(10);
  });
});
