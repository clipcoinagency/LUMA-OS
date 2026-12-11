// Brain dump: empty your head, one thing per line, then sort. Each line goes through the same parser as the
// Home "Add anything" box (capture.ts), so "Call mom tomorrow 6pm #family !high" and "remind me to …" mean the
// same thing everywhere. Every line then gets a choice — Today / Later / Drop — and one press saves them all in
// ONE transaction (and one Undo removes them all). Pure planning functions are unit-tested; the two storage
// helpers at the bottom are thin.
import { parseCapture, type Capture } from './capture';
import type { ReminderInput } from './reminders';
import { addDays, nowIso, today as todayKey, type DateKey } from '../util/dates';
import { newId } from '../util/ids';
import { transact } from '../db/idb';
import { bump } from '../db/changes.svelte';
import type { Priority, Reminder, Task } from '../db/schema';

export type DumpChoice = 'today' | 'later' | 'drop';
export const DUMP_CHOICES: DumpChoice[] = ['today', 'later', 'drop'];

/** Lines beyond this are ignored (shown as a note) — a brain dump, not an import. */
export const MAX_DUMP_LINES = 200;
/** Same cap as the Home box: longer lines are cut. */
export const MAX_LINE = 200;

export interface DumpItem {
  /** stable while you type: the cleaned line plus which copy of it this is, so choices survive edits elsewhere */
  key: string;
  line: string;
  capture: Capture;
  /** what the line itself suggests (a date of today or a time today → Today; anything else → Later) */
  suggested: DumpChoice;
  choice: DumpChoice;
}

// "- ", "* ", "• ", "1. ", "2) ", "[ ] ", "[x] " — what people paste from notes apps
const BULLET = /^\s*(?:[-*•·–—>]+|\d{1,3}[.)]|\[[ xX]?\])(?:\s+|$)/;

/** The non-empty, cleaned lines (bullets stripped, whitespace squeezed, each at most MAX_LINE). */
export function dumpLines(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(BULLET, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINE);
    if (line) out.push(line);
  }
  return out;
}

/** How many lines were dropped by the MAX_DUMP_LINES cap. */
export const overflowLines = (text: string) => Math.max(0, dumpLines(text).length - MAX_DUMP_LINES);

export interface DumpRemainder {
  /** the lines that were NOT sorted, one per line — what goes back into the box */
  text: string;
  /** lines that had nothing to save (only a date, a time or a #tag) */
  untitled: number;
  /** lines past MAX_DUMP_LINES */
  overflow: number;
}

/**
 * What is left in the box after a sort. Sorting only ever handles the first MAX_DUMP_LINES lines that have a
 * title; everything else — the lines past the cap and the lines that are only a date or a #tag — must stay in
 * the box instead of silently vanishing. (Lines you chose to Drop are gone on purpose.)
 */
export function unsortedRemainder(text: string, today: DateKey): DumpRemainder {
  const lines = dumpLines(text);
  const keep: string[] = [];
  let untitled = 0;
  lines.slice(0, MAX_DUMP_LINES).forEach((line) => {
    if (!parseCapture(line, today).title) { keep.push(line); untitled++; }
  });
  const overflow = Math.max(0, lines.length - MAX_DUMP_LINES);
  keep.push(...lines.slice(MAX_DUMP_LINES));
  return { text: keep.join('\n'), untitled, overflow };
}

export function suggestedChoice(c: Capture, today: DateKey): DumpChoice {
  if (c.dueDate && c.dueDate <= today) return 'today';
  return 'later';
}

/** Every line → an item with its parsed chips and a choice (the user's own choice wins over the suggestion). */
export function parseDump(text: string, today: DateKey, choices: Record<string, DumpChoice> = {}): DumpItem[] {
  const seen = new Map<string, number>();
  const items: DumpItem[] = [];
  for (const line of dumpLines(text).slice(0, MAX_DUMP_LINES)) {
    const capture = parseCapture(line, today);
    if (!capture.title) continue; // only a date or a #tag — nothing to do yet
    const norm = line.toLowerCase();
    const n = (seen.get(norm) ?? 0) + 1;
    seen.set(norm, n);
    const key = `${n}|${norm}`;
    const suggested = suggestedChoice(capture, today);
    items.push({ key, line, capture, suggested, choice: choices[key] ?? suggested });
  }
  return items;
}

/** Items that will be created (everything not dropped). */
export const keptItems = (items: DumpItem[]) => items.filter((i) => i.choice !== 'drop');

export interface DumpTask { title: string; dueDate: DateKey | null; dueTime: string | null; reminder: boolean; priority: Priority; tags: string[] }
export type DumpReminder = Required<Pick<ReminderInput, 'title' | 'date' | 'time' | 'repeat'>>;
export type DumpOutcome = { kind: 'task'; task: DumpTask } | { kind: 'reminder'; reminder: DumpReminder } | null;

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/**
 * What one item becomes.
 *  • Task, Today: due today (a time it mentioned is kept, with its reminder).
 *  • Task, Later: no date — unless it named a future day, which is kept (with its time).
 *  • Reminder, Today: today at its time, or an hour from now; a time already gone today (or no time after 23:00)
 *    moves to tomorrow, exactly like the Home box, so it never silently fails to ring.
 *  • Reminder, Later: the future day it named (or tomorrow) at its time, or 09:00.
 *  • Drop: nothing.
 */
