// The Meridian natural-language line parser (DESIGN.md §5.22, synthesis.md §3.2). Deterministic and on-device.
//
//   call Mum sat 6pm 20m           → event, Sat 18:00–18:20
//   Deep work 9–11:30 #work ~      → event, 09:00–11:30, Work, flexible
//   rent $1200 on the 1st monthly  → bill, $1,200, next 1st, repeats monthly
//   passport photos todo #home     → Shelf item, Home
//   gym every tue thu at 7 until 3/1
//   energy 3 · slept 23:40 6:30    → Rhythm entries
//
// Grammar (tokens are case-insensitive; each token remembers its character range so the UI can underline it):
//   time      at 7 · 7pm · 7:30 · 19:30 · noon · 7–8:30 · 2-4pm · from 9 to 11:30   (1–6 without am/pm → afternoon)
//   duration  for 45m · 45m · 1h · 1h30 · 1h 30m · 90 min · 2 hours
//   date      today · tonight · tomorrow · tue · next tue · 12/20 · 20 dec · dec 20 · the 1st · in 3 days · next week
//   repeat    every day · every tue thu · every other week · daily · weekdays · weekly · monthly · yearly · until 3/1
//   area      #work #body #money #home #mind (and synonyms; other #tags are kept as tags)
//   priority  !      flexible  ~      shelf  todo      bill  $1200 · £40 · 12.99 usd
import { addDays, addMonths, daysInMonth, weekday as weekdayOf, type DateKey } from '../../../lib/util/dates';
import type { Area } from '../types';
import { areaFromTag, inferArea } from './areas';

export type TokenKind = 'time' | 'date' | 'duration' | 'repeat' | 'until' | 'area' | 'tag' | 'priority' | 'flexible' | 'shelf' | 'amount' | 'energy' | 'sleep';
export interface ParseToken { kind: TokenKind; start: number; end: number; text: string }

export type RepeatFreq = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
export interface Repeat {
  freq: RepeatFreq;
  /** weekly: days of the week (0 = Sun); others: [] */
  days: number[];
  interval: number;
  until: DateKey | null;
}

export type Becomes = 'event' | 'task' | 'shelf' | 'bill' | 'energy' | 'sleep';

export interface ParseResult {
  input: string;
  title: string;
  becomes: Becomes;
  date: DateKey | null;
  start: number | null;
  end: number | null;
  durationMin: number | null;
  repeat: Repeat | null;
  area: Area | null;
  /** true when the area came from a #tag (not guessed) */
  areaExplicit: boolean;
  tags: string[];
  priority: boolean;
  flexible: boolean;
  amountMinor: number | null;
  currency: string | null;
  energy: 1 | 2 | 3 | 4 | 5 | null;
  sleep: { start: number; end: number } | null;
  tokens: ParseToken[];
}

export interface ParseCtx {
  today: DateKey;
  /** For "next week" (default Monday). */
  weekStartsOn?: 0 | 1;
}

const WD = String.raw`(?:mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)`;
const MON = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const WD_INDEX: Record<string, number> = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 };
const MON_INDEX: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const wdIndex = (w: string): number => WD_INDEX[w.slice(0, 2).toLowerCase()]!;
const monIndex = (m: string): number => MON_INDEX[m.slice(0, 3).toLowerCase()]!;
const CUR: Record<string, string> = { $: 'USD', '£': 'GBP', '€': 'EUR', usd: 'USD', dollars: 'USD', dollar: 'USD', gbp: 'GBP', pounds: 'GBP', eur: 'EUR', euro: 'EUR', euros: 'EUR' };

const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m0: number, d: number): DateKey => `${y}-${pad(m0 + 1)}-${pad(d)}`;

/** Next date (today included) that falls on weekday `wd`. */
export function nextWeekday(today: DateKey, wd: number): DateKey {
  return addDays(today, (wd - weekdayOf(today) + 7) % 7);
}

/** Next date (today included) whose day of month is `dom` (clamped to short months). */
export function nextMonthDay(today: DateKey, dom: number): DateKey {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1, d = Number(today.slice(8, 10));
  if (dom >= d) return key(y, m, Math.min(dom, daysInMonth(y, m)));
  const nm = m === 11 ? 0 : m + 1, ny = m === 11 ? y + 1 : y;
  return key(ny, nm, Math.min(dom, daysInMonth(ny, nm)));
}

