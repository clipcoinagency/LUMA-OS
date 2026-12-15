// Meridian Review (DESIGN §5.26): Close story, carried decisions, week accuracy, routing. Pure helpers only.
import { describe, expect, it } from 'vitest';
import type { MItem, PlanSnapshot, LivedSpan } from '../../src/features/labs/types';
import { buildDay } from '../../src/features/labs/logic/day';
import { diffPlan } from '../../src/features/labs/logic/diff';
import {
  accuracyStep, areaHours, carryCandidates, carrySummary, closeStory, defaultChoices, hourAccuracy, landingSlot, stripeRuns, storyClause, tomorrowAfter, weekKept,
} from '../../src/features/labs/review/close';
import { carryTarget, dayWord, parseReviewArg, proofSlice, reviewArg, statusCounts, weekCarry, weekHeadline } from '../../src/features/labs/review/week';
import { fmtDur } from '../../src/features/labs/logic/time';
import { makeSample } from '../../src/features/labs/data/sample';

const D = '2026-12-15';      // a Tuesday
const item = (id: string, start: number | null, end: number | null, extra: Partial<MItem> = {}): MItem => ({
  id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date: D, start, end, allDay: false, flexible: true, movable: true, ...extra,
});
const span = (itemId: string | null, start: number, end: number | null): LivedSpan => ({ id: `l-${itemId}-${start}`, itemId, date: D, start, end, area: 'work', title: String(itemId), source: 'timer' });
const snap = (items: [string, number, number][]): PlanSnapshot => ({ date: D, committedAt: '2026-12-15T07:58:00.000Z', auto: false, items: items.map(([itemId, start, end]) => ({ itemId, title: itemId, area: 'work', start, end, flexible: true })) });
const day = (items: MItem[], lived: LivedSpan[], s: PlanSnapshot | null, today = '2026-12-16', nowMin = 600) =>
  buildDay({ date: D, today, nowMin, items, lived, snapshot: s, baseCapacityMin: 480, wake: 400, sleep: 1395 });

describe('Close story', () => {
  it('names the two biggest changes and counts the rest', () => {
    const r = diffPlan({
      date: D, plan: snap([['Deep work', 590, 690], ['Pricing deck', 840, 900], ['Admin', 915, 960], ['Gym', 420, 470]]).items,
      lived: [{ itemId: 'Deep work', start: 610, end: 700 }, { itemId: 'Gym', start: 420, end: 470 }],
      current: [
        { id: 'Deep work', date: D, start: 590, end: 690, title: 'Deep work', area: 'work' },
        { id: 'Pricing deck', date: D, start: 900, end: 960, title: 'Pricing deck', area: 'work' },
        { id: 'Admin', date: D, start: 915, end: 960, title: 'Admin', area: 'work', skipped: true },
        { id: 'Gym', date: D, start: 420, end: 470, title: 'Gym', area: 'body' },
      ],
      now: Infinity,
    });
    const s = closeStory(r.rows, () => 'Wed')!;
    expect(s.endsWith('.')).toBe(true);
    expect(s).toMatch(/Deep work started 20 min late|Pricing deck moved to 15:00|Admin was skipped/);
    expect(s).toMatch(/1 more change below/);
  });
  it('says everything ran as planned when every row is kept, and nothing when there is no plan', () => {
    const r = diffPlan({ date: D, plan: snap([['A', 600, 660]]).items, lived: [{ itemId: 'A', start: 600, end: 660 }], current: [{ id: 'A', date: D, start: 600, end: 660, title: 'A', area: 'work' }], now: Infinity });
    expect(closeStory(r.rows, () => '')).toBe('Everything ran as planned.');
    expect(closeStory([], () => '')).toBeNull();
  });
  it('groups skipped items into one clause with the right verb', () => {
    const r = diffPlan({
      date: D, plan: snap([['Inbox and admin', 915, 960], ['Spanish, chapter 9', 1230, 1275]]).items, lived: [],
      current: [
        { id: 'Inbox and admin', date: D, start: 915, end: 960, title: 'Inbox and admin', area: 'work', skipped: true },
        { id: 'Spanish, chapter 9', date: D, start: 1230, end: 1275, title: 'Spanish, chapter 9', area: 'mind', skipped: true },
      ],
      now: Infinity,
    });
    expect(closeStory(r.rows, () => '')).toBe('Inbox and admin and Spanish, chapter 9 were skipped.');
  });
  it('words a move to another day with its weekday', () => {
    const r = diffPlan({ date: D, plan: snap([['A', 600, 660]]).items, lived: [], current: [{ id: 'A', date: '2026-12-18', start: 600, end: 660, title: 'A', area: 'work' }], now: Infinity });
    expect(storyClause(r.rows[0]!, () => 'Fri')).toBe('A moved to Fri');
  });
});

