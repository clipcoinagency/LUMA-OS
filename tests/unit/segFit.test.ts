import { describe, expect, it } from 'vitest';
import { overflowsColumns, scrollTarget } from '../../src/lib/ui/segFit';

describe('segmented control: do the labels fit their columns?', () => {
  it('fits when every label needs no more than its column', () => {
    expect(overflowsColumns([{ content: 60, box: 64 }, { content: 64, box: 64 }])).toBe(false);
  });
  it('tolerates 1px of rounding', () => {
    expect(overflowsColumns([{ content: 65, box: 64 }])).toBe(false);
  });
  it('overflows when one label ("Completed" at 360px) needs more than its column', () => {
    expect(overflowsColumns([{ content: 71, box: 64 }, { content: 64, box: 64 }, { content: 85, box: 64 }])).toBe(true);
  });
  it('an empty control never overflows', () => {
    expect(overflowsColumns([])).toBe(false);
  });
});

describe('segmented control: scrolling the chosen option into the middle', () => {
  it('centres the option', () => {
    expect(scrollTarget({ left: 300, width: 80 }, 320, 420)).toBe(100);
  });
  it('never scrolls before the start or past the end', () => {
    expect(scrollTarget({ left: 0, width: 70 }, 320, 420)).toBe(0);
    expect(scrollTarget({ left: 340, width: 80 }, 320, 420)).toBe(100);
  });
  it('does not scroll when everything fits', () => {
    expect(scrollTarget({ left: 200, width: 80 }, 320, 300)).toBe(0);
  });
});