/** Month + day: this year, or next year when already past. Invalid → null. */
function monthDay(today: DateKey, m0: number, d: number, year?: number): DateKey | null {
  if (m0 < 0 || m0 > 11 || d < 1) return null;
  const ty = Number(today.slice(0, 4));
  let y = year ?? ty;
  if (d > daysInMonth(y, m0)) return null;
  let k = key(y, m0, d);
  if (year === undefined && k < today) { y += 1; if (d > daysInMonth(y, m0)) return null; k = key(y, m0, d); }
  return k;
}

/** Try to read a date at the very start of `s`. Returns the date and how many characters it used. */
export function readDate(s: string, ctx: ParseCtx): { date: DateKey; length: number } | null {
  const t = ctx.today;
  let m: RegExpExecArray | null;
  if ((m = /^(today|tonight)\b/i.exec(s))) return { date: t, length: m[0].length };
  if ((m = /^(tomorrow|tmrw|tmr)\b/i.exec(s))) return { date: addDays(t, 1), length: m[0].length };
  if ((m = /^next\s+week\b/i.exec(s))) {
    const ws = ctx.weekStartsOn ?? 1;
    return { date: addDays(t, ((ws - weekdayOf(t) + 7) % 7) || 7), length: m[0].length };
  }
  if ((m = new RegExp(String.raw`^(next\s+)?(${WD})\b`, 'i').exec(s))) {
    const d = nextWeekday(t, wdIndex(m[2]!));
    return { date: m[1] ? addDays(d, 7) : d, length: m[0].length };
  }
  if ((m = /^in\s+(\d{1,3})\s+(days?|weeks?|months?)\b/i.exec(s))) {
    const n = Number(m[1]), u = m[2]!.toLowerCase();
    return { date: u.startsWith('day') ? addDays(t, n) : u.startsWith('week') ? addDays(t, n * 7) : addMonths(t, n), length: m[0].length };
  }
  if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?![\d/])/.exec(s))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined;
    const d = monthDay(t, Number(m[1]) - 1, Number(m[2]), y);
    return d ? { date: d, length: m[0].length } : null;
  }
  if ((m = new RegExp(String.raw`^(\d{1,2})(?:st|nd|rd|th)?\s+(${MON})\b`, 'i').exec(s))) {
    const d = monthDay(t, monIndex(m[2]!), Number(m[1]));
    return d ? { date: d, length: m[0].length } : null;
  }
  if ((m = new RegExp(String.raw`^(${MON})\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d)`, 'i').exec(s))) {
    const d = monthDay(t, monIndex(m[1]!), Number(m[2]));
    return d ? { date: d, length: m[0].length } : null;
  }
  if ((m = /^(?:the\s+)?(\d{1,2})(st|nd|rd|th)\b/i.exec(s))) {
    const dom = Number(m[1]);
    if (dom >= 1 && dom <= 31) return { date: nextMonthDay(t, dom), length: m[0].length };
  }
  return null;
}

/** 24h minutes from h/m/meridiem. `literal` (a leading zero or ≥ 13) skips the afternoon guess. */
function toMinutes(h: number, mi: number, mer: string | undefined, literal: boolean): number | null {
  if (mi > 59) return null;
  const me = mer?.toLowerCase();
  if (me === 'am' || me === 'pm') {
    if (h < 1 || h > 12) return null;
    const base = h % 12;
    return (me === 'pm' ? base + 12 : base) * 60 + mi;
  }
  if (h > 24 || (h === 24 && mi > 0)) return null;
  if (!literal && h >= 1 && h <= 6) return (h + 12) * 60 + mi;   // "at 5" means 17:00
  return h * 60 + mi;
}

