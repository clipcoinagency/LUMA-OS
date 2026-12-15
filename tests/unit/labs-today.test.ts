// Meridian Day Sheet helpers (src/features/labs/today/sheet.ts): strip scale, ruler, labels, course, departures,
// facts, carried over, goal, split-flap and the phone's next departures.
import { describe, expect, it } from 'vitest';
import {
  bedTarget, carriedHead, carriedRows, departureStatus, dueNow, keepFigures, serviceQualifier, fitCarried, flapFrames, goalView, largestGap, lastEnergy, moneyView,
  nextDepartures, nightEndFor, pastHeadline, placeLabels, planCourse, planSetAt, rulerTicks, sleepFor, stripScale, surveyedText, totalDrift,
} from '../../src/features/labs/today/sheet';
import { buildDay } from '../../src/features/labs/logic/day';
import type { MItem, LivedSpan, PlanSnapshot, ShelfItem } from '../../src/features/labs/types';
import type { Goal } from '../../src/lib/db/schema';
import type { ShelfCandidate } from '../../src/features/labs/data/adapter';

const D = '2026-12-15';
const Y = '2026-12-14';
const item = (id: string, start: number, end: number, extra: Partial<MItem> = {}): MItem => ({
  id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date: D, start, end, allDay: false, flexible: false, movable: true, ...extra,
});
const span = (itemId: string | null, start: number, end: number | null, date = D): LivedSpan => ({ id: `l-${itemId}-${start}`, itemId, date, start, end, area: 'work', title: String(itemId), source: 'timer' });

describe('labs today: strip scale and ruler', () => {
  it('compresses the night to a quarter with a break gap', () => {
    expect(nightEndFor(400)).toBe(360);
    expect(nightEndFor(100)).toBeNull();
    const s = stripScale({ x0: 0, x1: 1000, from: 0, to: 1440, nightEnd: 360, gap: 10 });
    expect(s.x(0)).toBe(0);
    expect(s.x(1440)).toBeCloseTo(1000);
    // 360 night minutes at ¼ weight = 90; plus 1080 day minutes = 1170 weighted over 990px
    const ppm = 990 / 1170;
    expect(s.x(360)).toBeCloseTo(90 * ppm);
    expect(s.x(361)).toBeCloseTo(90 * ppm + 10 + ppm);
    expect(s.breakX).toBeCloseTo(90 * ppm + 5);
    expect(s.x(-50)).toBe(0);
  });
  it('is linear without a night segment', () => {
    const s = stripScale({ x0: 10, x1: 110, from: 360, to: 1440 });
    expect(s.nightEnd).toBeNull();
    expect(s.x(900)).toBeCloseTo(60);
  });
  it('ticks every quarter by day, 3-hourly at night, and labels hours', () => {
    const s = stripScale({ x0: 0, x1: 1000, from: 0, to: 1440, nightEnd: 360 });
    const t = rulerTicks(s);
    const night = t.filter((x) => x.min < 360);
    expect(night.map((x) => x.min)).toEqual([0, 180]);
    expect(t.find((x) => x.min === 360)!.label).toBeNull();
    expect(t.find((x) => x.min === 420)!.label).toBe('07');
    expect(t.find((x) => x.min === 435)!.hour).toBe(false);
    expect(t.find((x) => x.min === 1440)!.label).toBeNull();
    expect(rulerTicks(s, 3).find((x) => x.min === 480)!.label).toBeNull();
  });
});

describe('labs today: label tiers', () => {
  it('drops labels that clash in every tier and those past maxX', () => {
    const m = placeLabels([
      { id: 'a', x: 0, w: 50 }, { id: 'b', x: 30, w: 50 }, { id: 'c', x: 40, w: 20 }, { id: 'd', x: 100, w: 30 }, { id: 'e', x: 180, w: 40 },
    ], { tiers: 2, maxX: 200 });
    expect(m.get('a')).toBe(0);
    expect(m.get('b')).toBe(1);
    expect(m.has('c')).toBe(false);
    expect(m.get('d')).toBe(0);
    expect(m.has('e')).toBe(false);
  });
});

