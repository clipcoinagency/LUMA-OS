// Meridian Line at Day / Days zoom (line/days/geometry.ts): range and scale, paging and titles, lenses and the Show
// filter, where a dragged card lands, live capacity while dragging, nudge / resize, keyboard order, words, pins,
// phone swipes and the scroll anchor.
import { describe, expect, it } from 'vitest';
import {
  becomes, blockAria, DAYS_MAX_PX_PER_HOUR, DAYS_MIN_PX_PER_HOUR, driftChip, edgeScrollSpeed, firstForDays, fitPxPerHour, focusMinutes, gapLabel,
  gridRange, headerProjection, inView, initialScrollMin, isDeepWork, keepsFull, landingFor, minuteAt, monthGrid, nudge, phoneDate, phoneSubtitle,
  pointBlocks, projectedPlanned, rangeTitle, resizeEnd, resizeStart, showsBlock, stepAnchor, stepSelection, swipeDir, tickerWeek, timeOrder, untimedStrip,
  type Obstacle,
} from '../../src/features/labs/line/days/geometry';
import type { DayBlock } from '../../src/features/labs/logic/day';
import type { Curve } from '../../src/features/labs/logic/energy';
import type { MItem } from '../../src/features/labs/types';

const item = (id: string, extra: Partial<MItem> = {}): MItem => ({
  id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date: '2026-12-15', start: 540, end: 600, allDay: false, flexible: true, movable: true, ...extra,
});
const block = (id: string, start: number, end: number, extra: Partial<DayBlock> = {}, it: Partial<MItem> = {}): DayBlock => ({
  item: item(id, { start, end, ...it }), state: 'ahead-fixed', start, end, lived: null, progress: 0, drift: null, overrun: null, bracket: null,
  added: false, pressed: false, assumed: false, ...extra,
});
const flat: Curve = Array(24).fill(3) as Curve;

describe('range and scale', () => {
  it('widens the waking window to whole hours and to fit timed items', () => {
    expect(gridRange(400, 1395)).toEqual({ from: 360, to: 1440 });
    expect(gridRange(420, 1320, [{ start: 330, end: 400 }])).toEqual({ from: 300, to: 1320 });
    expect(gridRange(420, 1320, [{ start: 500, end: 500 }])).toEqual({ from: 420, to: 1320 });
  });
  it('fits Days zoom between 36 and 64 px per hour', () => {
    expect(fitPxPerHour(692, 420, 1380)).toBe(43.25);
    expect(fitPxPerHour(100, 360, 1440)).toBe(DAYS_MIN_PX_PER_HOUR);
    expect(fitPxPerHour(5000, 360, 1440)).toBe(DAYS_MAX_PX_PER_HOUR);
    expect(fitPxPerHour(0, 360, 1440)).toBe(DAYS_MIN_PX_PER_HOUR);
  });
});

describe('dates, paging and titles', () => {
  it('starts a week view on Monday and shorter views the day before', () => {
    expect(firstForDays('2026-12-16', 7)).toBe('2026-12-14');
    expect(firstForDays('2026-12-16', 5)).toBe('2026-12-15');
    expect(firstForDays('2026-12-16', 1)).toBe('2026-12-16');
  });
  it('pages by the zoom level', () => {
    expect(stepAnchor(1, '2026-12-15', 7, 1)).toBe('2026-12-16');
    expect(stepAnchor(2, '2026-12-14', 7, -1)).toBe('2026-12-07');
    expect(stepAnchor(3, '2026-12-15', 7, 1)).toBe('2027-01-15');
    expect(stepAnchor(4, '2026-12-15', 7, -1)).toBe('2026-09-15');
  });
  it('writes the toolbar range', () => {
    expect(rangeTitle(2, '2026-12-14', 7)).toBe('14 – 20 December 2026 · 7 days');
    expect(rangeTitle(2, '2026-11-30', 7)).toBe('30 Nov – 6 Dec 2026 · 7 days');
    expect(rangeTitle(2, '2026-12-28', 7)).toBe('28 Dec 2026 – 3 Jan 2027 · 7 days');
    expect(rangeTitle(1, '2026-12-15', 1)).toBe('Tuesday 15 December 2026');
    expect(rangeTitle(3, '2026-12-15', 7)).toBe('December 2026');
  });
  it('phone subtitle, ticker week and view membership', () => {
    expect(phoneSubtitle('2026-12-15', 51)).toBe('December, week 51');
    expect(tickerWeek('2026-12-17')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(inView('2026-12-20', '2026-12-14', 7)).toBe(true);
    expect(inView('2026-12-21', '2026-12-14', 7)).toBe(false);
    expect(phoneDate(2, '2026-12-14', '2026-12-16', 7)).toBe('2026-12-16');
    expect(phoneDate(2, '2026-12-14', '2026-12-30', 7)).toBe('2026-12-14');
    expect(phoneDate(1, '2026-12-18', '2026-12-16', 7)).toBe('2026-12-18');
  });
  it('builds Monday-first month weeks', () => {
    const g = monthGrid('2026-12-15');
    expect(g[0]![0]).toBe('2026-11-30');
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[g.length - 1]!.includes('2026-12-31')).toBe(true);
  });
});

