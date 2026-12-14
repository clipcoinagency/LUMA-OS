// Meridian Day Dial (DESIGN §5.25): noon at the top, midnight at the bottom; plan outer ring, lived inner ring.
import { describe, expect, it } from 'vitest';
import type { MItem, LivedSpan, PlanSnapshot } from '../../src/features/labs/types';
import { buildDay } from '../../src/features/labs/logic/day';
import { arcPath, cleanSegs, dialAngle, dialSummary, hourTicks, plannedSpans, polar, sectorPath } from '../../src/features/labs/dial/geometry';
import { dialData } from '../../src/features/labs/dial/data';

describe('dial geometry', () => {
  it('puts noon at the top, 18:00 right, midnight at the bottom, 06:00 left', () => {
    expect(dialAngle(720)).toBe(0);
    expect(dialAngle(1080)).toBe(90);
    expect(dialAngle(0)).toBe(180);
    expect(dialAngle(360)).toBe(270);
    expect(polar(50, 50, 40, 0)).toEqual({ x: 50, y: 10 });
    expect(polar(50, 50, 40, 90)).toEqual({ x: 90, y: 50 });
    expect(polar(50, 50, 40, 180)).toEqual({ x: 50, y: 90 });
  });
  it('draws sectors, wedges and arcs with the right large-arc flag; empty spans draw nothing', () => {
    expect(sectorPath(50, 50, 20, 40, 720, 1080)).toBe('M50 10A40 40 0 0 1 90 50L70 50A20 20 0 0 0 50 30Z');
    expect(sectorPath(50, 50, 0, 40, 720, 1080)).toBe('M50 50L50 10A40 40 0 0 1 90 50Z');
    expect(sectorPath(50, 50, 20, 40, 0, 900)).toContain(' 0 1 1 ');
    expect(sectorPath(50, 50, 20, 40, 600, 600)).toBe('');
    expect(sectorPath(50, 50, 20, 40, 0, 1440).split('Z').length).toBe(3);          // a full day is two halves
    expect(arcPath(50, 50, 40, 720, 1080)).toBe('M50 10A40 40 0 0 1 90 50');
    expect(arcPath(50, 50, 40, 0, 0)).toBe('');
  });
  it('has 24 ticks, every third one labelled', () => {
    const t = hourTicks();
    expect(t).toHaveLength(24);
    expect(t.filter((x) => x.major).map((x) => x.label)).toEqual(['00', '03', '06', '09', '12', '15', '18', '21']);
  });
  it('clips, sorts and merges only overlapping segments of the same kind', () => {
    expect(cleanSegs([
      { start: 600, end: 700, area: 'work', style: 'fixed' },
      { start: -30, end: 60, area: 'sleep' },
      { start: 650, end: 760, area: 'work', style: 'fixed' },
      { start: 760, end: 800, area: 'work', style: 'fixed' },
      { start: 900, end: 900, area: 'home' },
    ])).toEqual([
      { start: 0, end: 60, area: 'sleep' },
      { start: 600, end: 760, area: 'work', style: 'fixed' },
      { start: 760, end: 800, area: 'work', style: 'fixed' },
    ]);
    expect(plannedSpans([{ start: 600, end: 700, area: 'work' }, { start: 690, end: 720, area: 'mind' }, { start: 0, end: 400, area: 'sleep' }, { start: 800, end: 830, area: 'buffer' }]))
      .toEqual([{ start: 600, end: 720 }]);
  });
  it('writes a text alternative', () => {
    expect(dialSummary({ weekday: 'Tue', plannedMin: 430, livedMin: 160 })).toBe('Tue: 7h 10m planned, 2h 40m lived');
    expect(dialSummary({ weekday: 'Mon', plannedMin: 550, livedMin: 500, overMin: 70, keptPct: 82, closed: true })).toBe('Mon: 9h 10m planned, 8h 20m lived, over by 1h 10m, 82% kept, closed');
  });
});

describe('dial data', () => {
  const D = '2026-12-15';
  const it_ = (id: string, start: number, end: number, extra: Partial<MItem> = {}): MItem => ({ id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date: D, start, end, allDay: false, flexible: false, movable: true, ...extra });
  const lv = (itemId: string | null, start: number, end: number | null, area: MItem['area'] = 'work'): LivedSpan => ({ id: `l${start}`, itemId, date: D, start, end, area, title: 'x', source: 'timer' });
  const day = (items: MItem[], lived: LivedSpan[], nowMin = 660) => buildDay({ date: D, today: D, nowMin, items, lived, snapshot: null, baseCapacityMin: 480, wake: 400, sleep: 1395 });

  it('plans from the blocks (no snapshot), lives from spans, and keeps tonight\'s bed out until it has happened', () => {
    const d = day([it_('a', 540, 600), it_('b', 600, 720, { flexible: true }), it_('c', 800, 830, { area: 'buffer' }), it_('s', 900, 960, { skipped: true })], [lv('a', 545, 610), lv(null, 630, null, 'mind')]);
    const data = dialData(d, null, { wake: 400, bed: 1400 }, 660);
    expect(data.plan.map((s) => [s.start, s.style])).toEqual([[540, 'fixed'], [600, 'flexible'], [800, 'buffer']]);
    expect(data.lived).toEqual([{ start: 545, end: 610, area: 'work' }, { start: 630, end: 660, area: 'mind' }]);
    expect(data.sleep).toEqual([{ start: 0, end: 400, area: 'sleep' }]);
  });
  it('uses the frozen plan when there is one, and draws past buffers as lived hatch', () => {
    const snap: PlanSnapshot = { date: D, committedAt: '', auto: true, items: [{ itemId: 'a', title: 'a', area: 'body', start: 420, end: 480, flexible: true }] };
    const d = buildDay({ date: D, today: '2026-12-16', nowMin: 0, items: [it_('a', 430, 490, { area: 'body' }), it_('c', 500, 520, { area: 'buffer' })], lived: [], snapshot: snap, baseCapacityMin: 480, wake: 400, sleep: 1395 });
    const data = dialData(d, snap, { wake: null, bed: 1410 }, 0);
    expect(data.plan).toEqual([{ start: 420, end: 480, area: 'body', style: 'flexible' }]);
    expect(data.lived.find((s) => s.area === 'buffer')).toEqual({ start: 500, end: 520, area: 'buffer', style: 'buffer' });
    expect(data.sleep).toEqual([{ start: 1410, end: 1440, area: 'sleep' }]);
  });
});
