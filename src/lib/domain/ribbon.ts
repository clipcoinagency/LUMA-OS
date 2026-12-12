// The Glass home's day (pure — no clock, no storage, no DOM): today's events, timed tasks and focus sessions as
// "slabs" on one line; the fisheye time scale that bends the day around now (x = cx + K·asinh((t−now)/s)); label
// placement that never collides (inside a wide slab, otherwise alternating above / below); the one-sentence
// briefing; the soft "Gently" nudges; where a new item will land; and the live token spans of a capture line.
import type { CalendarEvent, FocusSession, Task } from '../db/schema';

export type SlabKind = 'event' | 'task' | 'focus';
export type SlabState = 'past' | 'current' | 'future';
export type SlabIcon =
  | 'mail' | 'phone' | 'users' | 'utensils' | 'dumbbell' | 'footprints' | 'stethoscope' | 'book' | 'pen' | 'plane'
  | 'cart' | 'wallet' | 'leaf' | 'home' | 'focus' | 'calendar' | 'task' | 'briefcase' | 'moon' | 'coffee' | 'heart'
  | 'graduation' | 'presentation' | 'sparkles';

export interface Slab {
  id: string;
  kind: SlabKind;
  refId: string;          // the task / event / session id
  title: string;
  start: number;          // minutes since local midnight
  end: number;
  color: string;          // a CSS colour (usually var(--mod-…))
  icon: SlabIcon;
  group: string;          // the colour family, for the crystal legend ("Work", "People", …)
  done: boolean;          // a finished task, a focus session, or (for events) nothing — events finish by time
  lane: 0 | 1;            // 1 = overlaps an earlier slab: drawn thinner, on the lower half
}

export const DEFAULT_TASK_MIN = 30;
export const DEFAULT_EVENT_MIN = 60;
/** The colour every event gets from the event form unless the person picks one: treated as "no colour chosen". */
export const DEFAULT_EVENT_COLOR = '#6c78b8';

// ---------------------------------------------------------------- what a title is about

interface Category { group: string; color: string; icon: SlabIcon; re: RegExp }
// first match wins; English words only (like the capture parser)
const CATEGORIES: Category[] = [
  { group: 'People', color: 'var(--mod-calendar)', icon: 'phone', re: /\b(call|ring|phone|facetime)\b/i },
  { group: 'Work', color: 'var(--mod-work)', icon: 'mail', re: /\b(e-?mails?|inbox|reply|newsletter)\b/i },
  { group: 'Health', color: 'var(--mod-wellness)', icon: 'stethoscope', re: /\b(dentist|doctor|gp|clinic|hospital|therapy|physio|checkup|check-up|appointment)\b/i },
  { group: 'Home', color: 'var(--mod-reset)', icon: 'cart', re: /\b(grocer(y|ies)|shopping|supermarket)\b/i },
  { group: 'Move', color: 'var(--mod-habits)', icon: 'footprints', re: /\b(run|running|walk|hike|jog|swim|cycle|cycling|bike)\b/i },
  { group: 'Move', color: 'var(--mod-habits)', icon: 'dumbbell', re: /\b(gym|workout|work out|training|yoga|pilates|lift|stretch)\b/i },
  { group: 'People', color: 'var(--mod-calendar)', icon: 'utensils', re: /\b(lunch|dinner|breakfast|brunch)\b.*\bwith\b/i },
  { group: 'People', color: 'var(--mod-calendar)', icon: 'coffee', re: /\b(coffee|drinks|catch ?up)\b/i },
  { group: 'People', color: 'var(--mod-calendar)', icon: 'users', re: /\b(meeting|stand-?up|1:1|one-on-one|sync|interview|party|birthday|wedding)\b/i },
  { group: 'Home', color: 'var(--mod-reset)', icon: 'utensils', re: /\b(cook|lunch|dinner|breakfast|meal|bake)\b/i },
  { group: 'Home', color: 'var(--mod-reset)', icon: 'cart', re: /\b(grocer(y|ies)|shopping|shop|supermarket)\b/i },
  { group: 'Home', color: 'var(--mod-reset)', icon: 'leaf', re: /\b(plants?|garden|water the)\b/i },
  { group: 'Home', color: 'var(--mod-reset)', icon: 'home', re: /\b(clean|tidy|laundry|dishes|vacuum|desk)\b/i },
  { group: 'Money', color: 'var(--mod-finance)', icon: 'wallet', re: /\b(pay|bill|bank|invoice|tax|taxes|budget|rent)\b/i },
  { group: 'Travel', color: 'var(--mod-finance)', icon: 'plane', re: /\b(flight|fly|airport|train|trip|travel)\b/i },
  { group: 'Mind', color: 'var(--mod-focus)', icon: 'book', re: /\b(read|reading|book|library)\b/i },
  { group: 'Mind', color: 'var(--mod-focus)', icon: 'pen', re: /\b(write|writing|journal|draft|chapter|essay|blog)\b/i },
  { group: 'Study', color: 'var(--mod-study)', icon: 'graduation', re: /\b(study|class|lecture|exam|course|homework|revise|revision)\b/i },
  { group: 'Mind', color: 'var(--mod-insights)', icon: 'moon', re: /\b(meditat\w*|breathe|wind down|sleep|bed|close the day|reflect)\b/i },
  { group: 'Work', color: 'var(--mod-work)', icon: 'presentation', re: /\b(presentation|slides|deck|demo|pitch)\b/i },
  { group: 'Work', color: 'var(--mod-work)', icon: 'briefcase', re: /\b(cv|resume|report|review|plan|planning|project|client|deep work|ship|launch)\b/i },
];

