// The command bar's brain (DESIGN §5.22). Pure: given what was typed, the mode and a snapshot of the data, list the
// result rows (Create · Instead · Go to · Lens · Open · Run · Not in preview), the token underline segments and the
// capacity consequence line. CommandBar.svelte runs the chosen row's action through the store.
import type { DateKey } from '../../../lib/util/dates';
import type { Lens, MItem, Zoom } from '../types';
import { parseLine, readDate, repeatLabel, tokenRole, type ParseResult, type ParseToken } from '../logic/parse';
import { AREA_LABEL } from '../logic/areas';
import type { Capacity } from '../logic/capacity';
import { withExtra } from '../logic/capacity';
import { fmtDayShort, fmtDur, fmtMoney, fmtRange, hm, weekdayShort } from '../logic/time';

export type CmdMode = 'any' | 'add' | 'search' | 'go';
export type CmdKind = 'Create' | 'Instead' | 'Go to' | 'Lens' | 'Open' | 'Run' | 'Not in preview';
export type RunId = 'reflow' | 'timer' | 'plan' | 'close' | 'sample' | 'clear-sample' | 'shelf-panel' | 'keys' | 'about' | 'exit' | 'finance';

export type CmdAction =
  | { type: 'create-task' }
  | { type: 'create-shelf' }
  | { type: 'create-placed' }
  | { type: 'create-energy'; level: 1 | 2 | 3 | 4 | 5 }
  | { type: 'create-sleep'; start: number; end: number }
  | { type: 'go-date'; date: DateKey; page: 'line' | 'today' }
  | { type: 'go-item'; id: string; date: DateKey }
  | { type: 'go-shelf'; id: string }
  | { type: 'page'; page: 'today' | 'line' | 'shelf' | 'review' }
  | { type: 'zoom'; zoom: Zoom }
  | { type: 'lens'; lens: Lens }
  | { type: 'run'; id: RunId }
  | { type: 'none' };

export interface CmdRow {
  id: string;
  kind: CmdKind;
  text: string;
  /** small second part of the row (ink-3) */
  sub?: string;
  /** key cap shown at the right (Enter is drawn on the selected row by the component) */
  key?: string;
  disabled?: boolean;
  /** why a row is disabled (Not in preview) */
  reason?: string;
  action: CmdAction;
}

export interface CmdShelfRow { id: string; title: string; durationMin: number | null }
export interface CmdCtx {
  today: DateKey;
  nowMin: number;
  items: Pick<MItem, 'id' | 'title' | 'date' | 'start' | 'end' | 'allDay' | 'sourceKind' | 'amountMinor' | 'currency' | 'direction'>[];
  shelf: CmdShelfRow[];
  sampleLoaded: boolean;
  timerRunning: boolean;
  shelfShown: boolean;
}

/** Words that name something this preview can't do on the device (needs servers, sync or AI). */
const BOUNDARY = /\b(sync|syncing|google|outlook|icloud|exchange|voice|dictat\w*|speech|weather|ai|gpt|chatgpt|assistant|auto-?plan|plan my (?:day|week)|screenshot|share|sharing|invite|collaborat\w*)\b/i;

const PAGES: { page: 'today' | 'line' | 'shelf' | 'review'; label: string; key: string; words: string }[] = [
  { page: 'today', label: 'Today · the Day Sheet', key: 'G T', words: 'today day sheet home' },
  { page: 'line', label: 'Line', key: 'G L', words: 'line week calendar timeline' },
  { page: 'shelf', label: 'Shelf', key: 'G S', words: 'shelf inbox unplaced brain dump triage' },
  { page: 'review', label: 'Review · close the day', key: 'G R', words: 'review close evening week' },
];
const ZOOMS: { zoom: Zoom; label: string }[] = [
  { zoom: 1, label: 'Day' }, { zoom: 2, label: 'Days' }, { zoom: 3, label: 'Month' }, { zoom: 4, label: 'Quarter' }, { zoom: 5, label: 'Year' },
];
const LENSES: { lens: Lens; label: string }[] = [
  { lens: 'time', label: 'Time' }, { lens: 'money', label: 'Money' }, { lens: 'body', label: 'Body' }, { lens: 'focus', label: 'Focus' },
];

