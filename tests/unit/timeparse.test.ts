import { describe, expect, it } from 'vitest';
import { parseTypedTime } from '../../src/lib/util/timeparse';

describe('typing a time', () => {
  it('accepts any minute, not just multiples of five', () => {
    expect(parseTypedTime('23:46')).toBe('23:46');
    expect(parseTypedTime('7:07')).toBe('07:07');
    expect(parseTypedTime('0:01')).toBe('00:01');
    expect(parseTypedTime('18:59')).toBe('18:59');
  });
  it('understands the usual ways people type it', () => {
    expect(parseTypedTime('2346')).toBe('23:46');
    expect(parseTypedTime('930')).toBe('09:30');
    expect(parseTypedTime('9.07')).toBe('09:07');
    expect(parseTypedTime('9')).toBe('09:00');
    expect(parseTypedTime(' 14:05 ')).toBe('14:05');
  });
  it('reads am and pm', () => {
    expect(parseTypedTime('9:07 pm')).toBe('21:07');
    expect(parseTypedTime('9pm')).toBe('21:00');
    expect(parseTypedTime('12am')).toBe('00:00');
    expect(parseTypedTime('12:30am')).toBe('00:30');
    expect(parseTypedTime('12pm')).toBe('12:00');
    expect(parseTypedTime('11:59 PM')).toBe('23:59');
  });
  it('rejects anything that is not clearly a time', () => {
    for (const bad of ['', 'abc', '24:00', '12:60', '13pm', '0pm', '7:5', '99', '1:234', '12:30:15', '-3']) expect(parseTypedTime(bad), bad).toBeNull();
  });
});
