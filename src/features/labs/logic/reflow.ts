// Reflow (§5.20): push every flexible block that hasn't started yet to after "now", keeping their order. Fixed blocks
// never move; nothing goes inside sleep; what no longer fits today spills to the next day with free capacity (at most
// 7 days ahead), and beyond that back to the Shelf. The result carries the original positions, so Undo is exact.
import type { DateKey } from '../../../lib/util/dates';
import { mergeSpans, snapUp, unionMinutes } from './time';

export interface ReflowItem {
  id: string;
  start: number;
  end: number;
  flexible: boolean;
  /** lived / running / done items are obstacles, never moved */
  started?: boolean;
  /** skipped items are ignored entirely */
  skipped?: boolean;
  title?: string;
}

export interface ReflowDay {
  date: DateKey;
  items: ReflowItem[];
  wake: number;
  sleep: number;
  capacityMin: number;
}

export interface ReflowInput {
  /** the day being reflowed */
  day: ReflowDay;
  /** minute from which flexible work may be placed (now, for today) */
  now: number;
  /** the following days, in order (up to 7 are used) */
  next: ReflowDay[];
}

export interface Move { id: string; title?: string; from: { date: DateKey; start: number; end: number }; to: { date: DateKey; start: number; end: number } }

export interface ReflowResult {
  /** flexible items that move later on the same day */
  moves: Move[];
  /** items that move to another day */
  spills: Move[];
  /** items that found no room within 7 days (go back to the Shelf) */
  toShelf: { id: string; title?: string; from: { date: DateKey; start: number; end: number } }[];
  fixedCount: number;
  movedCount: number;
  totalSpillMin: number;
  /** per spill day: how far over capacity it becomes (0 when it stays within) */
  overAfter: { date: DateKey; overMin: number }[];
  /** true when nothing would change */
  noop: boolean;
}

type Span = { start: number; end: number };

/** First start ≥ `from` where [start, start+dur) fits between obstacles and ends by `limit`. */
function firstFit(obstacles: Span[], from: number, dur: number, limit: number): number | null {
  let cur = snapUp(from);
  for (const o of mergeSpans(obstacles)) {
    if (o.end <= cur) continue;
    if (o.start >= cur + dur) break;
    cur = Math.max(cur, snapUp(o.end));
  }
  return cur + dur <= limit ? cur : null;
}

export function reflow(i: ReflowInput): ReflowResult {
  const day = i.day;
  const live = day.items.filter((x) => !x.skipped);
  const pending = live.filter((x) => x.flexible && !x.started && x.end > i.now).sort((a, b) => a.start - b.start);
  const obstacles: Span[] = live.filter((x) => !pending.includes(x)).map((x) => ({ start: x.start, end: x.end }));
  const fixedCount = live.filter((x) => !x.flexible).length;
  const moves: Move[] = [];
  const leftovers: ReflowItem[] = [];
  let cursor = Math.max(i.now, day.wake);
  for (const p of pending) {
    const dur = p.end - p.start;
    // keep it where it is if it already sits after the cursor without a clash
    const startAt = Math.max(p.start, cursor);
    const s = firstFit(obstacles, startAt, dur, day.sleep);
    if (s === null) { leftovers.push(p); continue; }
    if (s !== p.start) moves.push({ id: p.id, title: p.title, from: { date: day.date, start: p.start, end: p.end }, to: { date: day.date, start: s, end: s + dur } });
    obstacles.push({ start: s, end: s + dur });
    cursor = s + dur;
  }

  const spills: Move[] = [];
  const toShelf: ReflowResult['toShelf'] = [];
  const nextState = i.next.slice(0, 7).map((d) => ({
    d,
    obstacles: d.items.filter((x) => !x.skipped).map((x) => ({ start: x.start, end: x.end })) as Span[],
    planned: unionMinutes(d.items.filter((x) => !x.skipped)),
    cursor: d.wake,
    added: 0,
  }));
  for (const p of leftovers) {
    const dur = p.end - p.start;
    let placed = false;
    for (const st of nextState) {
      if (st.planned + dur > st.d.capacityMin) continue;
      const s = firstFit(st.obstacles, st.cursor, dur, st.d.sleep);
      if (s === null) continue;
      spills.push({ id: p.id, title: p.title, from: { date: day.date, start: p.start, end: p.end }, to: { date: st.d.date, start: s, end: s + dur } });
      st.obstacles.push({ start: s, end: s + dur });
      st.cursor = s + dur;
      st.planned += dur;
      st.added += dur;
      placed = true;
      break;
    }
    if (!placed) toShelf.push({ id: p.id, title: p.title, from: { date: day.date, start: p.start, end: p.end } });
  }
  const overAfter = nextState.filter((s) => s.added > 0).map((s) => ({ date: s.d.date, overMin: Math.max(0, s.planned - s.d.capacityMin) }));
  return {
    moves, spills, toShelf, fixedCount,
    movedCount: moves.length + spills.length + toShelf.length,
    totalSpillMin: spills.reduce((n, m) => n + (m.to.end - m.to.start), 0) + toShelf.reduce((n, m) => n + (m.from.end - m.from.start), 0),
    overAfter,
    noop: moves.length + spills.length + toShelf.length === 0,
  };
}

/** The inverse of a reflow: every moved item back to where it was (apply these to undo). */
export function undoMoves(r: ReflowResult): { id: string; to: { date: DateKey; start: number; end: number } }[] {
  return [...r.moves, ...r.spills].map((m) => ({ id: m.id, to: m.from })).concat(r.toShelf.map((m) => ({ id: m.id, to: m.from })));
}
