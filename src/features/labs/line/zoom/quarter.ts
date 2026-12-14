// Quarter zoom sums (DESIGN §5.19): the week column on the right of each row and the totals line under the grid. Pure.

export interface QDay { planMin: number; livedMin: number; focusMin?: number; over: boolean; closed?: boolean }

/** One week row: planned, lived and focus minutes and the days over capacity. */
export function weekTotals(days: QDay[]): { planMin: number; livedMin: number; focusMin: number; overDays: number } {
  let planMin = 0, livedMin = 0, focusMin = 0, overDays = 0;
  for (const d of days) { planMin += d.planMin; livedMin += d.livedMin; focusMin += d.focusMin ?? 0; if (d.over) overDays++; }
  return { planMin, livedMin, focusMin, overDays };
}

/** The whole quarter (days inside it only). */
export function quarterTotals(days: QDay[]): { planMin: number; livedMin: number; overDays: number; closed: number; days: number } {
  const w = weekTotals(days);
  return { planMin: w.planMin, livedMin: w.livedMin, overDays: w.overDays, closed: days.filter((d) => d.closed).length, days: days.length };
}
