// @ts-nocheck — reads files and runs the worker script with Node (vm); the project types do not include Node.
// The service-worker side of widgets and closed-app reminders (packaging/pwa/widgets-sw.js), run in a fake worker
// scope against a fake IndexedDB, plus sanity checks on the manifest that advertises it.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot } from '../../src/lib/db/defaults';
import { closeDB, put } from '../../src/lib/db/idb';
import { buildWidgetSnapshot } from '../../src/lib/domain/widgetData';
import type { HomeSnapshot } from '../../src/lib/domain/home';
import type { DateKey } from '../../src/lib/util/dates';

const ROOT = path.resolve(__dirname, '../..');
const CODE = fs.readFileSync(path.join(ROOT, 'packaging/pwa/widgets-sw.js'), 'utf8');

type Handler = (e: Record<string, unknown>) => void;
interface Scope {
  LifeOSWidgets: {
    cardData(s: unknown, now?: number): Record<string, unknown>;
    remindersData(s: unknown, now?: number): Record<string, unknown>;
    dueReminders(plan: unknown, shown: unknown, now: number): { key: string }[];
    routeFor(v: string): string;
    ringDue(now?: number): Promise<number>;
    getMeta(k: string): Promise<unknown>;
  };
  handlers: Record<string, Handler>;
  registration: { scope: string; showNotification: ReturnType<typeof vi.fn> };
  widgets: { updateByInstanceId: ReturnType<typeof vi.fn>; updateByTag: ReturnType<typeof vi.fn>; getByTag: ReturnType<typeof vi.fn> };
  clients: { matchAll: ReturnType<typeof vi.fn>; openWindow: ReturnType<typeof vi.fn> };
}

function load(): Scope {
  const handlers: Record<string, Handler> = {};
  const scope: Record<string, unknown> = {
    handlers,
    addEventListener: (t: string, h: Handler) => { handlers[t] = h; },
    registration: { scope: 'https://app.test/', showNotification: vi.fn(async () => undefined) },
    widgets: { updateByInstanceId: vi.fn(async () => undefined), updateByTag: vi.fn(async () => undefined), getByTag: vi.fn(async () => []) },
    clients: { matchAll: vi.fn(async () => []), openWindow: vi.fn(async () => undefined) },
    indexedDB: globalThis.indexedDB,
    caches: { match: vi.fn(async () => undefined) },
    fetch: vi.fn(async () => ({ text: async () => '{"type":"AdaptiveCard"}' })),
    location: { href: 'https://app.test/sw.js' },
    URL, Promise, Date, JSON, Object, Array, Math, isNaN, console,
  };
  scope.self = scope;
  vm.createContext(scope);
  vm.runInContext(CODE, scope);
  return scope as unknown as Scope;
}

const DAY = '2026-11-28' as DateKey;
const home = (over: Partial<HomeSnapshot> = {}): HomeSnapshot => ({
  day: DAY, minutes: 10 * 60, weekday: 6, name: 'Alex', enabled: ['tasks', 'habits', 'calendar'],
  tasks: { today: [], overdue: [], doneToday: 0 }, habits: [], goals: [], events: [], focus: { minutes: 0, target: 120 }, wellness: null, finance: null, reset: null, ...over,
});
const task = (id: string, over = {}) => ({ id, title: id, notes: '', priority: 'none' as const, dueDate: DAY, dueTime: null, reminder: false, remindedOn: null, tags: [], done: false, completedOn: null, createdOn: DAY, createdAt: '2026-11-01T00:00:00Z', updatedAt: '', ...over });

beforeEach(async () => {
  await closeDB();
  globalThis.indexedDB = new IDBFactory();
});