describe('labs today: day model helpers', () => {
  const items: MItem[] = [
    item('gym', 420, 470, { area: 'body' }),
    item('deep', 570, 690),
    item('call', 780, 840, { sourceKind: 'event', movable: false }),
    item('later', 1000, 1060, { flexible: true }),
    item('added', 1100, 1130, { flexible: true }),
    item('commute', 720, 750, { area: 'buffer' }),
  ];
  const snapshot: PlanSnapshot = { date: D, committedAt: '2026-12-15T07:58:00Z', auto: false, items: [
    { itemId: 'gym', title: 'gym', area: 'body', start: 420, end: 470, flexible: false },
    { itemId: 'deep', title: 'deep', area: 'work', start: 570, end: 690, flexible: false },
    { itemId: 'call', title: 'call', area: 'work', start: 780, end: 840, flexible: false },
    { itemId: 'later', title: 'later', area: 'work', start: 960, end: 1020, flexible: true },
  ] };
  const lived = [span('gym', 430, 470), span('deep', 590, null)];
  const m = buildDay({ date: D, today: D, nowMin: 640, items, lived, snapshot, baseCapacityMin: 485, wake: 400, sleep: 1395 });
  const by = Object.fromEntries(m.blocks.map((b) => [b.item.id, b]));

  it('draws the past plan, and the future plan only where it changed', () => {
    const c = planCourse(snapshot.items, m.blocks, 640);
    expect(c.solid).toContainEqual({ start: 420, end: 470 });
    expect(c.solid).toContainEqual({ start: 570, end: 640 });
    expect(c.dotted).toContainEqual({ start: 470, end: 570 });
    // "later" moved 16:00 → 16:40: the planned slot is drawn ahead of now
    expect(c.solid).toContainEqual({ start: 960, end: 1020 });
    expect(c.added).toContain(1100);
    expect(planCourse(null, m.blocks, 640)).toEqual({ solid: [], dotted: [], ticks: [], added: [] });
  });

  it('writes departure statuses', () => {
    const ctx = { now: 640, nextId: 'call', risk: new Set<string>() };
    expect(departureStatus(by.gym!, ctx)).toMatchObject({ kind: 'drift', text: 'Arrived +10' });
    expect(departureStatus(by.deep!, ctx).text).toBe('In service · 50m left');
    expect(departureStatus(by.call!, ctx).text).toBe('Boards in 2h 20m');
    expect(departureStatus(by.later!, ctx).text).toBe('Moved from 16:00');
    expect(departureStatus(by.added!, ctx).text).toBe('Flex · movable');
    expect(departureStatus(by.added!, { ...ctx, risk: new Set(['added']) }).kind).toBe('risk');
    expect(departureStatus(by.commute!, ctx).text).toBe('On time');
    expect(departureStatus(by.commute!, { ...ctx, now: 800 }).text).toBe('Passed');
    // a planned slot that covers now but hasn't started
    expect(departureStatus(by.later!, { ...ctx, now: 1010 })).toMatchObject({ kind: 'due', text: 'Due · not started' });
  });

  it('sums drift, finds the largest gap and the next departures', () => {
    expect(totalDrift(m.blocks)).toBe(30);
    expect(largestGap([{ start: 0, end: 30, min: 30 }, { start: 100, end: 190, min: 90 }])!.start).toBe(100);
    expect(largestGap([])).toBeNull();
    expect(nextDepartures(m.blocks, 640).map((b) => b.item.id)).toEqual(['deep', 'call', 'later']); // buffers never board
    expect(nextDepartures(m.blocks, 640, 2)).toHaveLength(2);
  });

  it('writes a past day’s sentence from what was kept', () => {
    const past = buildDay({ date: Y, today: D, nowMin: 640, items: [item('a', 540, 600, { date: Y }), item('b', 660, 720, { date: Y, skipped: true })], lived: [span('a', 560, 640, Y)], snapshot: null, baseCapacityMin: 485, wake: 400, sleep: 1395 });
    const h = pastHeadline({ weekday: 'Monday', keptPct: 80, livedMin: 80, plannedMin: 120, skipped: 1, blocks: past.blocks });
    expect(h.lead).toBe('Monday: you kept 80% of the plan.');
    expect(h.rest).toMatch(/skipped\.$/);
    const n = pastHeadline({ weekday: 'Monday', keptPct: null, livedMin: 80, plannedMin: 120, skipped: 0, blocks: [] });
    expect(n.rest).toBe(' 1h 20m lived of 2h planned.');
  });
});

