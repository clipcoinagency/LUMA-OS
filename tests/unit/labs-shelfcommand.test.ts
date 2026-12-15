// Meridian Shelf, command bar and timer pill: the pure parts (src/features/labs/{shelf,command,timer}/*.ts).
import { describe, expect, it } from 'vitest';
import type { Goal } from '../../src/lib/db/schema';
import type { Placement, ShelfItem } from '../../src/features/labs/types';
import type { ShelfCandidate } from '../../src/features/labs/data/adapter';
import { DEFAULT_CURVE } from '../../src/features/labs/logic/energy';
import { capacity } from '../../src/features/labs/logic/capacity';
import { parseLine } from '../../src/features/labs/logic/parse';
import { addedLabel, arrangeShelf, buildShelfRows, gapSlots, goalShelfId, packIntoGap, rowSub, shelfSummary } from '../../src/features/labs/shelf/shelf';
import { buildResults, consequence, firstEnabled, parseFacts, segments, type CmdCtx } from '../../src/features/labs/command/commands';
import { blockNow, elapsedSec, fmtClock, spokenClock, timerAction } from '../../src/features/labs/timer/timer';
import type { DayBlock } from '../../src/features/labs/logic/day';

const today = '2026-12-15'; // Tuesday
const iso = '2026-12-10T09:00:00.000Z';
const mine = (id: string, over: Partial<ShelfItem> = {}): ShelfItem => ({
  id, title: id, raw: id, area: 'home', durationMin: 20, group: 'unsorted', priority: false, flexible: true, createdAt: iso, updatedAt: iso, ...over,
});
const task = (id: string, over: Partial<ShelfCandidate> = {}): ShelfCandidate => ({
  itemId: `task:${id}`, taskId: id, title: `Task ${id}`, area: 'work', durationMin: 60, priority: false, kind: 'task', dueDate: null, createdOn: '2026-12-01', ...over,
});
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', title: 'Spanish to B1', description: '', target: null, unit: '', current: 0, deadline: null, status: 'active', createdOn: '2026-11-01', completedOn: null,
  milestones: [{ id: 'm1', title: 'Chapter 8', done: true, doneOn: '2026-12-01' }, { id: 'm2', title: 'Chapter 9 reading', done: false, doneOn: null }],
  createdAt: iso, updatedAt: iso, ...over,
} as Goal);
const placement = (sourceId: string): Placement => ({ id: 'p1', sourceKind: 'shelf', sourceId, date: today, start: 600, end: 620, flexible: true, area: 'home', title: 'x', createdAt: iso, updatedAt: iso });

describe('labs shelf: one list from three sources', () => {
  const rows = buildShelfRows({
    mine: [mine('sh_a'), mine('sh_placed'), mine('sh_dropped', { dropped: true }), mine('sh_filed', { taskId: 't9' })],
    placements: [placement('sh_placed')],
    tasks: [task('t1'), task('t2', { kind: 'carried', dueDate: '2026-12-09', area: 'body', durationMin: 15 })],
    goals: [goal(), goal({ id: 'g2', status: 'paused' })],
    today,
  });
  it('keeps unplaced Meridian items, Life OS tasks and the next goal step', () => {
    expect(rows.map((r) => r.id)).toEqual(['sh_a', 'task:t1', 'task:t2', 'goal:g1:m2']);
  });
  it('labels each row by where it came from', () => {
    const sub = Object.fromEntries(rows.map((r) => [r.id, rowSub(r, today)]));
    expect(sub['sh_a']).toBe('Home · from brain dump');
    expect(sub['task:t1']).toBe('Work · from Tasks');
    expect(sub['task:t2']).toBe('Carried 6 days · Body');
    expect(sub['goal:g1:m2']).toBe('Goal step · Spanish to B1');
    expect(rows.find((r) => r.id === 'task:t2')!.carriedDays).toBe(6);
    expect(addedLabel(rows[1]!, today)).toBe('1 Dec');
  });
  it('drops a goal step once it has been filed into the Meridian Shelf', () => {
    const again = buildShelfRows({ mine: [mine(goalShelfId('g1', 'm2'), { group: 'goal' })], placements: [placement(goalShelfId('g1', 'm2'))], tasks: [], goals: [goal()], today });
    expect(again).toEqual([]);
  });
  it('a Meridian item filed as carried counts its days', () => {
    const r = buildShelfRows({ mine: [mine('sh_c', { group: 'carried' })], placements: [], tasks: [], goals: [], today });
    expect(r[0]!.carriedDays).toBe(5);
    expect(rowSub(r[0]!, today)).toBe('Carried 5 days · Home');
  });
  it('marks sample rows', () => {
    const r = buildShelfRows({ mine: [mine('sh_s', { sample: true, group: 'carried' })], placements: [], tasks: [], goals: [], today });
    expect(rowSub(r[0]!, today)).toBe('Sample · Carried 5 days · Home');
  });
  it('keeps a day named without a time ("the 25th") in the sub-label', () => {
    const r = buildShelfRows({ mine: [mine('sh_d', { title: 'call Mum about', raw: 'call Mum about the 25th' }), mine('sh_e', { title: 'call Mum', raw: 'call Mum sat 6pm' })], placements: [], tasks: [], goals: [], today });
    expect(r[0]!.forDate).toBe('2026-12-25');
    expect(rowSub(r[0]!, today)).toBe('Home · from brain dump · for 25 Dec');
    expect(r[1]!.forDate).toBeUndefined();
  });
});