describe('widget card data', () => {
  it('asks to open the app once when there is no snapshot yet', () => {
    const d = load().LifeOSWidgets.cardData(null);
    expect(d).toMatchObject({ empty: true, hasTasks: false, hasEvents: false });
    expect(String(d.headline)).toMatch(/open life os/i);
  });
  it('turns the snapshot into plain lines the template can show', () => {
    const snap = buildWidgetSnapshot(home({ tasks: { today: [task('Call mum', { dueTime: '10:30' }), task('Pay rent', { priority: 'high' })], overdue: [task('Old', { dueDate: '2026-11-20' })], doneToday: 1 }, events: [{ id: 'e', title: 'Dentist', date: DAY, startTime: '15:30', allDay: false }] }), { safeDaily: '$20 safe to spend a day', now: new Date('2026-11-28T10:00:00Z') });
    const d = load().LifeOSWidgets.cardData(snap, new Date('2026-11-28T11:00:00Z').getTime());
    expect(d.summary).toBe('3 to do · 1 done · 1 overdue');
    expect((d.tasks as { text: string }[]).map((t) => t.text).join('|')).toMatch(/Call mum/);
    expect((d.tasks as { text: string }[]).some((t) => t.text.startsWith('⚠ ') && t.text.includes('Old'))).toBe(true);
    expect(d.hasEvents).toBe(true);
    expect(String(d.extras)).toContain('safe to spend');
    expect(d.stale).toBe(false);
  });
  it('says so when the snapshot is old instead of showing it as current', () => {
    const snap = buildWidgetSnapshot(home(), { safeDaily: null, now: new Date('2026-11-27T01:00:00Z') });
    const d = load().LifeOSWidgets.cardData(snap, new Date('2026-11-28T11:00:00Z').getTime());
    expect(d).toMatchObject({ stale: true, staleNote: expect.stringMatching(/open life os/i) });
  });
  it('the card template parses and only binds fields the data provides', () => {
    const tpl = fs.readFileSync(path.join(ROOT, 'packaging/pwa/widgets/today.template.json'), 'utf8');
    const data = Object.keys(load().LifeOSWidgets.cardData(buildWidgetSnapshot(home(), { safeDaily: null })));
    const used = [...tpl.matchAll(/\$\{!?([a-zA-Z]+)\}/g)].map((m) => m[1]!);
    for (const u of used) expect([...data, 'text']).toContain(u);
    JSON.parse(tpl);
    JSON.parse(fs.readFileSync(path.join(ROOT, 'packaging/pwa/widgets/today.data.json'), 'utf8'));
  });
});

describe('the Reminders widget card', () => {
  const at = new Date('2026-11-28T11:00:00Z').getTime();
  it('shows the first reminder as the headline and the rest as lines', () => {
    const snap = buildWidgetSnapshot(home(), { safeDaily: null, now: new Date('2026-11-28T10:00:00Z'), reminders: [{ title: 'Call the bank', when: 'Today, 3:07 PM' }, { title: 'Take vitamins', when: 'Tomorrow, 9:00 AM', late: true }], remindersOpen: 5 });
    const d = load().LifeOSWidgets.remindersData(snap, at);
    expect(d).toMatchObject({ eyebrow: 'REMINDERS', headline: 'Call the bank', sub: 'Today, 3:07 PM', summary: '5 reminders waiting', hasTasks: true });
    expect((d.tasks as { text: string }[])[0]!.text).toContain('Take vitamins');
  });
  it('says all clear when nothing is waiting', () => {
    const snap = buildWidgetSnapshot(home(), { safeDaily: null, now: new Date('2026-11-28T10:00:00Z') });
    expect(load().LifeOSWidgets.remindersData(snap, at)).toMatchObject({ headline: 'Nothing waiting', summary: 'All clear' });
  });
});

