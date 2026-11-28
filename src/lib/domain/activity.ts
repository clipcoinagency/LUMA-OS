// Activity: a live timeline of what you have actually done lately, newest first — tasks finished, money recorded,
// focus sessions, habits ticked, notes written, repayments made. Every line is read from a stored row's own
// timestamp; nothing is invented, and nothing is shown for a module that is switched off.
import { getAll } from '../db/idb';
import { formatMoney } from '../util/money';
import type { Debt, DebtPayment, FocusSession, Habit, HabitLog, ModuleId, Note, Task, Transaction } from '../db/schema';
import type { Route } from '../router.svelte';

export type ActivityKind = 'task' | 'money' | 'focus' | 'habit' | 'note' | 'debt';
export interface ActivityItem { id: string; kind: ActivityKind; at: string; title: string; detail?: string; route: Route }

export interface ActivityData {
  enabled: ModuleId[];
  tasks: Task[]; transactions: Transaction[]; sessions: FocusSession[]; habits: Habit[]; habitLogs: HabitLog[]; notes: Note[]; payments: DebtPayment[]; debts: Debt[];
}

const mod = (m: ModuleId): Route => ({ name: 'module', module: m });
const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

export function buildActivity(d: ActivityData, limit = 14): ActivityItem[] {
  const on = (m: ModuleId) => d.enabled.includes(m);
  const out: ActivityItem[] = [];
  if (on('tasks')) for (const t of d.tasks) if (t.done && t.completedOn) out.push({ id: `t-${t.id}`, kind: 'task', at: t.updatedAt, title: `Finished “${t.title}”`, route: mod('tasks') });
  if (on('finance')) {
    for (const x of d.transactions) {
      const money = formatMoney(x.amountMinor, x.currency);
      const verb = x.type === 'income' ? 'Received' : x.type === 'saving' ? 'Saved' : 'Spent';
      out.push({ id: `x-${x.id}`, kind: 'money', at: x.createdAt, title: `${verb} ${money}`, detail: x.note || undefined, route: mod('finance') });
    }
    const debtOf = new Map(d.debts.map((x) => [x.id, x]));
    for (const p of d.payments) {
      const debt = debtOf.get(p.debtId); if (!debt) continue;
      const money = formatMoney(p.amountMinor, debt.currency);
      out.push({ id: `p-${p.id}`, kind: 'debt', at: p.createdAt, title: debt.direction === 'owe' ? `Paid ${debt.person} ${money}` : `${debt.person} paid you ${money}`, route: mod('finance') });
    }
  }
  for (const s of d.sessions) out.push({ id: `f-${s.id}`, kind: 'focus', at: s.endedAt, title: `Focused for ${mins(s.seconds)}`, detail: s.label || undefined, route: { name: 'dashboard' } });
  if (on('habits')) {
    const name = new Map(d.habits.map((h) => [h.id, h.name]));
    for (const l of d.habitLogs) { const n = name.get(l.habitId); if (n) out.push({ id: `h-${l.id}`, kind: 'habit', at: l.createdAt, title: `Checked in: ${n}`, route: mod('habits') }); }
  }
  if (on('notes')) for (const n of d.notes) out.push({ id: `n-${n.id}`, kind: 'note', at: n.updatedAt, title: n.kind === 'journal' ? 'Wrote a journal entry' : `Wrote “${n.title || 'Untitled'}”`, route: mod('notes') });
  return out.filter((i) => i.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** "Just now" · "12 min ago" · "3 h ago" · "Yesterday" · "4 days ago" · a date. */
export function ago(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now.getTime() - t) / 1000));
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86_400);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export async function loadActivity(enabled: ModuleId[], limit = 14): Promise<ActivityItem[]> {
  const [tasks, transactions, sessions, habits, habitLogs, notes, payments, debts] = await Promise.all([
    getAll('tasks'), getAll('transactions'), getAll('focus_sessions'), getAll('habits'), getAll('habit_logs'), getAll('notes'), getAll('debt_payments'), getAll('debts'),
  ]);
  return buildActivity({ enabled, tasks, transactions, sessions, habits, habitLogs, notes, payments, debts }, limit);
}
