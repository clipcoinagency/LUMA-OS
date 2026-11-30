import { describe, expect, it } from 'vitest';
import { toArgb, withAlpha } from '../../src/lib/domain/widgetTheme';

describe('widget theme colours', () => {
  it('turns hex into Android #AARRGGBB', () => {
    expect(toArgb('#a24f69')).toBe('#FFA24F69');
    expect(toArgb('#FFF')).toBe('#FFFFFFFF');
    expect(toArgb('#f0a8')).toBe('#88FF00AA');
    expect(toArgb('#11223380')).toBe('#80112233');   // CSS RRGGBBAA → Android AARRGGBB
  });
  it('reads the rgb()/rgba() a browser reports for a computed colour', () => {
    expect(toArgb('rgb(162, 79, 105)')).toBe('#FFA24F69');
    expect(toArgb('rgba(255, 255, 255, 0.5)')).toBe('#80FFFFFF');
    expect(toArgb('rgb(0 0 0 / 50%)')).toBe('#80000000');
    expect(toArgb('rgba(23,27,43,1)')).toBe('#FF171B2B');
  });
  it('reads color(srgb …), which is what color-mix() computes to', () => {
    expect(toArgb('color(srgb 1 0 0)')).toBe('#FFFF0000');
    expect(toArgb('color(srgb 0.5 0.5 0.5 / 0.5)')).toBe('#80808080');
  });
  it('says null for things it does not understand', () => {
    for (const bad of ['', 'red', 'var(--x)', 'oklch(70% 0.1 20)', '#12', '#1234567']) expect(toArgb(bad), bad).toBeNull();
  });
  it('changes only the opacity', () => {
    expect(withAlpha('#FFA24F69', 0.5)).toBe('#80A24F69');
    expect(withAlpha('#FFA24F69', 0)).toBe('#00A24F69');
    expect(withAlpha('#FFA24F69', 1)).toBe('#FFA24F69');
  });
});
