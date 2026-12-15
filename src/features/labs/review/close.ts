// Close the day / the week (DESIGN §5.26): pure helpers over the day model and the plan diff.
// Unit-tested in tests/unit/labs-review.test.ts.
import type { DateKey } from '../../../lib/util/dates';
import type { Area, MItem, PlanSnapshot } from '../types';
import { LIFE_AREAS } from '../types';
import type { DayModel } from '../logic/day';
import type { DiffRow, Verdict } from '../logic/diff';
import { fmtDur, hm, overlapMin } from '../logic/time';
import { CELLS_PER_DAY } from '../logic/ribbon';

// ---------------------------------------------------------------- the masthead sentence

const mins = (n: number) => { const a = Math.abs(Math.round(n)); return a < 60 ? `${a} min` : fmtDur(a); };

/** One clause for a changed row ("Deep work ran 20 min late"), or null for rows that tell nothing. */
export function storyClause(r: DiffRow, fmtDay: (d: DateKey) => string): string | null {
  switch (r.verdict) {
    case 'late': return `${r.title} started ${mins(r.startDelta)} late`;
    case 'early': return `${r.title} started ${mins(r.startDelta)} early`;
    case 'overran': return `${r.title} ran ${mins(r.endDelta)} over`;
    case 'short': return `${r.title} ended ${mins(r.endDelta)} early`;
    case 'moved': {
      const n = r.now;
      if (!n) return `${r.title} moved`;
      // diffPlan leaves both deltas at 0 when the item moved to another day
      if (r.startDelta === 0 && r.endDelta === 0) return `${r.title} moved to ${fmtDay(n.date)}`;
      if (r.startDelta === 0 && n.start !== null && n.end !== null) return `${r.title} was resized to ${fmtDur(n.end - n.start)}`;
      return n.start !== null ? `${r.title} moved to ${hm(n.start)}` : `${r.title} moved`;
    }
    case 'skipped': return `${r.title} was skipped`;
    default: return null;
  }
}

/** "Deep work ran 20 min late and Pricing deck moved to 15:00." — the two biggest changes (rows come sorted by |Δ|). */
export function closeStory(rows: DiffRow[], fmtDay: (d: DateKey) => string): string | null {
  // skipped rows group into one clause ("A and B were skipped"), at the place of the first one
  const clauses: { text: string; rows: number }[] = [];
  const skipped = rows.filter((r) => r.verdict === 'skipped').map((r) => r.title);
  let skipAt = -1;
  for (const r of rows) {
    if (r.verdict === 'skipped') { if (skipAt < 0) { skipAt = clauses.length; clauses.push({ text: '', rows: skipped.length }); } continue; }
    const c = storyClause(r, fmtDay);
    if (c) clauses.push({ text: c, rows: 1 });
  }
  if (skipAt >= 0) {
    const names = skipped.length === 1 ? skipped[0]! : `${skipped.slice(0, -1).join(', ')} and ${skipped[skipped.length - 1]!}`;
    clauses[skipAt]!.text = `${names} ${skipped.length === 1 ? 'was' : 'were'} skipped`;
  }
  if (!clauses.length) return rows.some((r) => r.plan && r.verdict === 'kept') ? 'Everything ran as planned.' : null;
  const more = clauses.slice(2).reduce((n, c) => n + c.rows, 0);
  const head = clauses.slice(0, 2).map((c) => c.text).join(clauses.length > 1 && clauses[1]!.rows > 1 ? ', and ' : ' and ');
  return `${head}${more > 0 ? `; ${more} more ${more === 1 ? 'change' : 'changes'} below` : ''}.`;
}

// ---------------------------------------------------------------- carried decisions

export type CarryChoice = 'tomorrow' | 'shelf' | 'drop';
export interface CarryRow { item: MItem; durMin: number; why: 'missed' | 'skipped' | 'ahead' | 'untimed' }

const DEFAULT_TASK_MIN = 30;

