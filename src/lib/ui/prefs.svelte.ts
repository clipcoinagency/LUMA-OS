// Layout preferences that belong to THIS device and screen (not to the workspace): a compact icon-only
// sidebar and a tighter density. Kept in localStorage, applied as attributes on <html>, so they take effect
// before the first paint and never touch the user's data or backups.
export type Density = 'comfortable' | 'compact';
const KEY = 'lifeos.ui';

class Prefs {
  rail = $state(false);
  density = $state<Density>('comfortable');
  workStart = $state(9 * 60);     // the day Plan-my-day schedules into, in minutes since midnight
  workEnd = $state(18 * 60);
  badge = $state(true);           // show the number of open tasks on the app icon (where the platform allows)

  init() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { rail?: unknown; density?: unknown };
      this.rail = v.rail === true;
      this.density = v.density === 'compact' ? 'compact' : 'comfortable';
      this.badge = (v as { badge?: unknown }).badge !== false;
      const w = v as { workStart?: unknown; workEnd?: unknown };
      if (typeof w.workStart === 'number' && typeof w.workEnd === 'number' && w.workStart >= 0 && w.workEnd <= 24 * 60 && w.workEnd - w.workStart >= 60) { this.workStart = w.workStart; this.workEnd = w.workEnd; }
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
    try { localStorage.setItem(KEY, JSON.stringify({ rail: this.rail, density: this.density, workStart: this.workStart, workEnd: this.workEnd, badge: this.badge })); } catch { /* ignore */ }
  }
  setRail(on: boolean) { this.rail = on; this.save(); }
  toggleRail() { this.setRail(!this.rail); }
  setDensity(d: Density) { this.density = d; this.save(); }
  setBadge(on: boolean) { this.badge = on; this.save(); }
  /** At least an hour apart, within one day. */
  setWorkHours(start: number, end: number) {
    if (start < 0 || end > 24 * 60) return;
    if (end - start < 60) { if (start !== this.workStart) end = Math.min(24 * 60, start + 60); else start = Math.max(0, end - 60); }
    this.workStart = start; this.workEnd = end; this.save();
  }
}
export const prefs = new Prefs();
