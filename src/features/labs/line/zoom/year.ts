// The Year Ribbon model (DESIGN §5.24): one stripe per day, 96 quarter-hour cells, plus the five lens metrics, the
// annotations (Life status spans, goal milestones), and the stats band. Pure: built from the year's LifeView, the
// Meridian rhythm / snapshots, and the expenses per day (store.yearSource). Nothing here is drawn or fetched.
import { addDays, diffDays, type DateKey } from '../../../../lib/util/dates';
import type { Area, LifeStatus, LivedSpan, MItem, PlanSnapshot, RhythmDay, YearLens } from '../../types';
import { LIFE_STATUSES } from '../../types';
import { CELL, CELLS_PER_DAY, quantize5, ribbonCells, yearDates, type RibbonSpan } from '../../logic/ribbon';
import { buildDay } from '../../logic/day';
import { effectiveStatus, STATUS_LABEL } from '../../logic/status';
import { proofHabits } from '../../logic/proof';
import { MONTHS_SHORT, dayNum, unionMinutes } from '../../logic/time';

export interface YearInput {
  year: number;
  today: DateKey;
  nowMin: number;
  items: MItem[];
  lived: LivedSpan[];
  /** Life OS habits per day (due / done) */
  habits: { habitId: string; date: DateKey; due: boolean; done: boolean }[];
  workouts: { date: DateKey }[];
  focus: { date: DateKey; seconds: number }[];
  notes: { date: DateKey; kind?: string }[];
  expenses: { date: DateKey; amountMinor: number }[];
  financeActive: boolean;
  rhythm: RhythmDay[];
  snapshots: PlanSnapshot[];
  goals: { title: string; completedOn: DateKey | null; milestones?: { title: string; done: boolean; doneOn: DateKey | null }[] }[];
  wellness: { date: DateKey; mood: number | null }[];
}

export type DayWhen = 'past' | 'today' | 'future';
export interface YearDay {
  date: DateKey;
  when: DayWhen;
  closed: boolean;
  /** lived minutes (cells), not counting sleep */
  livedMin: number;
  /** planned minutes (union of timed, non-buffer, non-skipped items) */
  planMin: number;
  spendMinor: number;
  mood: number | null;
  keptPct: number | null;
  status: LifeStatus;
  workouts: number;
}

export interface Annotation { from: number; to: number; title: string; sub: string; kind: 'status' | 'goal' | 'milestone' }
export type StepLens = 'busy' | 'spend' | 'mood' | 'accuracy';

export interface YearModel {
  year: number;
  dates: DateKey[];
  days: YearDay[];
  /** index of today in `dates`; −1 when the year is still ahead, dates.length when it is over */
  todayIx: number;
  /** area code per quarter hour (logic/ribbon CELL), days × 96 */
  cells: Uint8Array;
  /** 1 where the cell is only planned (drawn as a 30% tint) */
  planMask: Uint8Array;
  habitRows: { id: string; label: string; days: boolean[] }[];
  /** 0 = no data, 1–5 = the lens step for each day */
  steps: Record<StepLens, number[]>;
  annotations: Annotation[];
  /** lived minutes per area up to today (buffer = travel) */
  hoursByArea: Record<Area, number>;
  keptByMonth: (number | null)[];
  statusDays: Record<LifeStatus, number>;
  statusRuns: { status: LifeStatus; from: number; to: number; open: boolean }[];
  /** days up to today with anything lived, or closed */
  surveyed: number;
  /** days after today in this year */
  aheadDays: number;
}

const CODE_AREA: Record<number, Area> = { 1: 'work', 2: 'body', 3: 'money', 4: 'home', 5: 'mind', 6: 'buffer' };
export const codeArea = (c: number): Area | null => CODE_AREA[c] ?? null;
const timed = (i: MItem) => !i.allDay && i.start !== null && i.end !== null && i.end > i.start && !i.skipped;
const assumedLived = (i: MItem) => !i.flexible && !i.movable && i.sourceKind === 'event';

