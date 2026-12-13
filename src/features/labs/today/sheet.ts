// Day Sheet logic (DESIGN §5.3–5.8): pure helpers the Today components draw from. No DOM, no clock — every
// function takes "now" and the data it needs, so it is unit-tested (tests/unit/labs-today.test.ts).
import type { DateKey } from '../../../lib/util/dates';
import type { Goal, WellnessDay } from '../../../lib/db/schema';
import type { Area, PlanSnapshotItem, RhythmDay, ShelfItem } from '../types';
import type { DayBlock, DayModel } from '../logic/day';
import type { ShelfCandidate } from '../data/adapter';
import type { Gap } from '../logic/gaps';
import { fmtDayShort, fmtDur, fmtDrift, hm, snapDown, snapUp, weekdayShort } from '../logic/time';
import { DRIFT_MIN } from '../logic/diff';

// ---------------------------------------------------------------- Day Strip scale (§5.5: night at ¼ scale)

export interface StripScale {
  x: (min: number) => number;
  from: number;
  to: number;
  /** end of the compressed night segment (null = no compression) */
  nightEnd: number | null;
  x0: number;
  x1: number;
  /** x of the `//` scale break (middle of the gap), null without compression */
  breakX: number | null;
}

/** The end of the compressed night: the wake time minus 30 minutes, down to the hour (null when that is ≤ 01:00). */
export function nightEndFor(wake: number): number | null {
  const e = snapDown(wake - 30, 60);
  return e >= 120 ? e : null;
}

/** Map minutes [from, to] onto pixels [x0, x1]. With `nightEnd`, [from, nightEnd] is drawn at `factor` scale and a
 *  `gap`-pixel break separates it from the waking day. */
export function stripScale(o: { x0: number; x1: number; from: number; to: number; nightEnd?: number | null; factor?: number; gap?: number }): StripScale {
  const factor = o.factor ?? 0.25;
  const ne = o.nightEnd != null && o.nightEnd > o.from && o.nightEnd < o.to ? o.nightEnd : null;
  const gap = ne === null ? 0 : (o.gap ?? 12);
  const weight = ne === null ? o.to - o.from : (ne - o.from) * factor + (o.to - ne);
  const ppm = Math.max(0, o.x1 - o.x0 - gap) / Math.max(1, weight);
  const x = (m: number): number => {
    const v = Math.min(o.to, Math.max(o.from, m));
    if (ne === null) return o.x0 + (v - o.from) * ppm;
    if (v <= ne) return o.x0 + (v - o.from) * factor * ppm;
    return o.x0 + (ne - o.from) * factor * ppm + gap + (v - ne) * ppm;
  };
  return { x, from: o.from, to: o.to, nightEnd: ne, x0: o.x0, x1: o.x1, breakX: ne === null ? null : o.x0 + (ne - o.from) * factor * ppm + gap / 2 };
}

export interface Tick { min: number; x: number; hour: boolean; label: string | null }

/** Ruler ticks: every quarter in the waking day (8px on the hour, 4px quarters), only 3-hourly in the compressed night.
 *  Labels every `labelEvery` hours (night: every 3 hours, never at the break). */
export function rulerTicks(s: StripScale, labelEvery = 1): Tick[] {
  const out: Tick[] = [];
  for (let m = snapUp(s.from, 15); m <= s.to; m += 15) {
    const hour = m % 60 === 0;
    const night = s.nightEnd !== null && m < s.nightEnd;
    if (night && (!hour || (m / 60) % 3 !== 0)) continue;
    if (s.nightEnd !== null && m === s.nightEnd) {
      out.push({ min: m, x: s.x(m), hour, label: null });
      continue;
    }
    const h = m / 60;
    const label = hour && m < s.to && (night ? h % 3 === 0 : h % labelEvery === 0) ? String(h % 24).padStart(2, '0') : null;
    out.push({ min: m, x: s.x(m), hour, label });
  }
  return out;
}

// ---------------------------------------------------------------- labels under the strip (§5.5: two tiers, drop what can't fit)

/** Greedy tiering: each label goes in the first tier where it clears the previous label by `gap`; labels that fit
 *  nowhere (or run past `maxX`) are dropped. Returns id → tier. Input order is kept (sort by x first). */