describe('labs shelf: the four sorts', () => {
  const rows = buildShelfRows({
    mine: [mine('sh_short', { durationMin: 10 }), mine('sh_long', { durationMin: 90, area: 'work' }), mine('sh_none', { durationMin: null, priority: true })],
    placements: [], tasks: [task('t1', { kind: 'carried', dueDate: '2026-12-10', durationMin: 25 })], goals: [goal()], today,
  });
  const ctx = { gaps: [{ start: 1020, end: 1065, min: 45 }, { start: 1200, end: 1320, min: 120 }], curve: DEFAULT_CURVE, wake: 400, sleep: 1395 };
  it('Fits today: the next gap first, then by origin; long items fit a later gap', () => {
    const v = arrangeShelf(rows, 'fits', ctx);
    expect(v.groups[0]!.label).toBe('Fits the 17:00 gap');
    expect(v.groups[0]!.entries.map((e) => e.row.id)).toEqual(['sh_none', 'sh_short', 'task:t1', 'goal:g1:m2']);
    expect(v.groups.map((g) => g.id)).toEqual(['next-gap', 'unsorted']);
    const long = v.groups[1]!.entries[0]!;
    expect(long.row.id).toBe('sh_long');
    expect(long.fit?.start).toBe(1200);
    expect(v.count).toBe(5);
    expect(v.fitCount).toBe(5);
    expect(shelfSummary(v)).toBe('5 unplaced · 2h 05m');
  });
  it('no gap today: every row says so', () => {
    const v = arrangeShelf(rows, 'fits', { ...ctx, gaps: [] });
    expect(v.groups[0]!.id).toBe('carried');
    expect(v.fitCount).toBe(0);
    expect(v.groups.flatMap((g) => g.entries).every((e) => e.fit === null)).toBe(true);
  });
  it('Area, Oldest and Energy group as labelled', () => {
    expect(arrangeShelf(rows, 'area', ctx).groups.map((g) => g.label)).toEqual(['Work', 'Home', 'Mind']);
    expect(arrangeShelf(rows, 'oldest', ctx).groups[0]!.entries[0]!.row.id).toBe('goal:g1:m2');
    const e = arrangeShelf(rows, 'energy', ctx);
    expect(e.groups[0]!.label).toMatch(/^Heavy · best at your peak 10:00–12:00$/);
    expect(e.groups[0]!.entries.map((x) => x.row.id)).toEqual(['sh_long']);
  });
  it('an empty Shelf', () => {
    expect(shelfSummary(arrangeShelf([], 'fits', ctx))).toBe('Nothing unplaced');
  });
});

describe('labs shelf: placing several into a gap', () => {
  it('packs in order and leaves what does not fit', () => {
    const r = packIntoGap({ start: 1020, end: 1080 }, [{ id: 'a', dur: 20 }, { id: 'b', dur: 30 }, { id: 'c', dur: 30 }, { id: 'd', dur: 10 }]);
    expect(r.placed.map((p) => [p.item.id, p.start, p.end])).toEqual([['a', 1020, 1040], ['b', 1040, 1070], ['d', 1070, 1080]]);
    expect(r.left.map((x) => x.id)).toEqual(['c']);
  });
  it('lists the gaps an item fits', () => {
    expect(gapSlots([{ start: 600, end: 630, min: 30 }, { start: 900, end: 1000, min: 100 }], 45)).toEqual([{ gap: { start: 900, end: 1000, min: 100 }, start: 900, end: 945 }]);
  });
});