export function categorize(title: string): { group: string; color: string; icon: SlabIcon } | null {
  const c = CATEGORIES.find((x) => x.re.test(title));
  return c ? { group: c.group, color: c.color, icon: c.icon } : null;
}

export const toMin = (hm: string): number => { const [h = 0, m = 0] = hm.split(':').map(Number); return h * 60 + m; };
export const hm = (min: number): string => {
  const m = Math.round(((min % 1440) + 1440) % 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const localMin = (iso: string): number => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

export interface SlabInput {
  events: Pick<CalendarEvent, 'id' | 'title' | 'date' | 'allDay' | 'startTime' | 'endTime' | 'color' | 'kind'>[];
  tasks: Pick<Task, 'id' | 'title' | 'dueDate' | 'dueTime' | 'estimateMin' | 'done' | 'projectId'>[];
  sessions: Pick<FocusSession, 'id' | 'date' | 'startedAt' | 'endedAt' | 'label' | 'taskId'>[];
  day: string;
}

/** Today's timed things as slabs, in time order, with overlap lanes. All-day events and untimed tasks are not slabs. */
export function buildSlabs(i: SlabInput): Slab[] {
  const out: Omit<Slab, 'lane'>[] = [];
  for (const e of i.events) {
    if (e.date !== i.day || e.allDay || !e.startTime) continue;
    const start = toMin(e.startTime);
    const end = e.endTime && toMin(e.endTime) > start ? toMin(e.endTime) : start + DEFAULT_EVENT_MIN;
    const cat = categorize(e.title);
    const chosen = e.color && e.color.toLowerCase() !== DEFAULT_EVENT_COLOR ? e.color : null;
    const kindColor = e.kind === 'meeting' ? 'var(--mod-work)' : e.kind === 'exam' ? 'var(--mod-study)' : e.kind === 'deadline' ? 'var(--mod-calendar)' : null;
    out.push({
      id: `ev:${e.id}`, kind: 'event', refId: e.id, title: e.title, start, end: Math.min(end, 24 * 60),
      color: chosen ?? kindColor ?? cat?.color ?? 'var(--mod-calendar)', icon: cat?.icon ?? (e.kind === 'meeting' ? 'users' : 'calendar'),
      group: cat?.group ?? 'Events', done: false,
    });
  }
  const timed = new Set<string>();
  for (const t of i.tasks) {
    if (t.dueDate !== i.day || !t.dueTime) continue;
    timed.add(t.id);
    const start = toMin(t.dueTime);
    const len = t.estimateMin && t.estimateMin > 0 ? t.estimateMin : DEFAULT_TASK_MIN;
    const cat = categorize(t.title);
    out.push({
      id: `task:${t.id}`, kind: 'task', refId: t.id, title: t.title, start, end: Math.min(start + len, 24 * 60),
      color: cat?.color ?? (t.projectId ? 'var(--mod-work)' : 'var(--mod-tasks)'), icon: cat?.icon ?? 'task',
      group: cat?.group ?? 'Tasks', done: t.done,
    });
  }
  for (const s of i.sessions) {
    if (s.date !== i.day) continue;
    if (s.taskId && timed.has(s.taskId)) continue;            // the task's own slab already stands for it
    const start = localMin(s.startedAt);
    const end = Math.max(start + 5, localMin(s.endedAt));
    out.push({
      id: `focus:${s.id}`, kind: 'focus', refId: s.id, title: s.label || 'Focus', start, end,
      color: 'var(--mod-focus)', icon: 'focus', group: 'Focus', done: true,
    });
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
  // overlap lanes: anything that starts before the previous lane-0 slab ends goes to lane 1
  let edge = -1;
  return out.map((s) => {
    if (s.start < edge) return { ...s, lane: 1 as const };
    edge = s.end;
    return { ...s, lane: 0 as const };
  });
}

export function stateOf(s: Pick<Slab, 'start' | 'end' | 'done' | 'kind'>, now: number): SlabState {
  if (s.done || s.end <= now) return 'past';
  if (s.start <= now) return 'current';
  return 'future';
}

/** The slab the person is in right now (lane 0 first), or null. */
export function currentSlab(slabs: Slab[], now: number): Slab | null {
  const cur = slabs.filter((s) => stateOf(s, now) === 'current');
  return cur.find((s) => s.lane === 0) ?? cur[0] ?? null;
}
export function nextSlab(slabs: Slab[], now: number, after?: Slab | null): Slab | null {
  return slabs.find((s) => stateOf(s, now) === 'future' && (!after || (s.start >= after.start && s.id !== after.id))) ?? null;
}
/** The slab under a time (lane 0 preferred) — what the NOW lens shows while it is dragged. */
export function slabAt(slabs: Slab[], t: number): Slab | null {
  const hit = slabs.filter((s) => s.start <= t && t < s.end);
  return hit.find((s) => s.lane === 0) ?? hit[0] ?? null;
}

// ---------------------------------------------------------------- time scales

export interface Scale { x: (min: number) => number; t: (x: number) => number }

/** The day bent around `now`: minutes near now are wide, the far day compresses. s in minutes (~66 = 1.1 h). */
export function fisheye(now: number, cx: number, K: number, s = 66): Scale {
  return { x: (m) => cx + K * Math.asinh((m - now) / s), t: (x) => now + s * Math.sinh((x - cx) / K) };
}
/** Plain proportional time between two minutes, mapped onto [x0, x1]. */
export function linearScale(from: number, to: number, x0: number, x1: number): Scale {
  const k = (x1 - x0) / Math.max(1, to - from);
  return { x: (m) => x0 + (m - from) * k, t: (x) => from + (x - x0) / k };
}
/** The hours a linear day should show: an hour before the first thing (or now) to an hour after the last, ≥ 8 h, within 0–24. */
export function linearRange(slabs: Pick<Slab, 'start' | 'end'>[], now: number): { from: number; to: number } {
  const pts = [now, ...slabs.map((s) => s.start), ...slabs.map((s) => s.end)];
  let from = Math.max(0, Math.floor(Math.min(...pts) / 60) - 1) * 60;
  let to = Math.min(24 * 60, (Math.ceil(Math.max(...pts) / 60) + 1) * 60);
  if (to - from < 8 * 60) { to = Math.min(24 * 60, from + 8 * 60); from = Math.max(0, to - 8 * 60); }
  return { from, to };
}

// ---------------------------------------------------------------- labels

export type LabelSide = 'in' | 'above' | 'below' | 'none';
export interface LabelBox { id: string; x0: number; x1: number; text: number /* label width, px */ }

/**
 * Where each slab's label goes. A slab wide enough for icon + text keeps it inside. Narrow slabs alternate
 * above / below, starting at the slab's left edge; a label that would hit the previous one on its side tries the
 * other side. If both collide by more than `squeeze` px the label is left out ('none' — the slab keeps its own accessible
 * name and the NOW lens still reads it); a smaller collision takes the side with more room (the caller truncates).
 */
export function layoutLabels(items: LabelBox[], inner = 64, gap = 10, squeeze = Infinity): Record<string, LabelSide> {
  const out: Record<string, LabelSide> = {};
  const edge = { above: -Infinity, below: -Infinity };
  let flip: 'above' | 'below' = 'above';
  for (const it of items) {
    if (it.x1 - it.x0 >= it.text + inner) { out[it.id] = 'in'; continue; }
    const want: 'above' | 'below' = flip;
    const other: 'above' | 'below' = want === 'above' ? 'below' : 'above';
    const room = (s: 'above' | 'below') => it.x0 - (edge[s] + gap);
    const side: 'above' | 'below' = room(want) >= 0 ? want : room(other) >= 0 ? other : room(want) >= room(other) ? want : other;
    if (room(side) < -squeeze) { out[it.id] = 'none'; continue; }
    out[it.id] = side;
    edge[side] = Math.max(edge[side], it.x0 + it.text);
    flip = side === 'above' ? 'below' : 'above';
  }
  return out;
}

// ---------------------------------------------------------------- the one sentence

export interface Run { text: string; bold?: boolean }
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
export const countWord = (n: number): string => WORDS[n] ?? String(n);

/**
 * The briefing under the greeting, with the next item in bold:
 *   "Three things left. Dentist is done, so **Reply to emails** is next, then Cook dinner."
 * `openUntimed` = today's open tasks that have no time (they count as "left" but are not on the ribbon).
 */
export function briefing(slabs: Slab[], now: number, openUntimed: number, fmt: (min: number) => string = hm): Run[] {
  const cur = currentSlab(slabs, now);
  const next = nextSlab(slabs, now, cur);
  const after = next ? nextSlab(slabs, now, next) : null;
  const lastDone = [...slabs].filter((s) => stateOf(s, now) === 'past').sort((a, b) => b.end - a.end)[0] ?? null;
  const left = slabs.filter((s) => stateOf(s, now) !== 'past').length + openUntimed;
  const out: Run[] = [];
  if (left > 0) out.push({ text: `${countWord(left)} ${left === 1 ? 'thing' : 'things'} left. ` });
  if (cur) {
    out.push({ text: 'You are in ' }, { text: cur.title, bold: true }, { text: ` until ${fmt(cur.end)}` });
    out.push({ text: next ? `, then ${next.title}.` : '.' });
  } else if (next) {
    // only say "done" for something actually ticked off — a block whose time has simply passed is "behind you"
    if (lastDone) out.push({ text: `${lastDone.title} ${lastDone.done || lastDone.kind === 'event' ? 'is done' : 'is behind you'}, so ` }, { text: next.title, bold: true }, { text: ' is next' });
    else out.push({ text: 'First up: ' }, { text: next.title, bold: true }, { text: ` at ${fmt(next.start)}` });
    out.push({ text: after ? `, then ${after.title}.` : '.' });
  } else if (openUntimed > 0) {
    out.push({ text: 'Nothing else is on the clock, so pick ' }, { text: openUntimed === 1 ? 'the one task' : `one of ${countWord(openUntimed).toLowerCase()}`, bold: true }, { text: ' for any time today.' });
  } else if (slabs.length) {
    out.push({ text: 'Everything on the clock is done. ' }, { text: 'Nothing is late.', bold: true });
  } else {
    out.push({ text: 'A clear day. Give something a time and it lands on your ribbon.' });
  }
  return out;
}

// ---------------------------------------------------------------- Gently: soft nudges, never red counters

export interface NudgeInput {
  overdue: number;                     // open tasks from earlier days
  later: number;                       // open tasks parked beyond this week
  reset: 'ready' | 'catch-up' | null;
  upcoming: { title: string; days: number }[];   // timed or all-day events in the next ~10 days (days ≥ 1)
  goalBehind: string | null;
  cardsDue: number;
}
export type NudgeGo = 'triage' | 'later' | 'reset' | 'calendar' | 'goals' | 'study';
export interface Nudge { id: string; runs: Run[]; color: string; go: NudgeGo }

export function gentleNudges(i: NudgeInput, max = 3): Nudge[] {
  const out: Nudge[] = [];
  if (i.overdue > 0) out.push({ id: 'drift', color: 'var(--mod-reset)', go: 'triage', runs: [{ text: `${countWord(i.overdue)} ${i.overdue === 1 ? 'thing' : 'things'} drifted. ` }, { text: i.overdue === 1 ? 'Pick a new day' : 'Pick new days', bold: true }] });
  if (i.reset) out.push({ id: 'reset', color: 'var(--mod-insights)', go: 'reset', runs: [{ text: i.reset === 'ready' ? 'Weekly reset is ready' : 'Last week can still be reset' }] });
  if (i.later > 0) out.push({ id: 'later', color: 'var(--mod-goals)', go: 'later', runs: [{ text: `${countWord(i.later)} ${i.later === 1 ? 'thing is' : 'things are'} resting in ` }, { text: 'Later', bold: true }] });
  const ev = [...i.upcoming].sort((a, b) => a.days - b.days)[0];
  if (ev) out.push({ id: 'soon', color: 'var(--mod-tasks)', go: 'calendar', runs: [{ text: `${ev.title} ${ev.days === 1 ? 'is tomorrow' : `in ${ev.days} days`}` }] });
  if (i.goalBehind) out.push({ id: 'goal', color: 'var(--mod-goals)', go: 'goals', runs: [{ text: `“${i.goalBehind}” could use a small step` }] });
  if (i.cardsDue > 0) out.push({ id: 'cards', color: 'var(--mod-study)', go: 'study', runs: [{ text: `${countWord(i.cardsDue)} ${i.cardsDue === 1 ? 'card is' : 'cards are'} ready to review` }] });
  return out.slice(0, max);
}

// ---------------------------------------------------------------- where a new thing lands

/** "between Lunch with Sam and Cook dinner" / "after Dentist" / "before Stand-up" / "in a free stretch" / "any time". */
export function landsBetween(slabs: Pick<Slab, 'title' | 'start' | 'end'>[], at: number | null): string {
  if (at === null) return 'any time';
  const before = [...slabs].filter((s) => s.end <= at + 1).sort((a, b) => b.end - a.end)[0];
  const after = slabs.filter((s) => s.start >= at).sort((a, b) => a.start - b.start)[0];
  const inside = slabs.find((s) => s.start < at && at < s.end);
  if (inside) return `during ${inside.title}`;
  if (before && after) return `between ${before.title} and ${after.title}`;
  if (before) return `after ${before.title}`;
  if (after) return `before ${after.title}`;
  return 'in a free stretch';
}

// ---------------------------------------------------------------- capture tokens (live highlighting)

export type TokenKind = 'when' | 'who' | 'tag' | 'prio' | 'kind' | 'dur';
export interface Token { start: number; end: number; kind: TokenKind }

const T_DAY = '(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)';
const T_MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const TOKEN_RES: [TokenKind, RegExp][] = [
  ['kind', /^\s*(?:remind me to|reminder:?)(?=\s)/gi],
  ['tag', /(?<=^|\s)#[\p{L}\p{N}_-]+/gu],
  ['prio', /(?<=^|\s)(?:!!!|!!|!1|!2|!3|!high|!urgent|!med(?:ium)?|!low)(?=\s|$)/gi],
  ['dur', /(?<=^|\s)for\s+\d{1,3}\s?(?:m|min|mins|minutes|h|hr|hrs|hours?)(?=\s|$)/gi],
  ['when', /(?<=^|\s)(?:every\s+(?:day|weekday|week|month|\w+day)|daily|weekdays|weekly|monthly)(?=\s|$)/gi],
  ['when', /(?<=^|\s)(?:(?:the\s+)?day after tomorrow|tomorrow|tmrw|tmr|tonight|today|next week|(?:this\s+)?weekend|in\s+\d{1,3}\s+(?:days?|weeks?))(?=\s|$)/gi],
  ['when', new RegExp(`(?<=^|\\s)(?:on\\s+)?(?:next\\s+)?${T_DAY}(?=\\s|$)`, 'gi')],
  ['when', new RegExp(`(?<=^|\\s)(?:on\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${T_MON}|${T_MON}\\s+\\d{1,2}(?:st|nd|rd|th)?)(?=\\s|$)`, 'gi')],
  ['when', /(?<=^|\s)(?:at\s+)?(?:\d{1,2}(?::\d{2})?\s?(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d|noon)(?=\s|$)/gi],
  ['when', /(?<=^|\s)(?:in the\s+|this\s+)?(?:morning|afternoon|evening)(?=\s|$)/gi],
  ['who', /(?<=^|\s)(?:with|call|text|email|ring|meet)\s+(?:mum|mom|dad|[A-Z][\p{L}'-]+)(?:\s+(?:and|&)\s+[A-Z][\p{L}'-]+)?(?=\s|$|[,.!?])/gu],
  ['who', /(?<=^|\s)(?:mum|mom|dad|grandma|grandpa)(?=\s|$|[,.!?])/gi],
];

/** Non-overlapping highlighted spans of a capture line, in order. Mirrors the parser's vocabulary (domain/capture.ts). */
export function captureTokens(input: string): Token[] {
  const found: Token[] = [];
  for (const [kind, re] of TOKEN_RES) {
    re.lastIndex = 0;
    for (const m of input.matchAll(re)) {
      let start = m.index ?? 0, text = m[0];
      const lead = text.length - text.trimStart().length;
      start += lead; text = text.trim();
      if (!text) continue;
      // "call Sam": only the name is the person
      if (kind === 'who') { const w = text.match(/^(?:with|call|text|email|ring|meet)\s+/i); if (w) { start += w[0].length; text = text.slice(w[0].length); } }
      const end = start + text.length;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      found.push({ start, end, kind });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** The person a capture line mentions ("call Mum" → "Mum"), for the Who chip. */
export function capturePerson(input: string): string | null {
  const t = captureTokens(input).find((x) => x.kind === 'who');
  if (!t) return null;
  const s = input.slice(t.start, t.end);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "for 45 min" / "for 1h" → minutes, and the line without it (the capture parser keeps unknown words in the title). */
export function takeDuration(input: string): { minutes: number | null; rest: string } {
  const m = input.match(/(^|\s)for\s+(\d{1,3})\s?(m|min|mins|minutes|h|hr|hrs|hours?)(?=\s|$)/i);
  if (!m) return { minutes: null, rest: input };
  const n = Number(m[2]);
  const minutes = /^h/i.test(m[3]!) ? n * 60 : n;
  return { minutes: minutes > 0 && minutes <= 16 * 60 ? minutes : null, rest: (input.slice(0, m.index) + ' ' + input.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim() };
}

// ---------------------------------------------------------------- legible labels on tinted glass

const hexToRgb = (hex: string): [number, number, number] | null => {
  const h = hex.trim().replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
};
export function parseColor(c: string): [number, number, number] | null {
  const rgb = c.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return hexToRgb(c);
}
const lin = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: [number, number, number]): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contrastWithWhite = (rgb: [number, number, number]): number => 1.05 / (luminance(rgb) + 0.05);

/**
 * The colour, darkened toward ink just enough for a white label to reach `target` contrast (WCAG). Colours that
 * already pass come back unchanged. Returns a #rrggbb string (or the input when it cannot be parsed).
 */
export function inkSafe(color: string, target = 4.8): string {
  const rgb = parseColor(color);
  if (!rgb) return color;
  const ink: [number, number, number] = [14, 21, 48];
  let k = 0, cur = rgb;
  while (contrastWithWhite(cur) < target && k < 1) {
    k = Math.min(1, k + 0.02);
    cur = [0, 1, 2].map((i) => Math.round(rgb[i]! * (1 - k) + ink[i]! * k)) as [number, number, number];
  }
  return '#' + cur.map((v) => v.toString(16).padStart(2, '0')).join('');
}