/** "9 – 13 Feb", "28 Jan – 3 Feb", "9 Feb". */
export function fmtSpan(a: DateKey, b: DateKey): string {
  const ma = MONTHS_SHORT[Number(a.slice(5, 7)) - 1], mb = MONTHS_SHORT[Number(b.slice(5, 7)) - 1];
  if (a === b) return `${dayNum(a)} ${ma}`;
  return ma === mb ? `${dayNum(a)} – ${dayNum(b)} ${mb}` : `${dayNum(a)} ${ma} – ${dayNum(b)} ${mb}`;
}

/** The day's timed, non-buffer items as a plan (for closed days that never had the plan set). */
export function lineAsPlan(date: DateKey, items: MItem[]): PlanSnapshot | undefined {
  // skipped items stay in: they were planned and not kept
  const rows = items.filter((x) => !x.allDay && x.start !== null && x.end !== null && x.end > x.start && x.area !== 'buffer').map((x) => ({ itemId: x.id, title: x.title, area: x.area, start: x.start!, end: x.end!, flexible: x.flexible }));
  return rows.length ? { date, committedAt: '', auto: true, items: rows } : undefined;
}

const groupBy =<T extends { date: DateKey }>(xs: T[]): Map<DateKey, T[]> => {
  const m = new Map<DateKey, T[]>();
  for (const x of xs) (m.get(x.date) ?? m.set(x.date, []).get(x.date)!).push(x);
  return m;
};

