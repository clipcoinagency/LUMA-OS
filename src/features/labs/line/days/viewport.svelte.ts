// Viewport class for the Line (DESIGN §3.12): phone < 768, tablet 768–1199, desktop ≥ 1200. One resize listener,
// attached while a Line view is mounted (attachViewport returns its detach). Also remembers where "now" (or the
// selected block) sat on screen so the anchor stays put across zoom levels (§8.2).

export type Form = 'phone' | 'tablet' | 'desktop';

class Viewport {
  w = $state(typeof window === 'undefined' ? 1440 : window.innerWidth);
  h = $state(typeof window === 'undefined' ? 900 : window.innerHeight);
  form = $derived<Form>(this.w < 768 ? 'phone' : this.w < 1200 ? 'tablet' : 'desktop');
  portrait = $derived(this.h > this.w);
  private users = 0;
  private onResize = () => { this.w = window.innerWidth; this.h = window.innerHeight; };
  attach(): () => void {
    if (this.users++ === 0) { this.onResize(); window.addEventListener('resize', this.onResize); }
    return () => { if (--this.users === 0) window.removeEventListener('resize', this.onResize); };
  }
}
export const viewport = new Viewport();

/** Zoom anchoring memory (§8.2): the anchor minute, its offset from the scroller top, and the old scale. */
export const zoomMemory: { anchorMin: number | null; offsetPx: number | null; pxPerHour: number | null } = { anchorMin: null, offsetPx: null, pxPerHour: null };
