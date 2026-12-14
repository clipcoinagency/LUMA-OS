// The Close note being written, kept per day for this session so switching tabs or days doesn't lose it.
// It is saved to Meridian only when the day is closed (meridian.closeDay).
import type { DateKey } from '../types';

class NoteDrafts {
  private m = new Map<DateKey, string>();
  get(d: DateKey): string { return this.m.get(d) ?? ''; }
  set(d: DateKey, v: string): void { if (v) this.m.set(d, v); else this.m.delete(d); }
  clear(d: DateKey): void { this.m.delete(d); }
}

export const noteDraft = new NoteDrafts();
