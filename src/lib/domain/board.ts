// The Tasks board: open tasks in columns by WHEN they are due. Dragging a card to a column sets its date.
// Pure — no clock, no storage — so the column rules are tested on their own.
import { addDays, startOfWeek, type DateKey } from '../util/dates';
import type { Task } from '../db/schema';

export type ColumnId = 'today' | 'tomorrow' | 'week' | 'later' | 'someday';
export const COLUMNS: { id: ColumnId; title: string; hint: string }[] = [
  { id: 'today', title: 'Today', hint: 'Due today, plus anything overdue' },
  { id: 'tomorrow', title: 'Tomorrow', hint: 'Due tomorrow' },
  { id: 'week', title: 'This week', hint: 'Later this week' },
  { id: 'later', title: 'Later', hint: 'Beyond this week' },
  { id: 'someday', title: 'Someday', hint: 'No date yet' },
];

/** Last day of the week that contains `day`. */
export const weekEnd = (day: DateKey, weekStartsOn: 0 | 1): DateKey => addDays(startOfWeek(day, weekStartsOn), 6);

export function columnOf(t: Pick<Task, 'dueDate'> & Partial<Pick<Task, 'createdOn'>>, day: DateKey, weekStartsOn: 0 | 1): ColumnId {
  if (!t.dueDate) return 'someday';           // no date = Someday, however recently it was written (so dropping a card there sticks)
  if (t.dueDate <= day) return 'today';
  if (t.dueDate === addDays(day, 1)) return 'tomorrow';
  if (t.dueDate <= weekEnd(day, weekStartsOn)) return 'week';
  return 'later';
}

/** The date a card gets when it is dropped on a column (null = no date). */
export function dateFor(col: ColumnId, day: DateKey, weekStartsOn: 0 | 1): DateKey | null {
  switch (col) {
    case 'today': return day;
    case 'tomorrow': return addDays(day, 1);
    case 'week': { const end = weekEnd(day, weekStartsOn); const pick = addDays(day, 2); return pick <= end ? pick : end > addDays(day, 1) ? end : pick; }
    case 'later': { const nextWeek = addDays(weekEnd(day, weekStartsOn), 1); return nextWeek > addDays(day, 1) ? nextWeek : addDays(day, 2); }   // always beyond tomorrow, even on the last day of the week
    case 'someday': return null;
  }
}

const RANK = { high: 0, medium: 1, low: 2, none: 3 } as const;
const byImportance = (a: Task, b: Task) =>
  (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || RANK[a.priority] - RANK[b.priority] || a.createdAt.localeCompare(b.createdAt);

export function buildBoard(tasks: Task[], day: DateKey, weekStartsOn: 0 | 1): Record<ColumnId, Task[]> {
  const out: Record<ColumnId, Task[]> = { today: [], tomorrow: [], week: [], later: [], someday: [] };
  for (const t of tasks) if (!t.done) out[columnOf(t, day, weekStartsOn)].push(t);
  for (const k of Object.keys(out) as ColumnId[]) out[k].sort(byImportance);
  return out;
}

/** What changes on a task when it moves to a column. A task with no date cannot keep a time or a reminder. */
export function moveChange(col: ColumnId, day: DateKey, weekStartsOn: 0 | 1): Partial<Pick<Task, 'dueDate' | 'dueTime' | 'reminder' | 'remindedOn'>> {
  const dueDate = dateFor(col, day, weekStartsOn);
  return dueDate === null ? { dueDate, dueTime: null, reminder: false, remindedOn: null } : { dueDate, remindedOn: null };
}
