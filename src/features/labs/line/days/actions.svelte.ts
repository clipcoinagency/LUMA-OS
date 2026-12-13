// Line actions shared by the toolbar (LinePage), the grid (DaysView), the Inspector and the Day-zoom side list:
// zoom / paging with the anchor rules of DESIGN §8.2, placing Shelf entries, moving with Undo, the timer, Back to
// Shelf. All writes go through the store (Meridian placements; the only Life OS write is toggleDone on a task).
import { meridian } from '../../data/store.svelte';
import type { DateKey, MItem, ShelfItem, Zoom } from '../../types';
import { lbToast } from '../../ui/toast.svelte';
import { fmtDur, hm, weekdayShort } from '../../logic/time';
import { firstForDays, inView, stepAnchor } from './geometry';
import { viewport } from './viewport.svelte';

/** Live Line state the status bar reads (drag / resize sentences) and small UI signals. */
export const lineLive = $state({
  /** "Dragging X · Tue 17:00–17:20 · day becomes …" */
  drag: null as null | { title: string; date: DateKey; start: number; end: number; plannedMin: number; capacityMin: number; overlap: string | null },
  resize: null as null | { title: string; date: DateKey; start: number; end: number },
  /** bumped by E: the Inspector focuses its title / note field */
  editTick: 0,
  /** tablet: the user's own Days count (defaults to 5 landscape / 3 portrait) */
  tabletDays: null as number | null,
  /** phone / tablet: the Inspector sheet or drawer is open */
  inspectorOpen: false,
});

/** How many columns the Days zoom shows on this screen. */
export function daysShown(): number {
  if (viewport.form === 'phone') return 1;
  if (viewport.form === 'tablet') return lineLive.tabletDays ?? (viewport.portrait ? 3 : 5);
  return meridian.prefs.daysCount;
}
export function setDaysShown(n: number): void {
  const v = Math.min(14, Math.max(3, n));
  if (viewport.form === 'tablet') lineLive.tabletDays = v;
  else void meridian.setPrefs({ daysCount: v });
}

/** The date in focus: the selected block's day, else today if it is on screen, else the anchor. */
export function focusDate(): DateKey {
  const sel = meridian.selection ? meridian.item(meridian.selection) : null;
  if (sel) return sel.date;
  const n = meridian.zoom === 1 ? 1 : daysShown();
  if (meridian.zoom <= 2 && inView(meridian.today, meridian.anchor, n)) return meridian.today;
  return meridian.zoom <= 2 ? meridian.anchor : meridian.today.slice(0, 7) === meridian.anchor.slice(0, 7) ? meridian.today : meridian.anchor;
}

export function zoomTo(z: Zoom): void {
  if (z === meridian.zoom) return;
  const d = focusDate();
  const a = z === 2 ? firstForDays(d, daysShown()) : d;
  if (a !== meridian.anchor) meridian.setAnchor(a);
  meridian.setZoom(z);
}

export function goToday(): void {
  const t = meridian.today;
  meridian.setAnchor(meridian.zoom === 2 && viewport.form !== 'phone' ? firstForDays(t, daysShown()) : t);
}

export function page(dir: 1 | -1): void {
  const z = viewport.form === 'phone' && meridian.zoom === 2 ? 1 : meridian.zoom;
  meridian.setAnchor(stepAnchor(z, meridian.anchor, daysShown(), dir));
}

export function cycleLens(): void {
  const order = ['time', 'money', 'body', 'focus'] as const;
  void meridian.setPrefs({ lens: order[(order.indexOf(meridian.prefs.lens) + 1) % order.length]! });
}

// ---------------------------------------------------------------- placing and moving

type Entry = ReturnType<typeof meridian.shelfAll>[number];

/** A Shelf entry as something `meridian.place` understands: a Meridian Shelf item, or a Life OS task candidate. */
function placeTarget(e: Entry): { target: MItem | ShelfItem; itemId: string } | null {
  if (e.shelf) return { target: e.shelf, itemId: `shelf:${e.shelf.id}` };
  const id = e.taskItemId;
  if (!id?.startsWith('task:')) return null;
  const target: MItem = {
    id, sourceKind: 'task', sourceId: id.slice(5), title: e.title, area: e.area, date: meridian.today, start: null, end: null,
    allDay: false, flexible: true, movable: true, priority: e.priority,
  };
  return { target, itemId: id };
}

