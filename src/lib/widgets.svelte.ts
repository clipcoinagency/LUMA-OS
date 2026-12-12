// Publishes "your day" to everything outside the app window: the Android home-screen widget, the Windows widgets
// board (via the service worker), the app-icon badge, and the desktop pop-out. The snapshot is rebuilt a moment
// after anything changes, and when the app is hidden — never sent anywhere, only stored on this device.
import { app } from './app.svelte';
import { changes } from './db/changes.svelte';
import { getAll, put } from './db/idb';
import { loadHomeSnapshot } from './domain/home';
import { buildForecast } from './domain/forecast';
import { upcomingReminders, ringAt, whenLabel } from './domain/reminders';
import { dueText, loadBillViews } from './domain/bills';
import { transactionsInRange } from './domain/finance';
import { badgeCount, buildWidgetSnapshot, nowInputOf, orderTasks, type WidgetMoney, type WidgetReminder, type WidgetSnapshot } from './domain/widgetData';
import type { DateKey } from './util/dates';
import type { HomeSnapshot } from './domain/home';
import { toArgb, withAlpha, type WidgetTheme } from './domain/widgetTheme';
import type { Task } from './db/schema';
import { endOfMonth, startOfMonth } from './util/dates';
import { formatMoney } from './util/money';
import { nativeBridge, detectPlatform } from './platform/platform';
import { prefs } from './ui/prefs.svelte';
import { registerPeriodic } from './pwa.svelte';

export const SNAPSHOT_KEY = 'widgetSnapshot';

async function loadParts(): Promise<{ home: HomeSnapshot; safe: string | null; now: Date; reminders: WidgetReminder[]; remindersOpen: number; money: WidgetMoney | null } | null> {
  const st = app.settings, ws = app.workspace;
  if (!st || !ws || !ws.onboarded) return null;
  const now = new Date();
  const home = await loadHomeSnapshot({ enabled: ws.enabledModules, name: st.displayName, currency: st.currency, weekStartsOn: st.weekStartsOn, focusTargetMin: st.focusTargetMin, now });
  let safe: string | null = null;
  let money: WidgetMoney | null = null;
  if (ws.enabledModules.includes('finance')) {
    const [txns, bills] = await Promise.all([transactionsInRange(startOfMonth(home.day), endOfMonth(home.day)), getAll('bills')]);
    const f = buildForecast({ day: home.day, currency: st.currency, txns, bills });
    if (f.safeDailyMinor !== null) safe = `${formatMoney(f.safeDailyMinor, st.currency)} safe to spend a day`;
    const views = (await loadBillViews(home.day)).filter((v) => v.status !== 'paused').sort((a, b) => a.bill.nextDue.localeCompare(b.bill.nextDue)).slice(0, 4);
    money = { safe, bills: views.map((v) => ({ name: v.bill.name, due: dueText(v), amount: formatMoney(v.bill.amountMinor, v.bill.currency) })) };
  }
  const locale = st.locale ?? undefined;
  const timeLabel = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)); };
  const dateLabel = (d: DateKey) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const open = await upcomingReminders(now.getTime(), 30);
  const reminders = open.slice(0, 6).map((r) => ({ title: r.title, when: whenLabel(r, home.day, timeLabel, dateLabel), ...(ringAt(r) < now.getTime() ? { late: true } : {}) }));
  return { home, safe, now, reminders, remindersOpen: open.length, money };
}

/** Build the snapshot from the user's records (null until the workspace is ready). */
export async function loadWidgetSnapshot(): Promise<WidgetSnapshot | null> {
  const p = await loadParts();
  if (!p) return null;
  const snap = buildWidgetSnapshot(p.home, { safeDaily: p.safe, now: p.now, reminders: p.reminders, remindersOpen: p.remindersOpen, money: p.money });
  const theme = readTheme();
  return theme ? { ...snap, theme } : snap;
}

/** The colours the app is showing right now (whatever theme is on), in the form the Android widgets want. */
export function readTheme(): WidgetTheme | undefined {
  if (typeof document === 'undefined' || !document.body) return undefined;
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  try {
    const get = (token: string): string | null => { probe.style.color = ''; probe.style.color = `var(${token})`; return toArgb(getComputedStyle(probe).color); };
    const surface = get('--surface'), text = get('--text'), text2 = get('--text-2'), accent = get('--accent'), accent2 = get('--accent-2'), onAccent = get('--on-accent'), danger = get('--danger');
    if (!surface || !text || !accent) return undefined;
    const root = document.documentElement;
    return {
      name: root.getAttribute('data-theme') ?? '', square: root.getAttribute('data-style') === 'almanac',
      surface, text, text2: text2 ?? text, accent, accent2: accent2 ?? accent, onAccent: onAccent ?? '#FFFFFFFF', danger: danger ?? '#FFB23C3C',
      line: withAlpha(accent, 0.5),
    };
  } catch { return undefined; } finally { probe.remove(); }
}
const themeKey = () => (typeof document === 'undefined' ? '' : `${document.documentElement.getAttribute('data-theme')}|${document.documentElement.getAttribute('data-style')}`);

/** Everything the pop-out window shows: the snapshot, plus the open tasks themselves (so they can be ticked off). */
export async function loadWidgetView(): Promise<{ snap: WidgetSnapshot; tasks: Task[] } | null> {
  const p = await loadParts();
  if (!p) return null;
  const input = nowInputOf(p.home);
  return { snap: buildWidgetSnapshot(p.home, { safeDaily: p.safe, now: p.now, reminders: p.reminders, remindersOpen: p.remindersOpen, money: p.money }), tasks: p.home.enabled.includes('tasks') ? orderTasks(input).slice(0, 8) : [] };
}

