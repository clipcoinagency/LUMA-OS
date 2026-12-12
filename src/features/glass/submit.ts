// Turns one captured line into a task or a reminder (the Glass add bar and Create sheet). Same rules as the
// dashboard's quick capture: a reminder needs a minute (an hour from now when none was typed, tomorrow when today's
// time has passed); a task with no date is for today. "for 45 min" becomes the task's estimate.
import { parseCapture, type Capture } from '../../lib/domain/capture';
import { createTask } from '../../lib/domain/tasks';
import { addReminder, REPEAT_LABEL } from '../../lib/domain/reminders';
import { enableDefaultNotifications, replanSoon } from '../../lib/notifications.svelte';
import { notifyPermission, requestNotifyPermission } from '../../lib/notify';
import { requestNotificationPermission } from '../../lib/reminders.svelte';
import { timeLabel } from '../../lib/domain/home';
import { takeDuration } from '../../lib/domain/ribbon';
import { addDays, formatDateKey, type DateKey } from '../../lib/util/dates';
import { toast } from '../../lib/ui/toast.svelte';

export interface Parsed extends Capture { estimate: number | null }

export function parseLine(text: string, today: DateKey): Parsed | null {
  if (!text.trim()) return null;
  const d = takeDuration(text);
  return { ...parseCapture(d.rest, today), estimate: d.minutes };
}

export const dayLabel = (k: string, today: DateKey): string =>
  k === today ? 'Today' : k === addDays(today, 1) ? 'Tomorrow' : formatDateKey(k as DateKey, { weekday: 'short', day: 'numeric', month: 'short' });

const pad = (n: number) => String(n).padStart(2, '0');

/** Where a reminder will ring (date + time), following the rules above. */
export function reminderSlot(p: Pick<Capture, 'dueDate' | 'dueTime'>, today: DateKey, now = new Date()): { date: DateKey; time: string } {
  let day = (p.dueDate ?? today) as DateKey;
  const time = p.dueTime ?? (day !== today ? '09:00' : `${pad((now.getHours() + 1) % 24)}:${pad(now.getMinutes())}`);
  if (day === today && time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`) day = addDays(today, 1);
  if (!p.dueDate && !p.dueTime && now.getHours() === 23) day = addDays(today, 1);
  return { date: day, time };
}

/** Saves the line as `kind` and toasts what happened. Returns true when something was saved. */
export async function saveLine(p: Parsed, kind: 'task' | 'reminder', today: DateKey): Promise<boolean> {
  if (!p.title) return false;
  if (kind === 'reminder') {
    const { date, time } = reminderSlot(p, today);
    await addReminder({ title: p.title, date, time, repeat: p.repeat ?? 'none' });
    if ((await notifyPermission()) === 'default') await requestNotifyPermission();
    if ((await notifyPermission()) === 'granted') await enableDefaultNotifications();
    replanSoon(300);
    toast(`Reminder set — ${dayLabel(date, today)}, ${timeLabel(time)}${p.repeat ? ` · ${REPEAT_LABEL[p.repeat].toLowerCase()}` : ''}`, { tone: 'success' });
    return true;
  }
  await createTask({ title: p.title, dueDate: p.dueDate ?? today, dueTime: p.dueTime, reminder: p.reminder, priority: p.priority ?? 'none', tags: p.tags, estimateMin: p.estimate });
  if (p.reminder) requestNotificationPermission();
  toast(`Added “${p.title}” — ${dayLabel(p.dueDate ?? today, today)}${p.dueTime ? `, ${timeLabel(p.dueTime)}` : ''}`);
  return true;
}
