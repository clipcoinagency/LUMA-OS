// Reminder engine. One plan (domain/notifyPlan.ts), two ways of delivering it:
//  • In the page (browsers): every 30 s, whatever just came due rings once — a system notification
//    when Life OS is in the background, a toast when you are looking at it. Only while it's open.
//  • Android app: the next 7 days of the plan are handed to Android's alarm scheduler, re-planned
//    after every change and whenever the app goes to the background — so they ring with it closed.
// Task reminders keep their own popup (reminders.svelte.ts); this adds events, habits, the morning
// briefing, the Weekly Reset and focus-finished, and puts task reminders on the Android schedule.
import { app } from './app.svelte';
import { changes } from './db/changes.svelte';
import { get, put } from './db/idb';
import { registerPeriodic } from './pwa.svelte';
import type { NotifyPrefs } from './db/schema';
import { buildHeadline, loadHomeSnapshot, timeLabel } from './domain/home';
import { listTasks } from './domain/tasks';
import { listHabits } from './domain/habits';
import { doneOn as routineDoneOn, listRoutines, totalMinutes } from './domain/routines';
import { listReminders, ringAt, rolledForward, saveReminder, snoozed } from './domain/reminders';
import { addDays } from './util/dates';
import { loadDebtViews } from './domain/debts';
import { loadBillViews } from './domain/bills';
import { formatMoney } from './util/money';
import { loadActive, remainingMs } from './domain/focus';
import { inResetSeason } from './domain/review';
import { DEFAULT_NOTIFY, idFor, keyOf, planNotifications, type PlanInput, type Planned } from './domain/notifyPlan';
import { notifyChannel, notifyPermission, scheduleNative, showNotification, wireNativeTaps } from './notify';
import { toast } from './ui/toast.svelte';
import { playChime } from './sound';
import { detectPlatform, nativeBridge } from './platform/platform';

const LOOKBACK_MS = 15 * 60_000;     // a background tab may be throttled; still ring if we're a little late
const NATIVE_DAYS = 14;       // two weeks ahead, so the "before the day ends" nudges keep coming if you stay away
const NATIVE_MAX = 150;

/** The first time the device says yes to notifications, switch the useful ones on (reminders, the morning briefing, the
 *  before-midnight check-in …). Without `force`, never touches a choice already made in Settings; the explicit "Turn on" buttons pass `force`. */
export async function enableDefaultNotifications(force = false): Promise<void> {
  const cur = app.settings?.notify;
  if (cur && !force) return;          // already chosen in Settings: leave it
  if (cur?.enabled) return;
  await app.updateSettings({ notify: { ...DEFAULT_NOTIFY, ...(cur ?? {}), enabled: true } });
  replanSoon(300);
}

export function notifyPrefs(): NotifyPrefs { return { ...DEFAULT_NOTIFY, ...(app.settings?.notify ?? {}) }; }
/** Task reminders were system notifications before this page existed — keep that for anyone who
 *  never opened it; once they have, their switch decides. */
export function taskNotificationsOn(): boolean { const n = app.settings?.notify; return n ? n.enabled && n.tasks : true; }
export function focusNotificationsOn(): boolean { const n = app.settings?.notify; return n ? n.enabled && n.focus : true; }
// Android: set when the OS has said yes to notifications (updated each time the plan is handed over). Task, reminder and
// focus alerts are on Android's own schedule from then on — no switch in Settings is needed first.
let nativeGranted = false;
/** Android app with notifications allowed: alerts are already on Android's own schedule. */
export function nativeSchedules(): boolean { return detectPlatform() === 'capacitor' && nativeGranted; }