export function placeLabels(c: { id: string; x: number; w: number }[], o: { tiers: number; gap?: number; maxX?: number }): Map<string, number> {
  const gap = o.gap ?? 6;
  const ends = new Array<number>(o.tiers).fill(-Infinity);
  const out = new Map<string, number>();
  for (const l of [...c].sort((a, b) => a.x - b.x)) {
    if (o.maxX !== undefined && l.x + l.w > o.maxX) continue;
    for (let t = 0; t < o.tiers; t++) {
      // a lower tier's leader crosses the tiers above it, so every tier above must be clear too
      let clear = true;
      for (let k = 0; k <= t; k++) if (l.x < ends[k]! + gap) clear = false;
      if (!clear) continue;
      ends[t] = l.x + l.w;
      out.set(l.id, t);
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------- the course (plan line) on the strip (§5.9)

export interface Course {
  /** solid 2px course runs (planned intervals) */
  solid: { start: number; end: number }[];
  /** dotted 1px runs across planned gaps (past time only) */
  dotted: { start: number; end: number }[];
  /** waypoint ticks at planned block boundaries */
  ticks: number[];
  /** "new" ticks: items added after the plan was set */
  added: number[];
}

/** Past time draws the whole plan (with dotted runs across gaps); future time draws it only where the plan changed:
 *  a block moved, resized or skipped after the plan was set. Added items get a "new" tick. No plan → nothing. */
export function planCourse(plan: PlanSnapshotItem[] | null, blocks: DayBlock[], now: number): Course {
  const c: Course = { solid: [], dotted: [], ticks: [], added: [] };
  if (!plan) return c;
  const items = [...plan].sort((a, b) => a.start - b.start);
  let prevEnd: number | null = null;
  for (const p of items) {
    if (p.start >= now) break;
    c.solid.push({ start: p.start, end: Math.min(p.end, now) });
    c.ticks.push(p.start);
    if (p.end <= now) c.ticks.push(p.end);
    if (prevEnd !== null && p.start > prevEnd) c.dotted.push({ start: prevEnd, end: p.start });
    prevEnd = Math.max(prevEnd ?? -Infinity, Math.min(p.end, now));
  }
  for (const b of blocks) {
    if (b.added) c.added.push(b.start);
    if (!b.bracket || b.lived) continue;
    const s = Math.max(b.bracket.start, now), e = b.bracket.end;
    if (e <= s) continue;
    c.solid.push({ start: s, end: e });
    if (b.bracket.start >= now) c.ticks.push(b.bracket.start);
    c.ticks.push(e);
  }
  c.ticks = [...new Set(c.ticks)].sort((a, b) => a - b);
  return c;
}

// ---------------------------------------------------------------- departures (§5.6)

export type DepKind = 'arrived' | 'drift' | 'ran' | 'skipped' | 'missed' | 'moved' | 'service' | 'next' | 'ontime' | 'flex' | 'risk' | 'passed';
export interface DepStatus { kind: DepKind; text: string; /** the figure set in course 600 ("+20") */ fig?: string }

export interface DepContext {
  /** minute now (today), +Infinity for past days, −Infinity for future days */
  now: number;
  /** the one row that gets "Boards in …" */
  nextId: string | null;
  /** flexible items Reflow would push off the day (over capacity) */
  risk: Set<string>;
}

/** The scheduled time of a row: the frozen plan's start when there is one, else the current start. */
export const scheduledStart = (b: DayBlock, plan: Map<string, PlanSnapshotItem>): number => plan.get(b.item.id)?.start ?? b.item.start ?? b.start;

/** The status column text for one departure. */
export function departureStatus(b: DayBlock, ctx: DepContext): DepStatus {
  const now = ctx.now;
  switch (b.state) {
    case 'running': {
      const end = b.item.end ?? b.end;
      if (now > end + DRIFT_MIN) return { kind: 'service', text: `In service · ran ${fmtDrift(now - end)}`, fig: fmtDrift(now - end) };
      return { kind: 'service', text: `In service · ${fmtDur(Math.max(0, Math.round(end - now)))} left` };
    }
    case 'skipped': return { kind: 'skipped', text: 'Skipped' };
    case 'missed': return { kind: 'missed', text: 'Not marked done' };
    case 'lived':
      if (b.overrun !== null) return { kind: 'ran', text: `Ran ${fmtDrift(b.overrun)}`, fig: fmtDrift(b.overrun) };
      if (b.drift !== null) return { kind: 'drift', text: `Arrived ${fmtDrift(b.drift)}`, fig: fmtDrift(b.drift) };
      return { kind: 'arrived', text: 'Arrived' };
    case 'buffer':
      if (b.end <= now) return { kind: 'passed', text: 'Passed' };
      if (b.start <= now) return { kind: 'service', text: `Travel · ${fmtDur(Math.round(b.end - now))} left` };
      return { kind: 'ontime', text: 'On time' };
    default: {
      if (ctx.risk.has(b.item.id)) return { kind: 'risk', text: 'At risk · over capacity' };
      if (b.item.id === ctx.nextId) {
        const m = Math.round(b.start - now);
        return { kind: 'next', text: m <= 0 ? 'Boarding' : `Boards in ${fmtDur(m)}` };
      }
      if (b.bracket) return { kind: 'moved', text: `Moved from ${hm(b.bracket.start)}` };
      return b.state === 'ahead-fixed' ? { kind: 'ontime', text: 'On time' } : { kind: 'flex', text: 'Flex · movable' };
    }
  }
}

/** Accessible sentence for a row ("Deep work, 09:50 to 11:30, in service, 50m left"). */
export function departureLabel(b: DayBlock, st: DepStatus): string {
  return `${b.item.title}, ${hm(b.start)} to ${hm(b.end)}, ${st.text}`;
}

// ---------------------------------------------------------------- facts

/** Last night's sleep: Meridian rhythm (bed and wake times) first, then the Life OS wellness hours. */
export function sleepFor(r: Pick<RhythmDay, 'sleepStart' | 'sleepEnd'> | undefined, w: Pick<WellnessDay, 'sleepHours'> | undefined): { start: number | null; end: number | null; min: number } | null {
  if (r && r.sleepStart !== null && r.sleepEnd !== null) {
    const min = r.sleepStart > r.sleepEnd ? 1440 - r.sleepStart + r.sleepEnd : r.sleepEnd - r.sleepStart;
    return { start: r.sleepStart, end: r.sleepEnd, min };
  }
  if (w && w.sleepHours != null && w.sleepHours > 0) return { start: null, end: null, min: Math.round(w.sleepHours * 60) };
  return null;
}

/** The biggest free gap still ahead (Time column's big figure), or null. */
export const largestGap = (gaps: Gap[]): Gap | null => gaps.reduce<Gap | null>((m, g) => (!m || g.min > m.min ? g : m), null);

/** Total start drift of lived blocks against the plan (the "Drift from plan" row), minutes. */
export const totalDrift = (blocks: DayBlock[]): number => blocks.reduce((s, b) => s + (b.drift ?? 0), 0);

// ---------------------------------------------------------------- carried over (§5.8)

export interface CarriedRow {
  id: string;
  title: string;
  area: Area;
  min: number | null;
  sub: string;
  /** line = an unfinished block on an earlier day's Line · task = an overdue Life OS task · shelf = a Meridian carried Shelf item */
  kind: 'line' | 'task' | 'shelf';
  block?: DayBlock;
  cand?: ShelfCandidate;
  shelf?: ShelfItem;
}

/** What carries into `date`: yesterday's skipped / unfinished movable blocks, overdue Life OS tasks and Meridian Shelf
 *  items in the "carried" group. Oldest kinds last; capped by the caller. */
export function carriedRows(i: { date: DateKey; yesterday: DayModel | null; cands: ShelfCandidate[]; shelf: ShelfItem[] }): CarriedRow[] {
  const out: CarriedRow[] = [];
  for (const b of i.yesterday?.blocks ?? []) {
    if ((b.state !== 'skipped' && b.state !== 'missed') || !b.item.movable || b.item.done) continue;
    out.push({
      id: b.item.id, title: b.item.title, area: b.item.area, min: b.item.end! - b.item.start!, kind: 'line', block: b,
      sub: `${b.state === 'skipped' ? 'Skipped' : 'Not done'} ${weekdayShort(b.item.date)} ${hm(b.item.start!)}`,
    });
  }
  for (const c of i.cands) {
    if (c.kind !== 'carried' || !c.dueDate || c.dueDate >= i.date) continue;
    out.push({ id: c.itemId, title: c.title, area: c.area, min: c.durationMin, kind: 'task', cand: c, sub: `Task · due ${fmtDayShort(c.dueDate)}` });
  }
  for (const s of i.shelf) {
    if (s.group !== 'carried' || s.dropped || s.taskId) continue;
    out.push({ id: s.id, title: s.title, area: s.area, min: s.durationMin, kind: 'shelf', shelf: s, sub: `Shelf · since ${fmtDayShort(s.createdAt.slice(0, 10) as DateKey)}` });
  }
  return out;
}

/** Fit carried rows into today's free gaps, in order (a missing duration counts as 30m). Rows that fit nowhere are left. */
export function fitCarried<T extends { min: number | null }>(rows: T[], gaps: Gap[], defaultMin = 30): { placed: { row: T; start: number; end: number }[]; left: T[] } {
  const free = gaps.map((g) => ({ start: g.start, end: g.end }));
  const placed: { row: T; start: number; end: number }[] = [];
  const left: T[] = [];
  for (const r of rows) {
    const dur = r.min ?? defaultMin;
    const g = free.find((x) => x.end - x.start >= dur);
    if (!g) { left.push(r); continue; }
    placed.push({ row: r, start: g.start, end: g.start + dur });
    g.start += dur;
  }
  return { placed, left };
}

// ---------------------------------------------------------------- goal (§5.8)

export interface GoalView {
  id: string;
  title: string;
  meta: string;
  /** 0–1 */
  pct: number;
  pace: 'on pace' | 'behind' | null;
  due: string | null;
  next: string | null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The goal to show: the active goal with the nearest deadline (then the most recently updated). */
export function goalView(goals: Goal[], today: DateKey): GoalView | null {
  const act = goals.filter((g) => g.status === 'active');
  if (!act.length) return null;
  const g = [...act].sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0]!;
  const ms = g.milestones ?? [];
  const doneMs = ms.filter((m) => m.done).length;
  let pct: number, meta: string;
  if (g.target && g.target > 0) {
    pct = Math.min(1, Math.max(0, g.current / g.target));
    meta = `${fmtNum(g.current)} of ${fmtNum(g.target)}${g.unit ? ` ${g.unit}` : ''} · ${Math.round(pct * 100)}%`;
  } else if (ms.length) {
    pct = doneMs / ms.length;
    meta = `${doneMs} of ${ms.length} milestones · ${Math.round(pct * 100)}%`;
  } else {
    pct = 0;
    meta = 'No target or milestones yet';
  }
  let pace: GoalView['pace'] = null;
  if (g.deadline && g.createdOn && g.deadline > g.createdOn && (g.target || ms.length)) {
    const total = dayNumber(g.deadline) - dayNumber(g.createdOn);
    const gone = Math.min(total, Math.max(0, dayNumber(today) - dayNumber(g.createdOn)));
    pace = pct + 0.05 >= gone / total ? 'on pace' : 'behind';
  }
  if (pace) meta += ` · ${pace}`;
  const due = g.deadline ? `due ${MONTHS[Number(g.deadline.slice(5, 7)) - 1]} ${g.deadline.slice(0, 4)}` : null;
  return { id: g.id, title: g.title, meta, pct, pace, due, next: ms.find((m) => !m.done)?.title ?? null };
}
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const dayNumber = (d: DateKey) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000);

// ---------------------------------------------------------------- the Fit number's split-flap (§8.4)

/** Frames for the split-flap: every changed digit counts up through the digits (wrapping 9 → 0) to its new value, at
 *  most `max` flaps; the last frame is always `to`. Unchanged digits hold. Returns [] when nothing changes. */
export function flapFrames(from: string, to: string, max = 6): string[] {
  if (from === to) return [];
  const n = Math.max(from.length, to.length);
  const a = from.padStart(n, ' '), b = to.padStart(n, ' ');
  const seqs: string[][] = [];
  for (let i = 0; i < n; i++) {
    const x = a[i]!, y = b[i]!;
    if (x === y || !/\d/.test(y)) { seqs.push([y]); continue; }
    const start = /\d/.test(x) ? Number(x) : 0;
    const steps = ((Number(y) - start + 10) % 10) || 10;
    const k = Math.min(steps, max);
    const s: string[] = [];
    for (let j = steps - k + 1; j <= steps; j++) s.push(String((start + j) % 10));
    seqs.push(s);
  }
  const len = Math.max(...seqs.map((s) => s.length));
  const frames: string[] = [];
  for (let f = 0; f < len; f++) {
    // each digit's sequence ends on the last frame (they finish together)
    frames.push(seqs.map((s) => s[Math.max(0, s.length - len + f)] ?? s[0]!).map((ch, i) => (f < len - seqs[i]!.length ? a[i]! : ch)).join(''));
  }
  return frames;
}