async function setBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try { if (n > 0) await nav.setAppBadge?.(n); else await nav.clearAppBadge?.(); } catch { /* not supported here, or not installed */ }
}

let last = '';
let themeRetries = 0;
/** Build, store and publish. Safe to call often: an unchanged snapshot is not re-sent. */
export async function publishWidgets(force = false): Promise<WidgetSnapshot | null> {
  const snap = await loadWidgetSnapshot();
  if (!snap) return null;
  // the theme could not be read yet (page still starting up): try again shortly, a few times, so widgets never stay un-themed
  if (!snap.theme && themeRetries < 5) { themeRetries++; soon(2500); } else if (snap.theme) themeRetries = 0;
  const fingerprint = JSON.stringify({ ...snap, updatedAt: '' });
  if (!force && fingerprint === last) return snap;
  last = fingerprint;
  try { await put('meta', { key: SNAPSHOT_KEY, value: snap }); } catch { /* storage unavailable: nothing to publish to */ }
  // 1. the service worker (Windows widgets board, periodic refresh)
  try { const reg = await navigator.serviceWorker?.getRegistration?.(); reg?.active?.postMessage({ type: 'widgets:refresh' }); } catch { /* no service worker (file/desktop/Android shell) */ }
  // 2. the app-icon badge: what is still open today
  if (prefs.badge) void setBadge(badgeCount(snap)); else void setBadge(0);
  // 3. the Android home-screen widget
  if (detectPlatform() === 'capacitor') { try { await (await nativeBridge())?.widget?.update(JSON.stringify(snap)); } catch { /* bridge without widgets */ } }
  return snap;
}

// ---------------------------------------------------------------- the pop-out window

interface DocPip { requestWindow(o?: { width?: number; height?: number }): Promise<Window> }
export const canFloat = (): boolean => typeof window !== 'undefined' && 'documentPictureInPicture' in window;

/**
 * Open the small Today window. Chromium desktop (Edge/Chrome) can keep it floating above every other window
 * (Document Picture-in-Picture); anywhere else it opens as a small separate window. Resolves to which one.
 */
export async function popOut(): Promise<'floating' | 'window' | 'blocked'> {
  const pip = (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture;
  if (pip) {
    try {
      const w = await pip.requestWindow({ width: 340, height: 500 });
      // the floating window starts empty: give it the app's styles and look, then draw the widget in it
      const root = document.documentElement;
      for (const a of ['data-theme', 'data-style', 'data-glass-tint', 'data-clarity', 'data-calm', 'data-reduce-transparency', 'data-reduce-motion', 'class', 'style', 'lang']) { const v = root.getAttribute(a); if (v !== null) w.document.documentElement.setAttribute(a, v); }
      // Glass: the refraction filters live in this document's SVG defs, which the floating window cannot see — it gets
      // the no-lens tier (blur + rim only) instead of url() references that would resolve to nothing
      w.document.documentElement.classList.remove('has-lens', 'lens-xl');
      w.document.documentElement.classList.add('no-lens');
      w.document.documentElement.dataset.lensTier = '0';
      for (const n of document.head.querySelectorAll('style, link[rel="stylesheet"]')) w.document.head.appendChild(n.cloneNode(true));
      w.document.title = 'Life OS — Today';
      const [{ mount, unmount }, { default: WidgetView }] = await Promise.all([import('svelte'), import('../features/widget/WidgetView.svelte')]);
      const host = w.document.createElement('div');
      w.document.body.style.margin = '0';
      w.document.body.appendChild(host);
      const c = mount(WidgetView, { target: host, props: { inline: true } });
      w.addEventListener('pagehide', () => { try { void unmount(c); } catch { /* already gone */ } });
      return 'floating';
    } catch { /* needs a click, or the browser said no: fall back to a normal small window */ }
  }
  const url = location.href.replace(/#.*$/, '') + '#/widget';
  const w = window.open(url, 'lifeos-today', 'popup=yes,width=360,height=540');
  return w ? 'window' : 'blocked';
}

/** Android: a widget tap opened the app — go where it asked (e.g. "#/do/add-task"). Only app routes are accepted. */
async function followWidgetTap() {
  if (detectPlatform() !== 'capacitor') return;
  try {
    const route = await (await nativeBridge())?.widget?.takeRoute();
    if (route && /^#\/[a-z/-]{1,40}$/.test(route)) location.hash = route;
  } catch { /* bridge without widgets */ }
}

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const soon = (ms = 1200) => { if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; void publishWidgets(); }, ms); };

/** Start once from the app shell. */
export function initWidgets() {
  if (started || typeof window === 'undefined') return;
  started = true;
  soon(2500);
  void followWidgetTap();
  window.addEventListener('lifeosroute', () => void followWidgetTap());
  void registerPeriodic('lifeos-widgets', 60 * 60_000);
  let seen = changes.version;
  let seenTheme = themeKey();
  setInterval(() => { if (changes.version !== seen) { seen = changes.version; soon(); } if (themeKey() !== seenTheme) { seenTheme = themeKey(); soon(400); } }, 1500);   // anything changed, or the theme was switched
  setInterval(() => soon(100), 5 * 60_000);                                                        // the clock moves on ("next up" changes)
  document.addEventListener('visibilitychange', () => { if (document.hidden) soon(50); else void followWidgetTap(); });
  window.addEventListener('pagehide', () => void publishWidgets(true));
}
