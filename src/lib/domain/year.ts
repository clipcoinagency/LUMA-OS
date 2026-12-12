// "Your year": the year planner. A word of the year and an intention, 90-day quarters, the year at a glance,
// countdowns, the year in pixels and a review of the year before — every number comes from the user's own
// dated records; nothing is estimated or invented. The plan itself (word, intention, quarter focus lines) is
// one meta row per year ('year:2027'), so it is backed up and restored like everything else.
//
// The year is never hard-coded: it is derived from "today". In December the page looks ahead to next year.
import { getAll, getRange, put, get } from '../db/idb';
import { bump } from '../db/changes.svelte';
import { addDays, diffDays, weekday, type DateKey } from '../util/dates';
import { bucketInk, type InkDay } from './almanac';
import { nextOccurrence } from './bills';
import { habitStats, loadGentleStreaks } from './habits';
import type { Bill, BookStatus, CalendarEvent, EventKind, Goal, Habit, WellnessDay } from '../db/schema';

// ---------------------------------------------------------------- the plan (meta row)
export type QuarterId = 'q1' | 'q2' | 'q3' | 'q4';
export const QUARTER_IDS: readonly QuarterId[] = ['q1', 'q2', 'q3', 'q4'];
export interface YearPlan { word: string; intention: string; quarters: Record<QuarterId, string>; pinned?: string[] }

export const WORD_MAX = 24;
export const INTENTION_MAX = 140;
export const FOCUS_MAX = 120;
/** A few gentle starting points for people who don't know where to begin. */
export const WORD_SUGGESTIONS = ['Steady', 'Brave', 'Bloom', 'Focus', 'Lighter', 'Rooted', 'Create', 'Enough'] as const;

export const planKey = (year: number): string => `year:${year}`;
export const emptyPlan = (): YearPlan => ({ word: '', intention: '', quarters: { q1: '', q2: '', q3: '', q4: '' } });

const clip = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Whatever is stored (an older shape, a hand-edited backup, nothing at all) becomes a valid plan. */
export function normalizePlan(v: unknown): YearPlan {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const q = (o.quarters && typeof o.quarters === 'object' ? o.quarters : {}) as Record<string, unknown>;
  const plan: YearPlan = {
    word: clip(o.word, WORD_MAX),
    intention: clip(o.intention, INTENTION_MAX),
    quarters: { q1: clip(q.q1, FOCUS_MAX), q2: clip(q.q2, FOCUS_MAX), q3: clip(q.q3, FOCUS_MAX), q4: clip(q.q4, FOCUS_MAX) },
  };
  if (Array.isArray(o.pinned)) plan.pinned = o.pinned.filter((x): x is string => typeof x === 'string').slice(0, 24);
  return plan;
}

export const samePlan = (a: YearPlan, b: YearPlan): boolean => JSON.stringify(normalizePlan(a)) === JSON.stringify(normalizePlan(b));

export async function loadPlan(year: number): Promise<YearPlan> {
  return normalizePlan((await get('meta', planKey(year)))?.value);
}

export async function savePlan(year: number, plan: YearPlan): Promise<YearPlan> {
  const clean = normalizePlan(plan);
  await put('meta', { key: planKey(year), value: clean });
  bump();
  return clean;
}