describe('lenses and Show', () => {
  it('keeps the lens subject at full style', () => {
    expect(keepsFull('time', item('a'), 30)).toBe(true);
    expect(keepsFull('money', item('a'), 30)).toBe(false);
    expect(keepsFull('money', item('a', { area: 'money' }), 30)).toBe(true);
    expect(keepsFull('body', item('a', { sourceKind: 'workout', area: 'work' }), 30)).toBe(true);
    expect(keepsFull('focus', item('a', { title: 'Deep work: draft' }), 60)).toBe(true);
    expect(keepsFull('focus', item('a', { title: 'Standup' }), 15)).toBe(false);
    expect(isDeepWork(item('a', { area: 'home', title: 'Long chores' }), 120)).toBe(false);
    expect(isDeepWork(item('a', { title: 'Quarterly review' }), 90)).toBe(true);
  });
  it('Show filters by state', () => {
    expect(showsBlock('both', 'lived')).toBe(true);
    expect(showsBlock('plan', 'lived')).toBe(false);
    expect(showsBlock('plan', 'ahead-flexible')).toBe(true);
    expect(showsBlock('lived', 'ahead-fixed')).toBe(false);
    expect(showsBlock('lived', 'running')).toBe(true);
  });
  it('counts focus minutes once across overlaps', () => {
    expect(focusMinutes([block('a', 540, 660, {}, { title: 'Deep work' }), block('b', 600, 700, {}, { title: 'Write report' }), block('c', 800, 830, {}, { title: 'Email' })])).toBe(160);
  });
});

describe('landing a dragged card', () => {
  const base = { dur: 30, from: 360, to: 1440, obstacles: [] as Obstacle[], flexible: true, curve: flat, area: 'home' as const };
  it('snaps to 15 minutes and clamps to the grid', () => {
    expect(landingFor({ ...base, start: 547 })).toMatchObject({ start: 540, end: 570, overlap: null });
    expect(landingFor({ ...base, start: 100 }).start).toBe(360);
    expect(landingFor({ ...base, start: 1430 })).toMatchObject({ start: 1410, end: 1440 });
  });
  it('pushes past a fixed block and chains back-to-back ones', () => {
    const obstacles: Obstacle[] = [
      { id: 'call', title: 'Client call', start: 600, end: 660, flexible: false },
      { id: 'lunch', title: 'Lunch', start: 660, end: 700, flexible: false },
    ];
    const l = landingFor({ ...base, start: 615, obstacles });
    expect(l.overlap).toEqual({ title: 'Client call', end: 660 });
    expect(l.start).toBe(705);
    expect(l.shownStart).toBe(615);
  });
  it('ignores the dragged block itself and flexible neighbours', () => {
    const obstacles: Obstacle[] = [{ id: 'me', title: 'Me', start: 600, end: 660, flexible: false }, { id: 'f', title: 'Flex', start: 600, end: 630, flexible: true }];
    expect(landingFor({ ...base, start: 600, obstacles, excludeId: 'me' })).toMatchObject({ start: 600, overlap: null });
  });
  it('magnets a flexible card to higher energy inside the same free stretch only', () => {
    const curve = Array(24).fill(2) as Curve;
    curve[10] = 5;
    // 09:45 → 10:00 (the peak hour starts at 10:00)
    expect(landingFor({ ...base, curve, start: 585, dur: 60 }).start).toBe(600);
    // a fixed card (moving a fixed block) keeps the minute under the pointer
    expect(landingFor({ ...base, curve, start: 585, dur: 60, flexible: false }).start).toBe(585);
  });
  it('flags heavy work in a low-energy slot', () => {
    const low = Array(24).fill(1) as Curve;
    expect(landingFor({ ...base, curve: low, area: 'work', dur: 90, start: 1320 }).low).toBe(true);
    expect(landingFor({ ...base, curve: low, area: 'home', dur: 90, start: 1320 }).low).toBe(false);
  });
});

describe('live capacity while dragging', () => {
  const spans = [{ id: 'a', start: 540, end: 600 }, { id: 'b', start: 580, end: 640 }];
  it('projects planned minutes as a union', () => {
    expect(projectedPlanned(spans, null, null)).toBe(100);
    expect(projectedPlanned(spans, 'b', { start: 700, end: 730 })).toBe(90);
  });
  it('touches only the target and source days', () => {
    const drag = { itemId: 'b', fromDate: '2026-12-15', to: { date: '2026-12-16', start: 600, end: 660 } };
    expect(headerProjection('2026-12-15', spans, drag)).toBe(60);
    expect(headerProjection('2026-12-16', [], drag)).toBe(60);
    expect(headerProjection('2026-12-17', spans, drag)).toBeNull();
    expect(headerProjection('2026-12-15', spans, { itemId: null, fromDate: null, to: { date: '2026-12-15', start: 700, end: 715 } })).toBe(115);
  });
  it('says what the day becomes', () => {
    expect(becomes(450, 485)).toEqual({ text: 'day becomes 7h 30m of 8h 05m', over: false, overMin: 0 });
    expect(becomes(540, 485)).toMatchObject({ over: true, overMin: 55 });
  });
});

