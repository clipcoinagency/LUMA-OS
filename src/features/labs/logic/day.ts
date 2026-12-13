// The day model: one function that turns a day's items + lived spans + plan snapshot into what every Meridian view
// draws (block states §5.9, capacity §5.13, gaps §5.10, plan brackets §5.9, departures §5.6). Pure.
import type { DateKey } from '../../../lib/util/dates';
import type { LifeStatus, LivedSpan, MItem, PlanSnapshot } from '../types';
import { capacity, type Capacity } from './capacity';
import { diffPlan, DRIFT_MIN, type DiffResult } from './diff';
import { freeGaps, type Gap } from './gaps';

export type BlockState =
  | 'lived'          // printed: it happened (timer, tick, routine, workout — or a fixed event whose time has passed)
  | 'running'        // in service now
  | 'ahead-fixed'
  | 'ahead-flexible'
  | 'buffer'
  | 'skipped'        // explicitly skipped
  | 'missed';        // its time passed with no sign it happened (not explicitly skipped)

export interface DayBlock {
  item: MItem;
  state: BlockState;
  /** the interval drawn: the lived interval for lived/running items (extending past plan when it overran), else planned */
  start: number;
  end: number;
  lived: { start: number; end: number } | null;
  /** 0–1: how much of a running block is lived (for the split fill) */
  progress: number;
  /** start drift against the plan snapshot (≥ 5 minutes), else null — the drift chip */
  drift: number | null;
  /** end overrun against plan (≥ 5), else null — "+45" */
  overrun: number | null;
  /** planned interval to draw as a course bracket (only where it matters, §5.9), else null */
  bracket: { start: number; end: number } | null;
  /** added after the plan was set (gets the small "new" tick) */
  added: boolean;
  /** day is closed → pressed colours */
  pressed: boolean;
  /** true when "lived" is assumed (a fixed Life OS event whose time passed) rather than recorded */
  assumed: boolean;
}

export interface DayInput {
  date: DateKey;
  today: DateKey;
  /** minutes now (only used when date === today) */
  nowMin: number;
  items: MItem[];
  lived: LivedSpan[];
  snapshot: PlanSnapshot | null;
  baseCapacityMin: number;
  status?: LifeStatus;
  wake: number;
  sleep: number;
  closed?: boolean;
}

export interface DayModel {
  date: DateKey;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  closed: boolean;
  /** timed blocks, sorted by start */
  blocks: DayBlock[];
  /** untimed things that day: all-day events, tasks due with no time, bills, reminders without a time */
  untimed: MItem[];
  /** lived time that belongs to no item (a free timer) */
  unplanned: LivedSpan[];
  capacity: Capacity;
  gaps: Gap[];
  diff: DiffResult;
  /** the block in service now, and the next one to start (today only) */
  running: DayBlock | null;
  next: DayBlock | null;
  /** count of skipped / missed blocks */
  skippedCount: number;
}

