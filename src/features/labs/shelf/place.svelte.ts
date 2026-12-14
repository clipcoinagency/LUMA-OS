// Placing Shelf rows on the Line, and every other Shelf write (store side of shelf.ts).
//  - placeShelfId(): one entry point for every kind of Shelf row — a Meridian Shelf item, a Life OS task (no date or
//    overdue) or a goal's next step. Only Meridian placements are written; a goal step first becomes a Meridian Shelf
//    item. The Line's day columns call placeShelfPayload() from their drop handler for `kind: 'shelf'` payloads.
//  - rowsNow(): the live Shelf rows from the store.
//  - addLine(), addDump(), dropRow(), makeTaskRow(), placeMany(), unplaceToShelf(): the Shelf panel/page actions.
//    The only Life OS write here is makeTaskRow() (meridian.makeTask, the store's task writer; an explicit user action).
//  - keyPlace: keyboard placement (DESIGN §8.7). Enter on a Shelf row starts it; ←/→ day, ↑/↓ 15 min, Shift+↑/↓ 1 h,
//    Enter places, Esc cancels. While it runs it publishes the landing through labsDnd (active/hint/overId) so a day
//    column draws the landing shadow exactly as for a pointer drag, and it speaks the target for screen readers.
import { addDays, type DateKey } from '../../../lib/util/dates';
import { meridian } from '../data/store.svelte';
import { labsDnd, type DragPayload, type DropHint } from '../dnd.svelte';
import { labsKeys } from '../keys.svelte';
import { lbToast } from '../ui/toast.svelte';
import type { MItem, ShelfItem } from '../types';
import { withExtra } from '../logic/capacity';
import { firstSlot, type Gap } from '../logic/gaps';
import { parseLine } from '../logic/parse';
import { clamp, fmtDayShort, fmtDur, hm, snap, weekdayLong, weekdayShort } from '../logic/time';
import { buildShelfRows, durOf, goalShelfId, packIntoGap, splitDump, type ShelfRow } from './shelf';

/** Every row on the Shelf right now (reactive when read inside a component). */
export function rowsNow(): ShelfRow[] {
  return buildShelfRows({ mine: meridian.shelfItems, placements: meridian.placements, tasks: meridian.life?.shelf ?? [], goals: meridian.life?.goals ?? [], today: meridian.today });
}

/** How many rows are on the Shelf (the app bar count). */
export const shelfCount = (): number => rowsNow().length;

/** Goal steps being filed into the Meridian Shelf right now (a drag files it the moment it lifts). */
const filing = new Map<string, Promise<ShelfItem | null>>();

/** File a goal's next step into the Meridian Shelf (idempotent). Returns the Meridian Shelf item. */
export function fileGoalStep(r: ShelfRow, extra: Partial<ShelfItem> = {}): Promise<ShelfItem | null> {
  if (!r.goal) return Promise.resolve(null);
  const sid = goalShelfId(r.goal.goalId, r.goal.milestoneId);
  const have = meridian.shelfItems.find((s) => s.id === sid);
  if (have) return Promise.resolve(have);
  const pending = filing.get(sid);
  if (pending) return pending;
  const p = meridian.addShelf(r.title, { id: sid, group: 'goal', area: r.area, raw: r.title, title: r.title, ...extra }).finally(() => filing.delete(sid));
  filing.set(sid, p);
  return p;
}

/** A Life OS task row as the MItem meridian.place() takes. */
function taskTarget(id: string): MItem | null {
  const t = meridian.life?.shelf.find((x) => x.itemId === id);
  if (!t) return null;
  return {
    id, sourceKind: 'task', sourceId: t.taskId, title: t.title, area: t.area, date: meridian.today, start: null, end: null, allDay: false,
    flexible: true, movable: true, priority: t.priority, estimateMin: t.durationMin,
  };
}

/** Resolve a row id to what meridian.place() takes. A goal step is filed into the Meridian Shelf first. */
async function targetFor(id: string): Promise<MItem | ShelfItem | null> {
  if (id.startsWith('task:')) return taskTarget(id);
  if (id.startsWith('goal:')) {
    const row = rowsNow().find((r) => r.id === id);
    return row ? fileGoalStep(row) : null;
  }
  const pending = filing.get(id);
  if (pending) return pending;
  return meridian.shelfItems.find((s) => s.id === id) ?? null;
}