// ---------------------------------------------------------------- calendar maths
export const yearOf = (d: DateKey): number => Number(d.slice(0, 4));
export const isLeapYear = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y: number): number => (isLeapYear(y) ? 366 : 365);
const pad = (n: number) => String(n).padStart(2, '0');
export const dateOf = (y: number, month: number, day: number): DateKey => `${y}-${pad(month)}-${pad(day)}`;
export const monthLength = (y: number, month: number): number => [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;

/** The year the page opens on: this year — or next year once December arrives, when people plan ahead. */
export function defaultYear(today: DateKey): number {
  const y = yearOf(today);
  return today.slice(5, 7) === '12' ? y + 1 : y;
}

/** 1–4 for a date. */
export const quarterOf = (d: DateKey): 1 | 2 | 3 | 4 => (Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4;

export function quarterRange(y: number, q: 1 | 2 | 3 | 4): { from: DateKey; to: DateKey } {
  const m1 = (q - 1) * 3 + 1, m3 = m1 + 2;
  return { from: dateOf(y, m1, 1), to: dateOf(y, m3, monthLength(y, m3)) };
}

/** The quarter today falls in, or null when today is in another year. */
export const currentQuarter = (y: number, today: DateKey): 1 | 2 | 3 | 4 | null => (yearOf(today) === y ? quarterOf(today) : null);

/** Every day of the year, 1 Jan → 31 Dec. */
export function yearDays(y: number): DateKey[] {
  const out: DateKey[] = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= monthLength(y, m); d++) out.push(dateOf(y, m, d));
  return out;
}

/** A month as weeks for a mini calendar: leading/trailing blanks are null, weeks start on the user's day. */
export function monthWeeks(y: number, month: number, weekStartsOn: 0 | 1): (DateKey | null)[][] {
  const first = dateOf(y, month, 1);
  const lead = (weekday(first) - weekStartsOn + 7) % 7;
  const cells: (DateKey | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= monthLength(y, month); d++) cells.push(dateOf(y, month, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (DateKey | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Short weekday labels in display order (Mon-first or Sun-first). 2023-01-01 was a Sunday. */
export function weekdayLabels(weekStartsOn: 0 | 1, locale?: string, style: 'narrow' | 'short' = 'narrow'): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: style });
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + ((i + weekStartsOn) % 7))));
}

/** "Day 344 of 365" for this year, "starts in 22 days" for a year ahead, "ended" for a year behind. */
export function yearStatus(y: number, today: DateKey): { kind: 'now'; day: number; total: number; left: number } | { kind: 'ahead'; days: number } | { kind: 'past' } {
  const ty = yearOf(today);
  if (y > ty) return { kind: 'ahead', days: diffDays(today, dateOf(y, 1, 1)) };
  if (y < ty) return { kind: 'past' };
  const day = diffDays(dateOf(y, 1, 1), today) + 1, total = daysInYear(y);
  return { kind: 'now', day, total, left: total - day };
}

// ---------------------------------------------------------------- year at a glance
export type MarkKind = 'goal' | 'exam' | 'deadline' | 'meeting' | 'event' | 'bill';
export interface DayMark { kind: MarkKind; title: string }
/** Display order of mark kinds (most important first) — a day shows its first three as dots. */
export const MARK_ORDER: readonly MarkKind[] = ['goal', 'exam', 'deadline', 'meeting', 'event', 'bill'];
export const MARK_LABEL: Record<MarkKind, string> = { goal: 'Goal deadline', exam: 'Exam', deadline: 'Deadline', meeting: 'Meeting', event: 'Event', bill: 'Bill due' };

/** Due dates of a bill between from and to (inclusive), following its cadence from nextDue. Paused bills have none. */
export function billDueDates(bill: Pick<Bill, 'cadence' | 'anchor' | 'nextDue' | 'paused'>, from: DateKey, to: DateKey): DateKey[] {
  if (bill.paused) return [];
  const out: DateKey[] = [];
  let d = bill.nextDue;
  if (d < from) {
    // an old overdue bill: jump close to the window instead of walking every occurrence (a weekly bill that is
    // years overdue would otherwise run out of steps before it ever reached the year)
    if (bill.cadence === 'weekly') d = addDays(d, Math.floor(diffDays(d, from) / 7) * 7);
    else { const n = nextOccurrence(bill, addDays(from, -1)); if (n > d) d = n; }
  }
  for (let guard = 0; d <= to && guard < 400; guard++) {
    if (d >= from) out.push(d);
    const n = nextOccurrence(bill, d);
    if (n <= d) break;
    d = n;
  }
  return out;
}

