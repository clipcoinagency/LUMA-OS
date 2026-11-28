// Patterns: relationships between things you track, found in YOUR OWN records — never guessed.
// A pattern is only shown when it clears a real bar:
//   • at least 12 days where both sides were recorded;
//   • a correlation of at least 0.3 that is statistically distinguishable from noise (|t| ≥ 2);
//   • a meaningful gap between "more" days and "less" days, with at least 5 days on each side.
// Only a curated list of sensible pairs is tested (no fishing through every combination), the wording is a
// tendency ("tends to"), and every card says it is a pattern in your data, not proof of cause.
import { addDays, eachDay, type DateKey } from '../util/dates';
import type { Insight, InsightsData } from './insights';

export interface DayRow {
  date: DateKey;
  sleep: number | null;        // hours
  mood: number | null;         // 1–5
  water: number | null;
  steps: number | null;
  workoutMin: number;          // 0 when none
  focusMin: number;
  tasksDone: number;
  habitsDone: number;
}
type Metric = Exclude<keyof DayRow, 'date'>;

export const MIN_DAYS = 12;
export const MIN_SIDE = 5;
const WINDOW_DAYS = 120;

/** One row per day for the last 120 days, ending yesterday (today is not finished yet). */
export function buildDayRows(d: InsightsData, window = WINDOW_DAYS): DayRow[] {
  const end = addDays(d.today, -1);
  // never before the first thing the user recorded: days before they started are "no data", not "zero"
  const firsts = [...d.tasks.map((t) => t.createdOn), ...d.wellness.map((w) => w.date), ...d.habitLogs.map((l) => l.date), ...d.sessions.map((s) => s.date), ...d.workouts.map((w) => w.date)];
  const first = firsts.length ? firsts.reduce((a, b) => (a < b ? a : b)) : end;
  const windowStart = addDays(end, -(window - 1));
  const start = first > windowStart ? first : windowStart;
  if (start > end) return [];
  const well = new Map(d.wellness.map((w) => [w.date, w]));
  const bump = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
  const tasks = new Map<string, number>(), habits = new Map<string, number>(), work = new Map<string, number>(), focus = new Map<string, number>();
  for (const t of d.tasks) if (t.done && t.completedOn) bump(tasks, t.completedOn);
  for (const l of d.habitLogs) bump(habits, l.date);
  for (const w of d.workouts) bump(work, w.date, Math.max(0, w.durationMin || 0));
  for (const s of d.sessions) bump(focus, s.date, Math.max(0, s.seconds) / 60);
  return eachDay(start, end).map((date) => {
    const w = well.get(date);
    return {
      date, sleep: w?.sleepHours ?? null, mood: w?.mood ?? null, water: w?.water ?? null, steps: w?.steps ?? null,
      workoutMin: work.get(date) ?? 0, focusMin: Math.round(focus.get(date) ?? 0), tasksDone: tasks.get(date) ?? 0, habitsDone: habits.get(date) ?? 0,
    };
  });
}

export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i]! - mx, dy = ys[i]! - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  if (sxx === 0 || syy === 0) return null;      // one side never varies: nothing to correlate
  return sxy / Math.sqrt(sxx * syy);
}
/** t statistic of a correlation r over n pairs (|t| ≥ 2 is roughly p < .05 at these sample sizes). */
export const tStat = (r: number, n: number) => (Math.abs(r) >= 1 ? Infinity : r * Math.sqrt((n - 2) / (1 - r * r)));