/** The Line item id a Shelf row becomes once placed. */
const lineIdOf = (t: MItem | ShelfItem): string => ('sourceKind' in t ? t.id : `shelf:${t.id}`);

/** " · Thu is over by 55m" when the day went over (the plan is never silently over, §5.13). */
function overNote(date: DateKey): string {
  const c = meridian.day(date).capacity;
  return c.over ? ` · ${weekdayShort(date)} is over by ${fmtDur(c.overMin)} · R Reflow` : '';
}

/** Place a Shelf row (any kind) at date/start–end. Shows the "Placed … · Z Undo" toast. Returns false if it can't. */
export async function placeShelfId(id: string, date: DateKey, start: number, end: number, opts: { quiet?: boolean } = {}): Promise<boolean> {
  const t = await targetFor(id);
  if (!t) return false;
  const ok = await meridian.place(t, date, start, end);
  if (ok && !opts.quiet) {
    const lineId = lineIdOf(t);
    lbToast.show(`Placed ${t.title} · ${weekdayShort(date)} ${hm(start)}${overNote(date)}`, {
      label: 'Undo', run: async () => { const it = meridian.item(lineId); if (it) await meridian.unschedule(it); },
    });
  }
  return ok;
}

/** For the Line's drop handlers: place a `kind: 'shelf'` payload at a time hint. */
export async function placeShelfPayload(p: DragPayload, hint: DropHint): Promise<boolean> {
  if (p.kind !== 'shelf' || hint.kind !== 'time') return false;
  return placeShelfId(p.shelfId, hint.date, hint.start, hint.end);
}

/** The drag payload for a row. A goal step is filed into the Meridian Shelf as it lifts, so any drop handler that
 *  looks rows up by id (meridian.shelfAll()) finds it. */
export function payloadFor(r: ShelfRow): DragPayload {
  if (r.kind === 'goal' && r.goal) {
    void fileGoalStep(r);
    return { kind: 'shelf', shelfId: goalShelfId(r.goal.goalId, r.goal.milestoneId), title: r.title, area: r.area, durationMin: durOf(r) };
  }
  return { kind: 'shelf', shelfId: r.id, title: r.title, area: r.area, durationMin: durOf(r) };
}

/** Is this row the one being lifted (pointer drag or keyboard placement)? */
export function isLifted(r: ShelfRow): boolean {
  const a = labsDnd.active;
  if (!a || a.kind !== 'shelf') return false;
  return a.shelfId === r.id || (!!r.goal && a.shelfId === goalShelfId(r.goal.goalId, r.goal.milestoneId));
}

/** "Lifted · placing on Tue 17:00" (or "Lifted" while not over a day). */
export function liftedLabel(): string {
  const h = labsDnd.hint;
  return h && h.kind === 'time' ? `Lifted · placing on ${weekdayShort(h.date)} ${hm(h.start)}` : 'Lifted';
}

/** Where a row can go first: today's first gap that fits, else the next 7 days, else tomorrow at wake. */
export function firstPlaceFor(dur: number): { date: DateKey; start: number } {
  for (let k = 0; k <= 7; k++) {
    const d = addDays(meridian.today, k);
    const s = firstSlot(meridian.day(d).gaps, dur);
    if (s) return { date: d, start: s.start };
  }
  return { date: addDays(meridian.today, 1), start: meridian.prefs.wakeMin };
}

/** Place a row at its first free slot (the "Place" button when no gap was picked). */
export async function placeFirst(r: ShelfRow): Promise<boolean> {
  const f = firstPlaceFor(durOf(r));
  return placeShelfId(r.id, f.date, f.start, f.start + durOf(r));
}

