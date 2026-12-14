// Rhythm (DESIGN §5.27, synthesis §3.3.2): energy 1–5, mood chips, sleep times and Life status. Pure helpers for the
// Rhythm view, the Close screen and the week review. Unit-tested in labs-rhythm.test.ts.
import { addDays, type DateKey } from '../../../lib/util/dates';
import type { EnergySample, LifeStatus, RhythmDay } from '../types';
import { STATUS_LABEL, effectiveStatus, habitsPaused, overdueHidden } from '../logic/status';
import { fmtDur } from '../logic/time';

export type Mood = 1 | 2 | 3 | 4 | 5;
export const MOODS: readonly Mood[] = [1, 2, 3, 4, 5];
/** Mood chips are words, never faces or colours. */
export const MOOD_WORD: Record<Mood, string> = { 1: 'Rough', 2: 'Flat', 3: 'Okay', 4: 'Good', 5: 'Bright' };
export const ENERGY_WORD: Record<1 | 2 | 3 | 4 | 5, string> = { 1: 'drained', 2: 'low', 3: 'steady', 4: 'good', 5: 'sharp' };

/** Minutes asleep from bedtime (the night before; 23:40 = 1420, or 00:30 = 30) to wake. null when either is missing. */
export function sleptMin(bed: number | null, wake: number | null): number | null {
  if (bed == null || wake == null) return null;
  const m = bed > wake ? 1440 - bed + wake : wake - bed;
  return m > 0 && m < 1440 ? m : null;
}

/** Mean of some energy taps, 1 decimal, or null. */
export function meanLevel(taps: EnergySample[]): number | null {
  if (!taps.length) return null;
  return Math.round((taps.reduce((s, t) => s + t.level, 0) / taps.length) * 10) / 10;
}

/** Mean of present numbers, 1 decimal, or null. */
export function meanOf(vals: (number | null | undefined)[]): number | null {
  const v = vals.filter((x): x is number => typeof x === 'number');
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

/** What a status changes, as ruled rows ("Capacity", "Habits", "Overdue counts", "Goals", "Streak language"). */
export function statusEffects(s: LifeStatus): { label: string; value: string }[] {
  return [
    { label: 'Habits', value: habitsPaused(s) ? 'Paused, no “not done” marks' : 'Counted, “17 of 30 days”' },
    { label: 'Overdue counts', value: overdueHidden(s) ? 'Hidden' : s === 'away' ? 'Only fixed items' : 'Shown' },
    { label: 'Goals', value: s === 'rest' || s === 'sick' ? 'Softened, pace not judged' : s === 'low' ? 'Kept, pace not judged' : 'On pace' },
    { label: 'Streaks', value: 'Never counted, only days' },
  ];
}

/** The rhythm sentence ("**Low since Mon 14.** Capacity 6h 05m of 8h 05m. Overdue counts are hidden."). */
export function rhythmHeadline(i: { status: LifeStatus; sinceLabel: string | null; capacityMin: number; baseMin: number; taps: number; learned: boolean }): { lead: string; rest: string } {
  const cap = i.capacityMin !== i.baseMin ? ` Capacity is ${fmtDur(i.capacityMin)} instead of ${fmtDur(i.baseMin)}.` : ` Capacity is ${fmtDur(i.capacityMin)}.`;
  const curve = i.learned ? ` Your energy curve is learned from ${i.taps} taps.` : ` The energy curve is the default until 14 taps; ${i.taps} so far.`;
  if (i.status === 'active') return { lead: 'Active.', rest: `${cap}${curve}` };
  const since = i.sinceLabel ? ` since ${i.sinceLabel}` : '';
  const extra = i.status === 'sick' ? ' Habits are paused and nothing is overdue.' : i.status === 'low' ? ' Overdue counts are hidden.' : i.status === 'away' ? ' Only fixed items count; habits are paused.' : ' Goals are softened; it ends by itself after 7 days.';
  return { lead: `${STATUS_LABEL[i.status]}${since}.`, rest: `${cap}${extra}` };
}

export interface RhythmLogRow {
  date: DateKey;
  status: LifeStatus;
  /** the status was set on this day (not carried from an earlier one) */
  changed: boolean;
  energy: number | null;
  taps: number;
  mood: Mood | null;
  slept: number | null;
  closed: boolean;
  keptPct: number | null;
}

/** The last `n` days of rhythm, newest first. */
export function rhythmLog(rhythm: RhythmDay[], today: DateKey, n = 14): RhythmLogRow[] {
  const by = new Map(rhythm.map((r) => [r.date, r]));
  const out: RhythmLogRow[] = [];
  for (let k = 0; k < n; k++) {
    const date = addDays(today, -k);
    const r = by.get(date);
    out.push({
      date, status: effectiveStatus(date, rhythm).status, changed: !!r?.status,
      energy: meanLevel(r?.energy ?? []), taps: r?.energy.length ?? 0, mood: (r?.mood ?? null) as Mood | null,
      slept: sleptMin(r?.sleepStart ?? null, r?.sleepEnd ?? null), closed: !!r?.closedAt, keptPct: r?.keptPct ?? null,
    });
  }
  return out;
}

/** Status spans over some days (for "Flu · Sick · 9–13 Feb" style history): consecutive days with the same status. */
export function statusSpans(rows: { date: DateKey; status: LifeStatus }[]): { status: LifeStatus; from: DateKey; to: DateKey; days: number }[] {
  const s = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const out: { status: LifeStatus; from: DateKey; to: DateKey; days: number }[] = [];
  for (const r of s) {
    const last = out[out.length - 1];
    if (last && last.status === r.status && addDays(last.to, 1) === r.date) { last.to = r.date; last.days++; }
    else out.push({ status: r.status, from: r.date, to: r.date, days: 1 });
  }
  return out;
}

/** "23:40" / "00:30" for a time input; minutes from "HH:MM" (any minute 0–1439). */
export const toHHMM = (m: number | null): string => (m == null ? '' : `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
