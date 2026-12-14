// Lifting Shelf rows into a labsDnd drag (DESIGN §8.6 desktop, §6.3 phone, §8.9 touch).
//  - Mouse and pen: a press that moves 4 px lifts (same threshold as dnd.svelte.ts `draggable`), so clicks still click.
//  - Touch: a 350 ms long-press lifts. Unlike `draggable` (touch-action: none, which would stop the list from
//    scrolling), rows keep native vertical scrolling: a finger that moves more than 8 px before the timer fires is a
//    scroll, not a lift. Once lifted, a non-passive touchmove listener stops the page from panning, so the drag keeps
//    receiving pointer events until labsDnd finishes it.
import { DRAG_THRESHOLD, labsDnd, type DragPayload } from '../dnd.svelte';

export const LONG_PRESS_MS = 350;
const SCROLL_SLOP = 8;

export interface LiftParams {
  payload: () => DragPayload;
  /** called as the row lifts (touch: after the long-press) */
  onlift?: (touch: boolean) => void;
  disabled?: boolean;
}

export function liftable(node: HTMLElement, params: LiftParams) {
  let p = params;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let at: { x: number; y: number; id: number; touch: boolean } | null = null;
  let guarding = false;
  /** a lift happened since the last press: swallow the click that the release would send */
  let lifted = false;

  const stopPan = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  const unguard = () => { if (guarding) { guarding = false; document.removeEventListener('touchmove', stopPan); } };
  const clear = () => { clearTimeout(timer); timer = undefined; at = null; };
  const lift = (x: number, y: number, touch: boolean) => {
    clear();
    if (touch) {
      guarding = true;
      document.addEventListener('touchmove', stopPan, { passive: false });
      navigator.vibrate?.(10);
      const watch = () => { if (!labsDnd.active) unguard(); else requestAnimationFrame(watch); };
      requestAnimationFrame(watch);
    }
    lifted = true;
    p.onlift?.(touch);
    labsDnd.begin(p.payload(), x, y);
  };
  const down = (e: PointerEvent) => {
    lifted = false;
    if (p.disabled || labsDnd.active) return;
    if (e.pointerType !== 'touch' && e.button !== 0) return;
    const touch = e.pointerType === 'touch';
    at = { x: e.clientX, y: e.clientY, id: e.pointerId, touch };
    if (touch) timer = setTimeout(() => { if (at) lift(at.x, at.y, true); }, LONG_PRESS_MS);
  };
  const move = (e: PointerEvent) => {
    if (!at || e.pointerId !== at.id) return;
    const d = Math.hypot(e.clientX - at.x, e.clientY - at.y);
    if (at.touch) { if (d > SCROLL_SLOP) clear(); return; }
    if (d >= DRAG_THRESHOLD) lift(e.clientX, e.clientY, false);
  };
  const ctx = (e: Event) => { if (timer || guarding) e.preventDefault(); };
  const click = (e: MouseEvent) => { if (lifted) { lifted = false; e.preventDefault(); e.stopImmediatePropagation(); } };
  node.addEventListener('click', click, true);
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', clear);
  node.addEventListener('pointercancel', clear);
  node.addEventListener('contextmenu', ctx);
  return {
    update(next: LiftParams) { p = next; },
    destroy() {
      clear(); unguard();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', clear);
      node.removeEventListener('pointercancel', clear);
      node.removeEventListener('contextmenu', ctx);
      node.removeEventListener('click', click, true);
    },
  };
}