/** Several rows into one gap, one after another (§5.15 "Place 3 items"). One toast, one Undo for all. */
export async function placeMany(rows: ShelfRow[], date: DateKey, gap: { start: number; end: number }): Promise<number> {
  const { placed, left } = packIntoGap(gap, rows.map((r) => ({ id: r.id, dur: durOf(r), r })));
  const ids: string[] = [];
  for (const p of placed) {
    const t = await targetFor(p.item.id);
    if (t && await meridian.place(t, date, p.start, p.end)) ids.push(lineIdOf(t));
  }
  if (ids.length) {
    const rest = left.length ? ` · ${left.length} did not fit` : '';
    lbToast.show(`Placed ${ids.length} ${ids.length === 1 ? 'item' : 'items'} · ${weekdayShort(date)} ${hm(gap.start)}${rest}${overNote(date)}`, {
      label: 'Undo', run: async () => { for (const id of ids) { const it = meridian.item(id); if (it) await meridian.unschedule(it); } },
    });
  }
  return ids.length;
}

/** The Shelf add line (§5.14): files to the Shelf, unless the text has a time — then it is placed there too. */
export async function addLine(raw: string): Promise<string | null> {
  const p = parseLine(raw, { today: meridian.today });
  if (!p.title) return null;
  const s = await meridian.addShelf(raw, { group: 'manual' });
  if (!s) return null;
  if (p.date && p.start !== null) {
    const end = p.end ?? p.start + (p.durationMin ?? 30);
    await meridian.place(s, p.date, p.start, end);
    const id = `shelf:${s.id}`;
    lbToast.show(`Placed ${s.title} · ${weekdayShort(p.date)} ${hm(p.start)}${overNote(p.date)}`, {
      label: 'Undo', run: async () => { const it = meridian.item(id); if (it) await meridian.unschedule(it); },
    });
    return `Placed ${s.title} on ${fmtDayShort(p.date)} at ${hm(p.start)}.`;
  }
  return `${s.title} is on the Shelf.`;
}

/** The Shelf page's brain dump: every line becomes an unsorted Shelf row (nothing goes to Life OS). */
export async function addDump(text: string): Promise<number> {
  const lines = splitDump(text);
  const ids: string[] = [];
  for (const l of lines) { const s = await meridian.addShelf(l, { group: 'unsorted' }); if (s) ids.push(s.id); }
  if (ids.length) {
    lbToast.show(`${ids.length} ${ids.length === 1 ? 'line' : 'lines'} on the Shelf, unsorted.`, {
      label: 'Undo', run: async () => { for (const id of ids) await meridian.updateShelf(id, { dropped: true }); },
    });
  }
  return ids.length;
}

/** Drop a row from the Shelf. A Life OS task can't be dropped here (it stays open in Life OS). */
export async function dropRow(r: ShelfRow): Promise<boolean> {
  if (r.kind === 'task') { lbToast.show(`${r.title} is a Life OS task; close or delete it in Tasks.`); return false; }
  if (r.kind === 'goal') {
    const s = await fileGoalStep(r);
    if (!s) return false;
    await meridian.updateShelf(s.id, { dropped: true });
    lbToast.show(`Hid “${r.title}” from the Shelf. The goal step stays in Life OS.`, { label: 'Undo', run: () => meridian.updateShelf(s.id, { dropped: false }) });
    return true;
  }
  await meridian.dropShelf(r.id);
  return true;
}

/** "Make task": file a Meridian Shelf row into Life OS Tasks (explicit user action, via meridian.makeTask). */
export async function makeTaskRow(r: ShelfRow, due: DateKey | null = null): Promise<boolean> {
  if (r.kind === 'task') return false;
  if (r.sample || r.shelf?.sample) { lbToast.show('Sample rows stay in Meridian; nothing from the sample week goes to Life OS.'); return false; }
  const s = r.kind === 'goal' ? await fileGoalStep(r) : r.shelf ?? null;
  if (!s) return false;
  await meridian.makeTask(s, due);
  lbToast.show(`Filed into Life OS Tasks: ${s.title}${due ? ` · due ${fmtDayShort(due)}` : ''}.`);
  return true;
}