describe('carried decisions', () => {
  it('collects missed, skipped, still-ahead and untimed open tasks — never events, buffers or done items', () => {
    const d = day([
      item('missed', 480, 540),
      item('skipped', 560, 600, { skipped: true }),
      item('done', 610, 640, { done: true }),
      item('event', 650, 700, { sourceKind: 'event', movable: false, flexible: false }),
      item('buffer', 700, 720, { area: 'buffer' }),
      item('task', null, null, { sourceKind: 'task', estimateMin: 25 }),
    ], [], null);
    const rows = carryCandidates(d);
    expect(rows.map((r) => [r.item.id, r.why])).toEqual([['missed', 'missed'], ['skipped', 'skipped'], ['task', 'untimed']]);
    expect(rows.find((r) => r.item.id === 'task')!.durMin).toBe(25);
  });
  it('defaults to Tomorrow while it fits tomorrow, then Shelf', () => {
    const rows = [{ item: { id: 'a' }, durMin: 60 }, { item: { id: 'b' }, durMin: 90 }, { item: { id: 'c' }, durMin: 30 }];
    const m = defaultChoices(rows, 100);
    expect([...m.entries()]).toEqual([['a', 'tomorrow'], ['b', 'shelf'], ['c', 'tomorrow']]);
    const t = tomorrowAfter(400, 480, rows, m);
    expect(t).toEqual({ plannedMin: 490, capacityMin: 480, overMin: 10, addMin: 90 });
  });
  it('lands an item at its own time when free, else the first gap that fits', () => {
    const gaps = [{ start: 480, end: 540, min: 60 }, { start: 600, end: 720, min: 120 }];
    expect(landingSlot({ start: 615, end: 645 }, 30, gaps, 400)).toEqual({ start: 615, end: 645 });
    expect(landingSlot({ start: 545, end: 575 }, 30, gaps, 400)).toEqual({ start: 480, end: 510 });
    expect(landingSlot({ start: null, end: null }, 90, gaps, 400)).toEqual({ start: 600, end: 690 });
    expect(landingSlot({ start: null, end: null }, 200, [], 400)).toEqual({ start: 405, end: 605 });
  });
  it('summarises what was carried', () => {
    expect(carrySummary({ tomorrow: 2, shelf: 1, drop: 1 }, 'Wed')).toBe('2 to Wed, 1 to the Shelf, 1 dropped');
    expect(carrySummary({ tomorrow: 0, shelf: 0, drop: 0 }, 'Wed')).toBe('');
  });
  it('carries into the next day, but never into a day already past', () => {
    expect(carryTarget('2026-12-15', '2026-12-15')).toEqual({ date: '2026-12-16', label: 'Tomorrow' });
    expect(carryTarget('2026-12-14', '2026-12-15')).toEqual({ date: '2026-12-15', label: 'Today' });
    expect(carryTarget('2026-12-10', '2026-12-15')).toEqual({ date: '2026-12-15', label: 'Today' });
    expect(dayWord('2026-12-18', '2026-12-15')).toBe('Fri');
  });
  it('week carry keeps each item once (its latest day) and ahead items only for today', () => {
    const a = { item: item('a', 600, 660), durMin: 60, why: 'missed' as const };
    const a2 = { item: item('a', 600, 660), durMin: 45, why: 'missed' as const };
    const b = { item: item('b', 700, 760), durMin: 60, why: 'ahead' as const };
    const c = { item: item('c', 700, 760), durMin: 60, why: 'ahead' as const };
    const out = weekCarry([{ date: '2026-12-16', rows: [a2, c] }, { date: '2026-12-14', rows: [a, b] }], '2026-12-16');
    expect(out.map((r) => [r.item.id, r.durMin])).toEqual([['a', 45], ['c', 60]]);
  });
});

