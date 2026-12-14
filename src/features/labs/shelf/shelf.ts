// The Shelf as one list (DESIGN §5.14–5.15): Meridian Shelf items, open Life OS tasks with no date or overdue
// ("carried"), and the next step of each active Life OS goal. Pure: grouping, the four sorts, sub-labels, totals and
// packing several items into one free gap. The store-touching side (placing a row) lives in place.ts.
import { diffDays, toDateKey, type DateKey } from '../../../lib/util/dates';
import type { Goal } from '../../../lib/db/schema';
import type { Area, Placement, ShelfItem } from '../types';
import { LIFE_AREAS } from '../types';
import type { ShelfCandidate } from '../data/adapter';
import { AREA_LABEL, inferArea, isHeavy } from '../logic/areas';
import { peakAndDip, type Curve } from '../logic/energy';
import type { Gap } from '../logic/gaps';
import { parseLine } from '../logic/parse';
import { fmtDur, hm, MONTHS_SHORT } from '../logic/time';

/** A missing duration counts as this much when fitting and placing (the same default the Life OS task mapping uses). */
export const DEFAULT_SHELF_MIN = 30;

export type ShelfOrigin = 'unsorted' | 'manual' | 'carried' | 'task' | 'goal';

export interface ShelfRow {
  /** `sh_…` (Meridian Shelf item), `task:<id>` (Life OS task), `goal:<goalId>:<milestoneId>` (a goal's next step) */
  id: string;
  kind: 'mine' | 'task' | 'goal';
  origin: ShelfOrigin;
  title: string;
  area: Area;
  durationMin: number | null;
  priority: boolean;
  /** the day it was added (or, for carried tasks, the day it was due) */
  since: DateKey;
  /** whole days since it was due (carried) — null otherwise */
  carriedDays: number | null;
  sample: boolean;
  /** the raw line as typed (Triage), else the title */
  raw: string;
  /** a day named in the raw line without a time ("call Mum about the 25th"), shown as "for 25 Dec" */
  forDate?: DateKey;
  shelf?: ShelfItem;
  taskId?: string;
  goal?: { goalId: string; milestoneId: string; goalTitle: string };
}

export interface ShelfSource {
  mine: ShelfItem[];
  placements: Placement[];
  tasks: ShelfCandidate[];
  goals: Goal[];
  today: DateKey;
}

/** whole days from a day to today, null when it is today (or later) */
const daysSince = (d: DateKey, today: DateKey): number | null => { const n = diffDays(d, today); return n > 0 ? n : null; };
const isoDay = (iso: string): DateKey => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : toDateKey(new Date(iso)));
/** The stable Meridian id a goal step gets once it is placed or edited (so the derived row disappears). */
export const goalShelfId = (goalId: string, milestoneId: string): string => `sh_goal_${goalId}_${milestoneId}`;

/** Everything on the Shelf, in source order (Meridian items, then Life OS tasks, then goal steps). */
export function buildShelfRows(s: ShelfSource): ShelfRow[] {
  const placed = new Set(s.placements.filter((p) => p.sourceKind === 'shelf').map((p) => p.sourceId));
  const rows: ShelfRow[] = [];
  // a goal step filed into the Meridian Shelf (dragged, or placed and taken back) keeps saying which goal it serves
  const stepOf = new Map<string, { goalId: string; milestoneId: string; goalTitle: string }>();
  for (const g of s.goals) for (const m of g.milestones) stepOf.set(goalShelfId(g.id, m.id), { goalId: g.id, milestoneId: m.id, goalTitle: g.title });
  for (const x of s.mine) {
    if (x.dropped || x.taskId || placed.has(x.id)) continue;
    const goal = x.group === 'goal' ? stepOf.get(x.id) : undefined;
    const said = x.raw && x.raw !== x.title ? parseLine(x.raw, { today: s.today }) : null;
    const forDate = said?.date && said.start === null ? said.date : null;
    rows.push({
      id: x.id, kind: 'mine', origin: x.group, title: x.title, area: x.area, durationMin: x.durationMin, priority: x.priority,
      since: isoDay(x.createdAt), carriedDays: x.group === 'carried' ? daysSince(isoDay(x.createdAt), s.today) : null, sample: !!x.sample, raw: x.raw || x.title, shelf: x, ...(goal ? { goal } : {}), ...(forDate ? { forDate } : {}),
    });
  }
  for (const t of s.tasks) {
    const carried = t.kind === 'carried' && !!t.dueDate;
    rows.push({
      id: t.itemId, kind: 'task', origin: carried ? 'carried' : 'task', title: t.title, area: t.area, durationMin: t.durationMin, priority: t.priority,
      since: carried ? t.dueDate! : t.createdOn, carriedDays: carried ? Math.max(1, diffDays(t.dueDate!, s.today)) : null, sample: false, raw: t.title, taskId: t.taskId,
    });
  }
  const known = new Set(s.mine.map((x) => x.id));
  for (const g of s.goals) {
    if (g.status !== 'active') continue;
    const m = g.milestones.find((x) => !x.done);
    if (!m || known.has(goalShelfId(g.id, m.id))) continue;
    rows.push({
      id: `goal:${g.id}:${m.id}`, kind: 'goal', origin: 'goal', title: m.title, area: inferArea({ title: `${m.title} ${g.title}` }), durationMin: null,
      priority: false, since: g.createdOn, carriedDays: null, sample: false, raw: m.title, goal: { goalId: g.id, milestoneId: m.id, goalTitle: g.title },
    });
  }
  return rows;
}