/** Find a Shelf entry by the id a drag payload carries (`sh_…` for Meridian items, `task:…` for task candidates). */
export function shelfEntry(id: string): Entry | undefined {
  return meridian.shelfAll().find((e) => e.id === id);
}

/** After a write: if the day went over, say so (the plan is never silently over, §5.13). */
function overNote(date: DateKey): string {
  const c = meridian.day(date).capacity;
  return c.over ? ` ${weekdayShort(date)} is over by ${fmtDur(c.overMin)} · R Reflow.` : '';
}

/** Place a Shelf entry on the Line, with a "Z Undo" toast. Returns the new Line item id (or null). */
export async function placeEntry(e: Entry, date: DateKey, start: number, end: number): Promise<string | null> {
  const t = placeTarget(e);
  if (!t) return null;
  const ok = await meridian.place(t.target, date, start, end);
  if (!ok) return null;
  lbToast.show(`Placed ${e.title} · ${weekdayShort(date)} ${hm(start)}.${overNote(date)}`, {
    label: 'Undo', run: async () => { const it = meridian.item(t.itemId); if (it) await meridian.unschedule(it); },
  });
  return t.itemId;
}

/** Move / resize a Line item with Undo. Life OS events stay where Life OS put them. */
export async function moveItem(it: MItem, date: DateKey, start: number, end: number, verb = 'Moved'): Promise<boolean> {
  if (!it.movable) { lbToast.show(`${it.title} belongs to Life OS; change it there.`); return false; }
  if (it.date === date && it.start === start && it.end === end) return true;
  const prev = { date: it.date, start: it.start, end: it.end };
  await meridian.move(it, date, start, end);
  lbToast.show(`${verb} ${it.title} · ${weekdayShort(date)} ${hm(start)}–${hm(end)}.${overNote(date)}`, {
    label: 'Undo', run: async () => {
      const cur = meridian.item(it.id);
      if (!cur) return;
      if (prev.start === null || prev.end === null) await meridian.unschedule(cur);
      else await meridian.move(cur, prev.date, prev.start, prev.end);
    },
  });
  return true;
}

/** Del: back to the Shelf (removes the Meridian placement). */
export async function backToShelf(it: MItem): Promise<void> {
  if (!it.placementId) { lbToast.show(it.movable ? `${it.title} keeps its Life OS date.` : `${it.title} belongs to Life OS; change it there.`); return; }
  const p = meridian.placements.find((x) => x.id === it.placementId);
  await meridian.unschedule(it);
  if (meridian.selection === it.id) meridian.select(null);
  lbToast.show(it.sourceKind === 'shelf' ? `${it.title} is back on the Shelf.` : `${it.title} is off the Line.`, p ? {
    label: 'Undo', run: async () => { const cur = meridian.item(it.id); const target = cur ?? (it.sourceKind === 'shelf' ? meridian.shelfItems.find((s) => s.id === it.sourceId) : it); if (target) await meridian.place(target, p.date, p.start, p.end); },
  } : undefined);
}

/** Space: start the timer on the item, or stop the running one. */
export async function toggleTimer(it: MItem | null): Promise<boolean> {
  const run = meridian.runningTimer;
  if (run && (!it || run.itemId === it.id)) { await meridian.stopTimer(); lbToast.show(`Stopped ${run.title}.`); return true; }
  if (!it) return false;
  await meridian.startTimer({ itemId: it.id, title: it.title, area: it.area });
  return true;
}

/** Life OS page for an item's source (Inspector "Linked" / "Open in Life OS"). */
export function lifeHref(it: MItem): string | null {
  switch (it.sourceKind) {
    case 'task': return '#/tasks';
    case 'event': return '#/calendar';
    case 'reminder': return '#/reminders';
    case 'routine': return '#/routines';
    case 'habit': return '#/habits';
    case 'bill': case 'payday': return '#/finance';
    case 'workout': return '#/wellness';
    case 'goal': return '#/goals';
    case 'note': case 'journal': return '#/notes';
    case 'focus': return '#/tasks';
    default: return null;
  }
}
export const SOURCE_LABEL: Record<MItem['sourceKind'], string> = {
  task: 'from Tasks', event: 'Life OS event', reminder: 'Life OS reminder', routine: 'Life OS routine', habit: 'Life OS habit', bill: 'Life OS bill',
  payday: 'Life OS income', workout: 'from Wellness', focus: 'focus session', note: 'from Notes', journal: 'from Journal', goal: 'goal step',
  shelf: 'from the Shelf', sample: 'sample',
};