describe('nudge and resize', () => {
  it('nudges inside the day', () => {
    expect(nudge(540, 600, 15)).toEqual({ start: 555, end: 615 });
    expect(nudge(0, 60, -15)).toEqual({ start: 0, end: 60 });
    expect(nudge(1380, 1440, 15)).toEqual({ start: 1380, end: 1440 });
  });
  it('resizes and never below 15 minutes', () => {
    expect(resizeEnd(540, 600, 15)).toEqual({ start: 540, end: 615 });
    expect(resizeEnd(540, 555, -15)).toEqual({ start: 540, end: 555 });
    expect(resizeStart(540, 600, -30)).toEqual({ start: 510, end: 600 });
    expect(resizeStart(540, 555, 15)).toEqual({ start: 540, end: 555 });
  });
  it('maps a pixel offset to a snapped minute', () => {
    expect(minuteAt(100, 360, 1)).toBe(465);
    expect(minuteAt(0, 360, 0.8)).toBe(360);
  });
});

describe('keyboard order and words', () => {
  it('orders by date then start, and steps', () => {
    const order = timeOrder([
      { date: '2026-12-16', blocks: [{ item: { id: 'c' }, start: 500 }] },
      { date: '2026-12-15', blocks: [{ item: { id: 'b' }, start: 700 }, { item: { id: 'a' }, start: 540 }] },
    ]);
    expect(order).toEqual(['a', 'b', 'c']);
    expect(stepSelection(order, null, 1)).toBe('a');
    expect(stepSelection(order, null, -1)).toBe('c');
    expect(stepSelection(order, 'b', 1)).toBe('c');
    expect(stepSelection(order, 'c', 1)).toBe('c');
    expect(stepSelection([], null, 1)).toBeNull();
  });
  it('speaks a block (§9)', () => {
    const b = block('Deep work', 590, 690, { state: 'running', drift: 20 });
    expect(blockAria(b, 640)).toBe('Deep work, 09:50 to 11:30, running, 20 minutes late, 50 minutes left');
    expect(blockAria(block('Gym', 1020, 1080, { state: 'ahead-flexible' }), 600)).toBe('Gym, 17:00 to 18:00, flexible');
  });
  it('writes drift chips', () => {
    expect(driftChip({ state: 'running', drift: 20, overrun: null })).toBe('20m late');
    expect(driftChip({ state: 'lived', drift: 20, overrun: null })).toBe('+20');
    expect(driftChip({ state: 'lived', drift: -10, overrun: null })).toBe('−10');
    expect(driftChip({ state: 'lived', drift: 0, overrun: 45 })).toBe('+45');
    expect(driftChip({ state: 'lived', drift: null, overrun: null })).toBeNull();
  });
  it('labels gaps', () => {
    expect(gapLabel(45)).toBe('45 min free');
    expect(gapLabel(90)).toBe('1h 30m free');
  });
});

describe('pins, all-day strip, phone and scrolling', () => {
  it('turns timed points into pins (lived once passed)', () => {
    const r = item('r', { sourceKind: 'reminder', start: 600, end: null, flexible: false, movable: false });
    const allDay = item('h', { allDay: true, start: null, end: null });
    const [p] = pointBlocks([r, allDay], 660, { isToday: true, isPast: false, closed: false });
    expect(p).toMatchObject({ start: 600, end: 605, state: 'lived', assumed: true });
    expect(pointBlocks([r], 500, { isToday: true, isPast: false, closed: false })[0]!.state).toBe('ahead-fixed');
    expect(pointBlocks([r, allDay], 0, { isToday: false, isPast: false, closed: false })).toHaveLength(1);
  });
  it('keeps money out of the all-day strip', () => {
    const list = [item('a', { allDay: true, start: null, end: null }), item('b', { area: 'money', allDay: true, start: null, end: null }), item('c')];
    expect(untimedStrip(list).map((i) => i.id)).toEqual(['a']);
  });
  it('swipes only when horizontal enough', () => {
    expect(swipeDir(-80, 10)).toBe(1);
    expect(swipeDir(80, 10)).toBe(-1);
    expect(swipeDir(30, 0)).toBe(0);
    expect(swipeDir(80, 70)).toBe(0);
  });
  it('auto-scrolls near the edges, up to 600 px/s', () => {
    expect(edgeScrollSpeed(300, 100, 700)).toBe(0);
    expect(edgeScrollSpeed(100, 100, 700)).toBe(-600);
    expect(edgeScrollSpeed(676, 100, 700)).toBe(300);
  });
  it('opens with now a third down, else the first block', () => {
    expect(initialScrollMin({ todayInView: true, nowMin: 840, firstStart: 540, from: 360, to: 1440, viewMin: 600 })).toBe(640);
    expect(initialScrollMin({ todayInView: false, nowMin: 840, firstStart: 540, from: 360, to: 1440, viewMin: 600 })).toBe(510);
    expect(initialScrollMin({ todayInView: true, nowMin: 1430, firstStart: null, from: 360, to: 1440, viewMin: 600 })).toBe(840);
  });
});
