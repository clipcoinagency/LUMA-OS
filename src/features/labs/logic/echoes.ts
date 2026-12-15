// Echoes (§5.8): notes, journal entries, finished goals and workouts from this date in earlier years, then in earlier
// months. The user's own words stay theirs (journal text is quoted with straight quotes, never rewritten).
import { addMonths, type DateKey } from '../../../lib/util/dates';

export interface EchoSource {
  notes: { date: DateKey; title: string; content: string; kind?: 'note' | 'journal' }[];
  workouts: { date: DateKey; type: string; durationMin: number; note: string }[];
  goalsDone: { completedOn: DateKey; title: string }[];
}

export interface Echo { date: DateKey; source: 'Journal' | 'Notes' | 'Fitness' | 'Goals'; text: string; quoted: boolean; yearsAgo: number; monthsAgo: number; sample?: boolean }

const firstLine = (s: string, max = 140): string => {
  const line = s.split('\n').map((x) => x.trim()).find(Boolean) ?? '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

/** Up to `limit` echoes for `today`: same month-day in earlier years first (nearest year first), then the same day of
 *  month in the previous 1–11 months. Within a date: Journal, Goals, Fitness, Notes. */
export function echoes(src: EchoSource, today: DateKey, limit = 2): Echo[] {
  const md = today.slice(5);
  const dom = today.slice(8);
  const ty = Number(today.slice(0, 4)), tm = Number(today.slice(5, 7));
  const cands: Echo[] = [];
  const meta = (d: DateKey) => {
    const yearsAgo = d.slice(5) === md ? ty - Number(d.slice(0, 4)) : 0;
    const monthsAgo = (ty - Number(d.slice(0, 4))) * 12 + (tm - Number(d.slice(5, 7)));
    return { yearsAgo, monthsAgo };
  };
  const wanted = (d: DateKey) => d < today && (d.slice(5) === md || (d.slice(8) === dom && d >= addMonths(today, -11)));
  for (const n of src.notes) {
    if (!wanted(n.date)) continue;
    const text = n.kind === 'journal' ? firstLine(n.content || n.title) : firstLine(n.title || n.content);
    if (!text) continue;
    cands.push({ date: n.date, source: n.kind === 'journal' ? 'Journal' : 'Notes', text, quoted: n.kind === 'journal', ...meta(n.date) });
  }
  for (const g of src.goalsDone) if (wanted(g.completedOn)) cands.push({ date: g.completedOn, source: 'Goals', text: `Reached: ${g.title}.`, quoted: false, ...meta(g.completedOn) });
  for (const w of src.workouts) {
    if (!wanted(w.date)) continue;
    cands.push({ date: w.date, source: 'Fitness', text: w.note ? firstLine(w.note) : `${w.type}, ${w.durationMin} min.`, quoted: false, ...meta(w.date) });
  }
  const rank = { Journal: 0, Goals: 1, Fitness: 2, Notes: 3 } as const;
  const sameDay = (e: Echo) => (e.yearsAgo > 0 ? 0 : 1);
  cands.sort((a, b) => sameDay(a) - sameDay(b) || (a.yearsAgo > 0 ? a.yearsAgo - b.yearsAgo : a.monthsAgo - b.monthsAgo) || rank[a.source] - rank[b.source]);
  // one echo per date
  const seen = new Set<string>();
  const out: Echo[] = [];
  for (const c of cands) { if (seen.has(c.date)) continue; seen.add(c.date); out.push(c); if (out.length >= limit) break; }
  return out;
}