/** Every unfinished planned item of the day that Meridian can carry (Life OS events, bills and routines belong to
 *  Life OS and are never carried). Untimed tasks due that day count too. */
export function carryCandidates(d: DayModel): CarryRow[] {
  const out: CarryRow[] = [];
  for (const b of d.blocks) {
    const it = b.item;
    if (it.done || it.area === 'buffer' || !it.movable) continue;
    if (b.state === 'missed') out.push({ item: it, durMin: b.end - b.start, why: 'missed' });
    else if (b.state === 'skipped') out.push({ item: it, durMin: b.end - b.start, why: 'skipped' });
    else if (b.state === 'ahead-fixed' || b.state === 'ahead-flexible') out.push({ item: it, durMin: b.end - b.start, why: 'ahead' });
  }
  for (const it of d.untimed) if (it.sourceKind === 'task' && !it.done && !it.skipped) out.push({ item: it, durMin: it.estimateMin ?? DEFAULT_TASK_MIN, why: 'untimed' });
  return out;
}

/** Default decision per row: Tomorrow while the carried time still fits tomorrow's free capacity, otherwise Shelf. */
export function defaultChoices(rows: { item: { id: string }; durMin: number }[], tomorrowFreeMin: number): Map<string, CarryChoice> {
  const m = new Map<string, CarryChoice>();
  let left = tomorrowFreeMin;
  for (const r of rows) {
    if (r.durMin <= left) { m.set(r.item.id, 'tomorrow'); left -= r.durMin; } else m.set(r.item.id, 'shelf');
  }
  return m;
}

/** "Tomorrow after carrying: 6h 50m / 7h 00m": tomorrow's planned time plus what is carried into it. */
export function tomorrowAfter(plannedMin: number, capacityMin: number, rows: { item: { id: string }; durMin: number }[], choices: Map<string, CarryChoice>): { plannedMin: number; capacityMin: number; overMin: number; addMin: number } {
  const addMin = rows.reduce((n, r) => n + (choices.get(r.item.id) === 'tomorrow' ? r.durMin : 0), 0);
  const p = plannedMin + addMin;
  return { plannedMin: p, capacityMin, overMin: Math.max(0, p - capacityMin), addMin };
}

/** Where a carried item lands tomorrow: its own time if that is free, else the first free slot, else its own time. */
export function landingSlot(item: { start: number | null; end: number | null }, durMin: number, gaps: { start: number; end: number; min: number }[], wake: number): { start: number; end: number } {
  const own = item.start !== null && item.end !== null ? { start: item.start, end: item.end } : null;
  if (own && gaps.some((g) => g.start <= own.start && g.end >= own.end)) return own;
  const g = gaps.find((x) => x.min >= durMin);
  if (g) return { start: g.start, end: g.start + durMin };
  if (own) return own;
  const s = Math.ceil(wake / 15) * 15;
  return { start: s, end: s + durMin };
}

/** "2 to Wed, 1 to the Shelf, 1 dropped" */
export function carrySummary(n: { tomorrow: number; shelf: number; drop: number }, targetLabel: string): string {
  const parts: string[] = [];
  if (n.tomorrow) parts.push(`${n.tomorrow} to ${targetLabel}`);
  if (n.shelf) parts.push(`${n.shelf} to the Shelf`);
  if (n.drop) parts.push(`${n.drop} dropped`);
  return parts.join(', ');
}

// ---------------------------------------------------------------- the printed stripe (mini ribbon)

/** Runs of equal cells in one day's 96 quarter-hours (for drawing a stripe with few rects). Empty cells are skipped. */
export function stripeRuns(cells: Uint8Array, day: number): { q0: number; q1: number; code: number }[] {
  const out: { q0: number; q1: number; code: number }[] = [];
  const base = day * CELLS_PER_DAY;
  for (let q = 0; q < CELLS_PER_DAY; q++) {
    const code = cells[base + q] ?? 0;
    const last = out[out.length - 1];
    if (last && last.code === code && last.q1 === q) last.q1 = q + 1;
    else out.push({ q0: q, q1: q + 1, code });
  }
  return out.filter((r) => r.code !== 0);
}