export interface MarkSource {
  events: Pick<CalendarEvent, 'date' | 'title' | 'kind'>[];
  goals: Pick<Goal, 'deadline' | 'title' | 'status'>[];
  bills: Pick<Bill, 'name' | 'cadence' | 'anchor' | 'nextDue' | 'paused'>[];
}

/** Everything with a date in the year, grouped by day and sorted by importance. */
export function yearMarks(y: number, src: MarkSource): Map<DateKey, DayMark[]> {
  const from = dateOf(y, 1, 1), to = dateOf(y, 12, 31);
  const map = new Map<DateKey, DayMark[]>();
  const add = (d: DateKey, m: DayMark) => { if (d < from || d > to) return; const l = map.get(d); if (l) l.push(m); else map.set(d, [m]); };
  for (const e of src.events) add(e.date, { kind: (e.kind ?? 'event') as EventKind, title: e.title });
  for (const g of src.goals) if (g.deadline && g.status !== 'archived') add(g.deadline, { kind: 'goal', title: g.title });
  for (const b of src.bills) for (const d of billDueDates(b, from, to)) add(d, { kind: 'bill', title: b.name });
  const rank = (k: MarkKind) => MARK_ORDER.indexOf(k);
  for (const l of map.values()) l.sort((a, b) => rank(a.kind) - rank(b.kind) || a.title.localeCompare(b.title));
  return map;
}

/** The distinct kinds on a day, in importance order (for the dots). */
export const markKinds = (marks: DayMark[] | undefined): MarkKind[] => (marks ? MARK_ORDER.filter((k) => marks.some((m) => m.kind === k)) : []);

// ---------------------------------------------------------------- countdowns
export interface Countdown { date: DateKey; title: string; kind: 'exam' | 'deadline' | 'goal'; days: number }

/** The next `n` exams, deadlines and goal deadlines from today on (today counts as 0 days), soonest first. */
export function countdowns(today: DateKey, events: Pick<CalendarEvent, 'date' | 'title' | 'kind'>[], goals: Pick<Goal, 'deadline' | 'title' | 'status'>[], n = 5): Countdown[] {
  const out: Countdown[] = [];
  for (const e of events) if ((e.kind === 'exam' || e.kind === 'deadline') && e.date >= today) out.push({ date: e.date, title: e.title, kind: e.kind, days: diffDays(today, e.date) });
  for (const g of goals) if (g.deadline && g.deadline >= today && (g.status === 'active' || g.status === 'paused')) out.push({ date: g.deadline, title: g.title, kind: 'goal', days: diffDays(today, g.deadline) });
  const order = { exam: 0, deadline: 1, goal: 2 } as const;
  return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || a.title.localeCompare(b.title)).slice(0, n);
}

