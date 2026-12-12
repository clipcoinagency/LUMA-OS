import { describe, expect, it } from 'vitest';
import { dayCrystal, durLabel, MIN_DAY_MIN, pourGroups, pouredFraction, stack, waveLine, wavePath } from '../../src/lib/domain/crystal';

const s = (title: string, color: string, start: number, end: number, group = 'Work') => ({ title, color, group, start, end });

describe('pourGroups', () => {
  it('groups by colour in the order first poured, labelled by title or family', () => {
    const g = pourGroups([s('Deep work', 'blue', 600, 780), s('Run', 'green', 420, 460, 'Move'), s('Inbox', 'blue', 800, 830)]);
    expect(g.map((x) => [x.color, x.label, x.minutes])).toEqual([['green', 'Run', 40], ['blue', 'Work', 210]]);
  });
});

describe('pouredFraction', () => {
  it('done over planned, with a one-hour floor, clamped', () => {
    expect(pouredFraction(60, 60)).toBe(0.5);
    expect(pouredFraction(25, 0)).toBeCloseTo(25 / MIN_DAY_MIN);
    expect(pouredFraction(0, 0)).toBe(0);
    expect(pouredFraction(300, 0)).toBe(1);
  });
});

describe('dayCrystal', () => {
  it('layers sum to the poured fraction; legend is the top four by minutes', () => {
    const done = [s('A', 'a', 0, 60), s('B', 'b', 60, 90), s('C', 'c', 90, 100), s('D', 'd', 100, 200), s('E', 'e', 200, 205)];
    const c = dayCrystal(done, [{ start: 300, end: 400 }]);
    const sum = c.layers.reduce((n, l) => n + l.frac, 0);
    expect(sum).toBeCloseTo(c.poured);
    expect(c.poured).toBeCloseTo(205 / 305);
    expect(c.legend.map((l) => l.label)).toEqual(['D', 'A', 'B', 'C']);
  });
  it('only what is left of a running block counts as remaining', () => {
    const c = dayCrystal([s('A', 'a', 0, 60)], [{ start: 50, end: 120 }], 100);
    expect(c.remainingMin).toBe(20);
  });
  it('nothing done → empty crystal', () => {
    expect(dayCrystal([], [{ start: 0, end: 60 }]).layers).toEqual([]);
  });
});

describe('helpers', () => {
  it('durLabel', () => {
    expect(durLabel(216)).toBe('3h 36m');
    expect(durLabel(60)).toBe('1h');
    expect(durLabel(45)).toBe('45m');
  });
  it('stack clamps at 1', () => {
    expect(stack([{ color: 'a', frac: 0.7 }, { color: 'b', frac: 0.6 }])).toEqual([{ color: 'a', from: 0, to: 0.7 }, { color: 'b', from: 0.7, to: 1 }]);
    expect(stack([{ color: 'a', frac: 0 }])).toEqual([]);
  });
  it('wave paths are closed / open and periodic', () => {
    const p = wavePath(100, 2, 50, 0, 0, 150, 260);
    expect(p.startsWith('M0.0 ')).toBe(true);
    expect(p.endsWith('Z')).toBe(true);
    const l = waveLine(100, 2, 50, 0, 0, 150);
    expect(l).not.toContain('Z');
    expect(l).not.toContain(' 260');
    // shifting by one period gives the same surface
    expect(wavePath(100, 2, 50, 0, 0, 150, 260, 5)).toBe(wavePath(100, 2, 50, Math.PI * 2, 0, 150, 260, 5).replace(/-0\.00/g, '0.00'));
  });
});
