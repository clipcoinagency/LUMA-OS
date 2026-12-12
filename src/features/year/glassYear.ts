// Glass look, Your year: the shared colours and small helpers of the glass pieces (word, quarters, stained glass, shelf).
import { diffDays, type DateKey } from '../../lib/util/dates';
import { quarterRange, yearOf } from '../../lib/domain/year';

/** The four quarters' slab colours (existing module tokens; no new hues). Used as CSS values. */
export const Q_COLORS = ['var(--mod-calendar)', 'var(--mod-habits)', 'var(--mod-tasks)', 'var(--mod-focus)'] as const;

/** The five mood colours as stained glass: the app's own hues (Awful … Great) lifted to about 80% of full chroma,
 *  so the panes glow without turning into candy. Index 0 is unused. */
export const GLASS_MOOD = ['', '#cf5a50', '#d98a3e', '#b7a847', '#3f9d6e', '#3b8cc4'] as const;

/** How much of each quarter has passed (0–1) for `year`, seen from `today`. */
export function quarterProgress(year: number, today: DateKey): number[] {
  const ty = yearOf(today);
  return ([1, 2, 3, 4] as const).map((q) => {
    if (year < ty) return 1;
    if (year > ty) return 0;
    const r = quarterRange(year, q);
    if (today > r.to) return 1;
    if (today < r.from) return 0;
    return (diffDays(r.from, today) + 1) / (diffDays(r.from, r.to) + 1);
  });
}

/** A module token's real colour (for canvas and share cards, where CSS variables do not reach). */
export function cssColor(v: string, fallback = '#888'): string {
  if (typeof document === 'undefined') return fallback;
  const m = /^var\((--[\w-]+)\)$/.exec(v.trim());
  if (!m) return v;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim() || fallback;
}

/** "three" for 3 (up to twelve), else the digits. */
export function numberWord(n: number): string {
  return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
}