const shortDate = (d: DateKey) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;

/** The second line of a Shelf row ("Carried 6 days · Home", "Work · from Tasks", "Goal step · Spanish to B1"). */
export function rowSub(r: ShelfRow, today: DateKey): string {
  const area = AREA_LABEL[r.area];
  let s: string;
  switch (r.origin) {
    case 'carried': s = r.carriedDays ? `Carried ${r.carriedDays} ${r.carriedDays === 1 ? 'day' : 'days'} · ${area}` : `Carried · ${area}`; break;
    case 'task': s = `${area} · from Tasks`; break;
    case 'goal': s = `Goal step · ${r.goal?.goalTitle ?? area}`; break;
    case 'unsorted': s = `${area} · from brain dump`; break;
    default: s = r.since === today ? `${area} · added today` : `${area} · added ${shortDate(r.since)}`;
  }
  if (r.forDate) s += ` · for ${shortDate(r.forDate)}`;
  return r.sample ? `Sample · ${s}` : s;
}

/** "added 9 Dec" / "today" for the Shelf page's Added column. */
export const addedLabel = (r: ShelfRow, today: DateKey): string => (r.since === today ? 'Today' : shortDate(r.since));

export const durOf = (r: Pick<ShelfRow, 'durationMin'>): number => r.durationMin ?? DEFAULT_SHELF_MIN;

export interface ShelfEntry { row: ShelfRow; /** the first gap today it fits, null = no gap */ fit: Gap | null }
export interface ShelfGroup { id: string; label: string; entries: ShelfEntry[] }
export interface ShelfView { groups: ShelfGroup[]; count: number; totalMin: number; fitCount: number }

export interface ArrangeCtx {
  /** today's free gaps from now (DayModel.gaps) */
  gaps: Gap[];
  curve: Curve;
  wake: number;
  sleep: number;
}

const firstFit = (gaps: Gap[], dur: number): Gap | null => gaps.find((g) => g.min >= dur) ?? null;
const byPriorityThenShort = (a: ShelfEntry, b: ShelfEntry) =>
  Number(!!b.fit) - Number(!!a.fit) || Number(b.row.priority) - Number(a.row.priority) || durOf(a.row) - durOf(b.row) || a.row.title.localeCompare(b.row.title);
const ORIGIN_GROUPS: { id: string; label: string; has: (o: ShelfOrigin) => boolean }[] = [
  { id: 'carried', label: 'Carried', has: (o) => o === 'carried' },
  { id: 'goal', label: 'Goal steps', has: (o) => o === 'goal' },
  { id: 'task', label: 'Tasks · no date', has: (o) => o === 'task' },
  { id: 'unsorted', label: 'Unsorted · from brain dump', has: (o) => o === 'unsorted' || o === 'manual' },
];