export function parseLine(input: string, ctx: ParseCtx): ParseResult {
  const res: ParseResult = {
    input, title: '', becomes: 'shelf', date: null, start: null, end: null, durationMin: null, repeat: null,
    area: null, areaExplicit: false, tags: [], priority: false, flexible: false, amountMinor: null, currency: null,
    energy: null, sleep: null, tokens: [],
  };
  const used = new Array<boolean>(input.length).fill(false);
  let untilDate: DateKey | null = null;
  const free = (s: number, e: number) => { for (let i = s; i < e; i++) if (used[i]) return false; return true; };
  const take = (kind: TokenKind, s: number, e: number) => {
    // trim whitespace from the token's range
    while (s < e && /\s/.test(input[s]!)) s++;
    while (e > s && /\s/.test(input[e - 1]!)) e--;
    for (let i = s; i < e; i++) used[i] = true;
    res.tokens.push({ kind, start: s, end: e, text: input.slice(s, e) });
  };
  const scan = (re: RegExp, fn: (m: RegExpExecArray) => TokenKind | null) => {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(input))) {
      if (m[0].length === 0) { g.lastIndex++; continue; }
      const s = m.index, e = s + m[0].length;
      if (!free(s, e)) continue;
      const kind = fn(m);
      if (kind) take(kind, s, e);
    }
  };

  // ---- whole-line Rhythm commands
  let m: RegExpExecArray | null;
  if ((m = /^\s*energy\s+([1-5])\s*$/i.exec(input))) {
    res.becomes = 'energy'; res.energy = Number(m[1]) as 1 | 2 | 3 | 4 | 5; take('energy', 0, input.length); return res;
  }
  if ((m = /^\s*slept\s+(\d{1,2}:\d{2})\s*(?:-|–|to)?\s*(\d{1,2}:\d{2})\s*$/i.exec(input))) {
    const [a, b] = [m[1]!, m[2]!].map((x) => { const [h, mi] = x.split(':').map(Number) as [number, number]; return toMinutes(h, mi, undefined, true); });
    if (a !== null && a !== undefined && b !== null && b !== undefined) { res.becomes = 'sleep'; res.sleep = { start: a, end: b }; take('sleep', 0, input.length); return res; }
  }

  // ---- amount (before anything numeric)
  scan(/(?<![\w$£€])([$£€])\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\w.,]\d)/i, (x) => {
    res.amountMinor ??= Number(x[2]!.replace(/,/g, '')) * 100 + (x[3] ? Number(x[3].padEnd(2, '0')) : 0);
    res.currency ??= CUR[x[1]!]!;
    return 'amount';
  });
  scan(/(?<![\w.])(\d+)(?:\.(\d{1,2}))?\s?(usd|dollars?|gbp|pounds|eur|euros?)\b/i, (x) => {
    res.amountMinor ??= Number(x[1]) * 100 + (x[2] ? Number(x[2].padEnd(2, '0')) : 0);
    res.currency ??= CUR[x[3]!.toLowerCase()]!;
    return 'amount';
  });

  // ---- #area / #tag
  scan(/(?<![\w#])#([a-z][\w-]*)/i, (x) => {
    const a = areaFromTag(x[1]!);
    if (a && !res.areaExplicit) { res.area = a; res.areaExplicit = true; return 'area'; }
    res.tags.push(x[1]!.toLowerCase());
    return a ? 'area' : 'tag';
  });

  // ---- flexible, priority, shelf
  scan(/~/, () => { res.flexible = true; return 'flexible'; });
  scan(/!+(?=\s|$)/, () => { res.priority = true; return 'priority'; });
  scan(/(?<![\w-])to-?do(?![\w-])/i, () => 'shelf');

  // ---- repeat (with "until <date>")
  scan(/\buntil\s+/i, (x) => {
    const d = readDate(input.slice(x.index + x[0].length), ctx);
    if (!d) return null;
    const s = x.index, e = x.index + x[0].length + d.length;
    if (!free(s, e)) return null;
    take('until', s, e);
    untilDate = d.date;
    return null;
  });
  scan(new RegExp(String.raw`\bevery\s+(${WD}(?:\s*(?:,|&|and)?\s*${WD})*)\b`, 'i'), (x) => {
    const days = [...x[1]!.matchAll(new RegExp(WD, 'gi'))].map((w) => wdIndex(w[0]));
    res.repeat ??= { freq: 'weekly', days: [...new Set(days)].sort((a, b) => a - b), interval: 1, until: null };
    return 'repeat';
  });
  scan(/\bevery\s+(other\s+)?(day|weekday|week|month|year)\b/i, (x) => {
    const u = x[2]!.toLowerCase();
    const freq: RepeatFreq = u === 'day' ? 'daily' : u === 'weekday' ? 'weekdays' : u === 'week' ? 'weekly' : u === 'month' ? 'monthly' : 'yearly';
    res.repeat ??= { freq, days: [], interval: x[1] ? 2 : 1, until: null };
    return 'repeat';
  });
  scan(/\b(daily|weekdays|weekly|fortnightly|monthly|yearly|annually)\b/i, (x) => {
    const u = x[1]!.toLowerCase();
    const freq: RepeatFreq = u === 'daily' ? 'daily' : u === 'weekdays' ? 'weekdays' : u === 'weekly' || u === 'fortnightly' ? 'weekly' : u === 'monthly' ? 'monthly' : 'yearly';
    res.repeat ??= { freq, days: [], interval: u === 'fortnightly' ? 2 : 1, until: null };
    return 'repeat';
  });

  // ---- dates (before times: "12/20" is a date, not a time)
  for (let i = 0; i < input.length; i++) {
    if (used[i]) continue;
    if (i > 0 && /[\w/:]/.test(input[i - 1]!)) continue;              // start of a word only
    const lead = /^(?:on|by|due)\s+/i.exec(input.slice(i));
    const from = i + (lead ? lead[0].length : 0);
    const d = readDate(input.slice(from), ctx);
    if (!d) continue;
    const s = i, e = from + d.length;
    if (!free(s, e)) continue;
    if (res.date === null) res.date = d.date;
    take('date', s, e);
    i = e - 1;
  }

  // ---- times
  const mins = (h: string, mi: string | undefined, mer: string | undefined) =>
    toMinutes(Number(h), mi ? Number(mi) : 0, mer, (h.length === 2 && h.startsWith('0')) || Number(h) >= 13);
  scan(/(?<![\w/:.$£€])(from\s+|at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to|till)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?![\w/:])/i, (x) => {
    const [, pre, h1, m1, mer1, h2, m2, mer2] = x;
    if (!pre && !m1 && !m2 && !mer1 && !mer2) return null;              // "chapters 3-5" is not a time
    let a: number | null, b: number | null;
    b = mins(h2!, m2, mer2);
    if (b === null) return null;
    if (!mer1 && mer2) {
      // "2-4pm" → both pm; "11-1pm" → 11am
      const asPm = toMinutes(Number(h1), m1 ? Number(m1) : 0, mer2, false);
      const asAm = toMinutes(Number(h1), m1 ? Number(m1) : 0, mer2.toLowerCase() === 'pm' ? 'am' : 'pm', false);
      a = asPm !== null && asPm < b ? asPm : asAm;
    } else a = mins(h1!, m1, mer1);
    if (a === null) return null;
    if (b <= a && !mer2 && b + 720 > a && b + 720 <= 1440) b += 720;
    if (b <= a) return null;
    if (res.start === null) { res.start = a; res.end = b; res.durationMin = b - a; }
    return 'time';
  });
  scan(/(?<![\w/:.$£€])(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, (x) => {
    const v = mins(x[1]!, x[2], x[3]);
    if (v === null) return null;
    res.start ??= v;
    return 'time';
  });
  scan(/(?<![\w/:.])(?:at|@)\s*(\d{1,2})(?::(\d{2}))?(?![\w/:])/i, (x) => {
    const v = mins(x[1]!, x[2], undefined);
    if (v === null) return null;
    res.start ??= v;
    return 'time';
  });
  scan(/(?<![\w/:.$£€])(\d{1,2}):(\d{2})(?![\w/:])/, (x) => {
    const v = mins(x[1]!, x[2], undefined);
    if (v === null) return null;
    res.start ??= v;
    return 'time';
  });
  scan(/\b(?:at\s+)?(noon|midday|midnight)\b/i, (x) => {
    res.start ??= x[1]!.toLowerCase() === 'midnight' ? 0 : 720;
    return 'time';
  });

  // ---- durations
  scan(/(?<![\w.])(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)(?:\s*(\d{1,2})\s*(?:m|min|mins|minutes?)?)?(?![\w])/i, (x) => {
    const v = Math.round(Number(x[1]) * 60) + (x[2] ? Number(x[2]) : 0);
    if (!(v > 0 && v <= 24 * 60)) return null;
    res.durationMin ??= v;
    return 'duration';
  });
  scan(/(?<![\w.])(?:for\s+)?(\d{1,4})\s*(?:m|min|mins|minute|minutes)(?![\w])/i, (x) => {
    const v = Number(x[1]);
    if (!(v > 0 && v <= 24 * 60)) return null;
    res.durationMin ??= v;
    return 'duration';
  });

  // ---- assemble
  if (untilDate && res.repeat) res.repeat.until = untilDate;
  if (res.start !== null && res.end === null && res.durationMin !== null) res.end = Math.min(1440, res.start + res.durationMin);
  if (res.date === null && res.repeat) {
    const r = res.repeat;
    if (r.freq === 'weekly' && r.days.length) res.date = r.days.map((d) => nextWeekday(ctx.today, d)).sort()[0]!;
    else if (r.freq === 'weekdays') { let d = ctx.today; while (weekdayOf(d) === 0 || weekdayOf(d) === 6) d = addDays(d, 1); res.date = d; }
    else res.date = ctx.today;
  }
  if (res.date === null && res.start !== null) res.date = ctx.today;

  res.title = cleanTitle(input, used);
  if (!res.area && res.title) res.area = inferArea({ title: res.title, sourceKind: res.amountMinor !== null ? 'bill' : undefined, tags: res.tags });
  const shelfAsked = res.tokens.some((t) => t.kind === 'shelf');
  res.becomes = res.amountMinor !== null ? 'bill' : shelfAsked ? 'shelf' : res.start !== null ? 'event' : res.date !== null ? 'task' : 'shelf';
  res.tokens.sort((a, b) => a.start - b.start);
  return res;
}