describe('labs command bar', () => {
  const ctx: CmdCtx = {
    today, nowMin: 640, sampleLoaded: false, timerRunning: false, shelfShown: true,
    items: [
      { id: 'bill:rent@2026-12-16', title: 'Rent', date: '2026-12-16', start: null, end: null, allDay: true, sourceKind: 'bill', amountMinor: 125000, currency: 'USD', direction: 'out' },
      { id: 'event:e1', title: 'Deep work', date: '2026-12-15', start: 590, end: 690, allDay: false, sourceKind: 'event' },
      { id: 'event:e0', title: 'Deep work', date: '2026-12-11', start: 590, end: 690, allDay: false, sourceKind: 'event' },
    ],
    shelf: [{ id: 'sh_1', title: 'Return Zara parcel', durationMin: 20 }],
  };
  it('a bill becomes a Shelf note plus an honest route to Finance, the Money lens and a search hit', () => {
    const r = buildResults('Rent $1250 on the 1st monthly #home', 'any', ctx);
    expect(r.parse?.becomes).toBe('bill');
    expect(r.rows.map((x) => x.kind)).toEqual(['Create', 'Open', 'Go to', 'Lens']);
    expect(r.rows[0]!.text).toBe('Shelf · bill note: Rent $1,250 monthly');
    expect(r.rows[2]!.text).toBe('Rent · Wed 16 Dec · −$1,250');
    const f = parseFacts(r.parse!);
    expect(f).toMatchObject({ becomes: 'Bill note', amount: '$1,250', repeats: 'Monthly', next: 'Fri 1 Jan', area: 'Home', areaGuess: false });
  });
  it('a timed line creates a Life OS task, with a Meridian-only alternative on Tab', () => {
    const r = buildResults('call Mum sat 6pm 20m', 'add', ctx);
    expect(r.rows[0]).toMatchObject({ kind: 'Create', text: 'Task · call Mum · Sat 19 Dec 18:00–18:20', action: { type: 'create-task' } });
    expect(r.rows[1]).toMatchObject({ kind: 'Instead', key: 'Tab', action: { type: 'create-placed' } });
  });
  it('an undated line goes to the Shelf first', () => {
    const r = buildResults('passport photos todo #home', 'any', ctx);
    expect(r.rows[0]!.text).toBe('Shelf · passport photos');
    expect(r.rows[1]!.action).toEqual({ type: 'create-task' });
  });
  it('a bare date offers the Line and the Day Sheet', () => {
    const r = buildResults('20 dec', 'any', ctx);
    expect(r.parse).toBeNull();
    expect(r.rows.map((x) => x.action)).toEqual([{ type: 'go-date', date: '2026-12-20', page: 'line' }, { type: 'go-date', date: '2026-12-20', page: 'today' }]);
  });
  it('search lists upcoming first, then the past, then the Shelf', () => {
    expect(buildResults('deep', 'search', ctx).rows.map((x) => x.id)).toEqual(['item-event:e1', 'item-event:e0']);
    expect(buildResults('zara', 'search', ctx).rows.map((x) => x.action)).toEqual([{ type: 'go-shelf', id: 'sh_1' }]);
  });
  it('commands by name, and boundary features as disabled rows', () => {
    expect(buildResults('reflow', 'any', ctx).rows.some((x) => x.action.type === 'run' && x.action.id === 'reflow')).toBe(true);
    expect(buildResults('zoom year', 'any', ctx).rows.find((x) => x.kind === 'Run')?.action).toEqual({ type: 'zoom', zoom: 5 });
    const b = buildResults('sync google calendar', 'any', ctx);
    expect(b.rows[0]).toMatchObject({ kind: 'Not in preview', disabled: true, reason: 'needs servers or AI' });
    expect(firstEnabled(b.rows)).toBe(1);
  });
  it('plain words naming a command select it; anything with a time or amount selects the parse row', () => {
    const z = buildResults('zoom days', 'any', ctx);
    expect(z.rows[0]!.kind).toBe('Create');
    expect(z.rows[z.pick]!.action).toEqual({ type: 'zoom', zoom: 2 });
    const rf = buildResults('reflow', 'any', ctx);
    expect(rf.rows[rf.pick]!.action).toEqual({ type: 'run', id: 'reflow' });
    expect(buildResults('call Mum sat 6pm 20m', 'any', ctx).pick).toBe(0);
    expect(buildResults('passport photos #home', 'any', ctx).pick).toBe(0);
    // an integration boundary phrase selects its disabled row (Enter does nothing) and parses to nothing
    const sg = buildResults('sync google', 'any', ctx);
    expect(sg.pick).toBe(0);
    expect(sg.rows[0]).toMatchObject({ id: 'boundary', disabled: true });
    expect(sg.boundary).toBe(true);
    expect(sg.parse).toBeNull();
    expect(buildResults('zoom days', 'add', ctx).pick).toBe(0);
  });
  it('empty input shows the pages and the main actions', () => {
    const r = buildResults('', 'any', ctx);
    expect(r.rows.slice(0, 4).map((x) => x.text)).toEqual(['Today · the Day Sheet', 'Line', 'Shelf', 'Review · close the day']);
    expect(buildResults('', 'add', ctx).rows).toEqual([]);
  });
  it('energy and sleep lines', () => {
    expect(buildResults('energy 4', 'any', ctx).rows[0]!.action).toEqual({ type: 'create-energy', level: 4 });
    expect(buildResults('slept 23:40 6:30', 'any', ctx).rows[0]!.action).toEqual({ type: 'create-sleep', start: 1420, end: 390 });
  });
  it('underlines tokens in place', () => {
    const p = parseLine('call Mum sat 6pm 20m', { today });
    expect(segments(p.input, p.tokens)).toEqual([
      { text: 'call Mum ', role: null }, { text: 'sat', role: 'when' }, { text: ' ', role: null }, { text: '6pm', role: 'when' }, { text: ' ', role: null }, { text: '20m', role: 'when' },
    ]);
  });
  it('states the capacity consequence of a timed item', () => {
    const p = parseLine('client prep thu 2pm 1h', { today });
    const cap = capacity({ items: [{ start: 540, end: 960 }], baseMin: 390 });
    const c = consequence(p, cap, today)!;
    expect(c.text).toBe('Thu after: 8h / 6h 30m');
    expect(c.overMin).toBe(90);
    expect(consequence(parseLine('passport photos', { today }), cap, today)).toBeNull();
  });
});