/** A Line item dropped on the Shelf: take it off the Line (back to the Shelf for Shelf items). */
export async function unplaceToShelf(itemId: string): Promise<void> {
  const it = meridian.item(itemId);
  if (!it) return;
  if (!it.placementId) { lbToast.show(it.movable ? `${it.title} keeps its Life OS date.` : `${it.title} belongs to Life OS; change it there.`); return; }
  const p = meridian.placements.find((x) => x.id === it.placementId);
  await meridian.unschedule(it);
  lbToast.show(it.sourceKind === 'shelf' ? `${it.title} is back on the Shelf.` : `${it.title} is off the Line.`, p ? {
    label: 'Undo', run: async () => {
      const target = meridian.item(it.id) ?? (it.sourceKind === 'shelf' ? meridian.shelfItems.find((s) => s.id === it.sourceId) : it);
      if (target) await meridian.place(target, p.date, p.start, p.end);
    },
  } : undefined);
}

/** Today's gaps from now (for the "Place in a gap" lists). */
export const todayGaps = (): Gap[] => meridian.day(meridian.today).gaps;

class KeyPlace {
  row = $state<ShelfRow | null>(null);
  date = $state<DateKey>('' as DateKey);
  start = $state(0);
  private off: (() => void) | null = null;

  get dur(): number { return this.row ? durOf(this.row) : 0; }
  get end(): number { return this.start + this.dur; }
  /** "day becomes 7h 30m of 8h 05m" */
  get after(): { plannedMin: number; capacityMin: number; overMin: number } {
    const c = meridian.day(this.date).capacity;
    return withExtra(c, this.dur);
  }
  /** One sentence for the row and for screen readers. */
  get sentence(): string {
    if (!this.row) return '';
    const a = this.after;
    return `${this.row.title}, ${weekdayLong(this.date)} ${hm(this.start)} to ${hm(this.end)}, day becomes ${fmtDur(a.plannedMin)} of ${fmtDur(a.capacityMin)}${a.overMin > 0 ? `, over by ${fmtDur(a.overMin)}` : ''}`;
  }
  get short(): string { return this.row ? `${fmtDayShort(this.date)} ${hm(this.start)}–${hm(this.end)}` : ''; }

  begin(r: ShelfRow): void {
    this.cancel();
    const f = firstPlaceFor(durOf(r));
    this.row = r; this.date = f.date; this.start = f.start;
    if (f.date < meridian.anchor || f.date > addDays(meridian.anchor, 13)) meridian.setAnchor(f.date);
    this.publish();
    this.off = labsKeys.register([
      { key: 'ArrowLeft', run: () => this.shiftDay(-1) },
      { key: 'ArrowRight', run: () => this.shiftDay(1) },
      { key: 'ArrowUp', shift: false, run: () => this.nudge(-15) },
      { key: 'ArrowDown', shift: false, run: () => this.nudge(15) },
      { key: 'ArrowUp', shift: true, run: () => this.nudge(-60) },
      { key: 'ArrowDown', shift: true, run: () => this.nudge(60) },
      { key: 'Enter', label: 'Place here', run: () => { void this.commit(); } },
      { key: 'Escape', allowInInput: true, label: 'Cancel placing', run: () => this.cancel() },
    ]);
  }
  private shiftDay(n: number): void {
    const d = addDays(this.date, n);
    if (d < meridian.today) return;
    this.date = d;
    void meridian.ensureRange(d, d);
    if (d === meridian.today && this.start < meridian.nowMin) this.start = snap(Math.ceil(meridian.nowMin / 15) * 15);
    this.publish();
  }
  private nudge(m: number): void {
    const lo = this.date === meridian.today ? Math.ceil(meridian.nowMin / 15) * 15 : 0;
    this.start = clamp(this.start + m, lo, 1440 - this.dur);
    this.publish();
  }
  private publish(): void {
    if (!this.row) return;
    labsDnd.active = payloadFor(this.row);
    labsDnd.hint = { kind: 'time', date: this.date, start: this.start, end: this.end, over: this.after.overMin > 0 };
    labsDnd.overId = `day:${this.date}`;
  }
  async commit(): Promise<void> {
    const r = this.row;
    if (!r) return;
    const { date, start, end } = this;
    this.cancel();
    await placeShelfId(r.id, date, start, end);
  }
  cancel(): void {
    this.off?.(); this.off = null;
    if (this.row) labsDnd.cancel();
    this.row = null;
  }
}

export const keyPlace = new KeyPlace();