describe('labs today: facts', () => {
  it('reads sleep from Meridian rhythm first, then wellness hours', () => {
    expect(sleepFor({ sleepStart: 1420, sleepEnd: 400 }, { sleepHours: 5 })).toEqual({ start: 1420, end: 400, min: 420 });
    expect(sleepFor(undefined, { sleepHours: 6.8 })).toEqual({ start: null, end: null, min: 408 });
    expect(sleepFor({ sleepStart: null, sleepEnd: null }, { sleepHours: 0 })).toBeNull();
  });
  it('sets the bed target and the last energy tap', () => {
    expect(bedTarget(1395, 400)).toEqual({ at: '23:15', min: 445 });
    expect(bedTarget(60, 420)).toEqual({ at: '01:00', min: 360 });
    expect(lastEnergy({ energy: [{ at: 900, level: 2 }, { at: 600, level: 5 }] as never })).toEqual({ level: 2, at: 900 });
    expect(lastEnergy({ energy: [] })).toBeNull();
  });
  it('builds the Money column', () => {
    expect(moneyView(null, D)).toEqual({ big: null, rows: [] });
    const v = moneyView({
      currency: 'USD', financeActive: true, safeDailyMinor: 10723, todayLeftMinor: 10723, availableMinor: 182300,
      billsDue: [{ name: 'rent', date: '2026-12-16', amountMinor: 125000, currency: 'USD' }, { name: 'old', date: '2026-12-01', amountMinor: 100, currency: 'USD' }],
      income: [{ date: '2026-12-01', amountMinor: 320000, note: 'salary' }],
    }, D);
    expect(v.big).toEqual({ fig: '$107.23', qual: 'safe to spend today' });
    expect(v.rows[0]!.label).toBe('Rent · leaves Wed 16');
    expect(v.rows[0]!.value).toMatch(/1,250/);
    expect(v.rows.map((r) => r.label)).toContain('Safe per day');
    expect(v.rows[3]!.label).toMatch(/^Salary · /);
    const over = moneyView({ currency: 'USD', financeActive: true, safeDailyMinor: 1000, todayLeftMinor: -500, availableMinor: -2000, billsDue: [], income: [] }, D);
    expect(over.big!.qual).toBe('over today’s safe amount');
    expect(over.rows.find((r) => r.label.startsWith('Clear'))!.course).toBe(true);
  });
  it('writes the masthead and collar strings', () => {
    expect(planSetAt(null, () => 0)).toBeNull();
    expect(planSetAt({ committedAt: 'x' }, () => 478)).toBe('07:58');
    expect(planSetAt({ committedAt: 'x' }, () => NaN)).toBeNull();
    expect(surveyedText({ isToday: true, isPast: false, closed: false, minute: 640 })).toBe('Surveyed to 10:40');
    expect(surveyedText({ isToday: false, isPast: true, closed: true, minute: 0 })).toBe('Surveyed · closed');
    expect(surveyedText({ isToday: false, isPast: false, closed: false, minute: 0 })).toBe('Not surveyed yet');
  });
});

describe('labs today: carried over', () => {
  const yItems = [item('read', 1260, 1305, { date: Y, skipped: true }), item('fixed', 600, 660, { date: Y, skipped: true, movable: false }), item('ok', 540, 600, { date: Y })];
  const yesterday = buildDay({ date: Y, today: D, nowMin: 640, items: yItems, lived: [span('ok', 540, 600, Y)], snapshot: null, baseCapacityMin: 485, wake: 400, sleep: 1395 });
  const cand = (id: string, due: string | null, kind: 'carried' | 'task' = 'carried'): ShelfCandidate => ({ itemId: `task:${id}`, taskId: id, title: id, area: 'work', durationMin: 10, priority: false, kind, dueDate: due as never, createdOn: '2026-12-01' });
  const shelf = (id: string, group: ShelfItem['group'], extra: Partial<ShelfItem> = {}): ShelfItem => ({ id, title: id, raw: id, area: 'home', durationMin: 20, group, priority: false, flexible: true, createdAt: '2026-12-12T08:00:00Z', updatedAt: '', ...extra });

  it('collects skipped movable blocks, overdue tasks and carried Shelf items (only those put on the Shelf before the day)', () => {
    const madeToday = new Date(2026, 11, 15, 9, 0).toISOString();
    const rows = carriedRows({ date: D, yesterday, cands: [cand('t1', Y), cand('t2', D), cand('t3', null, 'task')], shelf: [shelf('s1', 'carried'), shelf('s2', 'manual'), shelf('s3', 'carried', { dropped: true }), shelf('s4', 'carried', { createdAt: madeToday })] });
    expect(rows.map((r) => [r.kind, r.id])).toEqual([['line', 'read'], ['task', 'task:t1'], ['shelf', 's1']]);
    expect(rows[0]!.sub).toBe('Skipped Mon 21:00');
    expect(rows[0]!.min).toBe(45);
  });
  it('heads the column', () => {
    expect(carriedHead([{ kind: 'line', min: 45 }, { kind: 'line', min: null }], 'Monday')).toEqual({ title: 'Carried from Monday', meta: '2 items · 1h 15m' });
    expect(carriedHead([{ kind: 'task', min: 10 }], 'Monday')).toEqual({ title: 'Carried over', meta: '1 item · 10m' });
    expect(carriedHead([], 'Monday').meta).toBe('');
  });
  it('fits rows into free gaps in order', () => {
    const r = fitCarried([{ min: 45 }, { min: null }, { min: 120 }], [{ start: 600, end: 660, min: 60 }, { start: 900, end: 960, min: 60 }]);
    expect(r.placed.map((p) => [p.start, p.end])).toEqual([[600, 645], [900, 930]]);
    expect(r.left).toEqual([{ min: 120 }]);
  });
});