describe('labs timer pill', () => {
  it('formats the clock', () => {
    expect(fmtClock(50 * 60 + 12)).toBe('0:50:12');
    expect(fmtClock(3 * 3600 + 5)).toBe('3:00:05');
    expect(fmtClock(-4)).toBe('0:00:00');
    expect(spokenClock(3720)).toBe('1 hour 2 minutes');
    expect(elapsedSec('2026-12-15T10:00:00.000Z', Date.parse('2026-12-15T10:00:30.000Z'))).toBe(30);
  });
  const t = (id: string) => ({ itemId: id, title: id, area: 'work' as const });
  it('Space: stop, switch, start on the selection or the block in service', () => {
    expect(timerAction({ running: true, runningItemId: 'a', selected: null, now: t('b') })).toEqual({ kind: 'stop' });
    expect(timerAction({ running: true, runningItemId: 'a', selected: t('a'), now: null })).toEqual({ kind: 'stop' });
    expect(timerAction({ running: true, runningItemId: 'a', selected: t('c'), now: null })).toEqual({ kind: 'start', target: t('c') });
    expect(timerAction({ running: false, runningItemId: null, selected: null, now: t('b') })).toEqual({ kind: 'start', target: t('b') });
    expect(timerAction({ running: false, runningItemId: null, selected: null, now: null })).toEqual({ kind: 'none' });
  });
  it('finds the block in service now (not buffers, not lived)', () => {
    const b = (id: string, start: number, end: number, state: DayBlock['state'], area: DayBlock['item']['area'] = 'work') =>
      ({ item: { id, title: id, area }, start, end, state } as unknown as DayBlock);
    const blocks = [b('commute', 600, 660, 'buffer', 'buffer'), b('done', 600, 700, 'lived'), b('deep', 590, 690, 'ahead-flexible')];
    expect(blockNow(blocks, 640)?.item.id).toBe('deep');
    expect(blockNow(blocks, 700)).toBeNull();
  });
});
