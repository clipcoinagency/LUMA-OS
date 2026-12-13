// Small shared UI state for the Shelf builder's components (not persisted).
//  - shelfUi.focus: the Shelf row to show in Triage (the command bar's "Open · … on the Shelf" sets it)
//  - viewport: desktop (≥ 1200) · tablet (768–1199) · phone (< 768), reactive to resizes (DESIGN §3.12)

class ShelfUi {
  /** row id to select on the Shelf page (Triage) */
  focus = $state<string | null>(null);
}
export const shelfUi = new ShelfUi();

class Viewport {
  width = $state(typeof window === 'undefined' ? 1440 : window.innerWidth);
  private users = 0;
  private onResize = () => { this.width = window.innerWidth; };
  get phone(): boolean { return this.width < 768; }
  get tablet(): boolean { return this.width >= 768 && this.width < 1200; }
  get desktop(): boolean { return this.width >= 1200; }
  /** Listen while at least one component needs it (call from an $effect; returns the release function). */
  use(): () => void {
    if (this.users++ === 0) { this.width = window.innerWidth; window.addEventListener('resize', this.onResize); }
    return () => { if (--this.users === 0) window.removeEventListener('resize', this.onResize); };
  }
}
export const viewport = new Viewport();
