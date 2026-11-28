// Layout preferences that belong to THIS device and screen (not to the workspace): a compact icon-only
// sidebar and a tighter density. Kept in localStorage, applied as attributes on <html>, so they take effect
// before the first paint and never touch the user's data or backups.
export type Density = 'comfortable' | 'compact';
const KEY = 'lifeos.ui';

class Prefs {
  rail = $state(false);
  density = $state<Density>('comfortable');

  init() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { rail?: unknown; density?: unknown };
      this.rail = v.rail === true;
      this.density = v.density === 'compact' ? 'compact' : 'comfortable';
    } catch { /* private mode or damaged value: defaults */ }
    this.apply();
  }
  private apply() {
    const r = document.documentElement;
    r.dataset.rail = String(this.rail);
    r.dataset.density = this.density;
  }
  private save() {
    this.apply();
    try { localStorage.setItem(KEY, JSON.stringify({ rail: this.rail, density: this.density })); } catch { /* ignore */ }
  }
  setRail(on: boolean) { this.rail = on; this.save(); }
  toggleRail() { this.setRail(!this.rail); }
  setDensity(d: Density) { this.density = d; this.save(); }
}
export const prefs = new Prefs();