describe('week review', () => {
  const rows = diffPlan({
    date: D, plan: snap([['A', 540, 600], ['B', 600, 720], ['C', 840, 900]]).items,
    lived: [{ itemId: 'A', start: 540, end: 600 }, { itemId: 'B', start: 630, end: 720 }],
    current: [{ id: 'A', date: D, start: 540, end: 600, title: 'A', area: 'work' }, { id: 'B', date: D, start: 600, end: 720, title: 'B', area: 'work' }, { id: 'C', date: D, start: 840, end: 900, title: 'C', area: 'work' }],
    now: Infinity,
  }).rows;
  it('plan accuracy per hour: kept share of planned minutes, null without a plan', () => {
    const acc = hourAccuracy(rows, 8, 16);
    expect(acc[0]).toBeNull();                 // 08
    expect(acc[1]).toBe(1);                    // 09: A kept
    expect(acc[2]).toBe(0.5);                  // 10: B late → half
    expect(acc[6]).toBe(0);                    // 14: C skipped
    expect(acc[7]).toBeNull();                 // 15
    expect([0, 0.19, 0.5, 0.99, 1].map(accuracyStep)).toEqual([1, 1, 3, 5, 5]);
  });
  it('kept % for the week and its best day', () => {
    const w = weekKept([{ date: '2026-12-14', rows }, { date: '2026-12-15', rows: rows.filter((r) => r.itemId === 'A') }, { date: '2026-12-16', rows: [] }]);
    expect(w.daysWithPlan).toBe(2);
    expect(w.best).toEqual({ date: '2026-12-15', pct: 100 });
    expect(w.keptPct).toBe(Math.round(((60 + 60 + 60) / (240 + 60)) * 100));
  });
  it('hours by area: planned from the snapshot, lived from the day', () => {
    const d = day([item('A', 540, 600), item('B', 600, 720, { area: 'mind' })], [span('A', 540, 610)], snap([['A', 540, 600], ['B', 600, 720]]));
    const h = areaHours([{ day: d, snapshot: snap([['A', 540, 600], ['B', 600, 720]]) }], 600);
    expect(h.find((a) => a.area === 'work')).toEqual({ area: 'work', plannedMin: 180, livedMin: 70 });
    expect(h.find((a) => a.area === 'mind')!.livedMin).toBe(0);
  });
  it('writes a gentle week sentence', () => {
    expect(weekHeadline({ keptPct: 78, best: { date: '2026-12-17', pct: 96 }, closedDays: 3, lowDays: 2, plannedMin: 1000, livedMin: 800 }, fmtDur))
      .toEqual({ lead: "You kept 78% of the week's plan.", rest: ' Best kept day: Thu 96%. 3 of 7 days closed. 2 days ran on lower capacity; no streaks were broken.' });
    expect(weekHeadline({ keptPct: null, best: null, closedDays: 0, lowDays: 0, plannedMin: 0, livedMin: 0 }, fmtDur).lead).toBe('A blank week.');
    expect(weekHeadline({ keptPct: null, best: null, closedDays: 0, lowDays: 0, plannedMin: 0, livedMin: 90 }, fmtDur).rest).toBe(' 1h 30m lived.');
  });
  it('counts statuses and slices proof rows to the week', () => {
    expect(statusCounts(['active', 'low', 'active', 'sick'])).toEqual([{ status: 'active', days: 2 }, { status: 'low', days: 1 }, { status: 'sick', days: 1 }]);
    const days = [true, false, true, true];          // ends today 12-16
    expect(proofSlice(days, '2026-12-16', ['2026-12-12', '2026-12-13', '2026-12-15', '2026-12-16', '2026-12-17'])).toEqual([null, true, true, true, null]);
  });
});