export function planItem(item: DumpItem, today: DateKey, now: Date): DumpOutcome {
  const c = item.capture;
  if (item.choice === 'drop' || !c.title) return null;
  if (c.kind === 'reminder') {
    const repeat = c.repeat ?? 'none';
    if (item.choice === 'today') {
      let date = today;
      const time = c.dueTime ?? hm(new Date(now.getTime() + 60 * 60_000));
      if (time <= hm(now) || (!c.dueTime && now.getHours() === 23)) date = addDays(today, 1);
      return { kind: 'reminder', reminder: { title: c.title, date, time, repeat } };
    }
    const date = c.dueDate && c.dueDate > today ? c.dueDate : addDays(today, 1);
    return { kind: 'reminder', reminder: { title: c.title, date, time: c.dueTime ?? '09:00', repeat } };
  }
  const base = { title: c.title, priority: c.priority ?? 'none', tags: [...c.tags] };
  if (item.choice === 'today') return { kind: 'task', task: { ...base, dueDate: today, dueTime: c.dueTime, reminder: c.reminder && !!c.dueTime } };
  const future = c.dueDate && c.dueDate > today ? c.dueDate : null;
  return { kind: 'task', task: { ...base, dueDate: future, dueTime: future ? c.dueTime : null, reminder: !!future && c.reminder && !!c.dueTime } };
}

export interface DumpPlan { tasks: DumpTask[]; reminders: DumpReminder[] }

export function planDump(items: DumpItem[], today: DateKey, now: Date): DumpPlan {
  const plan: DumpPlan = { tasks: [], reminders: [] };
  for (const it of items) {
    const o = planItem(it, today, now);
    if (o?.kind === 'task') plan.tasks.push(o.task);
    else if (o?.kind === 'reminder') plan.reminders.push(o.reminder);
  }
  return plan;
}

/** "3 for today, 5 for later, 1 reminder" — for the toast. */
export function summarizePlan(items: DumpItem[]): string {
  const kept = keptItems(items);
  const rem = kept.filter((i) => i.capture.kind === 'reminder').length;
  const today = kept.filter((i) => i.capture.kind !== 'reminder' && i.choice === 'today').length;
  const later = kept.filter((i) => i.capture.kind !== 'reminder' && i.choice === 'later').length;
  const parts: string[] = [];
  if (today) parts.push(`${today} for today`);
  if (later) parts.push(`${later} for later`);
  if (rem) parts.push(`${rem} reminder${rem === 1 ? '' : 's'}`);
  return parts.join(', ');
}

// ---------------------------------------------------------------- storage

export interface SavedDump { taskIds: string[]; reminderIds: string[] }

/** Creates every task and reminder of the plan in ONE transaction (all or nothing), then signals one change. */
export async function saveDump(plan: DumpPlan): Promise<SavedDump> {
  const at = nowIso();
  const day = todayKey();
  const tasks: Task[] = plan.tasks.map((t) => ({
    id: newId('task'), title: t.title.trim(), notes: '', priority: t.priority, dueDate: t.dueDate, dueTime: t.dueTime, reminder: t.reminder, remindedOn: null,
    tags: [...t.tags], projectId: null, estimateMin: null, done: false, completedOn: null, createdOn: day, createdAt: at, updatedAt: at,
  }));
  const reminders: Reminder[] = plan.reminders.map((r) => ({
    id: newId('rem'), title: r.title.trim().slice(0, 200), notes: '', date: r.date, time: r.time, repeat: r.repeat,
    anchor: r.date, done: false, doneOn: null, snoozedUntil: null, createdAt: at, updatedAt: at,
  }));
  if (!tasks.length && !reminders.length) return { taskIds: [], reminderIds: [] };
  await transact<void>(['tasks', 'reminders'], 'readwrite', (t) => {
    const ts = t.objectStore('tasks'), rs = t.objectStore('reminders');
    for (const x of tasks) ts.put(x);
    for (const x of reminders) rs.put(x);
  });
  bump();
  return { taskIds: tasks.map((t) => t.id), reminderIds: reminders.map((r) => r.id) };
}

/** Undo: removes exactly what saveDump created (one transaction). */
export async function undoDump(saved: SavedDump): Promise<void> {
  if (!saved.taskIds.length && !saved.reminderIds.length) return;
  await transact<void>(['tasks', 'reminders'], 'readwrite', (t) => {
    const ts = t.objectStore('tasks'), rs = t.objectStore('reminders');
    for (const id of saved.taskIds) ts.delete(id);
    for (const id of saved.reminderIds) rs.delete(id);
  });
  bump();
}
