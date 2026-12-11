import { describe, expect, it } from 'vitest';
import { autoCalm, effectiveCalm } from '../../src/lib/calm';

describe('calmer visuals: the automatic default', () => {
  it('never turns on for a mouse-and-keyboard device, however weak', () => {
    expect(autoCalm({ touchFirst: false, deviceMemory: 2, cores: 2 })).toBe(false);
  });
  it('turns on for a touch device with 4 GB of memory or less', () => {
    expect(autoCalm({ touchFirst: true, deviceMemory: 4, cores: 8 })).toBe(true);
    expect(autoCalm({ touchFirst: true, deviceMemory: 2 })).toBe(true);
  });
  it('turns on for a touch device with 4 cores or fewer', () => {
    expect(autoCalm({ touchFirst: true, deviceMemory: 8, cores: 4 })).toBe(true);
    expect(autoCalm({ touchFirst: true, cores: 2 })).toBe(true);
  });
  it('stays off for a capable touch device, and when the numbers are unknown or nonsense', () => {
    expect(autoCalm({ touchFirst: true, deviceMemory: 8, cores: 8 })).toBe(false);
    expect(autoCalm({ touchFirst: true })).toBe(false);
    expect(autoCalm({ touchFirst: true, deviceMemory: 0, cores: 0 })).toBe(false);
    expect(autoCalm({ touchFirst: true, deviceMemory: NaN, cores: NaN })).toBe(false);
  });
});

describe('calmer visuals: the person decides', () => {
  const weak = { touchFirst: true, deviceMemory: 2, cores: 2 };
  const strong = { touchFirst: true, deviceMemory: 8, cores: 8 };
  it('uses the stored choice over the device', () => {
    expect(effectiveCalm(false, weak)).toBe(false);
    expect(effectiveCalm(true, strong)).toBe(true);
  });
  it('falls back to the device when nothing was chosen', () => {
    expect(effectiveCalm(undefined, weak)).toBe(true);
    expect(effectiveCalm(undefined, strong)).toBe(false);
  });
});
