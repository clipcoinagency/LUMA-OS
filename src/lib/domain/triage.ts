// Triage: the tasks that need a decision — overdue ones, and ones with no date — taken one at a time, oldest first,
// so an overgrown list can be cleared in a minute. Pure; the moving itself reuses the board's column rules.
import type { DateKey } from '../util/dates';
import type { Task } from '../db/schema';
import type { ColumnId } from './board';

export type TriageAction = ColumnId | 'done' | 'delete' | 'skip';
export const TRIAGE_KEYS: { key: string; action: TriageAction; label: string }[] = [
  { key: '1', action: 'today', label: 'Today' },
  { key: '2', action: 'tomorrow', label: 'Tomorrow' },
  { key: '3', action: 'week', label: 'This week' },
  { key: '4', action: 'later', label: 'Later' },
  { key: '5', action: 'someday', label: 'Someday' },
  { key: 'd', action: 'done', label: 'Done' },
  { key: 's', action: 'skip', label: 'Skip' },
];

/** Overdue first (the longest overdue first), then tasks with no date (the oldest first). Finished tasks never appear. */
export function triageQueue(tasks: Task[], day: DateKey): Task[] {
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => t.dueDate && t.dueDate < day).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.createdAt.localeCompare(b.createdAt));
  const undated = open.filter((t) => !t.dueDate).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [...overdue, ...undated];
}

/** Why a task is in the queue, in plain words. */
export function triageReason(t: Pick<Task, 'dueDate'>, day: DateKey): string {
  if (!t.dueDate) return 'No date yet';
  const n = Math.round((new Date(day + 'T00:00').getTime() - new Date(t.dueDate + 'T00:00').getTime()) / 86_400_000);
  return n <= 1 ? 'Overdue since yesterday' : `Overdue by ${n} days`;
}

export interface TriageTally { moved: number; done: number; deleted: number; skipped: number }
export const emptyTally = (): TriageTally => ({ moved: 0, done: 0, deleted: 0, skipped: 0 });
export function tally(t: TriageTally, a: TriageAction): TriageTally {
  return { moved: t.moved + (a === 'done' || a === 'delete' || a === 'skip' ? 0 : 1), done: t.done + (a === 'done' ? 1 : 0), deleted: t.deleted + (a === 'delete' ? 1 : 0), skipped: t.skipped + (a === 'skip' ? 1 : 0) };
}
export const summarize = (t: TriageTally): string => {
  const parts = [t.moved && `${t.moved} rescheduled`, t.done && `${t.done} done`, t.deleted && `${t.deleted} deleted`, t.skipped && `${t.skipped} skipped`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Nothing changed';
};