describe('opening from a widget button', () => {
  it('maps verbs to app routes and ignores anything unknown', () => {
    const w = load().LifeOSWidgets;
    expect(w.routeFor('add')).toBe('#/do/add-task');
    expect(w.routeFor('plan')).toBe('#/do/plan');
    expect(w.routeFor('focus')).toBe('#/do/focus');
    expect(w.routeFor('add-reminder')).toBe('#/do/add-reminder');
    expect(w.routeFor('nonsense')).toBe('#/dashboard');
    expect(w.routeFor('constructor')).toBe('#/dashboard');
    expect(w.routeFor('__proto__')).toBe('#/dashboard');
  });
  it('opens a window at the route when the app is not open', async () => {
    const s = load();
    let done: Promise<unknown> = Promise.resolve();
    s.handlers.widgetclick!({ action: 'add', waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(s.clients.openWindow).toHaveBeenCalledWith('https://app.test/#/do/add-task');
  });
});

describe('widgets board', () => {
  it('fills a widget with the template and the saved snapshot when it is added', async () => {
    await boot();
    await put('meta', { key: 'widgetSnapshot', value: buildWidgetSnapshot(home({ tasks: { today: [task('Write report')], overdue: [], doneToday: 0 } }), { safeDaily: null }) });
    const s = load();
    let done: Promise<unknown> = Promise.resolve();
    s.handlers.widgetinstall!({ widget: { instanceId: 'w1', definition: { tag: 'lifeos-today' } }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(s.widgets.updateByInstanceId).toHaveBeenCalledTimes(1);
    const [id, payload] = s.widgets.updateByInstanceId.mock.calls[0] as [string, { template: string; data: string }];
    expect(id).toBe('w1');
    expect(JSON.parse(payload.template).type).toBe('AdaptiveCard');
    expect(JSON.parse(payload.data).tasks[0].text).toContain('Write report');
  });
  it('refreshes every placed widget when the app says its data changed', async () => {
    await boot();
    const s = load();
    s.widgets.getByTag.mockImplementation(async (tag: string) => (tag === 'lifeos-today'
      ? [{ instanceId: 'a', definition: { tag } }, { instanceId: 'b', definition: { tag } }]
      : [{ instanceId: 'c', definition: { tag } }]));
    let done: Promise<unknown> = Promise.resolve();
    s.handlers.message!({ data: { type: 'widgets:refresh' }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(s.widgets.updateByInstanceId).toHaveBeenCalledTimes(3);   // two Today widgets and one Reminders widget
  });
  it('never creates the database when the app has not run yet', async () => {
    const s = load();
    expect(await s.LifeOSWidgets.getMeta('widgetSnapshot')).toBeNull();
    const names = (await (globalThis.indexedDB as IDBFactory).databases()).map((d) => d.name);
    expect(names).not.toContain('lifeos');
  });
});

describe('reminders while the app is closed', () => {
  const NOW = 1_800_000_000_000;
  const plan = (items: { key: string; at: number }[]) => ({ v: 1, at: NOW, items: items.map((i) => ({ ...i, title: 'Reminder', body: 'Pay rent', route: '#/tasks' })) });

  it('picks only what came due recently and has not rung yet', () => {
    const w = load().LifeOSWidgets;
    const due = w.dueReminders(plan([{ key: 'late', at: NOW - 10 * 3600_000 }, { key: 'due', at: NOW - 60_000 }, { key: 'future', at: NOW + 60_000 }, { key: 'rung', at: NOW - 120_000 }]), { rung: NOW - 1000 }, NOW);
    expect(due.map((d) => d.key)).toEqual(['due']);
    expect(w.dueReminders(null, null, NOW)).toEqual([]);
    expect(w.dueReminders({ items: 'oops' }, null, NOW)).toEqual([]);
  });

  it('rings a due reminder once, with the route to open, and remembers it', async () => {
    await boot();
    const now = Date.now();
    await put('meta', { key: 'reminderPlan', value: plan([{ key: 'task|1|2026|10:00', at: now - 30_000 }]) });
    const s = load();
    expect(await s.LifeOSWidgets.ringDue(now)).toBe(1);
    expect(s.registration.showNotification).toHaveBeenCalledWith('Reminder', expect.objectContaining({ body: 'Pay rent', tag: 'task|1|2026|10:00', data: { route: '#/tasks' } }));
    expect(await s.LifeOSWidgets.ringDue(now)).toBe(0);
    expect(s.registration.showNotification).toHaveBeenCalledTimes(1);
  });

  it('runs on a periodic sync with the reminders tag and ignores other tags', async () => {
    await boot();
    const now = Date.now();
    await put('meta', { key: 'reminderPlan', value: plan([{ key: 'k', at: now - 1000 }]) });
    const s = load();
    let done: Promise<unknown> = Promise.resolve();
    s.handlers.periodicsync!({ tag: 'something-else', waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(s.registration.showNotification).not.toHaveBeenCalled();
    s.handlers.periodicsync!({ tag: 'lifeos-reminders', waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(s.registration.showNotification).toHaveBeenCalledTimes(1);
  });
});

describe('manifest', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'packaging/pwa/manifest.webmanifest'), 'utf8'));
  it('advertises the Today and Reminders widgets with files that exist', () => {
    expect(m.widgets.map((w: { tag: string }) => w.tag)).toEqual(['lifeos-today', 'lifeos-reminders-widget']);
    for (const w of m.widgets) {
      for (const f of [w.ms_ac_template, w.data]) expect(fs.existsSync(path.join(ROOT, 'packaging/pwa', f)), f).toBe(true);
      JSON.parse(fs.readFileSync(path.join(ROOT, 'packaging/pwa', w.ms_ac_template), 'utf8'));
    }
  });
  it('every file the manifest points at exists (icons, widget screenshots, shortcut icons)', () => {
    const files: string[] = [...m.icons.map((i: { src: string }) => i.src), ...m.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons.map((i) => i.src))];
    for (const w of m.widgets) files.push(...w.icons.map((i: { src: string }) => i.src), ...w.screenshots.map((s: { src: string }) => s.src), w.ms_ac_template, w.data);
    for (const f of files) expect(fs.existsSync(path.join(ROOT, 'packaging/pwa', f)), f).toBe(true);
  });
  it('has shortcuts and a share target that the app understands', () => {
    expect(m.shortcuts.length).toBeLessThanOrEqual(4);
    for (const s of m.shortcuts) expect(s.url).toMatch(/^\.\/#\/(do\/(add-task|add-reminder|plan|focus)|reset)$/);
    expect(m.share_target).toMatchObject({ method: 'GET', params: { title: 'title', text: 'text', url: 'url' } });
  });
  it('is cached and imported by the main service worker', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'packaging/pwa/sw.js'), 'utf8');
    expect(sw).toContain("importScripts('widgets-sw.js')");
    expect(sw).toContain('./widgets/today.template.json');
  });
});
