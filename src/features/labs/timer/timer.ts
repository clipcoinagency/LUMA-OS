// Timer pill logic (DESIGN §5.21). Pure: the clock face and what Space should do.
import type { DayBlock } from '../logic/day';

/** "0:50:12" — the one place a duration is shown as a clock (§4). */
export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Spoken form for screen readers: "50 minutes 12 seconds". */
export function spokenClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', `${m} minute${m === 1 ? '' : 's'}`].filter(Boolean).join(' ');
}

export const elapsedSec = (startedAtIso: string, nowMs: number): number => Math.max(0, (nowMs - Date.parse(startedAtIso)) / 1000);

export interface TimerTarget { itemId: string; title: string; area: DayBlock['item']['area']; sample?: boolean }

/** The block in service by the plan right now (start ≤ now < end) that isn't lived yet — the default thing to time. */
export function blockNow(blocks: DayBlock[], nowMin: number): DayBlock | null {
  return blocks.find((b) => b.start <= nowMin && nowMin < b.end && (b.state === 'ahead-fixed' || b.state === 'ahead-flexible' || b.state === 'running') && b.item.area !== 'buffer') ?? null;
}

export type TimerAction = { kind: 'stop' } | { kind: 'start'; target: TimerTarget } | { kind: 'none' };

/** What Space does (§7): stop the running timer when it's on the selection (or nothing else is selected); otherwise
 *  start on the selected block (switching), or on the block in service now. */
export function timerAction(i: { runningItemId: string | null | undefined; running: boolean; selected: TimerTarget | null; now: TimerTarget | null }): TimerAction {
  if (i.running && (!i.selected || i.selected.itemId === i.runningItemId)) return { kind: 'stop' };
  if (i.selected) return { kind: 'start', target: i.selected };
  if (!i.running && i.now) return { kind: 'start', target: i.now };
  return { kind: 'none' };
}
