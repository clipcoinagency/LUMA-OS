// Plan against lived (§5.9 brackets, §5.26 Close ledger): the gap between the frozen morning plan and what happened.
import type { DateKey } from '../../../lib/util/dates';
import type { Area, PlanSnapshotItem } from '../types';

/** Drift below this many minutes counts as "kept". */
export const DRIFT_MIN = 5;

export type Verdict = 'kept' | 'late' | 'early' | 'overran' | 'short' | 'moved' | 'skipped' | 'pending' | 'added';

export interface DiffLived { itemId: string | null; start: number; end: number | null }
export interface DiffCurrent { id: string; date: DateKey; start: number | null; end: number | null; done?: boolean; skipped?: boolean; title: string; area: Area }

export interface DiffRow {
  itemId: string;
  title: string;
  area: Area;
  verdict: Verdict;
  plan: { start: number; end: number } | null;
  lived: { start: number; end: number } | null;
  /** the item's current position when it was moved after the plan was set */
  now: { date: DateKey; start: number | null; end: number | null } | null;
  /** start drift (lived/now start − planned start), minutes */
  startDelta: number;
  /** end drift (lived end − planned end), minutes */
  endDelta: number;
  /** the headline Δ for sorting and the ledger: the larger of the two by size */
  delta: number;
  /** draw a course bracket for this item (§5.9 rules a–c) */
  bracket: boolean;
}

export interface DiffInput {
  date: DateKey;
  plan: PlanSnapshotItem[] | null;
  lived: DiffLived[];
  current: DiffCurrent[];
  /** minute "now" for today; Infinity for a closed/past day; -Infinity for a future day */
  now: number;
}

export interface DiffResult {
  rows: DiffRow[];
  /** planned minutes kept (kept/late/early/overran/short count as kept if lived at all ≥ half) ÷ planned minutes due by now */
  keptPct: number | null;
  counts: Record<Verdict, number>;
}

function livedFor(id: string, lived: DiffLived[], now: number): { start: number; end: number } | null {
  const mine = lived.filter((l) => l.itemId === id);
  if (!mine.length) return null;
  return { start: Math.min(...mine.map((l) => l.start)), end: Math.max(...mine.map((l) => l.end ?? (Number.isFinite(now) ? now : l.start))) };
}

export function diffPlan(i: DiffInput): DiffResult {
  const rows: DiffRow[] = [];
  const cur = new Map(i.current.map((c) => [c.id, c]));
  const planned = new Set((i.plan ?? []).map((p) => p.itemId));
  for (const p of i.plan ?? []) {
    const c = cur.get(p.itemId);
    const l = livedFor(p.itemId, i.lived, i.now);
    const base = { itemId: p.itemId, title: c?.title ?? p.title, area: c?.area ?? p.area, plan: { start: p.start, end: p.end } };
    if (l) {
      const sd = l.start - p.start, ed = l.end - p.end;
      let verdict: Verdict;
      if (Math.abs(sd) < DRIFT_MIN && Math.abs(ed) < DRIFT_MIN) verdict = 'kept';
      else if (sd >= DRIFT_MIN) verdict = 'late';
      else if (sd <= -DRIFT_MIN) verdict = 'early';
      else if (ed >= DRIFT_MIN) verdict = 'overran';
      else verdict = 'short';
      const running = l.end >= i.now - 0.5 && Number.isFinite(i.now);
      if (verdict === 'short' && running) verdict = 'kept';   // still running: not short yet
      const delta = Math.abs(sd) >= Math.abs(ed) ? sd : ed;
      rows.push({ ...base, verdict, lived: l, now: null, startDelta: sd, endDelta: ed, delta, bracket: verdict !== 'kept' });
      continue;
    }
    if (c && c.skipped) { rows.push({ ...base, verdict: 'skipped', lived: null, now: null, startDelta: 0, endDelta: 0, delta: -(p.end - p.start), bracket: true }); continue; }
    if (c && (c.date !== i.date || (c.start !== null && Math.abs(c.start - p.start) >= DRIFT_MIN) || (c.end !== null && Math.abs(c.end - p.end) >= DRIFT_MIN))) {
      const sd = c.date === i.date && c.start !== null ? c.start - p.start : 0;
      const ed = c.date === i.date && c.end !== null ? c.end - p.end : 0;
      rows.push({ ...base, verdict: 'moved', lived: null, now: { date: c.date, start: c.start, end: c.end }, startDelta: sd, endDelta: ed, delta: Math.abs(sd) >= Math.abs(ed) ? sd : ed, bracket: true });
      continue;
    }
    if (c?.done) { rows.push({ ...base, verdict: 'kept', lived: null, now: null, startDelta: 0, endDelta: 0, delta: 0, bracket: false }); continue; }
    if (p.end <= i.now) { rows.push({ ...base, verdict: 'skipped', lived: null, now: null, startDelta: 0, endDelta: 0, delta: -(p.end - p.start), bracket: true }); continue; }
    rows.push({ ...base, verdict: 'pending', lived: null, now: null, startDelta: 0, endDelta: 0, delta: 0, bracket: false });
  }
  if (i.plan) {
    for (const c of i.current) {
      if (planned.has(c.id) || c.date !== i.date || c.start === null) continue;
      const l = livedFor(c.id, i.lived, i.now);
      rows.push({ itemId: c.id, title: c.title, area: c.area, verdict: 'added', plan: null, lived: l, now: { date: c.date, start: c.start, end: c.end }, startDelta: 0, endDelta: 0, delta: 0, bracket: false });
    }
  }
  const counts = { kept: 0, late: 0, early: 0, overran: 0, short: 0, moved: 0, skipped: 0, pending: 0, added: 0 } as Record<Verdict, number>;
  for (const r of rows) counts[r.verdict]++;
  // kept % over the planned items that are due (not pending): kept/early count fully, late/overran/short half, moved/skipped zero
  let due = 0, kept = 0;
  for (const r of rows) {
    if (!r.plan || r.verdict === 'pending') continue;
    const m = r.plan.end - r.plan.start;
    due += m;
    if (r.verdict === 'kept' || r.verdict === 'early') kept += m;
    else if (r.verdict === 'late' || r.verdict === 'overran' || r.verdict === 'short') kept += m / 2;
  }
  return { rows: rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || (a.plan?.start ?? 0) - (b.plan?.start ?? 0)), keptPct: due > 0 ? Math.round((kept / due) * 100) : null, counts };
}

/** Verdict label for the ledger / comparison strip ("moved +20", "overran +45", "early −10", "skipped"). */
export function verdictLabel(r: Pick<DiffRow, 'verdict' | 'startDelta' | 'endDelta' | 'now'>, fmtDay?: (d: DateKey) => string): string {
  const sign = (n: number) => (n > 0 ? `+${Math.round(n)}` : `−${Math.abs(Math.round(n))}`);
  switch (r.verdict) {
    case 'kept': return 'kept';
    case 'late': return `moved ${sign(r.startDelta)}`;
    case 'early': return `early ${sign(r.startDelta)}`;
    case 'overran': return `overran ${sign(r.endDelta)}`;
    case 'short': return `short ${sign(r.endDelta)}`;
    case 'moved': return r.now && fmtDay ? `moved to ${fmtDay(r.now.date)}` : r.startDelta ? `moved ${sign(r.startDelta)}` : 'moved';
    case 'skipped': return 'skipped';
    case 'pending': return 'ahead';
    case 'added': return 'added';
  }
}