export function buildYear(i: YearInput): YearModel {
  const dates = yearDates(i.year);
  const from = dates[0]!, to = dates[dates.length - 1]!;
  const n = dates.length;
  const todayIx = i.today < from ? -1 : i.today > to ? n : diffDays(from, i.today);
  const when = (d: DateKey): DayWhen => (d < i.today ? 'past' : d === i.today ? 'today' : 'future');
  const rhythmBy = new Map(i.rhythm.map((r) => [r.date, r]));
  const closed = (d: DateKey) => !!rhythmBy.get(d)?.closedAt;
  const itemsBy = groupBy(i.items.filter((x) => x.date >= from && x.date <= to));
  const livedBy = groupBy(i.lived.filter((x) => x.date >= from && x.date <= to));

  // ---- cells: lived (and sleep) first, then the plan where nothing was lived
  const livedSpans: RibbonSpan[] = [], planSpans: RibbonSpan[] = [];
  for (const l of i.lived) {
    if (l.date < from || l.date > to || l.date > i.today) continue;
    let end = l.end ?? (l.date === i.today ? i.nowMin : l.start);
    if (l.date === i.today) end = Math.min(end, i.nowMin);
    if (end > l.start) livedSpans.push({ date: l.date, start: l.start, end, area: l.area });
  }
  for (const [d, items] of itemsBy) {
    const w = when(d);
    const withLived = new Set((livedBy.get(d) ?? []).map((l) => l.itemId).filter(Boolean));
    for (const it of items) {
      if (!timed(it)) continue;
      const s = it.start!, e = it.end!;
      if (w === 'future') { planSpans.push({ date: d, start: s, end: e, area: it.area }); continue; }
      if (it.done) { livedSpans.push({ date: d, start: s, end: w === 'today' ? Math.min(e, Math.max(s + 1, i.nowMin)) : e, area: it.area }); if (w === 'today' && e > i.nowMin) planSpans.push({ date: d, start: Math.max(s, i.nowMin), end: e, area: it.area }); continue; }
      if (withLived.has(it.id)) { if (w === 'today' && e > i.nowMin) planSpans.push({ date: d, start: Math.max(s, i.nowMin), end: e, area: it.area }); continue; }
      // a fixed Life OS event whose time has passed counts as lived (as on the Line), except on closed days
      if (assumedLived(it) && !closed(d)) {
        const le = w === 'today' ? Math.min(e, i.nowMin) : e;
        if (le > s) livedSpans.push({ date: d, start: s, end: le, area: it.area });
      }
      if (w === 'today' && e > i.nowMin) planSpans.push({ date: d, start: Math.max(s, i.nowMin), end: e, area: it.area });
    }
  }
  for (const r of i.rhythm) {
    if (r.sleepEnd !== null && r.date >= from && r.date <= to && r.date <= i.today) {
      const s = r.sleepStart !== null && r.sleepStart < 720 ? r.sleepStart : 0;
      if (r.sleepEnd > s) livedSpans.push({ date: r.date, start: s, end: r.sleepEnd, area: 'sleep' });
    }
    if (r.sleepStart !== null && r.sleepStart >= 720) {
      const prev = addDays(r.date, -1);
      if (prev >= from && prev <= to && prev < i.today) livedSpans.push({ date: prev, start: r.sleepStart, end: 1440, area: 'sleep' });
    }
  }
  const lv = ribbonCells(from, to, livedSpans).cells, pl = ribbonCells(from, to, planSpans).cells;
  const cells = new Uint8Array(n * CELLS_PER_DAY), planMask = new Uint8Array(n * CELLS_PER_DAY);
  for (let k = 0; k < cells.length; k++) {
    if (lv[k] !== CELL.empty) cells[k] = lv[k]!;
    else if (pl[k] !== CELL.empty) { cells[k] = pl[k]!; planMask[k] = 1; }
  }

  // ---- per-day facts
  const spendBy = new Map<DateKey, number>();
  for (const e of i.expenses) spendBy.set(e.date, (spendBy.get(e.date) ?? 0) + e.amountMinor);
  const moodBy = new Map<DateKey, number>();
  for (const w of i.wellness) if (w.mood) moodBy.set(w.date, w.mood);
  for (const r of i.rhythm) if (r.mood) moodBy.set(r.date, r.mood);
  const workoutsBy = new Map<DateKey, number>();
  for (const w of i.workouts) workoutsBy.set(w.date, (workoutsBy.get(w.date) ?? 0) + 1);
  const snapBy = new Map(i.snapshots.map((s) => [s.date, s]));

  const days: YearDay[] = dates.map((d, ix) => {
    let lived = 0;
    for (let q = 0; q < CELLS_PER_DAY; q++) { const k = ix * CELLS_PER_DAY + q; if (!planMask[k] && cells[k]! !== CELL.empty && cells[k] !== CELL.sleep) lived += 15; }
    const items = itemsBy.get(d) ?? [];
    const planMin = unionMinutes(items.filter((x) => timed(x) && x.area !== 'buffer').map((x) => ({ start: x.start!, end: x.end! })));
    const r = rhythmBy.get(d);
    let kept: number | null = r?.closedAt && r.keptPct !== null ? r.keptPct : null;
    // A closed day without a frozen plan is measured against the Line as it stood at Close (its timed items)
    const snap = snapBy.get(d) ?? (r?.closedAt ? lineAsPlan(d, items) : undefined);
    if (kept === null && snap && d <= i.today) {
      kept = buildDay({ date: d, today: i.today, nowMin: i.nowMin, items, lived: livedBy.get(d) ?? [], snapshot: snap, baseCapacityMin: 480, wake: 0, sleep: 1440, closed: !!r?.closedAt }).diff.keptPct;
    }
    return {
      date: d, when: when(d), closed: !!r?.closedAt, livedMin: lived, planMin, spendMinor: d <= i.today ? spendBy.get(d) ?? 0 : 0,
      mood: moodBy.get(d) ?? null, keptPct: kept, status: effectiveStatus(d, i.rhythm).status, workouts: workoutsBy.get(d) ?? 0,
    };
  });

  // ---- habits: Proof habits (data the app already has) + Life OS habits, up to today
  const lastIx = Math.min(todayIx, n - 1);
  const habitRows: YearModel['habitRows'] = [];
  if (lastIx >= 0) {
    const end = dates[lastIx]!;
    const timerFocus = i.lived.filter((l) => l.source === 'timer' && l.end !== null).map((l) => ({ date: l.date, minutes: l.end! - l.start }));
    const proof = proofHabits({
      workoutDates: i.workouts.map((w) => w.date), focus: [...i.focus.map((f) => ({ date: f.date, minutes: Math.round(f.seconds / 60) })), ...timerFocus],
      expenseDates: i.expenses.map((e) => e.date), financeActive: i.financeActive, journalDates: i.notes.filter((x) => x.kind === 'journal').map((x) => x.date),
    }, end, lastIx + 1);
    const spent = new Set(i.expenses.map((e) => e.date));
    // a no-spend day only counts once Money has records (before the first expense there is nothing to prove)
    const firstSpend = i.expenses.reduce<DateKey | null>((m, e) => (m === null || e.date < m ? e.date : m), null);
    for (const p of proof) habitRows.push({
      id: p.id, label: p.label,
      // proofHabits counts no-spend days strictly before its end date; in a finished year the last day counts too
      days: dates.map((d, ix) => ix <= lastIx && (p.id === 'nospend' ? firstSpend !== null && d >= firstSpend && d < i.today && !spent.has(d) : !!p.days[ix])),
    });
    const habitBy = groupBy(i.habits);
    if (i.habits.length) habitRows.push({
      id: 'habits', label: 'Habits done',
      days: dates.map((d, ix) => { const h = (habitBy.get(d) ?? []).filter((x) => x.due); return ix <= lastIx && h.length > 0 && h.every((x) => x.done); }),
    });
  }

  // ---- lens steps
  const upToToday = (v: number, ix: number) => (ix <= todayIx ? v : 0);
  const steps: YearModel['steps'] = {
    busy: quantize5(days.map((d) => d.planMin || null)),
    spend: quantize5(days.map((d, ix) => upToToday(d.spendMinor, ix) || null)),
    mood: days.map((d) => (d.mood ? Math.min(5, Math.max(1, Math.round(d.mood))) : 0)),
    accuracy: days.map((d) => (d.keptPct === null ? 0 : 1 + Math.min(4, Math.floor(Math.max(0, d.keptPct) / 20)))),
  };

  // ---- Life status runs (up to today) and annotations
  const statusRuns: YearModel['statusRuns'] = [];
  const statusDays = Object.fromEntries(LIFE_STATUSES.map((s) => [s, 0])) as Record<LifeStatus, number>;
  for (let ix = 0; ix <= lastIx; ix++) {
    const s = days[ix]!.status;
    statusDays[s]++;
    if (s === 'active') continue;
    const last = statusRuns[statusRuns.length - 1];
    if (last && last.status === s && last.to === ix - 1) last.to = ix;
    else statusRuns.push({ status: s, from: ix, to: ix, open: false });
  }
  for (const r of statusRuns) r.open = r.to === lastIx && todayIx <= n - 1;
  const annotations: Annotation[] = statusRuns.map((r) => ({
    from: r.from, to: r.to, kind: 'status' as const, title: STATUS_LABEL[r.status],
    sub: r.open ? `status · since ${fmtSpan(dates[r.from]!, dates[r.from]!)}` : `status · ${fmtSpan(dates[r.from]!, dates[r.to]!)}`,
  }));
  const inYear = (d: DateKey | null | undefined): d is DateKey => !!d && d >= from && d <= to;
  for (const g of i.goals) {
    if (inYear(g.completedOn)) annotations.push({ from: diffDays(from, g.completedOn), to: diffDays(from, g.completedOn), kind: 'goal', title: g.title, sub: `goal reached · ${fmtSpan(g.completedOn, g.completedOn)}` });
    for (const m of g.milestones ?? []) if (m.done && inYear(m.doneOn)) annotations.push({ from: diffDays(from, m.doneOn), to: diffDays(from, m.doneOn), kind: 'milestone', title: m.title, sub: `${g.title} · ${fmtSpan(m.doneOn, m.doneOn)}` });
  }
  annotations.sort((a, b) => a.from - b.from || a.title.localeCompare(b.title));

  // ---- stats
  const hoursByArea = { work: 0, body: 0, money: 0, home: 0, mind: 0, buffer: 0 } as Record<Area, number>;
  for (let ix = 0; ix <= lastIx; ix++) for (let q = 0; q < CELLS_PER_DAY; q++) {
    const k = ix * CELLS_PER_DAY + q, a = codeArea(cells[k]!);
    if (a && !planMask[k]) hoursByArea[a] += 15;
  }
  const keptByMonth = Array.from({ length: 12 }, (_, m) => {
    const ks = days.filter((d) => Number(d.date.slice(5, 7)) - 1 === m && d.keptPct !== null).map((d) => d.keptPct!);
    return ks.length ? Math.round(ks.reduce((s, v) => s + v, 0) / ks.length) : null;
  });
  const surveyed = days.filter((d, ix) => ix <= lastIx && (d.livedMin > 0 || d.closed)).length;
  const aheadDays = todayIx < 0 ? n : Math.max(0, n - 1 - todayIx);
  return { year: i.year, dates, days, todayIx, cells, planMask, habitRows, steps, annotations, hoursByArea, keptByMonth, statusDays, statusRuns, surveyed, aheadDays };
}

