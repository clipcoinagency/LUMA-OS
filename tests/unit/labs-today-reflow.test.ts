// Reflow on an over-capacity day (DESIGN §5.4, §5.20): R on the Day Sheet must move flexible work off a day that holds
// more than its capacity, even when every block still fits on the grid (e.g. after switching to Low or Sick).
import { describe, expect, it } from 'vitest';
import { reflow } from '../../src/features/labs/logic/reflow';

const D = '2026-12-15';
const next = [
  { date: '2026-12-16', wake: 420, sleep: 1380, capacityMin: 480, items: [{ id: 'n1', start: 540, end: 600, flexible: false }] },
];

describe('labs today: reflow on an over-capacity day', () => {
  const day = {
    date: D, wake: 400, sleep: 1395, capacityMin: 120,
    items: [
      { id: 'lived', start: 540, end: 615, flexible: false, started: true },
      { id: 'call', start: 840, end: 900, flexible: false },
      { id: 'commute', start: 900, end: 930, flexible: false, buffer: true },
      { id: 'bill', start: 990, end: 1005, flexible: true, title: 'Pay bill' },
      { id: 'slides', start: 1020, end: 1080, flexible: true, title: 'Slides' },
    ],
  };

  it('spills the latest flexible items until the day is within capacity', () => {
    const r = reflow({ day, now: 640, next });
    // fixed 75 + 60 = 135 > 120: both flexible items leave; buffers never count
    expect(r.spills.map((m) => m.id)).toEqual(['bill', 'slides']);
    expect(r.spills.every((m) => m.to.date === '2026-12-16')).toBe(true);
    expect(r.moves).toEqual([]);
    expect(r.noop).toBe(false);
  });

  it('keeps what fits and moves only the overflow', () => {
    const r = reflow({ day: { ...day, capacityMin: 160 }, now: 640, next });
    // 135 + 15 (bill) = 150 ≤ 160, + 60 (slides) = 210 > 160 → only slides spills
    expect(r.spills.map((m) => m.id)).toEqual(['slides']);
    expect(r.moves.find((m) => m.id === 'bill')).toBeUndefined();
  });

  it('goes back to the Shelf when no later day has room', () => {
    const r = reflow({ day, now: 640, next: [] });
    expect(r.toShelf.map((m) => m.id)).toEqual(['bill', 'slides']);
  });

  it('is unchanged within capacity', () => {
    expect(reflow({ day: { ...day, capacityMin: 480 }, now: 640, next }).noop).toBe(true);
  });
});
