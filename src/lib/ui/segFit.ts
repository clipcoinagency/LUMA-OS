// Segmented control: do the labels fit their equal-width columns? Pure, so it is unit-tested.
// `content` is a button's scrollWidth (what its label needs), `box` its clientWidth (what the column gives it).
// A label that needs more than its column (five options at 360px, a look that never breaks words) means equal
// columns cannot work: Segmented switches to content-sized columns and lets the control scroll sideways.

export interface SegFitItem { content: number; box: number }

/** True when at least one label needs more room than its column gives it (a 1px slack absorbs rounding). */
export function overflowsColumns(items: readonly SegFitItem[], slack = 1): boolean {
  return items.some((i) => i.content > i.box + slack);
}

/** Where to scroll so the chosen option sits in the middle of the strip, kept inside the scrollable range. */
export function scrollTarget(opt: { left: number; width: number }, viewWidth: number, scrollWidth: number): number {
  const max = Math.max(0, scrollWidth - viewWidth);
  return Math.max(0, Math.min(max, opt.left - (viewWidth - opt.width) / 2));
}
