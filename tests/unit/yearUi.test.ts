import { describe, expect, it } from 'vitest';
import { pixelStep } from '../../src/features/year/pixelNav';
import { createSaveGuard } from '../../src/features/year/saveGuard';

describe('year in pixels: arrow keys', () => {
  it('wide grid: left/right step a day, up/down the same day in the month above/below', () => {
    expect(pixelStep('2027-03-10', 'ArrowRight', false, 2027)).toBe('2027-03-11');
    expect(pixelStep('2027-03-10', 'ArrowLeft', false, 2027)).toBe('2027-03-09');
    expect(pixelStep('2027-03-10', 'ArrowDown', false, 2027)).toBe('2027-04-10');
    expect(pixelStep('2027-03-10', 'ArrowUp', false, 2027)).toBe('2027-02-10');
  });
  it('narrow grid: the arrows swap (months are columns, days run down)', () => {
    expect(pixelStep('2027-03-10', 'ArrowDown', true, 2027)).toBe('2027-03-11');
    expect(pixelStep('2027-03-10', 'ArrowUp', true, 2027)).toBe('2027-03-09');
    expect(pixelStep('2027-03-10', 'ArrowRight', true, 2027)).toBe('2027-04-10');
    expect(pixelStep('2027-03-10', 'ArrowLeft', true, 2027)).toBe('2027-02-10');
  });
  it('clamps the day into a shorter month and never leaves the year', () => {
    expect(pixelStep('2027-03-31', 'ArrowUp', false, 2027)).toBe('2027-02-28');
    expect(pixelStep('2028-03-31', 'ArrowUp', false, 2028)).toBe('2028-02-29');
    expect(pixelStep('2027-01-01', 'ArrowLeft', false, 2027)).toBeNull();
    expect(pixelStep('2027-12-31', 'ArrowRight', false, 2027)).toBeNull();
    expect(pixelStep('2027-01-15', 'ArrowUp', false, 2027)).toBeNull();
    expect(pixelStep('2027-12-15', 'ArrowDown', false, 2027)).toBeNull();
  });
  it('Home and End jump to the ends of the year; other keys do nothing', () => {
    expect(pixelStep('2027-06-06', 'Home', false, 2027)).toBe('2027-01-01');
    expect(pixelStep('2027-06-06', 'End', true, 2027)).toBe('2027-12-31');
    expect(pixelStep('2027-06-06', 'a', false, 2027)).toBeNull();
    expect(pixelStep('2027-06-06', 'Enter', false, 2027)).toBeNull();
  });
});

describe('year plan save guard', () => {
  it('only the newest of overlapping saves may write back, and reloads wait while any save is in flight', () => {
    const g = createSaveGuard();
    expect(g.busy).toBe(false);
    const a = g.begin(), b = g.begin();
    expect(g.busy).toBe(true);
    expect(g.end(a)).toBe(false); // older save finishes first: its result is stale
    expect(g.busy).toBe(true);    // the newer one is still running
    expect(g.end(b)).toBe(true);
    expect(g.busy).toBe(false);
  });
  it('a failed or lone save leaves the guard idle', () => {
    const g = createSaveGuard();
    const t = g.begin();
    expect(g.end(t)).toBe(true);
    expect(g.busy).toBe(false);
    g.end(99); // a stray end never goes negative
    expect(g.busy).toBe(false);
    g.begin();
    expect(g.busy).toBe(true);
  });
});
