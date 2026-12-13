// Placing Shelf rows on the Line (store side of shelf.ts).
//  - placeShelfId(): one entry point for every kind of Shelf row — a Meridian Shelf item, a Life OS task (no date or
//    overdue) or a goal's next step. Only Meridian placements are written; a goal step first becomes a Meridian Shelf
//    item. The Line's day columns call placeShelfPayload() from their drop handler for `kind: 'shelf'` payloads.
//  - rowsNow(): the live Shelf rows from the store.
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
import { firstSlot } from '../logic/gaps';
import { clamp, fmtDayShort, fmtDur, hm, snap, weekdayLong, weekdayShort } from '../logic/time';
import { buildShelfRows, durOf, goalShelfId, type ShelfRow } from './shelf';

/** Every row on the Shelf right now (reactive when read inside a component). */
export function rowsNow(): ShelfRow[] {
  return buildShelfRows({ mine: meridian.shelfItems, placements: meridian.placements, tasks: meridian.life?.shelf ?? [], goals: meridian.life?.goals ?? [], today: meridian.today });
}

/** How many rows are on the Shelf (the app bar count). */
export const shelfCount = (): number => rowsNow().length;

/** Resolve a row id to what meridian.place() takes. A goal step is filed into the Meridian Shelf first. */
async function targetFor(id: string): Promise<MItem | ShelfItem | null> {
  if (id.startsWith('task:')) {
    const t = meridian.life?.shelf.find((x) => x.itemId === id);
    if (!t) return null;
    return {
      id, sourceKind: 'task', sourceId: t.taskId, title: t.title, area: t.area, date: meridian.today, start: null, end: null, allDay: false,
      flexible: true, movable: true, priority: t.priority, estimateMin: t.durationMin,
    };
  }
  if (id.startsWith('goal:')) {
    const [, goalId, milestoneId] = id.split(':');
    const row = rowsNow().find((r) => r.id === id);
    if (!row || !goalId || !milestoneId) return null;
    const sid = goalShelfId(goalId, milestoneId);
    return meridian.shelfItems.find((s) => s.id === sid)
      ?? await meridian.addShelf(row.title, { id: sid, group: 'goal', area: row.area, raw: row.title, title: row.title });
  }
  return meridian.shelfItems.find((s) => s.id === id) ?? null;
}

/** Place a Shelf row (any kind) at date/start–end. Shows the "Placed … · Z Undo" toast. Returns false if it can't. */
export async function placeShelfId(id: string, date: DateKey, start: number, end: number, opts: { quiet?: boolean } = {}): Promise<boolean> {
  const t = await targetFor(id);
  if (!t) return false;
  const ok = await meridian.place(t, date, start, end);
  if (ok && !opts.quiet) {
    const placed = meridian.item('sourceKind' in t ? t.id : `shelf:${t.id}`);
    const d = meridian.day(date).capacity;
    const over = d.over ? ` · ${weekdayShort(date)} is over by ${fmtDur(d.overMin)}` : '';
    lbToast.show(`Placed ${t.title} · ${weekdayShort(date)} ${hm(start)}${over}`, placed ? { label: 'Undo', run: () => meridian.unschedule(placed) } : undefined);
  }
  return ok;
}

/** For the Line's drop handlers: place a `kind: 'shelf'` payload at a time hint. */
export async function placeShelfPayload(p: DragPayload, hint: DropHint): Promise<boolean> {
  if (p.kind !== 'shelf' || hint.kind !== 'time') return false;
  return placeShelfId(p.shelfId, hint.date, hint.start, hint.end);
}

export function payloadFor(r: ShelfRow): DragPayload {
  return { kind: 'shelf', shelfId: r.id, title: r.title, area: r.area, durationMin: durOf(r) };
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
