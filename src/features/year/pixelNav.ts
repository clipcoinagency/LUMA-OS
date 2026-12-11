// Arrow-key movement on the year-in-pixels grid. On a wide screen months are rows and days run along them, so
// left/right step one day and up/down move to the same day in the month above/below. On a phone the grid is turned
// (months are columns, days run down), so the arrows swap. Home/End jump to the year's first and last day.
import { addDays, type DateKey } from '../../lib/util/dates';
import { dateOf, monthLength, yearOf } from '../../lib/domain/year';

function otherMonth(d: DateKey, delta: number): DateKey | null {
  const y = yearOf(d), m = Number(d.slice(5, 7)) + delta, day = Number(d.slice(8, 10));
  if (m < 1 || m > 12) return null;
  return dateOf(y, m, Math.min(day, monthLength(y, m)));
}

/** The day to move to for `key`, or null when the key does nothing (or would leave the year). */
export function pixelStep(d: DateKey, key: string, narrow: boolean, year: number): DateKey | null {
  let next: DateKey | null = null;
  const dayKeys = narrow ? { up: -1, down: 1 } : { left: -1, right: 1 };
  const monthKeys = narrow ? { left: -1, right: 1 } : { up: -1, down: 1 };
  const dir = (k: string, o: Record<string, number>) => o[({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, string>)[k] ?? ''];
  const dd = dir(key, dayKeys), mm = dir(key, monthKeys);
  if (dd !== undefined) next = addDays(d, dd);
  else if (mm !== undefined) next = otherMonth(d, mm);
  else if (key === 'Home') next = dateOf(year, 1, 1);
  else if (key === 'End') next = dateOf(year, 12, 31);
  return next && yearOf(next) === year ? next : null;
}