/** Group and sort the Shelf for one of the four sorts (§5.14): Fits today · Area · Oldest · Energy. Empty groups drop. */
export function arrangeShelf(rows: ShelfRow[], sort: 'fits' | 'area' | 'oldest' | 'energy', ctx: ArrangeCtx): ShelfView {
  const entries: ShelfEntry[] = rows.map((row) => ({ row, fit: firstFit(ctx.gaps, durOf(row)) }));
  const count = rows.length;
  const totalMin = rows.reduce((n, r) => n + (r.durationMin ?? 0), 0);
  const fitCount = entries.filter((e) => e.fit).length;
  let groups: ShelfGroup[] = [];
  if (sort === 'fits') {
    const next = ctx.gaps[0];
    const top = next ? entries.filter((e) => durOf(e.row) <= next.min) : [];
    if (next) groups.push({ id: 'next-gap', label: `Fits the ${hm(next.start)} gap`, entries: top.sort(byPriorityThenShort) });
    const rest = entries.filter((e) => !top.includes(e));
    for (const g of ORIGIN_GROUPS) groups.push({ id: g.id, label: g.label, entries: rest.filter((e) => g.has(e.row.origin)).sort(byPriorityThenShort) });
  } else if (sort === 'area') {
    for (const a of [...LIFE_AREAS, 'buffer' as const]) groups.push({ id: a, label: AREA_LABEL[a], entries: entries.filter((e) => e.row.area === a).sort(byPriorityThenShort) });
  } else if (sort === 'oldest') {
    groups.push({ id: 'oldest', label: 'Oldest first', entries: [...entries].sort((a, b) => a.row.since.localeCompare(b.row.since) || a.row.title.localeCompare(b.row.title)) });
  } else {
    const { peak } = peakAndDip(ctx.curve, ctx.wake, ctx.sleep);
    const heavy = entries.filter((e) => isHeavy(e.row.area, durOf(e.row)));
    groups.push({ id: 'heavy', label: `Heavy · best at your peak ${hm(peak.start)}–${hm(peak.end)}`, entries: heavy.sort((a, b) => durOf(b.row) - durOf(a.row) || a.row.title.localeCompare(b.row.title)) });
    groups.push({ id: 'light', label: 'Light · any energy', entries: entries.filter((e) => !heavy.includes(e)).sort(byPriorityThenShort) });
  }
  groups = groups.filter((g) => g.entries.length > 0);
  return { groups, count, totalMin, fitCount };
}

/** "11 unplaced · 4h 05m" */
export function shelfSummary(v: Pick<ShelfView, 'count' | 'totalMin'>): string {
  return v.count === 0 ? 'Nothing unplaced' : `${v.count} unplaced${v.totalMin > 0 ? ` · ${fmtDur(v.totalMin)}` : ''}`;
}

/** Put several items one after another into a gap (§5.15 "Place 3 items"): in order, skipping any that no longer fit. */
export function packIntoGap<T extends { id: string; dur: number }>(gap: { start: number; end: number }, items: T[]): { placed: { item: T; start: number; end: number }[]; left: T[] } {
  const placed: { item: T; start: number; end: number }[] = [];
  const left: T[] = [];
  let cur = gap.start;
  for (const it of items) {
    if (cur + it.dur <= gap.end) { placed.push({ item: it, start: cur, end: cur + it.dur }); cur += it.dur; }
    else left.push(it);
  }
  return { placed, left };
}

/** A brain dump: one Shelf line per non-empty line, list bullets ("- ", "* ", "• ", "1. ", "[ ] ") removed. */
export function splitDump(text: string): string[] {
  return text.split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•–]\s+|\d+[.)]\s+|\[[ xX]?\]\s*)/, '').trim())
    .filter((l) => l.length > 0);
}

/** Phone / peek sub-line: "fits 17:00 gap · Home" when it fits today, else the usual sub in lower case. */
export function rowSubShort(r: ShelfRow, fit: Gap | null, today: DateKey): string {
  return fit ? `fits ${hm(fit.start)} gap · ${AREA_LABEL[r.area]}` : rowSub(r, today).replace(/^./, (c) => c.toLowerCase());
}

/** Gap slots a single item can take (one per gap that fits), for the "Place in a gap" list. */
export function gapSlots(gaps: Gap[], dur: number): { gap: Gap; start: number; end: number }[] {
  return gaps.filter((g) => g.min >= dur).map((g) => ({ gap: g, start: g.start, end: g.start + dur }));
}
