// Drag and drop contract (DESIGN §8): Shelf card → Line, block → another time/day, block → Shelf.
// Pointer events only (mouse, pen and touch behave the same; no HTML5 drag-and-drop, which has no touch support).
//
//   <div use:draggable={{ payload: () => ({ kind: 'shelf', … }) }}>          a thing you can pick up
//   <div use:dropTarget={{ id: 'day:2026-12-15', accepts, hover, drop }}>     a place it can land (day columns: 'day:<date>', the Shelf: 'shelf')
//
// While a drag runs, `labsDnd.active`, `.pointer`, `.hint` and `.overId` are reactive: the LbLanding shadow, the
// lifted card and the status-bar sentence ("day becomes 7h 30m of 8h 05m") all read them. Esc cancels.
// Keyboard alternative (§8.7): select + Enter / arrow keys go through meridian.place(); no drag needed.
import type { DateKey } from '../../lib/util/dates';
import type { Area } from './types';
import { SNAP } from './logic/time';

export type DragPayload =
  | { kind: 'shelf'; shelfId: string; title: string; area: Area; durationMin: number }
  | { kind: 'item'; itemId: string; title: string; area: Area; durationMin: number; /** minutes between the block's start and where it was grabbed */ grabOffsetMin: number; from: { date: DateKey; start: number; end: number } };

/** Where a payload would land. `shelf` = back to the Shelf. */
export type DropHint =
  | { kind: 'time'; date: DateKey; start: number; end: number; /** true when it would make the day go over capacity */ over?: boolean }
  | { kind: 'shelf' };

export interface DropTargetSpec {
  id: string;
  accepts?: (p: DragPayload) => boolean;
  /** pointer is over the target at (x, y) client px: return where the payload would land (or null = can't) */
  hover: (p: DragPayload, x: number, y: number, rect: DOMRect) => DropHint | null;
  drop: (p: DragPayload, hint: DropHint) => void | Promise<void>;
  leave?: () => void;
}

/** Pixels the pointer must travel before a press becomes a drag (so clicks still click). */
export const DRAG_THRESHOLD = 4;

class LabsDnd {
  active = $state<DragPayload | null>(null);
  pointer = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  hint = $state<DropHint | null>(null);
  overId = $state<string | null>(null);
  private targets = new Map<string, { el: HTMLElement; spec: DropTargetSpec }>();
  private detach: (() => void) | null = null;

  registerTarget(el: HTMLElement, spec: DropTargetSpec): () => void {
    this.targets.set(spec.id, { el, spec });
    return () => { if (this.targets.get(spec.id)?.el === el) this.targets.delete(spec.id); };
  }

  /** Begin a drag now (draggable() calls this once the threshold is passed). */
  begin(p: DragPayload, x: number, y: number): void {
    this.cancel();
    this.active = p;
    this.pointer = { x, y };
    const move = (e: PointerEvent) => { e.preventDefault(); this.move(e.clientX, e.clientY); };
    const up = (e: PointerEvent) => { void this.finish(e.clientX, e.clientY); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.cancel(); } };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', () => this.cancel(), { once: true });
    window.addEventListener('keydown', key, true);
    this.detach = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key, true);
    };
    this.move(x, y);
  }

  private targetAt(x: number, y: number): { el: HTMLElement; spec: DropTargetSpec } | null {
    for (const t of this.targets.values()) {
      const r = t.el.getBoundingClientRect();
      if (x >= r.left && x < r.right && y >= r.top && y < r.bottom && (!t.spec.accepts || t.spec.accepts(this.active!))) return t;
    }
    return null;
  }

  move(x: number, y: number): void {
    if (!this.active) return;
    this.pointer = { x, y };
    const t = this.targetAt(x, y);
    if (this.overId && this.overId !== t?.spec.id) this.targets.get(this.overId)?.spec.leave?.();
    this.overId = t?.spec.id ?? null;
    this.hint = t ? t.spec.hover(this.active, x, y, t.el.getBoundingClientRect()) : null;
  }

  async finish(x: number, y: number): Promise<void> {
    const p = this.active;
    if (!p) return;
    this.move(x, y);
    const t = this.overId ? this.targets.get(this.overId) : null;
    const hint = this.hint;
    this.cancel();
    if (t && hint) await t.spec.drop(p, hint);
  }

  cancel(): void {
    if (this.overId) this.targets.get(this.overId)?.spec.leave?.();
    this.detach?.(); this.detach = null;
    this.active = null; this.hint = null; this.overId = null;
  }
}

export const labsDnd = new LabsDnd();

/** Svelte action: make an element draggable. A press that moves less than DRAG_THRESHOLD stays a click. */
export function draggable(node: HTMLElement, params: { payload: () => DragPayload; disabled?: boolean }) {
  let p = params;
  let start: { x: number; y: number; id: number } | null = null;
  const down = (e: PointerEvent) => {
    if (p.disabled || e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
    start = null;
    labsDnd.begin(p.payload(), e.clientX, e.clientY);
  };
  const up = () => { start = null; };
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.style.touchAction = 'none';
  return {
    update(next: typeof params) { p = next; },
    destroy() {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
    },
  };
}

/** Svelte action: register a drop target for the element's lifetime. */
export function dropTarget(node: HTMLElement, spec: DropTargetSpec) {
  let off = labsDnd.registerTarget(node, spec);
  return {
    update(next: DropTargetSpec) { off(); off = labsDnd.registerTarget(node, next); },
    destroy() { off(); },
  };
}

/** Map a pointer y inside a time column to a snapped start minute. `origin` = minute at the column top. */
export function minuteAtY(y: number, rect: DOMRect, origin: number, pxPerMin: number, grabOffsetMin = 0): number {
  const raw = origin + (y - rect.top) / pxPerMin - grabOffsetMin;
  return Math.round(raw / SNAP) * SNAP;
}
