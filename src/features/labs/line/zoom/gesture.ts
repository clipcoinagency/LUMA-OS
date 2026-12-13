// Zoom gestures (DESIGN §8.2): Ctrl+wheel accumulates, one detent per 100 wheel units; pinch snaps to the nearest
// level on release. Level 1 is Day (closest), 5 is Year, so "zoom in" lowers the level. Pure.
import type { Zoom } from '../../types';

export const WHEEL_DETENT = 100;
/** Pinch ratios beyond these snap one level per factor step on release. */
export const PINCH_IN = 1.25;
export const PINCH_OUT = 0.8;

export const clampZoom = (z: number): Zoom => Math.min(5, Math.max(1, Math.round(z))) as Zoom;

/** Wheel delta in pixels (DOM_DELTA_LINE = 1 → ×33, DOM_DELTA_PAGE = 2 → ×800). */
export const wheelPx = (deltaY: number, deltaMode = 0): number => deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 800 : 1);

/** Accumulates Ctrl+wheel deltas; `push` returns the level change to apply now (−1 zoom in, +1 zoom out, 0 none). */
export class WheelDetents {
  private acc = 0;
  private last = 0;
  constructor(private detent = WHEEL_DETENT, private resetMs = 400) {}
  push(deltaPx: number, t = Date.now()): number {
    if (t - this.last > this.resetMs || Math.sign(deltaPx) !== Math.sign(this.acc)) this.acc = 0;
    this.last = t;
    this.acc += deltaPx;
    const steps = Math.trunc(this.acc / this.detent);
    if (!steps) return 0;
    this.acc -= steps * this.detent;
    return Math.sign(steps);
  }
}

/** Level change for a finished pinch: spread fingers (ratio > 1) zooms in. Each further factor adds a level. */
export function pinchSteps(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  if (ratio >= PINCH_IN) return -Math.max(1, Math.floor(Math.log(ratio) / Math.log(1.6)) || 1);
  if (ratio <= PINCH_OUT) return Math.max(1, Math.floor(Math.log(1 / ratio) / Math.log(1.6)) || 1);
  return 0;
}

/** The start scale of the incoming frame for a FLIP-style zoom step: zooming in grows from small, out shrinks from big. */
export const zoomFromScale = (from: Zoom, to: Zoom): number => (to < from ? 0.72 : to > from ? 1.35 : 1);
