// Applying carried decisions (DESIGN §5.26 "Carried decisions", week "Carry into next week"). Every write goes through
// the Meridian store; none of them changes a Life OS record (Life OS events, bills and routines are never carried, and
// a Life OS task is only ever re-placed or flagged in Meridian — its own date stays as Life OS has it).
//   Tomorrow → placed on the target day (its own time if free there, else the first gap that fits)
//   Shelf    → a Meridian Shelf item goes back to the Shelf (group "carried"); a Life OS task loses its Meridian
//              placement, so it shows on the Shelf as carried once its date has passed; anything else (sample items)
//              becomes a carried Shelf item and is marked skipped on this day
//   Drop     → a Meridian Shelf item is dropped; anything else is marked skipped here (a task stays open in Life OS)
// Rows still ahead (their time has not come yet) are never shelved or marked skipped: they move only to the target day.
// An item that already has a Shelf row carried from it never gets a second one.
import type { DateKey } from '../types';
import { meridian } from '../data/store.svelte';
import { landingSlot, type CarryChoice, type CarryRow } from './close';

export async function applyCarry(rows: CarryRow[], choices: Map<string, CarryChoice>, target: DateKey): Promise<{ tomorrow: number; shelf: number; drop: number }> {
  const n = { tomorrow: 0, shelf: 0, drop: 0 };
  for (const r of rows) {
    const c = choices.get(r.item.id) ?? 'shelf';
    const it = meridian.item(r.item.id) ?? r.item;
    const isShelf = it.sourceKind === 'shelf';
    if (c === 'tomorrow') {
      const t = meridian.day(target);
      const slot = landingSlot(it, r.durMin, t.gaps, meridian.prefs.wakeMin);
      const ok = await meridian.move(it, target, slot.start, slot.end);
      if (ok) { n.tomorrow++; continue; }
    }
    // still ahead: it may move to the target day, but it is never shelved, dropped or marked skipped
    if (r.why === 'ahead') continue;
    if (c === 'shelf' || c === 'tomorrow') {
      if (isShelf) {
        await meridian.unschedule(it);
        await meridian.updateShelf(it.sourceId, { group: 'carried' });
      } else if (it.sourceKind === 'task') {
        if (it.placementId) await meridian.unschedule(it);
      } else {
        if (!meridian.shelf.some((s) => s.from === it.id)) await meridian.addShelf(it.title, { title: it.title, area: it.area, durationMin: r.durMin, group: 'carried', sample: it.sample, from: it.id });
        await meridian.setSkipped(it, true);
      }
      n.shelf++;
      continue;
    }
    if (isShelf) { await meridian.unschedule(it); await meridian.dropShelf(it.sourceId); }
    else await meridian.setSkipped(it, true);
    n.drop++;
  }
  return n;
}