/** The unconsumed text, with orphaned connector words removed and spaces collapsed. */
function cleanTitle(input: string, used: boolean[]): string {
  let out = '';
  for (let i = 0; i < input.length; i++) out += used[i] ? ' ' : input[i];
  out = out.replace(/\s+/g, ' ').trim();
  // connectors left dangling at the end or beginning ("call Mum at" → "call Mum")
  const CONNECT = /^(?:at|on|for|from|by|every|until|in|due|@|-|–|,)$/i;
  let words = out.split(' ').filter(Boolean);
  while (words.length && CONNECT.test(words[words.length - 1]!)) words.pop();
  while (words.length > 1 && CONNECT.test(words[0]!)) words.shift();
  out = words.join(' ').replace(/\s+([,.;:])/g, '$1').replace(/[,;:\-–]+$/, '').trim();
  return out;
}

/** Token colour role for the command bar underline (§5.22). */
export function tokenRole(kind: TokenKind): 'when' | 'repeat' | 'amount' | 'area' | 'mark' | 'other' {
  switch (kind) {
    case 'time': case 'date': case 'duration': case 'until': return 'when';
    case 'repeat': return 'repeat';
    case 'amount': return 'amount';
    case 'area': case 'tag': return 'area';
    case 'priority': case 'flexible': case 'shelf': return 'mark';
    default: return 'other';
  }
}

/** Human label for a repeat ("Every Tue, Thu", "Monthly", "Every other week until 1 Mar"). */
export function repeatLabel(r: Repeat): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let s: string;
  if (r.freq === 'weekly' && r.days.length) s = `Every ${r.interval === 2 ? 'other ' : ''}${r.days.map((d) => names[d]).join(', ')}`;
  else if (r.interval === 2) s = `Every other ${r.freq === 'daily' ? 'day' : r.freq === 'weekly' ? 'week' : r.freq === 'monthly' ? 'month' : r.freq === 'yearly' ? 'year' : 'weekday'}`;
  else s = r.freq === 'daily' ? 'Daily' : r.freq === 'weekdays' ? 'Weekdays' : r.freq === 'weekly' ? 'Weekly' : r.freq === 'monthly' ? 'Monthly' : 'Yearly';
  if (r.until) {
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    s += ` until ${Number(r.until.slice(8, 10))} ${M[Number(r.until.slice(5, 7)) - 1]}`;
  }
  return s;
}