export const daysLabel = (days: number): string => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`);

// ---------------------------------------------------------------- year in pixels
export type MoodValue = 1 | 2 | 3 | 4 | 5;

/** One mood per day: the Wellness check-in wins; otherwise the rounded average of that day's journal moods. */
export function moodByDay(wellness: Pick<WellnessDay, 'date' | 'mood'>[], journal: { date: DateKey; mood?: number | null; kind?: string }[]): Map<DateKey, MoodValue> {
  const out = new Map<DateKey, MoodValue>();
  const sums = new Map<DateKey, { s: number; n: number }>();
  for (const j of journal) {
    if (j.kind !== 'journal' || !j.mood || j.mood < 1 || j.mood > 5) continue;
    const x = sums.get(j.date) ?? { s: 0, n: 0 };
    x.s += j.mood; x.n++;
    sums.set(j.date, x);
  }
  for (const [d, x] of sums) out.set(d, Math.min(5, Math.max(1, Math.round(x.s / x.n))) as MoodValue);
  for (const w of wellness) if (w.mood && w.mood >= 1 && w.mood <= 5) out.set(w.date, w.mood);
  return out;
}

/** The most common mood, or null with none. A tie goes to the brighter mood. */
export function topMood(values: Iterable<number>): MoodValue | null {
  const c = [0, 0, 0, 0, 0, 0];
  let any = false;
  for (const v of values) if (v >= 1 && v <= 5) { c[v]!++; any = true; }
  if (!any) return null;
  let best = 5;
  for (let v = 4; v >= 1; v--) if (c[v]! > c[best]!) best = v;
  return best as MoodValue;
}

/** Activity level 0–4 from a day's ink score (same steps as the Almanac's "year in ink"). */
export const activityLevel = (score: number): 0 | 1 | 2 | 3 | 4 => (score <= 0 ? 0 : score <= 2 ? 1 : score <= 5 ? 2 : score <= 9 ? 3 : 4);

// ---------------------------------------------------------------- the year in review
/** Which year the review card looks back on for the year being viewed (null = no review). In December the
 *  current year is nearly done, so looking at it (or at next year) reviews it "so far". */
export function reviewYearFor(selected: number, today: DateKey): { year: number; partial: boolean } | null {
  const ty = yearOf(today), december = today.slice(5, 7) === '12';
  if (selected > ty) return { year: ty, partial: true };
  if (selected === ty) return december ? { year: ty, partial: true } : { year: ty - 1, partial: false };
  return null;
}

/** Longest run of consecutive calendar days in a set of dates. */
export function longestRun(dates: Iterable<DateKey>): number {
  const sorted = [...new Set(dates)].sort();
  let best = 0, run = 0;
  let prev: DateKey | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface ReviewSource {
  tasks: { completedOn: DateKey | null; done?: boolean }[];
  focus: { date: DateKey; seconds: number }[];
  habitLogs: { habitId: string; date: DateKey }[];
  habits: Pick<Habit, 'id' | 'name' | 'frequency' | 'createdOn'>[];
  /** the Gentle streaks setting (default off here, so a bare source is strict) — the same rule as the Habits page */
  gentle?: boolean;
  books: { finishedOn: DateKey | null; status: BookStatus }[];
  notes: { date: DateKey; kind?: string; mood?: number | null }[];
  routines: { runs: DateKey[] }[];
  wellness: Pick<WellnessDay, 'date' | 'mood'>[];
}
export interface ReviewStats {
  year: number;
  tasksDone: number;
  focusHours: number;           // one decimal
  habitCheckins: number;
  /** best streak of a daily / weekday habit within the year, by the Habits page's own rules (gentle or strict) */
  longestStreak: { days: number; habit: string } | null;
  booksFinished: number;
  journalEntries: number;
  routineRuns: number;
  routineRunsCapped: boolean;   // older runs are trimmed (last 120 kept), so the true count may be higher
  topMood: MoodValue | null;
  moodDays: number;
}

/** Real totals for one calendar year. Records outside the year are ignored, so a wider source is fine. */
export function reviewStats(year: number, src: ReviewSource): ReviewStats {
  const from = dateOf(year, 1, 1), to = dateOf(year, 12, 31);
  const inYear = (d: DateKey | null | undefined): d is DateKey => !!d && d >= from && d <= to;
  const tasksDone = src.tasks.filter((t) => inYear(t.completedOn)).length;
  const secs = src.focus.filter((f) => inYear(f.date)).reduce((a, f) => a + Math.max(0, f.seconds), 0);
  const logs = src.habitLogs.filter((l) => inYear(l.date));
  const byHabit = new Map<string, DateKey[]>();
  for (const l of logs) { const x = byHabit.get(l.habitId); if (x) x.push(l.date); else byHabit.set(l.habitId, [l.date]); }
  let longestStreak: ReviewStats['longestStreak'] = null;
  // the same streak rules as the Habits page ("best"): gentle rest days, and weekday-only habits skip the weekend.
  // Habits counted in weeks have no "days in a row", so they are not part of this figure.
  for (const h of src.habits) {
    const dates = byHabit.get(h.id);
    if (!dates || h.frequency.kind === 'times-per-week') continue;
    const best = habitStats(h as Habit, new Set(dates), to, 1, { gentle: !!src.gentle }).best;
    if (best >= 2 && (!longestStreak || best > longestStreak.days)) longestStreak = { days: best, habit: h.name };
  }
  const journal = src.notes.filter((n) => n.kind === 'journal' && inYear(n.date));
  const runs = src.routines.reduce((a, r) => a + r.runs.filter(inYear).length, 0);
  // only the newest 120 runs are kept: if the oldest kept run is after the year began, earlier ones may be gone
  const oldest = (r: { runs: DateKey[] }) => r.runs.reduce((m, d) => (d < m ? d : m), r.runs[0] ?? '' as DateKey);
  const capped = src.routines.some((r) => r.runs.length >= 120 && oldest(r) > from);
  const moods = moodByDay(src.wellness.filter((w) => inYear(w.date)), journal);
  return {
    year, tasksDone, focusHours: Math.round(secs / 360) / 10, habitCheckins: logs.length, longestStreak,
    booksFinished: src.books.filter((b) => b.status === 'finished' && inYear(b.finishedOn)).length,
    journalEntries: journal.length, routineRuns: runs, routineRunsCapped: capped,
    topMood: topMood(moods.values()), moodDays: moods.size,
  };
}

export const hasReview = (s: ReviewStats): boolean =>
  s.tasksDone + s.focusHours + s.habitCheckins + s.booksFinished + s.journalEntries + s.routineRuns + s.moodDays > 0 || !!s.longestStreak;

// ---------------------------------------------------------------- loading
/** One year's pixels: moods, activity and each day's own words (the first journal line), for the stained glass. */
export interface PixelYear { year: number; moods: Map<DateKey, MoodValue>; ink: Map<DateKey, InkDay>; lines: Map<DateKey, string> }

export interface YearData {
  year: number;
  /** each day's first journal line in the selected year (the Glass loupe reads it back) */
  lines: Map<DateKey, string>;
  /** a year that has not begun has no pixels yet: the year so far (today's year), for the Glass stained glass */
  prior: PixelYear | null;
  goals: Goal[];
  marks: Map<DateKey, DayMark[]>;
  countdowns: Countdown[];
  moods: Map<DateKey, MoodValue>;
  ink: Map<DateKey, InkDay>;
  review: ReviewStats | null;
  reviewPartial: boolean;
}

/** Everything the page shows for one year, in one go (a handful of indexed range reads). */
export async function loadYear(year: number, today: DateKey): Promise<YearData> {
  const from = dateOf(year, 1, 1), to = dateOf(year, 12, 31);
  const rv = reviewYearFor(year, today);
  const lo = rv && rv.year < year ? dateOf(rv.year, 1, 1) : from;     // one wider read covers the review year too
  const ahead = addDays(today, 400);
  const [goals, bills, events, upcoming, wellness, notes, tasksDone, habitLogs, focus, reading] = await Promise.all([
    getAll('goals'), getAll('bills'),
    getRange('events', 'by_date', from, to), getRange('events', 'by_date', today, ahead),
    getRange('wellness', 'by_date', lo, to), getRange('notes', 'by_date', lo, to),
    getRange('tasks', 'by_completed', lo, to), getRange('habit_logs', 'by_date', lo, to),
    getRange('focus_sessions', 'by_date', lo, to), getRange('reading_logs', 'by_date', lo, to),
  ]);
  const journal = notes.filter((n) => n.kind === 'journal');
  const inSel = (d: DateKey) => d >= from && d <= to;
  const ink = new Map(bucketInk(from, to, {
    tasksDone: tasksDone.filter((t) => t.completedOn && inSel(t.completedOn)), habitLogs: habitLogs.filter((h) => inSel(h.date)),
    focus: focus.filter((f) => inSel(f.date)), reading: reading.filter((r) => inSel(r.date)), notes: notes.filter((n) => inSel(n.date)),
  }).map((d) => [d.date, d]));
  // the year so far, when the selected year is still ahead (December looks forward; the glass looks back)
  const ty = yearOf(today);
  let prior: PixelYear | null = null;
  if (year > ty && lo <= dateOf(ty, 1, 1)) {
    const pf = dateOf(ty, 1, 1), pt = dateOf(ty, 12, 31);
    const inP = (d: DateKey) => d >= pf && d <= pt;
    prior = {
      year: ty,
      moods: moodByDay(wellness.filter((w) => inP(w.date)), journal.filter((n) => inP(n.date))),
      ink: new Map(bucketInk(pf, pt, {
        tasksDone: tasksDone.filter((t) => t.completedOn && inP(t.completedOn)), habitLogs: habitLogs.filter((h) => inP(h.date)),
        focus: focus.filter((f) => inP(f.date)), reading: reading.filter((r) => inP(r.date)), notes: notes.filter((n) => inP(n.date)),
      }).map((d) => [d.date, d])),
      lines: dayLines(journal.filter((n) => inP(n.date))),
    };
  }
  let review: ReviewStats | null = null;
  if (rv) {
    const [habits, books, routines, gentle] = await Promise.all([getAll('habits'), getAll('books'), getAll('routines'), loadGentleStreaks()]);
    const stats = reviewStats(rv.year, { tasks: tasksDone, focus, habitLogs, habits, books, notes, routines, wellness, gentle });
    review = hasReview(stats) ? stats : null;
  }
  return {
    year, goals, prior, lines: dayLines(journal.filter((n) => inSel(n.date))),
    marks: yearMarks(year, { events, goals, bills }),
    countdowns: countdowns(today, upcoming, goals),
    moods: moodByDay(wellness.filter((w) => inSel(w.date)), journal.filter((n) => inSel(n.date))),
    ink, review, reviewPartial: rv?.partial ?? false,
  };
}

// ---------------------------------------------------------------- the stained glass and the crystals (Glass look)
/** Each day's first journal line (title, else the first line of the text), trimmed to 90 characters. */
export function dayLines(journal: { date: DateKey; title?: string; content?: string; createdAt?: string }[]): Map<DateKey, string> {
  const out = new Map<DateKey, string>();
  const sorted = [...journal].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  for (const n of sorted) {
    if (out.has(n.date)) continue;
    const first = (n.content ?? '').split('\n').find((l) => l.trim() && !l.startsWith('— ')) ?? '';
    const raw = (n.title?.trim() || first).replace(/\s+/g, ' ').trim();
    if (raw) out.set(n.date, raw.length > 90 ? `${raw.slice(0, 89).trimEnd()}…` : raw);
  }
  return out;
}

/** How many days of each mood (index 1–5; index 0 is unused). */
export function moodCounts(moods: Iterable<number>): number[] {
  const c = [0, 0, 0, 0, 0, 0];
  for (const v of moods) if (v >= 1 && v <= 5) c[v]!++;
  return c;
}

/** The longest run of consecutive days that were all at least `min` (Okay or better by default). Ties keep the latest. */
export function steadiestStretch(moods: Map<DateKey, MoodValue>, min = 3): { days: number; from: DateKey; to: DateKey } | null {
  const good = [...moods].filter(([, v]) => v >= min).map(([d]) => d).sort();
  let best: { days: number; from: DateKey; to: DateKey } | null = null;
  let from: DateKey = '' as DateKey, prev: DateKey | null = null, run = 0;
  for (const d of good) {
    if (prev !== null && addDays(prev, 1) === d) run++; else { run = 1; from = d; }
    if (!best || run >= best.days) best = { days: run, from, to: d };
    prev = d;
  }
  return best && best.days >= 2 ? best : null;
}

/** Where a mood clusters: the month (1–12) and weekday (0 = Sunday) with the most days of it, or null with none. */
export function moodPeaks(moods: Map<DateKey, MoodValue>, value: MoodValue): { month: number; weekday: number; days: number } | null {
  const months = Array<number>(13).fill(0), days = Array<number>(7).fill(0);
  let n = 0;
  for (const [d, v] of moods) if (v === value) { months[Number(d.slice(5, 7))]!++; days[weekday(d)]!++; n++; }
  if (!n) return null;
  const argmax = (a: number[], start: number) => a.reduce((b, x, i) => (i >= start && x > a[b]! ? i : b), start);
  return { month: argmax(months, 1), weekday: argmax(days, 0), days: n };
}

/** A month poured into a crystal by mood: each logged day is a layer (1 / days in month), in date order, and
 *  neighbouring days of the same mood merge into one band. The unlogged rest of the crystal stays clear. */
export function monthMoodLayers(moods: Map<DateKey, MoodValue>, year: number, month: number): { value: MoodValue; frac: number }[] {
  const n = monthLength(year, month), out: { value: MoodValue; frac: number }[] = [];
  for (let d = 1; d <= n; d++) {
    const v = moods.get(dateOf(year, month, d));
    if (!v) continue;
    const last = out[out.length - 1];
    if (last && last.value === v) last.frac += 1 / n; else out.push({ value: v, frac: 1 / n });
  }
  return out;
}

/** The same month poured in broad weekly bands, for a small crystal where a layer a day reads as noise: each week
 *  (1–7, 8–14, 15–21, 22–28, 29–end) is one band of its most common mood (a tie goes to the week's latest such day),
 *  as thick as the days logged in it; neighbouring weeks of the same mood merge. Same total fill as the daily layers. */
export function monthMoodBands(moods: Map<DateKey, MoodValue>, year: number, month: number): { value: MoodValue; frac: number }[] {
  const n = monthLength(year, month), out: { value: MoodValue; frac: number }[] = [];
  for (let start = 1; start <= n; start += 7) {
    const count = [0, 0, 0, 0, 0, 0], last = [0, 0, 0, 0, 0, 0];
    let k = 0;
    for (let d = start; d < start + 7 && d <= n; d++) {
      const v = moods.get(dateOf(year, month, d));
      if (!v) continue;
      count[v]!++; last[v] = d; k++;
    }
    if (!k) continue;
    let best = 1;
    for (let v = 2; v <= 5; v++) if (count[v]! > count[best]! || (count[v] === count[best] && last[v]! > last[best]!)) best = v;
    const value = best as MoodValue, prev = out[out.length - 1];
    if (prev && prev.value === value) prev.frac += k / n; else out.push({ value, frac: k / n });
  }
  return out;
}

export type InkKind = 'tasks' | 'habits' | 'focus' | 'reading' | 'notes';
/** bottom → top in a crystal */
export const INK_KINDS: readonly InkKind[] = ['habits', 'tasks', 'focus', 'reading', 'notes'];
const inkUnits = (d: InkDay, k: InkKind) => (k === 'focus' ? Math.floor(d.focusMin / 25) : d[k]);

/** Days poured into a crystal by what was done: one band per kind (habits at the bottom), each unit 1 / `capacity`
 *  of the crystal (a focus unit is 25 min). More than the crystal holds is scaled down so it is exactly full. */
export function inkLayers(days: InkDay[], capacity: number): { kind: InkKind; frac: number }[] {
  const totals = INK_KINDS.map((k) => ({ kind: k, units: days.reduce((a, d) => a + inkUnits(d, k), 0) })).filter((x) => x.units > 0);
  const sum = totals.reduce((a, x) => a + x.units, 0);
  const cap = Math.max(capacity, sum, 1);
  return totals.map((x) => ({ kind: x.kind, frac: x.units / cap }));
}