describe('review routes', () => {
  it('parses every arg form, with the Week review on Sundays', () => {
    expect(parseReviewArg(undefined, '2026-12-15')).toEqual({ view: 'day', date: '2026-12-15', weekStart: '2026-12-14' });
    expect(parseReviewArg(undefined, '2026-12-20').view).toBe('week');
    expect(parseReviewArg('day', '2026-12-20').view).toBe('day');
    expect(parseReviewArg('2026-12-10', '2026-12-15')).toEqual({ view: 'day', date: '2026-12-10', weekStart: '2026-12-07' });
    expect(parseReviewArg('week-2026-12-09', '2026-12-15')).toEqual({ view: 'week', date: '2026-12-09', weekStart: '2026-12-07' });
    expect(parseReviewArg('rhythm', '2026-12-15').view).toBe('rhythm');
    expect(parseReviewArg('nonsense', '2026-12-15').view).toBe('day');
  });
  it('round-trips through reviewArg', () => {
    const today = '2026-12-15';
    for (const [v, d] of [['day', today], ['day', '2026-12-11'], ['week', today], ['week', '2026-12-02'], ['rhythm', today]] as const) {
      const r = parseReviewArg(reviewArg(v, d, today), today);
      expect(r.view).toBe(v);
      if (v === 'day') expect(r.date).toBe(d);
    }
    expect(reviewArg('week', '2026-12-17', today)).toBe('week');
    expect(reviewArg('day', today, today)).toBe('day');
  });
});

describe('printed stripe', () => {
  it('runs of equal cells, empty cells skipped', () => {
    const cells = new Uint8Array(96 * 2);
    cells.fill(7, 96, 96 + 24); cells.fill(1, 96 + 36, 96 + 40); cells[96 + 40] = 2;
    expect(stripeRuns(cells, 1)).toEqual([{ q0: 0, q1: 24, code: 7 }, { q0: 36, q1: 40, code: 1 }, { q0: 40, q1: 41, code: 2 }]);
    expect(stripeRuns(cells, 0)).toEqual([]);
  });
});

describe('sample week plans (Review needs something to compare)', () => {
  const at = '2026-12-15T21:40:00.000Z';
  const s = makeSample('2026-12-15', 1300, at);
  const toMin = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
  it('freezes a morning plan for each past day only, marked sample, buffers left out', () => {
    expect(s.snapshots.map((x) => x.date)).toEqual(['2026-12-12', '2026-12-13', '2026-12-14']);
    for (const x of s.snapshots) {
      expect(x.sample).toBe(true);
      expect(x.items.length).toBeGreaterThan(0);
      for (const it of x.items) expect(s.placements.some((p) => `sample:${p.id}@${p.date}` === it.itemId && p.area !== 'buffer')).toBe(true);
    }
  });
  it('yesterday shows a late review, the day before a skip, and tonight has one unlived item to carry', () => {
    const verdicts = (date: string) => {
      const snapshot = s.snapshots.find((x) => x.date === date)!;
      const lived = s.timers.filter((t) => t.date === date).map((t) => ({ itemId: t.itemId, start: toMin(t.startedAt), end: toMin(t.endedAt!) }));
      const current = s.placements.filter((p) => p.date === date).map((p) => ({ id: `sample:${p.id}@${p.date}`, date: p.date, start: p.start, end: p.end, skipped: p.skipped, title: p.title, area: p.area }));
      return diffPlan({ date, plan: snapshot.items, lived, current, now: Infinity }).rows;
    };
    const y = verdicts('2026-12-14');
    expect(y.find((r) => r.title === 'Team planning')).toMatchObject({ verdict: 'late', startDelta: 30 });
    expect(verdicts('2026-12-13').some((r) => r.verdict === 'skipped')).toBe(true);
    expect(s.timers.some((t) => t.date === '2026-12-15' && t.title === 'Inbox and admin')).toBe(false);
    expect(s.timers.some((t) => t.date === '2026-12-15' && t.title === 'Pricing review')).toBe(true);
  });
});