async function gather(fromMs: number, toMs: number): Promise<PlanInput | null> {
  const st = app.settings, ws = app.workspace;
  if (!st || !ws) return null;
  const now = new Date();
  const [snap, tasks, active, debts, bills, reminders, habitRows, routineRows] = await Promise.all([
    loadHomeSnapshot({ enabled: ws.enabledModules, name: st.displayName, currency: st.currency, weekStartsOn: st.weekStartsOn, focusTargetMin: st.focusTargetMin }),
    listTasks(),
    loadActive(),
    ws.enabledModules.includes('finance') ? loadDebtViews(keyOf(now)) : Promise.resolve([]),
    ws.enabledModules.includes('finance') ? loadBillViews(keyOf(now)) : Promise.resolve([]),
    listReminders(),
    ws.enabledModules.includes('habits') ? listHabits() : Promise.resolve([]),
    listRoutines(),
  ]);
  const doneToday = new Map(snap.habits.map((h) => [h.id, h.doneToday]));
  const todayKey = keyOf(now), tomorrowKey = addDays(todayKey, 1);
  const planned = (day: string) => tasks.filter((t) => t.dueDate === day).length + snap.events.filter((e) => e.date === day).length;
  const nowMs = now.getTime();
  return {
    now, fromMs, toMs, prefs: notifyPrefs(), tasksOn: taskNotificationsOn(), weekStartsOn: st.weekStartsOn, name: st.displayName,
    tasks, events: snap.events, reminders,
    routineNudges: routineRows.filter((r) => r.time).map((r) => ({ id: r.id, name: r.name, steps: r.steps.length, minutes: totalMinutes(r), time: r.time!, days: r.days, doneToday: routineDoneOn(r, keyOf(now)) })),
    habitReminders: habitRows.filter((h) => !h.archived && h.reminderTime).map((h) => ({ id: h.id, name: h.name, frequency: h.frequency, reminderTime: h.reminderTime!, doneToday: doneToday.get(h.id) ?? false })),
    planning: { todayTotal: planned(todayKey), tomorrowTotal: planned(tomorrowKey), overdueReminders: reminders.filter((r) => !(r.done && r.repeat === 'none') && ringAt(rolledForward(r, nowMs)) < nowMs).length },
    habitsActive: snap.habits.length > 0,
    habitsOpenToday: snap.habits.filter((h) => h.dueToday && !h.doneToday).map((h) => h.name),
    streakAtRisk: snap.habits.filter((h) => h.dueToday && !h.doneToday && h.current >= 3 && h.unit === 'day').sort((a, b) => b.current - a.current).map((h) => ({ name: h.name, streak: h.current })),
    headlineToday: buildHeadline(snap),
    resetDoneThisWeek: inResetSeason(keyOf(now), st.weekStartsOn) && snap.reset === null,
    focus: active && !active.pausedAt ? { endsAt: nowMs + remainingMs(active, nowMs), label: active.label, key: `focus|${active.startedAt}` } : null,
    timeLabel,
    bills: bills.filter((b) => b.status !== 'paused').map((b) => ({ id: b.bill.id, name: b.bill.name, dueDate: b.bill.nextDue, amount: formatMoney(b.bill.amountMinor, b.bill.currency) })),
    debts: debts.filter((d) => d.status !== 'settled' && d.debt.dueDate).map((d) => ({ id: d.debt.id, person: d.debt.person, direction: d.debt.direction, dueDate: d.debt.dueDate!, amount: formatMoney(d.balanceMinor, d.debt.currency) })),
  };
}

// ---------------------------------------------------------------- in-page engine

const FIRED = 'lifeos.notified';
function fired(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(FIRED) ?? '{}') as Record<string, number>; } catch { return memo; }
}
let memo: Record<string, number> = {};
function markFired(key: string) {
  const all = fired();
  const cutoff = Date.now() - 3 * 86_400_000;
  for (const k of Object.keys(all)) if (all[k]! < cutoff) delete all[k];
  all[key] = Date.now();
  memo = all;
  try { localStorage.setItem(FIRED, JSON.stringify(all)); } catch { /* private mode: in-memory only */ }
}

/** Let the service worker know this one already rang, so a background wake-up never shows it a second time. */
async function tellWorker(key: string) {
  try {
    const row = await get('meta', 'reminderShown');
    const shown = { ...((row?.value as Record<string, number> | undefined) ?? {}), [key]: Date.now() };
    await put('meta', { key: 'reminderShown', value: shown });
  } catch { /* storage unavailable: worst case the worker rings it once more */ }
}

async function snoozeReminder(id: string, minutes: number) {
  const cur = await get('reminders', id);
  if (cur) { await saveReminder(snoozed(cur, minutes)); replanSoon(300); }
}

async function ring(n: Planned) {
  markFired(n.key);
  void tellWorker(n.key);
  if (n.key.startsWith('rem|')) playChime();
  if (!document.hidden) {
    // a reminder stays up long enough to read, with a one-tap snooze
    const id = n.key.startsWith('rem|') ? n.key.split('|')[1] : '';
    toast(`${n.title} — ${n.body}`, id
      ? { ms: 20_000, action: { label: 'Snooze 10 min', run: () => void snoozeReminder(id, 10) } }
      : { ms: 8000 });
    return;
  }
  await showNotification({ key: n.key, title: n.title, body: n.body, route: n.route }, idFor(n.key));
}