/** The loupe's four figures for month `m` (0–11). */
export function monthFigures(y: YearModel, m: number): { keptPct: number | null; closed: number; elapsed: number; total: number; workouts: number; workMin: number; spendMinor: number } {
  const ix = y.dates.map((d, k) => [d, k] as const).filter(([d]) => Number(d.slice(5, 7)) - 1 === m);
  const elapsed = ix.filter(([, k]) => k <= y.todayIx).length;
  let workMin = 0;
  for (const [, k] of ix) if (k <= y.todayIx) for (let q = 0; q < CELLS_PER_DAY; q++) if (!y.planMask[k * CELLS_PER_DAY + q] && y.cells[k * CELLS_PER_DAY + q] === CELL.work) workMin += 15;
  const ds = ix.map(([, k]) => y.days[k]!);
  return {
    keptPct: y.keptByMonth[m] ?? null, closed: ds.filter((d) => d.closed).length, elapsed, total: ix.length,
    workouts: ds.reduce((s, d) => s + d.workouts, 0), workMin, spendMinor: ds.reduce((s, d) => s + d.spendMinor, 0),
  };
}

/** Place labels on up to `tiers` rows without overlap (greedy, left to right). Each label's leader runs from its row down
 *  to the ribbon at `at` (default: its left edge), so a label may not sit across the leader of a label on a higher row, nor
 *  put its own leader through a label on a lower row. Returns the tier per label, −1 = no room. */
