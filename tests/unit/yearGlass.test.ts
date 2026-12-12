import { describe, expect, it } from 'vitest';
import { dayLines, inkLayers, monthMoodBands, monthMoodLayers, moodCounts, moodPeaks, steadiestStretch, type MoodValue } from '../../src/lib/domain/year';
import type { InkDay } from '../../src/lib/domain/almanac';
import type { DateKey } from '../../src/lib/util/dates';

const D = (s: string) => s as DateKey;
const moods = (o: Record<string, number>) => new Map(Object.entries(o).map(([d, v]) => [D(d), v as MoodValue]));
const ink = (date: string, p: Partial<InkDay>): InkDay => ({ date: D(date), tasks: 0, habits: 0, focusMin: 0, reading: 0, notes: 0, score: 0, ...p });

describe('year glass: the stained glass summary', () => {
  it('counts moods by value', () => {
    expect(moodCounts([1, 4, 4, 5, 9, 0])).toEqual([0, 1, 0, 0, 2, 1]);
  });

  it('finds the steadiest stretch: the longest run of Okay-or-better days, across a month boundary', () => {
    const m = moods({ '2026-03-29': 4, '2026-03-30': 3, '2026-03-31': 5, '2026-04-01': 4, '2026-04-02': 2, '2026-04-03': 4, '2026-04-04': 4 });
    expect(steadiestStretch(m)).toEqual({ days: 4, from: '2026-03-29', to: '2026-04-01' });
  });
  it('a gap in logging breaks a stretch, and a single day is no stretch', () => {
    expect(steadiestStretch(moods({ '2026-01-01': 4, '2026-01-03': 4 }))).toBeNull();
    expect(steadiestStretch(moods({}))).toBeNull();
    // ties keep the latest
    expect(steadiestStretch(moods({ '2026-01-01': 4, '2026-01-02': 4, '2026-02-01': 5, '2026-02-02': 5 }))?.from).toBe('2026-02-01');
  });

  it('finds where a mood clusters (month and weekday)', () => {
    // 2026-06-06 and 2026-06-13 are Saturdays
    const m = moods({ '2026-06-06': 5, '2026-06-13': 5, '2026-02-03': 5, '2026-06-10': 3 });
    expect(moodPeaks(m, 5)).toEqual({ month: 6, weekday: 6, days: 3 });
    expect(moodPeaks(m, 1)).toBeNull();
  });

  it('pours a month into a crystal: a layer per logged day, neighbours of the same mood merged', () => {
    const m = moods({ '2026-02-01': 4, '2026-02-02': 4, '2026-02-05': 2, '2026-02-06': 4, '2026-03-01': 5 });
    const l = monthMoodLayers(m, 2026, 2);
    expect(l.map((x) => x.value)).toEqual([4, 2, 4]);
    expect(l[0]!.frac).toBeCloseTo(2 / 28);
    expect(l.reduce((a, x) => a + x.frac, 0)).toBeCloseTo(4 / 28);
    expect(monthMoodLayers(m, 2026, 4)).toEqual([]);
  });

  it('pours a month in weekly bands: the week\'s most common mood, as thick as its logged days', () => {
    // week 1 (1–7): 4,4,2 → Good ×3 days; week 2 (8–14): 2,5 → tie, the later (5) wins; week 3: 5 → merges; 29–30: 3
    const m = moods({ '2026-04-01': 4, '2026-04-02': 4, '2026-04-03': 2, '2026-04-08': 2, '2026-04-09': 5, '2026-04-15': 5, '2026-04-29': 3, '2026-04-30': 3 });
    const b = monthMoodBands(m, 2026, 4);
    expect(b.map((x) => x.value)).toEqual([4, 5, 3]);
    expect(b[0]!.frac).toBeCloseTo(3 / 30);
    expect(b[1]!.frac).toBeCloseTo(3 / 30);
    expect(b.reduce((a, x) => a + x.frac, 0)).toBeCloseTo(monthMoodLayers(m, 2026, 4).reduce((a, x) => a + x.frac, 0));
    expect(monthMoodBands(m, 2026, 5)).toEqual([]);
  });

  it('pours days into a crystal by what was done, never over-full', () => {
    const l = inkLayers([ink('2026-12-12', { tasks: 3, habits: 2, focusMin: 60 })], 12);
    expect(l.map((x) => x.kind)).toEqual(['habits', 'tasks', 'focus']);
    expect(l.find((x) => x.kind === 'focus')!.frac).toBeCloseTo(2 / 12);
    const full = inkLayers([ink('2026-12-12', { tasks: 30, notes: 10 })], 12);
    expect(full.reduce((a, x) => a + x.frac, 0)).toBeCloseTo(1);
    expect(inkLayers([ink('2026-12-12', {})], 12)).toEqual([]);
  });

  it('reads back each day’s first journal line', () => {
    const l = dayLines([
      { date: D('2026-05-01'), title: '', content: 'Second\nmore', createdAt: '2026-05-01T20:00:00Z' },
      { date: D('2026-05-01'), title: 'First of the day', content: '', createdAt: '2026-05-01T08:00:00Z' },
      { date: D('2026-05-02'), title: '', content: '\n— 3 tasks done', createdAt: '2026-05-02T08:00:00Z' },
      { date: D('2026-05-03'), title: 'x'.repeat(120), content: '', createdAt: '2026-05-03T08:00:00Z' },
    ]);
    expect(l.get(D('2026-05-01'))).toBe('First of the day');
    expect(l.has(D('2026-05-02'))).toBe(false);
    expect(l.get(D('2026-05-03'))!.length).toBe(90);
  });
});
