// Meridian words-and-numbers helpers (DESIGN.md §4). Pure; no DOM, no Intl surprises in tests (English names).
import { addDays, diffDays, fromDateKey, weekday, type DateKey } from '../../../lib/util/dates';

export const DAY_MIN = 1440;
export const SNAP = 15;

export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** "09:50" (24-hour, leading zero). Minutes ≥ 1440 wrap ("24:00" is shown as "24:00" for a day end). */
export function hm(min: number): string {
  const m = Math.round(min);
  if (m === DAY_MIN) return '24:00';
  const w = ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(w / 60)).padStart(2, '0')}:${String(w % 60).padStart(2, '0')}`;
}

/** "HH:MM" → minutes, or null. Accepts "9:5"? no — needs two minute digits. */
export function parseHM(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  return h * 60 + mi;
}

/** Durations: "7h 10m", "55m", "1h", "0m". Negative values keep their sign ("−20m" uses a real minus). */
export function fmtDur(min: number): string {
  const neg = min < 0;
  const m = Math.round(Math.abs(min));
  const h = Math.floor(m / 60), r = m % 60;
  const s = h === 0 ? `${r}m` : r === 0 ? `${h}h` : `${h}h ${String(r).padStart(2, '0')}m`;
  return neg ? `−${s}` : s;
}

/** Signed drift figure: "+20", "−10", "0". */
export function fmtDrift(min: number): string {
  const m = Math.round(min);
  return m > 0 ? `+${m}` : m < 0 ? `−${Math.abs(m)}` : '0';
}

/** "09:50–11:30" (blocks) or "09:50 – 11:30" (sentences). */
export function fmtRange(start: number, end: number, spaced = false): string {
  return spaced ? `${hm(start)} – ${hm(end)}` : `${hm(start)}–${hm(end)}`;
}

/** Money with a real minus for outgoing: "−$1,250", "+$2,140", "$38". Whole units when the amount is whole. */
export function fmtMoney(amountMinor: number, currency = 'USD', sign: 'none' | 'out' | 'in' = 'none', locale = 'en-US'): string {
  const abs = Math.abs(amountMinor);
  const whole = abs % 100 === 0;
  let body: string;
  try {
    body = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(abs / 100);
  } catch {
    body = `${(abs / 100).toFixed(whole ? 0 : 2)} ${currency}`;
  }
  const neg = sign === 'out' || (sign === 'none' && amountMinor < 0);
  return neg ? `−${body}` : sign === 'in' ? `+${body}` : body;
}

/** Round to the 15-minute grid. */
export const snap = (min: number, step = SNAP): number => Math.round(min / step) * step;
export const snapUp = (min: number, step = SNAP): number => Math.ceil(min / step) * step;
export const snapDown = (min: number, step = SNAP): number => Math.floor(min / step) * step;

/** Minutes since local midnight of a Date. */
export const minutesOf = (d: Date): number => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

/** Local minute-of-day of an ISO instant, relative to `date` (can be < 0 or > 1440 when it falls on another day). */
export function minuteOfIsoOn(iso: string, date: DateKey): number {
  const t = new Date(iso);
  const base = fromDateKey(date).getTime();
  return (t.getTime() - base) / 60_000;
}

export const weekdayLong = (d: DateKey): string => WEEKDAYS_LONG[weekday(d)]!;
export const weekdayShort = (d: DateKey): string => WEEKDAYS_SHORT[weekday(d)]!;
export const monthLong = (d: DateKey): string => MONTHS_LONG[Number(d.slice(5, 7)) - 1]!;
export const monthShort = (d: DateKey): string => MONTHS_SHORT[Number(d.slice(5, 7)) - 1]!;
export const dayNum = (d: DateKey): number => Number(d.slice(8, 10));

/** "Tue 15 Dec" */
export const fmtDayShort = (d: DateKey): string => `${weekdayShort(d)} ${dayNum(d)} ${monthShort(d)}`;
/** "15 Dec 2025" */
export const fmtDateMedium = (d: DateKey): string => `${dayNum(d)} ${monthShort(d)} ${d.slice(0, 4)}`;

/** Day of the year, 1-based ("Sheet 349"). */
export function dayOfYear(d: DateKey): number {
  return diffDays(`${d.slice(0, 4)}-01-01`, d) + 1;
}
export function daysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

/** ISO-8601 week number (Monday weeks; week 1 contains the first Thursday). */
export function isoWeek(d: DateKey): number {
  const wd = (weekday(d) + 6) % 7;            // Mon = 0
  const thursday = addDays(d, 3 - wd);
  const jan1 = `${thursday.slice(0, 4)}-01-01` as DateKey;
  return Math.floor(diffDays(jan1, thursday) / 7) + 1;
}

/** "Week 51 · Sheet 349 of 365" pieces. */
export function sheetInfo(d: DateKey): { week: number; sheet: number; of: number } {
  return { week: isoWeek(d), sheet: dayOfYear(d), of: daysInYear(Number(d.slice(0, 4))) };
}

/** Length of the union of [start,end) intervals (overlaps counted once). */
export function unionMinutes(spans: { start: number; end: number }[]): number {
  const s = spans.filter((x) => x.end > x.start).slice().sort((a, b) => a.start - b.start);
  let total = 0, cs = -Infinity, ce = -Infinity;
  for (const x of s) {
    if (x.start > ce) { if (ce > cs) total += ce - cs; cs = x.start; ce = x.end; }
    else ce = Math.max(ce, x.end);
  }
  if (ce > cs) total += ce - cs;
  return total;
}

/** Merge overlapping/touching intervals. */
export function mergeSpans(spans: { start: number; end: number }[]): { start: number; end: number }[] {
  const s = spans.filter((x) => x.end > x.start).map((x) => ({ start: x.start, end: x.end })).sort((a, b) => a.start - b.start);
  const out: { start: number; end: number }[] = [];
  for (const x of s) {
    const last = out[out.length - 1];
    if (last && x.start <= last.end) last.end = Math.max(last.end, x.end);
    else out.push(x);
  }
  return out;
}

/** Minutes of [start,end) that fall inside [lo,hi). */
export const overlapMin = (start: number, end: number, lo: number, hi: number): number => Math.max(0, Math.min(end, hi) - Math.max(start, lo));