export function placeLabels(labels: { x: number; w: number; at?: number }[], tiers = 2, gap = 14): number[] {
  const order = labels.map((_, k) => k).sort((a, b) => labels[a]!.x - labels[b]!.x);
  const out = new Array<number>(labels.length).fill(-1);
  const placed: { x: number; w: number; at: number; t: number }[] = [];
  for (const k of order) {
    const l = labels[k]!, at = l.at ?? l.x;
    const t = Array.from({ length: tiers }, (_, i) => i).find((t) => placed.every((o) =>
      (o.t !== t || l.x >= o.x + o.w + gap || l.x + l.w + gap <= o.x)          // same row: no overlap
      && (o.t >= t || o.at < l.x - 4 || o.at > l.x + l.w + 4)                   // a higher row's leader doesn't cross me
      && (o.t <= t || at < o.x - 4 || at > o.x + o.w + 4)));                    // my leader doesn't cross a lower row's label
    if (t === undefined) continue;
    out[k] = t;
    placed.push({ x: l.x, w: l.w, at, t });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- view helpers

export const YEAR_LENSES: { value: YearLens; label: string }[] = [
  { value: 'lived', label: 'Lived time' }, { value: 'busy', label: 'Busyness' }, { value: 'spend', label: 'Spending' },
  { value: 'habits', label: 'Habits' }, { value: 'mood', label: 'Mood' }, { value: 'accuracy', label: 'Plan accuracy' },
];

/** Lived minutes per area on day `ix` (plan-only cells and sleep excluded). */
export function dayAreaMinutes(y: YearModel, ix: number): Record<Area, number> {
  const out = { work: 0, body: 0, money: 0, home: 0, mind: 0, buffer: 0 } as Record<Area, number>;
  for (let q = 0; q < CELLS_PER_DAY; q++) {
    const k = ix * CELLS_PER_DAY + q, a = codeArea(y.cells[k]!);
    if (a && !y.planMask[k]) out[a] += 15;
  }
  return out;
}

/** What is in quarter-hour `q` of day `ix`: an area, sleep, or nothing; and whether it is only planned. */
export function cellAt(y: YearModel, ix: number, q: number): { area: Area | 'sleep' | null; plan: boolean } {
  const k = ix * CELLS_PER_DAY + Math.min(CELLS_PER_DAY - 1, Math.max(0, q)), c = y.cells[k] ?? 0;
  return { area: c === CELL.sleep ? 'sleep' : codeArea(c), plan: !!y.planMask[k] };
}

const AREA_WORD: Record<Area, string> = { work: 'Work', body: 'Body', money: 'Money', home: 'Home', mind: 'Mind', buffer: 'Travel' };
const fmtH = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`; };

/** The lens reading for one day (hover tag, live region, Selected column). `money` formats minor units. */
export function lensReading(y: YearModel, ix: number, lens: YearLens, money: (minor: number) => string): string {
  const d = y.days[ix];
  if (!d) return '';
  switch (lens) {
    case 'lived': return d.when === 'future' ? (d.planMin ? `${fmtH(d.planMin)} planned` : 'nothing planned yet') : d.livedMin ? `${fmtH(d.livedMin)} lived${d.planMin ? ` of ${fmtH(d.planMin)} planned` : ''}` : 'nothing recorded';
    case 'busy': return d.planMin ? `${fmtH(d.planMin)} planned` : 'nothing planned';
    case 'spend': return d.when === 'future' ? 'ahead' : d.spendMinor ? `${money(d.spendMinor)} spent` : 'no spending recorded';
    case 'mood': return d.mood ? `mood ${d.mood} of 5` : 'no mood recorded';
    case 'accuracy': return d.keptPct !== null ? `${d.keptPct}% of the plan kept` : 'no plan measured';
    case 'habits': {
      if (d.when === 'future') return 'ahead';
      const done = y.habitRows.filter((r) => r.days[ix]).map((r) => r.label);
      return done.length ? done.join(', ') : 'no habits recorded';
    }
  }
}

/** Hover / cursor readout for a point on the ribbon: "14:30 Work" (lived), "14:30 Work, planned", "03:00 asleep". */
export function cellWords(y: YearModel, ix: number, minute: number): string {
  const q = Math.min(CELLS_PER_DAY - 1, Math.floor(minute / 15));
  const t = `${String(Math.floor((q * 15) / 60)).padStart(2, '0')}:${String((q * 15) % 60).padStart(2, '0')}`;
  const c = cellAt(y, ix, q);
  if (c.area === 'sleep') return `${t} asleep`;
  if (!c.area) return `${t} nothing recorded`;
  return `${t} ${AREA_WORD[c.area]}${c.plan ? ', planned' : ''}`;
}

/** The headline sentence and sub-line for a lens (§5.24). Written from the data, never by AI. */
export function yearCopy(y: YearModel, lens: YearLens, money: (minor: number) => string): { lead: string; rest: string; sub: string } {
  const yr = String(y.year);
  const future = y.todayIx < 0, past = y.todayIx >= y.dates.length;
  const upTo = y.days.filter((_, ix) => ix <= y.todayIx);
  switch (lens) {
    case 'lived': {
      if (future) return { lead: `${yr}, as planned.`, rest: `${y.dates.length} days ahead, one stripe each, midnight at the top.`, sub: 'Nothing is lived yet, so every stripe shows only the plan, pale.' };
      const rest = y.surveyed ? `${y.surveyed} ${y.surveyed === 1 ? 'day' : 'days'} surveyed, one stripe each, midnight at the top.` : 'Nothing surveyed yet. One stripe per day, midnight at the top.';
      const ahead = !past && y.aheadDays ? ` The ${y.aheadDays} ${y.aheadDays === 1 ? 'day' : 'days'} after today show only the plan, pale.` : '';
      return { lead: `${yr}, as lived.`, rest, sub: `Each stripe is a day's lived time, coloured by life area; 00–06 is drawn at a quarter of its height.${ahead}` };
    }
    case 'busy': {
      let best = -1;
      y.days.forEach((d, ix) => { if (d.planMin && (best < 0 || d.planMin > y.days[best]!.planMin)) best = ix; });
      const b = best >= 0 ? y.days[best]! : null;
      return { lead: `${yr}, by busyness.`, rest: 'Planned hours per day, in five shades of ink.', sub: b ? `Darker stripes had more planned. The busiest day is ${fmtSpan(b.date, b.date)}, with ${fmtH(b.planMin)} planned.` : 'Nothing with a time is planned this year yet.' };
    }
    case 'spend': {
      const total = upTo.reduce((s, d) => s + d.spendMinor, 0), n = upTo.filter((d) => d.spendMinor > 0).length;
      return { lead: `${yr}, by spending.`, rest: 'What was spent each day, in five shades of the money colour.', sub: total ? `${money(total)} spent on ${n} ${n === 1 ? 'day' : 'days'}, from Life OS Money. Days ahead stay blank.` : 'No expenses are recorded in Life OS Money this year.' };
    }
    case 'habits': {
      const rows = y.habitRows.map((r) => r.label);
      return { lead: `${yr}, by habits.`, rest: 'One row per habit, a tick on each day it happened.', sub: rows.length ? `Rows, top to bottom: ${rows.join(', ')}.` : 'No habits to show yet.' };
    }
    case 'mood': {
      const n = upTo.filter((d) => d.mood).length;
      return { lead: `${yr}, by mood.`, rest: 'Mood from Close and Life OS wellness, from light to dark.', sub: n ? `${n} ${n === 1 ? 'day has' : 'days have'} a mood recorded; the rest stay blank.` : 'No mood is recorded yet. Close a day in Review, or log wellness in Life OS.' };
    }
    case 'accuracy': {
      const ks = y.days.filter((d) => d.keptPct !== null).map((d) => d.keptPct!);
      const avg = ks.length ? Math.round(ks.reduce((s, v) => s + v, 0) / ks.length) : null;
      return { lead: `${yr}, by plan accuracy.`, rest: "How much of each day's plan was kept, from pale to deep magenta.", sub: avg !== null ? `${ks.length} ${ks.length === 1 ? 'day' : 'days'} measured against the plan; ${avg}% kept on average.` : 'No day has a plan to measure yet. Press P to set the plan in the morning.' };
    }
  }
}