// ---------------------------------------------------------------- the week

/** How much of each verdict counts as kept (the same weights as diffPlan's kept %). */
export const KEPT_WEIGHT: Record<Verdict, number | null> = { kept: 1, early: 1, late: 0.5, overran: 0.5, short: 0.5, moved: 0, skipped: 0, pending: null, added: null };

/** Plan accuracy per hour [h0, h1): the kept share (0–1) of the planned minutes due in that hour, null where nothing
 *  was planned (or it is still ahead). */
export function hourAccuracy(rows: DiffRow[], h0: number, h1: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let h = h0; h < h1; h++) {
    let w = 0, k = 0;
    for (const r of rows) {
      const wt = KEPT_WEIGHT[r.verdict];
      if (!r.plan || wt === null) continue;
      const o = overlapMin(r.plan.start, r.plan.end, h * 60, (h + 1) * 60);
      if (o <= 0) continue;
      w += o; k += o * wt;
    }
    out.push(w > 0 ? k / w : null);
  }
  return out;
}

/** 0–1 → 1–5 course steps (100% kept = step 5). */
export const accuracyStep = (v: number): 1 | 2 | 3 | 4 | 5 => Math.min(5, 1 + Math.floor(Math.max(0, v) * 5)) as 1 | 2 | 3 | 4 | 5;

export interface AreaHours { area: Exclude<Area, 'buffer'>; plannedMin: number; livedMin: number }

/** Hours by life area over some days: planned (the frozen plan when set, else the day's blocks) vs lived. */
export function areaHours(days: { day: DayModel; snapshot: PlanSnapshot | null }[], nowMin: number): AreaHours[] {
  const acc = new Map(LIFE_AREAS.map((a) => [a, { area: a, plannedMin: 0, livedMin: 0 }]));
  for (const { day: d, snapshot } of days) {
    const plan = snapshot ? snapshot.items.map((p) => ({ area: p.area, min: p.end - p.start })) : d.blocks.filter((b) => b.state !== 'skipped').map((b) => ({ area: b.item.area, min: b.item.end! - b.item.start! }));
    for (const p of plan) { const a = acc.get(p.area as Exclude<Area, 'buffer'>); if (a) a.plannedMin += p.min; }
    for (const b of d.blocks) {
      const a = acc.get(b.item.area as Exclude<Area, 'buffer'>);
      if (!a) continue;
      if (b.lived) a.livedMin += b.lived.end - b.lived.start;
      else if (b.state === 'lived') a.livedMin += b.end - b.start;
    }
    for (const u of d.unplanned) { const a = acc.get(u.area as Exclude<Area, 'buffer'>); if (a) a.livedMin += (u.end ?? (d.isToday ? nowMin : u.start)) - u.start; }
  }
  return [...acc.values()];
}

/** The week's kept % (weighted by planned minutes that were due) and its best kept day. */
export function weekKept(days: { date: DateKey; rows: DiffRow[] }[]): { keptPct: number | null; best: { date: DateKey; pct: number } | null; daysWithPlan: number } {
  let due = 0, kept = 0, daysWithPlan = 0;
  let best: { date: DateKey; pct: number } | null = null;
  for (const d of days) {
    let dd = 0, dk = 0;
    for (const r of d.rows) {
      const wt = KEPT_WEIGHT[r.verdict];
      if (!r.plan || wt === null) continue;
      const m = r.plan.end - r.plan.start;
      dd += m; dk += m * wt;
    }
    if (dd <= 0) continue;
    daysWithPlan++;
    due += dd; kept += dk;
    const pct = Math.round((dk / dd) * 100);
    if (!best || pct > best.pct) best = { date: d.date, pct };
  }
  return { keptPct: due > 0 ? Math.round((kept / due) * 100) : null, best, daysWithPlan };
}