function commands(c: CmdCtx): (CmdRow & { words: string })[] {
  const out: (CmdRow & { words: string })[] = [];
  for (const p of PAGES) out.push({ id: `page-${p.page}`, kind: 'Go to', text: p.label, key: p.key, action: { type: 'page', page: p.page }, words: `go ${p.words}` });
  for (const z of ZOOMS) out.push({ id: `zoom-${z.zoom}`, kind: 'Run', text: `Zoom the Line to ${z.label}`, key: String(z.zoom), action: { type: 'zoom', zoom: z.zoom }, words: `zoom scale ${z.label.toLowerCase()}` });
  for (const l of LENSES) out.push({ id: `lens-${l.lens}`, kind: 'Lens', text: `Show the ${l.label} lens on the Line`, action: { type: 'lens', lens: l.lens }, words: `lens show ${l.label.toLowerCase()}` });
  const run = (id: RunId, text: string, words: string, key?: string) => out.push({ id: `run-${id}`, kind: 'Run', text, key, action: { type: 'run', id }, words });
  run('reflow', 'Reflow today after now', 'reflow push later spill over', 'R');
  run('timer', c.timerRunning ? 'Stop the timer' : 'Start the timer on the selected or current block', 'timer start stop track clock', 'Space');
  run('plan', 'Set the plan for today', 'plan set commit freeze snapshot morning', 'P');
  run('close', 'Close the day', 'close day evening review end', 'C');
  run('shelf-panel', c.shelfShown ? 'Hide the Shelf beside the Line' : 'Show the Shelf beside the Line', 'shelf panel toggle hide show side', '\\');
  run('keys', 'All keys', 'keys keyboard shortcuts help cheat', '?');
  run('about', 'Export or clear Meridian data', 'export clear data backup json about delete reset');
  if (c.sampleLoaded) run('clear-sample', 'Clear the sample week', 'sample clear remove demo');
  else run('sample', 'Try Meridian with a sample week', 'sample demo example try load');
  run('exit', 'Exit to Life OS', 'exit leave quit back life os', 'Ctrl Shift L');
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** Every typed word is the start of a word in the command's label or keywords. */
function matches(q: string, hay: string): boolean {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return false;
  const hw = norm(hay).split(/[\s·,]+/);
  return words.every((w) => hw.some((h) => h.startsWith(w)));
}

/** Labels for the parse row (§5.22): Becomes · Amount · Repeats · Next · Area. */
export function parseFacts(p: ParseResult): { becomes: string; amount: string; repeats: string; next: string; area: string; areaGuess: boolean } {
  const becomes = { event: 'Timed task', task: 'Task', shelf: 'Shelf item', bill: 'Bill note', energy: 'Energy tap', sleep: 'Sleep' }[p.becomes];
  const amount = p.amountMinor !== null ? fmtMoney(p.amountMinor, p.currency ?? 'USD') : '—';
  const repeats = p.repeat ? repeatLabel(p.repeat) : '—';
  let next = '—';
  if (p.becomes === 'energy') next = 'Now';
  else if (p.becomes === 'sleep' && p.sleep) next = `Last night ${fmtRange(p.sleep.start, p.sleep.end)}`;
  else if (p.date) next = `${fmtDayShort(p.date)}${p.start !== null ? ` · ${p.end !== null ? fmtRange(p.start, p.end) : hm(p.start)}` : ''}`;
  else if (p.durationMin) next = `Unplaced · ${fmtDur(p.durationMin)}`;
  return { becomes, amount, repeats, next, area: p.area ? AREA_LABEL[p.area] : '—', areaGuess: !!p.area && !p.areaExplicit };
}

/** Minutes the new item would add (its time span, else its duration, else 30). */
export const addedMinutes = (p: ParseResult): number => (p.start !== null && p.end !== null ? p.end - p.start : p.durationMin ?? 30);

export interface Consequence { day: string; plannedMin: number; capacityMin: number; overMin: number; leftMin: number; text: string; pct: number }

/** "Thu after: 7h 25m / 6h 30m · over 55m" — what the day becomes with this item (only for items with a time). */
export function consequence(p: ParseResult, cap: Capacity | null, today: DateKey): Consequence | null {
  if (!cap || !p.date || p.start === null || p.becomes === 'energy' || p.becomes === 'sleep') return null;
  const w = withExtra(cap, addedMinutes(p));
  const day = p.date === today ? 'Today' : weekdayShort(p.date);
  return {
    day, plannedMin: w.plannedMin, capacityMin: w.capacityMin, overMin: w.overMin, leftMin: w.leftMin,
    text: `${day} after: ${fmtDur(w.plannedMin)} / ${fmtDur(w.capacityMin)}`,
    pct: w.capacityMin > 0 ? Math.min(1, w.plannedMin / w.capacityMin) : 1,
  };
}

/** Split the input into plain text and underlined tokens (for the live highlight). */
export function segments(input: string, tokens: ParseToken[]): { text: string; role: ReturnType<typeof tokenRole> | null }[] {
  const out: { text: string; role: ReturnType<typeof tokenRole> | null }[] = [];
  let at = 0;
  for (const t of [...tokens].sort((a, b) => a.start - b.start)) {
    if (t.start < at) continue;
    if (t.start > at) out.push({ text: input.slice(at, t.start), role: null });
    out.push({ text: input.slice(t.start, t.end), role: tokenRole(t.kind) });
    at = t.end;
  }
  if (at < input.length) out.push({ text: input.slice(at), role: null });
  return out;
}

const itemWhen = (i: CmdCtx['items'][number]) => `${fmtDayShort(i.date)}${i.start !== null && !i.allDay ? ` ${i.end !== null ? fmtRange(i.start, i.end) : hm(i.start)}` : ''}`;

/** Build the result rows. The parse result is always first in add/any mode (when something parses). */
export function buildResults(input: string, mode: CmdMode, c: CmdCtx): { parse: ParseResult | null; rows: CmdRow[]; pick: number; boundary?: boolean } {
  const q = input.trim();
  const rows: CmdRow[] = [];
  const cmds = commands(c);
  if (!q) {
    if (mode === 'any') rows.push(...cmds.filter((x) => /^(page-|run-(reflow|timer|plan|sample|clear-sample))/.test(x.id)));
    return { parse: null, rows: strip(rows), pick: firstEnabled(rows) };
  }
  const p = parseLine(q, { today: c.today });
  const wholeDate = readDate(q, { today: c.today });
  const isDate = !!wholeDate && wholeDate.length === q.length;

  if (BOUNDARY.test(q)) {
    rows.push({ id: 'boundary', kind: 'Not in preview', text: `${q.replace(/\s+/g, ' ')}`, disabled: true, reason: 'needs servers or AI', action: { type: 'none' } });
  }

  // ---- the parse result (add / any)
  const parsed = (mode === 'any' || mode === 'add') && !isDate;
  if (parsed) {
    if (p.becomes === 'energy' && p.energy) rows.push({ id: 'create', kind: 'Create', text: `Energy ${p.energy} at ${hm(c.nowMin)}`, sub: 'Rhythm, in Meridian', action: { type: 'create-energy', level: p.energy } });
    else if (p.becomes === 'sleep' && p.sleep) rows.push({ id: 'create', kind: 'Create', text: `Slept ${fmtRange(p.sleep.start, p.sleep.end)}`, sub: 'Rhythm, in Meridian', action: { type: 'create-sleep', start: p.sleep.start, end: p.sleep.end } });
    else if (p.title) {
      const dur = p.durationMin ? ` · ${fmtDur(p.durationMin)}` : '';
      if (p.becomes === 'bill') {
        const amt = p.amountMinor !== null ? fmtMoney(p.amountMinor, p.currency ?? 'USD') : '';
        rows.push({ id: 'create', kind: 'Create', text: `Shelf · bill note: ${p.title} ${amt}${p.repeat ? ` ${repeatLabel(p.repeat).toLowerCase()}` : ''}`, sub: 'kept until you add it in Finance', action: { type: 'create-shelf' } });
        rows.push({ id: 'finance', kind: 'Open', text: 'Add it as a bill in Life OS Finance', sub: 'leaves Meridian', action: { type: 'run', id: 'finance' } });
      } else if (p.becomes === 'event' && p.date && p.start !== null) {
        const end = p.end ?? p.start + 30;
        rows.push({ id: 'create', kind: 'Create', text: `Task · ${p.title} · ${fmtDayShort(p.date)} ${fmtRange(p.start, end)}`, sub: p.repeat ? 'first one; set the repeat in Life OS' : 'in Life OS Tasks', action: { type: 'create-task' } });
        rows.push({ id: 'instead', kind: 'Instead', text: `Shelf item placed at ${weekdayShort(p.date)} ${hm(p.start)}: ${p.title}`, sub: 'Meridian only', key: 'Tab', action: { type: 'create-placed' } });
      } else if (p.becomes === 'task' && p.date) {
        rows.push({ id: 'create', kind: 'Create', text: `Task · ${p.title} · due ${fmtDayShort(p.date)}${dur}`, sub: p.repeat ? 'first one; set the repeat in Life OS' : 'in Life OS Tasks', action: { type: 'create-task' } });
        rows.push({ id: 'instead', kind: 'Instead', text: `On the Shelf: ${p.title}${dur}`, sub: 'Meridian only', key: 'Tab', action: { type: 'create-shelf' } });
      } else {
        rows.push({ id: 'create', kind: 'Create', text: `Shelf · ${p.title}${dur}`, sub: 'Meridian only', action: { type: 'create-shelf' } });
        rows.push({ id: 'instead', kind: 'Instead', text: `Task in Life OS: ${p.title}${dur}`, sub: 'no date', key: 'Tab', action: { type: 'create-task' } });
      }
    }
  }

  // ---- go to a date
  const goDate = isDate ? wholeDate!.date : mode === 'go' ? p.date : null;
  if (goDate) {
    rows.push({ id: 'go-line', kind: 'Go to', text: `${fmtDayShort(goDate)} on the Line`, action: { type: 'go-date', date: goDate, page: 'line' } });
    rows.push({ id: 'go-today', kind: 'Open', text: `Day Sheet for ${fmtDayShort(goDate)}`, action: { type: 'go-date', date: goDate, page: 'today' } });
  }

  // ---- search the loaded items and the Shelf
  const needle = norm(mode === 'search' || isDate ? q : p.title || q);
  if (needle.length >= 2 && !isDate) {
    const hits = c.items.filter((i) => norm(i.title).includes(needle));
    const ahead = hits.filter((i) => i.date >= c.today).sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? 0) - (b.start ?? 0));
    const past = hits.filter((i) => i.date < c.today).sort((a, b) => b.date.localeCompare(a.date));
    for (const i of [...ahead, ...past].slice(0, mode === 'search' ? 8 : 4)) {
      const money = i.amountMinor ? ` · ${fmtMoney(i.amountMinor, i.currency ?? 'USD', i.direction === 'in' ? 'in' : 'out')}` : '';
      rows.push({ id: `item-${i.id}`, kind: 'Go to', text: `${i.title} · ${i.date >= c.today ? '' : 'was '}${itemWhen(i)}${money}`, action: { type: 'go-item', id: i.id, date: i.date } });
    }
    for (const s of c.shelf.filter((x) => norm(x.title).includes(needle)).slice(0, mode === 'search' ? 6 : 3)) {
      rows.push({ id: `shelf-${s.id}`, kind: 'Open', text: `${s.title} · on the Shelf${s.durationMin ? ` · ${fmtDur(s.durationMin)}` : ''}`, action: { type: 'go-shelf', id: s.id } });
    }
  }

  // ---- money input → the Money lens; commands by name
  if (parsed && p.amountMinor !== null) rows.push({ ...cmds.find((x) => x.id === 'lens-money')!, id: 'lens-money-hint' });
  if (mode === 'any' || mode === 'search') {
    for (const x of cmds) if (!rows.some((r) => r.id === x.id) && matches(q, `${x.text} ${x.words}`)) rows.push(x);
  }

  const out = strip(rows.slice(0, 9));
  // a phrase that names an integration boundary ("sync google") selects that disabled row, so Enter files nothing
  if (out[0]?.id === 'boundary') return { parse: null, rows: out, pick: 0, boundary: true };
  // Plain words that name a command ("zoom days", "reflow", "sample") select that command rather than creating a
  // Shelf item called "zoom days". The parse result stays the first row (§5.22) and is one ↑ away.
  const plain = !p.tokens.some((t) => t.kind !== 'tag');
  const named = plain && (mode === 'any' || mode === 'search') ? out.findIndex((r) => /^(page-|zoom-|lens-|run-)/.test(r.id) && !r.disabled) : -1;
  return { parse: parsed && (p.title || p.energy || p.sleep) ? p : null, rows: out, pick: named >= 0 ? named : firstEnabled(out) };
}

const strip = (rows: (CmdRow & { words?: string })[]): CmdRow[] => rows.map(({ words: _w, ...r }) => r);

/** The first row that can run (Enter's default). */
export const firstEnabled = (rows: CmdRow[]): number => Math.max(0, rows.findIndex((r) => !r.disabled));