async function tick() {
  // (stand-alone reminders ring here even when the master switch is off — the planner only returns those and the user's own switches)
  if ((await notifyChannel()) === 'native') return;
  const now = Date.now();
  const input = await gather(now - LOOKBACK_MS, now + 1);
  if (!input) return;
  const done = fired();
  // task reminders have their own popup and focus has its own chime; this engine adds the rest
  for (const n of planNotifications(input)) if (!done[n.key] && !n.key.startsWith('task|') && !n.key.startsWith('focus|')) await ring(n);
}

// ---------------------------------------------------------------- Android engine

let replanTimer: ReturnType<typeof setTimeout> | null = null;
export function replanSoon(ms = 1500) {
  if (replanTimer) clearTimeout(replanTimer);
  replanTimer = setTimeout(() => { replanTimer = null; void replanNative(); }, ms);
}

/** Browsers: keep the next 3 days of the plan in IndexedDB so the service worker can ring them when the app is
 *  closed (Periodic Background Sync, where the browser grants it — it decides when, so it is best-effort). */
export const PLAN_KEY = 'reminderPlan';
async function persistPlan() {
  try {
    if ((await notifyChannel()) === 'native' || (await notifyPermission()) !== 'granted') { await put('meta', { key: PLAN_KEY, value: { v: 1, at: Date.now(), items: [] } }); return; }
    const now = Date.now();
    const input = await gather(now - 60_000, now + 3 * 86_400_000);
    if (!input) return;
    void registerPeriodic('lifeos-reminders', 15 * 60_000);
    const items = planNotifications(input).filter((p) => !p.key.startsWith('focus|')).slice(0, 40).map((p) => ({ key: p.key, at: p.at, title: p.title, body: p.body, route: p.route }));
    await put('meta', { key: PLAN_KEY, value: { v: 1, at: now, items } });
  } catch { /* storage unavailable: the in-page engine still works */ }
}

// A one-off alert a minute from now, to prove the phone rings with the app closed (Settings → "Test a closed-app alert").
let testAt = 0;
let lastScheduleError = '';
export async function scheduleClosedAppTest(): Promise<void> { testAt = Date.now() + 60_000; await replanNative(); }

/** Android: what the phone has actually been given — permission, exact alarms, and the alerts waiting. */
export interface NativeStatus { permission: string; exact: string; pending: number; nextAt: number | null; nextTitle: string; error: string }
export async function nativeStatus(): Promise<NativeStatus | null> {
  if ((await notifyChannel()) !== 'native') return null;
  const n = (await nativeBridge())?.notifications;
  if (!n) return null;
  const list = (await n.pending?.().catch(() => [])) ?? [];
  const next = list.filter((x) => x.at && x.at > Date.now()).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))[0];
  return { permission: await n.permission(), exact: (await n.exactAlarm?.().catch(() => 'unsupported')) ?? 'unsupported', pending: list.length, nextAt: next?.at ?? null, nextTitle: next?.title ?? '', error: lastScheduleError };
}

async function replanNative() {
  void persistPlan();
  // No Settings switch is needed first: once Android allows notifications, task and reminder alerts are scheduled
  // (the planner adds the rest only when the master switch is on).
  if ((await notifyChannel()) !== 'native') return;
  void wireNativeTaps();
  nativeGranted = (await notifyPermission()) === 'granted';
  if (!nativeGranted) { await scheduleNative([]); return; }
  const now = Date.now();
  const input = await gather(now + 5_000, now + NATIVE_DAYS * 86_400_000);
  if (!input) return;
  const items = planNotifications(input).slice(0, NATIVE_MAX);
  const list = items.map((n) => ({ id: idFor(n.key), title: n.title, body: n.body, at: n.at, route: n.route }));
  if (testAt > Date.now()) list.push({ id: idFor('test|closed-app'), title: 'Test alert', body: 'Life OS can ring while it is closed. Tap to go back.', at: testAt, route: '#/settings' });
  try { await scheduleNative(list); lastScheduleError = ''; }
  catch (e) { lastScheduleError = e instanceof Error ? e.message : String(e); }
}

let started = false;
export function initNotifications() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void tick();
  setInterval(() => void tick(), 30_000);
  replanSoon(3000);
  setInterval(() => void replanNative(), 10 * 60_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void replanNative(); else void tick(); });
  let last = changes.version;
  setInterval(() => { if (changes.version !== last) { last = changes.version; replanSoon(); } }, 2000);
}