export type StripId = 'spend' | 'accuracy' | 'mood' | 'habits';
export const STRIPS: { id: StripId; label: string }[] = [
  { id: 'spend', label: 'Spending' }, { id: 'accuracy', label: 'Plan kept' }, { id: 'mood', label: 'Mood' }, { id: 'habits', label: 'Habits' },
];

/** Bar heights 0–1 for the Spending and Habits strips (spending against the 95th percentile, so one big day doesn't
 *  flatten the rest; habits as the share of habit rows ticked). */
export function stripBars(y: YearModel, id: 'spend' | 'habits'): number[] {
  if (id === 'habits') {
    const n = y.habitRows.length;
    return y.dates.map((_, ix) => (n ? y.habitRows.filter((r) => r.days[ix]).length / n : 0));
  }
  const vals = y.days.map((d) => d.spendMinor).filter((v) => v > 0).sort((a, b) => a - b);
  const top = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.95))]! : 1;
  return y.days.map((d) => (d.spendMinor > 0 ? Math.min(1, d.spendMinor / top) : 0));
}

/** The life-status rows for the stats band: Active total first, then each non-active run (latest first). */
export function statusRows(y: YearModel, max = 3): { label: string; days: number }[] {
  const rows = [{ label: 'Active', days: y.statusDays.active }];
  for (const r of [...y.statusRuns].reverse().slice(0, max)) {
    const a = y.dates[r.from]!, b = y.dates[r.to]!;
    rows.push({ label: `${STATUS_LABEL[r.status]} · ${r.open ? `since ${fmtSpan(a, a)}` : fmtSpan(a, b)}`, days: r.to - r.from + 1 });
  }
  return rows;
}