describe('labs today: goal', () => {
  const goal = (extra: Partial<Goal>): Goal => ({ id: 'g', title: 'G', description: '', target: null, unit: '', current: 0, deadline: null, status: 'active', milestones: [], createdOn: '2026-01-01', completedOn: null, createdAt: '', updatedAt: '', ...extra } as Goal);
  it('picks the nearest deadline and measures pace', () => {
    expect(goalView([goal({ status: 'done' as never })], D)).toBeNull();
    const v = goalView([
      goal({ id: 'far', deadline: '2028-01-01', target: 10, current: 1 }),
      goal({ id: 'near', title: 'Spanish', deadline: '2027-06-30', createdOn: '2026-09-01', target: 120, unit: 'lessons', current: 41, milestones: [{ id: 'm', title: 'Ch 9', done: false, doneOn: null }] as never }),
    ], D)!;
    expect(v.id).toBe('near');
    expect(v.meta).toBe('41 of 120 lessons · 34% · on pace');
    expect(v.due).toBe('due June 2027');
    expect(v.next).toBe('Ch 9');
    const ms = goalView([goal({ milestones: [{ id: 'a', title: 'a', done: true, doneOn: null }, { id: 'b', title: 'b', done: false, doneOn: null }] as never })], D)!;
    expect(ms.meta).toBe('1 of 2 milestones · 50%');
    expect(goalView([goal({})], D)!.meta).toBe('No target or milestones yet');
  });
});

describe('labs today: split-flap', () => {
  it('counts changed digits up, finishing together', () => {
    expect(flapFrames('74', '74')).toEqual([]);
    expect(flapFrames('74', '76')).toEqual(['75', '76']);
    const f = flapFrames('74', '80');
    expect(f[f.length - 1]).toBe('80');
    expect(f.length).toBeLessThanOrEqual(6);
    expect(flapFrames('9', '10').at(-1)).toBe('10');
  });
});

describe('labs today: You are here', () => {
  const items: MItem[] = [item('deep', 590, 690, { flexible: true }), item('lunch', 750, 780)];
  const m = buildDay({ date: D, today: D, nowMin: 640, items, lived: [], snapshot: null, baseCapacityMin: 485, wake: 400, sleep: 1395 });

  it('finds the planned block that covers now but has not started', () => {
    expect(dueNow(m.blocks, 640)?.item.id).toBe('deep');
    expect(dueNow(m.blocks, 700)).toBeNull();
    expect(m.next?.item.id).toBe('lunch');
  });

  it('only calls a block on course within 15 minutes of the plan', () => {
    expect(serviceQualifier(null)).toBe('on course');
    expect(serviceQualifier(3)).toBe('on course');
    expect(serviceQualifier(10)).toBe('on course, 10 min late');
    expect(serviceQualifier(-8)).toBe('on course, 8 min early');
    expect(serviceQualifier(50)).toBe('50m behind plan');
    expect(serviceQualifier(-75)).toBe('1h 15m ahead of plan');
  });

  it('keeps durations on one line in the headline', () => {
    expect(keepFigures('6h 30m planned in 8h 05m of open time')).toBe('6h\u00A030m planned in 8h\u00A005m of open time');
    expect(keepFigures('55m free')).toBe('55m free');
  });
});
