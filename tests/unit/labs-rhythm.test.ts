// Meridian Rhythm (DESIGN §5.27): sleep, energy and mood summaries, status effects, the 14-day log. Pure helpers.
import { describe, expect, it } from 'vitest';
import type { RhythmDay } from '../../src/features/labs/types';
import { meanLevel, meanOf, rhythmHeadline, rhythmLog, sleptMin, statusEffects, statusSpans, toHHMM } from '../../src/features/labs/rhythm/rhythm';

const rec = (date: string, p: Partial<RhythmDay> = {}): RhythmDay => ({
  date, energy: [], mood: null, sleepStart: null, sleepEnd: null, status: null, dayTypeId: null, note: '', closedAt: null, keptPct: null, updatedAt: '', ...p,
});

describe('rhythm helpers', () => {
  it('sleep across midnight and after it', () => {
    expect(sleptMin(1420, 400)).toBe(420);
    expect(sleptMin(30, 400)).toBe(370);
    expect(sleptMin(null, 400)).toBeNull();
    expect(sleptMin(400, 400)).toBeNull();
    expect(toHHMM(1420)).toBe('23:40');
    expect(toHHMM(30)).toBe('00:30');
    expect(toHHMM(null)).toBe('');
  });
  it('means to one decimal', () => {
    expect(meanLevel([{ at: 1, level: 3 }, { at: 2, level: 4 }, { at: 3, level: 4 }])).toBe(3.7);
    expect(meanLevel([])).toBeNull();
    expect(meanOf([4, null, 5, undefined])).toBe(4.5);
    expect(meanOf([null])).toBeNull();
  });
  it('status effects never mention streak counts as a goal', () => {
    for (const s of ['active', 'low', 'sick', 'away', 'rest'] as const) {
      const fx = statusEffects(s);
      expect(fx.find((f) => f.label === 'Streaks')!.value).toBe('Never counted, only days');
    }
    expect(statusEffects('sick').find((f) => f.label === 'Habits')!.value).toMatch(/Paused/);
    expect(statusEffects('low').find((f) => f.label === 'Overdue counts')!.value).toBe('Hidden');
  });
  it('writes the rhythm sentence', () => {
    expect(rhythmHeadline({ status: 'active', sinceLabel: null, capacityMin: 485, baseMin: 485, taps: 3, learned: false }))
      .toEqual({ lead: 'Active.', rest: ' Capacity is 8h 05m. The energy curve is the default until 14 taps; 3 so far.' });
    const low = rhythmHeadline({ status: 'low', sinceLabel: 'Mon 14 Dec', capacityMin: 364, baseMin: 485, taps: 20, learned: true });
    expect(low.lead).toBe('Low since Mon 14 Dec.');
    expect(low.rest).toBe(' Capacity is 6h 04m instead of 8h 05m. Overdue counts are hidden.');
  });
  it('builds the 14-day log newest first, carrying status forward', () => {
    const rows = rhythmLog([
      rec('2026-12-13', { status: 'sick', energy: [{ at: 600, level: 2 }] }),
      rec('2026-12-15', { status: 'active', mood: 4, sleepStart: 1420, sleepEnd: 400, closedAt: 'x', keptPct: 82 }),
    ], '2026-12-15', 4);
    expect(rows.map((r) => [r.date, r.status, r.changed])).toEqual([
      ['2026-12-15', 'active', true], ['2026-12-14', 'sick', false], ['2026-12-13', 'sick', true], ['2026-12-12', 'active', false],
    ]);
    expect(rows[0]).toMatchObject({ mood: 4, slept: 420, closed: true, keptPct: 82 });
    expect(rows[2]).toMatchObject({ energy: 2, taps: 1 });
  });
  it('groups consecutive days into status spans', () => {
    expect(statusSpans([
      { date: '2026-12-12', status: 'active' }, { date: '2026-12-13', status: 'sick' }, { date: '2026-12-14', status: 'sick' }, { date: '2026-12-15', status: 'active' },
    ])).toEqual([
      { status: 'active', from: '2026-12-12', to: '2026-12-12', days: 1 },
      { status: 'sick', from: '2026-12-13', to: '2026-12-14', days: 2 },
      { status: 'active', from: '2026-12-15', to: '2026-12-15', days: 1 },
    ]);
  });
});
