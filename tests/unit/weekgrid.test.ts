import { describe, expect, it } from 'vitest';
import { gridHours, minutesAt, placeDay, toGridItems, weekDays, type GridItem } from '../../src/lib/domain/weekgrid';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const ev = (id: string, date: string, start: string | null, end: string | null = null, allDay = false) => ({ id, title: id, date: D(date), startTime: start, endTime: end, allDay, color: '#6c78b8' });
const item = (id: string, startMin: number, endMin: number): GridItem => ({ id, kind: 'event', title: id, date: D('2026-11-25'), startMin, endMin });

describe('week view: days', () => {
  it('starts on the chosen weekday', () => {
    expect(weekDays(D('2026-11-25'), 1)[0]).toBe('2026-11-23');     // Monday
    expect(weekDays(D('2026-11-25'), 1)[6]).toBe('2026-11-29');
    expect(weekDays(D('2026-11-25'), 0)[0]).toBe('2026-11-22');     // Sunday
    expect(weekDays(D('2026-11-29'), 1)).toHaveLength(7);
  });
});

describe('week view: items', () => {
  it('turns timed events and timed tasks into grid items, with sensible default lengths', () => {
    const items = toGridItems(
      [ev('a', '2026-11-25', '10:00', '11:30'), ev('b', '2026-11-25', '14:00'), ev('c', '2026-11-25', null, null, true), ev('d', '2026-11-25', '09:00', '08:00')],
      [{ id: 't1', title: 't1', dueDate: D('2026-11-26'), dueTime: '09:00', estimateMin: 45, done: false }, { id: 't2', title: 't2', dueDate: D('2026-11-26'), dueTime: '16:00', estimateMin: null, done: true }, { id: 't3', title: 't3', dueDate: D('2026-11-26'), dueTime: null, estimateMin: 30, done: false }],
    );
    expect(items.map((i) => [i.id, i.startMin, i.endMin])).toEqual([['a', 600, 690], ['b', 840, 900], ['d', 540, 600], ['t1', 540, 585], ['t2', 960, 990]]);
    expect(items.find((i) => i.id === 't2')!.done).toBe(true);
  });
  it('never runs past midnight', () => {
    expect(toGridItems([ev('late', '2026-11-25', '23:30', '23:59')], [])[0]!.endMin).toBeLessThanOrEqual(24 * 60);
    expect(toGridItems([ev('late', '2026-11-25', '23:30')], [])[0]!.endMin).toBe(24 * 60);
  });
});

describe('week view: overlapping items share the width', () => {
  it('puts two overlapping items side by side and leaves a lone item full width', () => {
    const p = placeDay([item('a', 600, 720), item('b', 660, 780), item('c', 900, 960)]);
    const by = Object.fromEntries(p.map((x) => [x.id, x]));
    expect([by.a!.lane, by.a!.lanes]).toEqual([0, 2]);
    expect([by.b!.lane, by.b!.lanes]).toEqual([1, 2]);
    expect([by.c!.lane, by.c!.lanes]).toEqual([0, 1]);
  });
  it('reuses a lane once an item has ended', () => {
    const p = placeDay([item('a', 600, 660), item('b', 660, 720)]);
    expect(p.every((x) => x.lane === 0 && x.lanes === 1)).toBe(true);
  });
  it('gives a very short item a usable block and handles an empty day', () => {
    expect(placeDay([])).toEqual([]);
    const p = placeDay([item('tiny', 600, 605), item('next', 610, 660)]);
    expect(p.find((x) => x.id === 'next')!.lane).toBe(1);     // tiny is treated as at least 20 minutes
  });
});

describe('week view: hours and clicks', () => {
  it('shows at least 8–18 and grows to hold everything', () => {
    expect(gridHours([])).toEqual({ start: 8, end: 18 });
    expect(gridHours([item('a', 6 * 60 + 30, 7 * 60), item('b', 20 * 60, 21 * 60 + 15)])).toEqual({ start: 6, end: 22 });
  });
  it('turns a click position into a snapped time', () => {
    expect(minutesAt(0, 8, 18)).toBe(8 * 60);
    expect(minutesAt(0.5, 8, 18)).toBe(13 * 60);
    expect(minutesAt(0.5333, 8, 18)).toBe(13 * 60 + 15);
    expect(minutesAt(1, 8, 18)).toBeLessThanOrEqual(24 * 60 - 15);
    expect(minutesAt(-3, 8, 18)).toBe(8 * 60);
  });
});
