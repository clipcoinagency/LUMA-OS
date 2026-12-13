// Proof habits (synthesis §3.3.4): habits that tick themselves from data the app already has. Shown as "17 of 30
// days", never as a streak. A row only appears when its source has ever produced data (no "0 / 30" for Finance-less users).
import { addDays, type DateKey } from '../../../lib/util/dates';

export interface ProofSource {
  /** dates with a logged workout */
  workoutDates: DateKey[];
  /** focus sessions (Life OS) and Meridian timer sessions: date + minutes */
  focus: { date: DateKey; minutes: number }[];
  /** dates with at least one expense; `financeActive` says whether Finance has any records at all */
  expenseDates: DateKey[];
  financeActive: boolean;
  /** dates with a journal entry */
  journalDates: DateKey[];
}

export interface ProofRow {
  id: 'workout' | 'focus' | 'nospend' | 'journal';
  label: string;
  /** oldest → newest, `days` long; the last entry is today */
  days: boolean[];
  count: number;
  doneToday: boolean;
}

export const FOCUS_PROOF_MIN = 25;

export function proofHabits(src: ProofSource, today: DateKey, days = 30): ProofRow[] {
  const range: DateKey[] = [];
  for (let k = days - 1; k >= 0; k--) range.push(addDays(today, -k));
  const row = (id: ProofRow['id'], label: string, hit: (d: DateKey) => boolean): ProofRow => {
    const ds = range.map(hit);
    return { id, label, days: ds, count: ds.filter(Boolean).length, doneToday: ds[ds.length - 1]! };
  };
  const out: ProofRow[] = [];
  const w = new Set(src.workoutDates);
  if (w.size) out.push(row('workout', 'Workout logged', (d) => w.has(d)));
  // a session of 25 minutes or more (not the day's total)
  const f = new Set(src.focus.filter((s) => s.minutes >= FOCUS_PROOF_MIN).map((s) => s.date));
  if (src.focus.length) out.push(row('focus', 'Focus 25 min+', (d) => f.has(d)));
  if (src.financeActive) {
    const e = new Set(src.expenseDates);
    // today only counts once it's over; until then it's "not yet" (false)
    out.push(row('nospend', 'No-spend day', (d) => d < today && !e.has(d)));
  }
  const j = new Set(src.journalDates);
  if (j.size) out.push(row('journal', 'Journal', (d) => j.has(d)));
  return out;
}
