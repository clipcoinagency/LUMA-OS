// The timer controller: what Space does anywhere in Meridian (§7) and what the pill offers. Writes only Meridian
// timer sessions (meridian.startTimer / stopTimer), which are lived time. Pages may call toggleTimer() from their own
// Space binding; TimerPill registers a fallback Space binding while Meridian is mounted.
import { meridian } from '../data/store.svelte';
import { lbToast } from '../ui/toast.svelte';
import type { MItem } from '../types';
import { fmtDur } from '../logic/time';
import { blockNow, timerAction, type TimerTarget } from './timer';

const asTarget = (i: MItem): TimerTarget => ({ itemId: i.id, title: i.title, area: i.area, sample: i.sample });

/** The selected item (when it can be timed: a timed item today or an untimed thing). */
export function selectedTarget(): TimerTarget | null {
  const id = meridian.selection;
  const it = id ? meridian.item(id) : undefined;
  return it ? asTarget(it) : null;
}

/** The block in service now by today's plan. */
export function nowTarget(): TimerTarget | null {
  const b = blockNow(meridian.day(meridian.today).blocks, meridian.nowMin);
  return b ? asTarget(b.item) : null;
}

export function currentAction() {
  const r = meridian.runningTimer;
  return timerAction({ running: !!r, runningItemId: r?.itemId, selected: selectedTarget(), now: nowTarget() });
}

export async function startOn(t: TimerTarget): Promise<void> {
  const had = meridian.runningTimer;
  await meridian.startTimer(t);
  lbToast.show(had ? `Switched the timer to ${t.title}.` : `Timer started: ${t.title}.`);
}

export async function stopTimer(): Promise<void> {
  const r = meridian.runningTimer;
  if (!r) return;
  await meridian.stopTimer();
  const min = Math.max(0, Math.round((Date.now() - Date.parse(r.startedAt)) / 60000));
  lbToast.show(`Stopped ${r.title} · ${fmtDur(min)} lived.`);
}

/** Space: start / switch / stop. Returns false when there is nothing to do (so the key can fall through). */
export function toggleTimer(): boolean {
  const a = currentAction();
  if (a.kind === 'stop') { void stopTimer(); return true; }
  if (a.kind === 'start') { void startOn(a.target); return true; }
  return false;
}