interface Pair {
  id: string; driver: Metric; outcome: Metric; lag: 0 | 1;
  title: string; up: string; down: string;
  more: string; less: string;            // the two bars
  minGap: number;                         // the smallest difference in the outcome worth mentioning
  format: 'count' | 'minutes';
  note?: string;
}
// Same-day sleep→tasks and workout→mood are reported by the hand-written rules in insights.ts.
export const PAIRS: Pair[] = [
  { id: 'sleep-mood', driver: 'sleep', outcome: 'mood', lag: 0, title: 'Sleep and mood', up: 'On days with more sleep, your mood tends to be higher.', down: 'On days with more sleep, your mood tends to be lower.', more: 'More sleep', less: 'Less sleep', minGap: 0.3, format: 'count' },
  { id: 'sleep-focus', driver: 'sleep', outcome: 'focusMin', lag: 0, title: 'Sleep and focus', up: 'You tend to focus for longer on days with more sleep.', down: 'You tend to focus for less time on days with more sleep.', more: 'More sleep', less: 'Less sleep', minGap: 10, format: 'minutes' },
  { id: 'water-mood', driver: 'water', outcome: 'mood', lag: 0, title: 'Water and mood', up: 'Your mood tends to be higher on days you drink more water.', down: 'Your mood tends to be lower on days you drink more water.', more: 'More water', less: 'Less water', minGap: 0.3, format: 'count' },
  { id: 'steps-mood', driver: 'steps', outcome: 'mood', lag: 0, title: 'Steps and mood', up: 'Your mood tends to be higher on days you walk more.', down: 'Your mood tends to be lower on days you walk more.', more: 'More steps', less: 'Fewer steps', minGap: 0.3, format: 'count' },
  { id: 'workout-mood-next', driver: 'workoutMin', outcome: 'mood', lag: 1, title: 'Workouts and the next day', up: 'The day after a workout, your mood tends to be higher.', down: 'The day after a workout, your mood tends to be lower.', more: 'After a workout', less: 'After no workout', minGap: 0.3, format: 'count' },
  { id: 'workout-sleep', driver: 'workoutMin', outcome: 'sleep', lag: 1, title: 'Workouts and sleep', up: 'You tend to sleep more after days you work out.', down: 'You tend to sleep less after days you work out.', more: 'After a workout', less: 'After no workout', minGap: 0.3, format: 'count' },
  { id: 'mood-tasks-next', driver: 'mood', outcome: 'tasksDone', lag: 1, title: 'Yesterday’s mood, today’s output', up: 'After a better-mood day, you tend to finish more tasks the next day.', down: 'After a better-mood day, you tend to finish fewer tasks the next day.', more: 'After a good mood', less: 'After a low mood', minGap: 0.5, format: 'count' },
  { id: 'habits-mood', driver: 'habitsDone', outcome: 'mood', lag: 0, title: 'Habits and mood', up: 'Your mood tends to be higher on days you complete more habits.', down: 'Your mood tends to be lower on days you complete more habits.', more: 'More habits done', less: 'Fewer habits done', minGap: 0.3, format: 'count' },
  { id: 'tasks-mood', driver: 'tasksDone', outcome: 'mood', lag: 0, title: 'Getting things done and mood', up: 'Your mood tends to be higher on days you finish more tasks.', down: 'Your mood tends to be lower on days you finish more tasks.', more: 'More tasks done', less: 'Fewer tasks done', minGap: 0.3, format: 'count' },
  { id: 'focus-mood', driver: 'focusMin', outcome: 'mood', lag: 0, title: 'Focus and mood', up: 'Your mood tends to be higher on days you spend more time in focus.', down: 'Your mood tends to be lower on days you spend more time in focus.', more: 'More focus', less: 'Less focus', minGap: 0.3, format: 'count' },
];

export interface FoundPattern {
  pair: Pair; r: number; n: number; nMore: number; nLess: number; avgMore: number; avgLess: number; score: number;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Evaluate one pair; returns null unless it clears every bar. */
export function evaluate(rows: DayRow[], pair: Pair): FoundPattern | null {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i + pair.lag < rows.length; i++) {
    const x = rows[i]![pair.driver], y = rows[i + pair.lag]![pair.outcome];
    // a missing entry is "not recorded", never zero — except activity counts, where no row means none happened
    if (x === null || y === null) continue;
    xs.push(x); ys.push(y);
  }
  const n = xs.length;
  if (n < MIN_DAYS) return null;
  const r = pearson(xs, ys);
  if (r === null || Math.abs(r) < 0.3 || Math.abs(tStat(r, n)) < 2) return null;

  // "more" vs "less" days: zero vs non-zero when many days are zero (workouts), otherwise above/below the median
  const zeros = xs.filter((x) => x === 0).length;
  const sorted = [...xs].sort((a, b) => a - b);
  const cut = zeros / n >= 0.3 ? 0 : sorted[Math.floor(n / 2)]!;
  const more: number[] = [], less: number[] = [];
  for (let i = 0; i < n; i++) (xs[i]! > cut ? more : less).push(ys[i]!);
  if (more.length < MIN_SIDE || less.length < MIN_SIDE) return null;
  const am = avg(more), al = avg(less);
  if (Math.abs(am - al) < pair.minGap) return null;
  // the groups must agree with the sign of the correlation (a guard against a lopsided split)
  if ((am - al) * r < 0) return null;
  return { pair, r, n, nMore: more.length, nLess: less.length, avgMore: am, avgLess: al, score: Math.abs(r) * Math.sqrt(n) };
}

export function findPatterns(rows: DayRow[], limit = 4): FoundPattern[] {
  return PAIRS.map((p) => evaluate(rows, p)).filter((x): x is FoundPattern => x !== null).sort((a, b) => b.score - a.score).slice(0, limit);
}

const one = (n: number, f: 'count' | 'minutes') => (f === 'minutes' ? Math.round(n) : Math.round(n * 10) / 10);

export function patternInsights(d: InsightsData): Insight[] {
  const found = findPatterns(buildDayRows(d));
  return found.map((f): Insight => ({
    id: `pattern-${f.pair.id}`, area: 'patterns', title: f.pair.title,
    headline: f.r > 0 ? f.pair.up : f.pair.down,
    detail: `Averages ${one(f.avgMore, f.pair.format)} vs ${one(f.avgLess, f.pair.format)} — ${f.nMore} and ${f.nLess} days (${f.n} compared).`,
    series: [{ label: f.pair.more, value: one(f.avgMore, f.pair.format) }, { label: f.pair.less, value: one(f.avgLess, f.pair.format) }],
    format: f.pair.format,
    note: 'A pattern in your own data — not proof of cause.',
  }));
}