export function buildDay(i: DayInput): DayModel {
  const isToday = i.date === i.today, isPast = i.date < i.today, isFuture = i.date > i.today;
  const now = isToday ? i.nowMin : isPast ? Infinity : -Infinity;
  const timed = i.items.filter((x) => !x.allDay && x.start !== null && x.end !== null && x.end > x.start);
  const untimed = i.items.filter((x) => !timed.includes(x));
  const livedByItem = new Map<string, LivedSpan[]>();
  const unplanned: LivedSpan[] = [];
  for (const l of i.lived) {
    if (l.date !== i.date) continue;
    if (l.itemId && timed.some((t) => t.id === l.itemId)) (livedByItem.get(l.itemId) ?? livedByItem.set(l.itemId, []).get(l.itemId)!).push(l);
    else unplanned.push(l);
  }
  const plan = new Map((i.snapshot?.items ?? []).map((p) => [p.itemId, p]));
  const closed = !!i.closed;

  const blocks: DayBlock[] = timed.map((it) => {
    const spans = livedByItem.get(it.id) ?? [];
    const lv = spans.length ? { start: Math.min(...spans.map((s) => s.start)), end: Math.max(...spans.map((s) => s.end ?? (isToday ? i.nowMin : s.start))) } : null;
    const runningSpan = isToday && spans.some((s) => s.end === null);
    let state: BlockState;
    let assumed = false;
    if (it.area === 'buffer') state = 'buffer';
    else if (lv && runningSpan) state = 'running';
    else if (lv) state = 'lived';
    else if (it.done) state = 'lived';
    else if (it.end! <= now) {
      if (!it.flexible && !it.movable && it.sourceKind !== 'task') { state = 'lived'; assumed = true; }
      else state = 'missed';
    } else state = it.flexible ? 'ahead-flexible' : 'ahead-fixed';
    // explicit skip wins over everything but real lived time
    if (!lv && skippedFlag(it)) state = 'skipped';
    const p = plan.get(it.id);
    const start = lv ? lv.start : it.start!;
    const end = lv ? Math.max(lv.end, state === 'running' ? it.end! : lv.end) : it.end!;
    const drift = p && lv && Math.abs(lv.start - p.start) >= DRIFT_MIN ? lv.start - p.start : null;
    const overrun = p && lv && !runningSpan && lv.end - p.end >= DRIFT_MIN ? lv.end - p.end : lv && runningSpan && i.nowMin - it.end! >= DRIFT_MIN ? i.nowMin - it.end! : null;
    const movedAfterPlan = !!p && !lv && (Math.abs(p.start - it.start!) >= DRIFT_MIN || Math.abs(p.end - it.end!) >= DRIFT_MIN);
    const bracket = p && (drift !== null || overrun !== null || state === 'skipped' || state === 'missed' || movedAfterPlan) ? { start: p.start, end: p.end } : null;
    const progress = state === 'running' ? Math.min(1, Math.max(0, (i.nowMin - start) / Math.max(1, end - start))) : state === 'lived' ? 1 : 0;
    return { item: it, state, start, end, lived: lv, progress, drift, overrun, bracket, added: !!i.snapshot && !p, pressed: closed && (state === 'lived' || state === 'buffer'), assumed };
  }).sort((a, b) => a.start - b.start || a.end - b.end);

  const cap = capacity({
    items: timed.map((t) => ({ start: t.start, end: t.end, buffer: t.area === 'buffer', skipped: skippedFlag(t), flexible: t.flexible })),
    lived: [...i.lived.filter((l) => l.date === i.date)],
    baseMin: i.baseCapacityMin,
    status: i.status,
    nowMin: isToday ? i.nowMin : null,
    past: isPast,
  });
  const gaps = isPast ? [] : freeGaps({ busy: timed.map((t) => ({ start: t.start, end: t.end, skipped: skippedFlag(t) })), wake: i.wake, sleep: i.sleep, from: isToday ? i.nowMin : null });
  const diff = diffPlan({
    date: i.date,
    plan: i.snapshot?.items ?? null,
    lived: i.lived.filter((l) => l.date === i.date).map((l) => ({ itemId: l.itemId, start: l.start, end: l.end })),
    current: i.items.map((c) => ({ id: c.id, date: c.date, start: c.start, end: c.end, done: c.done, skipped: skippedFlag(c), title: c.title, area: c.area })),
    now,
  });
  const running = isToday ? blocks.find((b) => b.state === 'running') ?? null : null;
  const next = isToday ? blocks.find((b) => (b.state === 'ahead-fixed' || b.state === 'ahead-flexible') && b.start >= i.nowMin) ?? null : null;
  return {
    date: i.date, isToday, isPast, isFuture, closed, blocks, untimed, unplanned, capacity: cap, gaps, diff, running, next,
    skippedCount: blocks.filter((b) => b.state === 'skipped' || b.state === 'missed').length,
  };
}

const skippedFlag = (it: MItem): boolean => it.skipped === true;

/** Departures window (§5.6): the last `past` departed rows, the in-service row, then at least `min` upcoming rows. */
export function departuresWindow(blocks: DayBlock[], nowMin: number, opts: { past?: number; min?: number } = {}): DayBlock[] {
  const pastN = opts.past ?? 2, minN = opts.min ?? 6;
  const departed = blocks.filter((b) => b.end <= nowMin && b.state !== 'running');
  const running = blocks.filter((b) => b.state === 'running');
  const ahead = blocks.filter((b) => b.end > nowMin && b.state !== 'running');
  return [...departed.slice(-pastN), ...running, ...ahead.slice(0, Math.max(minN, ahead.length))];
}
