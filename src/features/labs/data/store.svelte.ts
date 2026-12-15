// The Meridian store: one runes class every component reads from and calls into. See CONTRACTS.md §Store.
// - Reads: Life OS through data/adapter.ts (read-only), Meridian's own records through data/db.ts.
// - Writes: Meridian records only — except toggleDone() on a Life OS task and addTask()/makeTask(), the two allowed
//   Life OS writes, which go through the domain writers (they call bump()).
import { changes } from '../../../lib/db/changes.svelte';
import { router } from '../../../lib/router.svelte';
import { addDays, eachDay, today as todayKey, toDateKey, weekday, type DateKey } from '../../../lib/util/dates';
import type { Area, CarryUndo, DayType, LabsPage, LabsPrefs, LifeStatus, MItem, Placement, PlanSnapshot, RhythmDay, ShelfItem, TimerSession, Zoom } from '../types';
import { LABS_PAGES } from '../types';
import { buildDay, type DayModel } from '../logic/day';
import { effectiveStatus } from '../logic/status';
import { learnCurve, type Curve } from '../logic/energy';
import { parseLine, type ParseResult } from '../logic/parse';
import { reflow as runReflow, undoMoves, type ReflowResult } from '../logic/reflow';
import { minutesOf } from '../logic/time';
import type { RibbonSpan } from '../logic/ribbon';
import { buildLife, fetchEchoSource, fetchLife, fetchProofSource, writeAddTask, writeTaskDone, type LifeRaw, type LifeView } from './adapter';
import { headline as writeHeadline, type Headline } from '../logic/headline';
import { proofHabits, type ProofRow } from '../logic/proof';
import { echoes as findEchoes, type Echo } from '../logic/echoes';
import { fitsToday } from '../logic/gaps';
import { weekdayLong, weekdayShort } from '../logic/time';
import { clearAllLabs, clearSample as dbClearSample, closeLabsDB, exportLabs, getMeta, lbatch, ldelete, lgetAll, lput, onLabsChange, setMeta } from './db';
import { makeSample, type SampleExtras } from './sample';
import type { GoalView } from '../today/sheet';
import { lbToast } from '../ui/toast.svelte';

export const DEFAULT_PREFS: LabsPrefs = {
  id: 'prefs', wakeMin: 400, sleepMin: 1395, closeMin: 1320, defaultCapacityMin: 485, daysCount: 7,
  lens: 'time', show: 'both', shelfSort: 'fits', shelfDocked: true, yearLens: 'lived', updatedAt: '',
};
/** The starter day types (§5.3). Rest is also the default for Saturday and Sunday (5h, DESIGN §5.13 "Sun · Rest"). */
export const DAY_TYPE_STARTERS: Omit<DayType, 'updatedAt'>[] = [
  { id: 'dt_office', name: 'Office day', capacityMin: 485, defaultFor: [], frame: [] },
  { id: 'dt_home', name: 'Home day', capacityMin: 420, defaultFor: [], frame: [] },
  { id: 'dt_light', name: 'Light day', capacityMin: 240, defaultFor: [], frame: [] },
  { id: 'dt_rest', name: 'Rest day', capacityMin: 300, defaultFor: [0, 6], frame: [] },
];
/** A day explicitly set to the standard capacity (so a weekend can be a standard day). */
export const STANDARD_DAY = 'standard';
/** Below this many dated Life OS things in the loaded range, Meridian offers the sample week. */
export const SAMPLE_THRESHOLD = 20;
/** The morning plan freezes automatically on the first open after this minute (04:00). */
export const AUTO_COMMIT_AFTER = 240;

const nowIso = () => new Date().toISOString();
const newLabsId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export class MeridianStore {
  // ---------------------------------------------------------------- lifecycle
  ready = $state(false);
  loading = $state(false);
  error = $state<string | null>(null);
  /** Life OS (or Meridian) changed in another window: show the stale notice (§5.35). */
  stale = $state(false);

  // ---------------------------------------------------------------- clock (minute-aligned)
  nowMs = $state(Date.now());
  today = $derived(toDateKey(new Date(this.nowMs)));
  nowMin = $derived(minutesOf(new Date(this.nowMs)));

  // ---------------------------------------------------------------- route
  page = $derived<LabsPage>((() => {
    const r = router.route;
    const p = r.name === 'labs' ? r.page : undefined;
    return (LABS_PAGES as readonly string[]).includes(p ?? '') ? (p as LabsPage) : 'today';
  })());
  arg = $derived<string | undefined>(router.route.name === 'labs' ? router.route.arg : undefined);

  // ---------------------------------------------------------------- view state (not persisted unless noted)
  zoom = $state<Zoom>(2);
  /** the first date shown on the Line (Days zoom) / the date in focus for Month/Quarter/Year */
  anchor = $state<DateKey>(todayKey());
  /** selected item id (Inspector) */
  selection = $state<string | null>(null);
  commandOpen = $state(false);
  /** what the command bar opened for: N add · / search · G go to date · Ctrl K any */
  commandMode = $state<'any' | 'add' | 'search' | 'go'>('any');
  /** the Line side panel (DESIGN §5.14/§5.16): Shelf, Inspector, or hidden (\) */
  sidePanel = $state<'shelf' | 'inspector' | null>('shelf');
  /** the ? cheat sheet */
  cheatOpen = $state(false);
  aboutOpen = $state(false);
  prefs = $state<LabsPrefs>({ ...DEFAULT_PREFS });

  // ---------------------------------------------------------------- data
  life = $state<LifeView | null>(null);
  from = $state<DateKey>(todayKey());
  to = $state<DateKey>(todayKey());
  placements = $state<Placement[]>([]);
  shelfItems = $state<ShelfItem[]>([]);
  timers = $state<TimerSession[]>([]);
  rhythm = $state<RhythmDay[]>([]);
  snapshots = $state<PlanSnapshot[]>([]);
  dayTypes = $state<DayType[]>([]);
  sampleLoaded = $state(false);
  /** sample money, Echoes and goal (meta `sampleExtras`), only while the sample week is loaded */
  sampleExtras = $state<SampleExtras | null>(null);
  /** the last reflow applied (for Undo) */
  lastReflow = $state<ReflowResult | null>(null);
  /** a Reflow preview being shown (ui/LbReflow sets it while open): the Line draws original → proposed positions */
  // raw: LbReflow clears it by identity (`reflowDraft.result === r`), which a deep $state proxy would never match
  reflowDraft = $state.raw<{ date: DateKey; result: ReflowResult } | null>(null);

  // ---------------------------------------------------------------- derived
  runningTimer = $derived(this.timers.find((t) => t.endedAt === null) ?? null);
  /** the shelf as shown: Meridian Shelf items (not dropped, not filed) */
  shelf = $derived(this.shelfItems.filter((s) => !s.dropped && !s.taskId));
  /** offer the sample week (blank sheet) */
  offerSample = $derived(!this.sampleLoaded && !!this.life && this.life.datedCount < SAMPLE_THRESHOLD);
  energy = $derived.by((): { curve: Curve; learned: boolean; taps: number } => {
    const samples = this.rhythm.flatMap((r) => r.energy);
    const completions = this.timers.filter((t) => t.endedAt).map((t) => minutesOf(new Date(t.endedAt!)));
    return learnCurve({ samples, completions });
  });

  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private unsub: (() => void) | null = null;
  private stopEffects: (() => void) | null = null;
  private ownWrite = 0;
  private seenVersion = 0;

  /** Start: open the database, self-clear after a Life OS reset/restore, load today ± the Days range. Idempotent. */
  async init(): Promise<void> {
    if (this.tickTimer) return;
    this.nowMs = Date.now();
    this.tickTimer = setInterval(() => { this.nowMs = Date.now(); }, 15_000);
    // local writes refresh themselves (every write method awaits reloadLabs()); another Meridian window → notice
    this.unsub = onLabsChange((remote) => { if (remote) this.stale = true; });
    this.seenVersion = changes.version;
    this.stopEffects = $effect.root(() => {
      $effect(() => {
        const v = changes.version;
        if (v === this.seenVersion) return;
        this.seenVersion = v;
        if (this.ownWrite > 0) return;               // our own write reloads itself
        const foreign = typeof document !== 'undefined' && (document.visibilityState !== 'visible' || !document.hasFocus());
        if (foreign) this.stale = true; else void this.reload();
      });
    });
    try {
      const [prefs] = await lgetAll('prefs');
      if (prefs) this.prefs = { ...DEFAULT_PREFS, ...prefs };
      this.zoom = 2;
      this.anchor = this.today;
      // re-entering Meridian: Life OS may have changed while it was closed (the change listener was off), so re-read
      // the window kept from the last visit before widening it
      if (this.life) await this.reload();
      await this.ensureRange(addDays(this.today, -7), addDays(this.today, 14));
      await this.selfClearCheck();
      await this.autoCommit();
      this.ready = true;
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Meridian could not open its data.';
    }
  }

  dispose(): void {
    clearInterval(this.tickTimer);
    this.tickTimer = undefined;
    this.unsub?.(); this.unsub = null;
    this.stopEffects?.(); this.stopEffects = null;
    this.ready = false;
  }

  // ---------------------------------------------------------------- loading

  /** Make sure [from, to] is loaded (widens the loaded window; never shrinks it). */
  async ensureRange(from: DateKey, to: DateKey): Promise<void> {
    const f = this.life && this.from < from ? this.from : from;
    const t = this.life && this.to > to ? this.to : to;
    if (this.life && f === this.from && t === this.to) return;
    this.from = f; this.to = t;
    await this.reload();
  }

  /** Re-read Meridian records and Life OS for the loaded window. Clears the stale notice. */
  async reload(): Promise<void> {
    this.loading = true;
    try {
      await this.readLabs();
      const raw = await fetchLife(this.from, this.to, this.today);
      this.raw = raw;
      this.lastRaw = { lastResetAt: raw.lastResetAt, lastRestoreAt: raw.lastRestoreAt };
      this.life = this.withSample(buildLife(raw, { placements: this.placements, shelf: this.shelfItems, timers: this.timers }, this.today));
      this.stale = false;
      this.error = null;
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Could not read Life OS.';
    } finally {
      this.loading = false;
    }
  }
  private lastRaw: { lastResetAt: string | null; lastRestoreAt: string | null } = { lastResetAt: null, lastRestoreAt: null };

  private raw: LifeRaw | null = null;

  /** Meridian-only refresh after a Meridian write: re-reads lifeos-labs and rebuilds the view over the last Life OS
   *  read (Life OS itself is not re-read). Every write method awaits this, so state is current when it resolves. */
  async reloadLabs(): Promise<void> {
    if (!this.raw) { await this.reload(); return; }
    await this.readLabs();
    this.life = this.withSample(buildLife(this.raw, { placements: this.placements, shelf: this.shelfItems, timers: this.timers }, this.today));
  }

  /** Run a Meridian write, then refresh (the one path every Meridian write goes through). */
  private async commit<T>(p: Promise<T>): Promise<T> {
    const r = await p;
    await this.reloadLabs();
    return r;
  }

  private async readLabs(): Promise<void> {
    const [placements, shelf, timers, rhythm, snapshots, dayTypes, sample, extras] = await Promise.all([
      lgetAll('placements'), lgetAll('shelf'), lgetAll('timers'), lgetAll('rhythm'), lgetAll('snapshots'), lgetAll('daytypes'), getMeta<boolean>('sampleLoaded'), getMeta<SampleExtras>('sampleExtras'),
    ]);
    this.placements = placements; this.shelfItems = shelf; this.timers = timers; this.rhythm = rhythm;
    this.snapshots = snapshots; this.dayTypes = dayTypes; this.sampleLoaded = !!sample;
    this.sampleExtras = sample ? (extras ?? null) : null;
  }

  /** Sample money (bills, payday, the safe figure) joins the view while the sample week is loaded — Meridian only.
   *  Real Finance figures win when Life OS has them; the sample bills and payday still show as sample items. */
  private withSample(v: LifeView): LifeView {
    const x = this.sampleExtras;
    if (!x) return v;
    const inRange = (d: DateKey) => d >= v.from && d <= v.to;
    const bills = x.bills.filter((b) => inRange(b.date));
    const income = x.income.filter((i) => inRange(i.date));
    const items: MItem[] = [
      ...bills.map((b): MItem => ({ id: `bill:${b.id}@${b.date}`, sourceKind: 'bill', sourceId: `${b.id}@${b.date}`, title: b.name, area: 'money', date: b.date, start: null, end: null, allDay: true, flexible: false, movable: false, amountMinor: b.amountMinor, currency: x.currency, direction: 'out', sample: true })),
      ...income.map((i): MItem => ({ id: `payday:${i.id}`, sourceKind: 'payday', sourceId: i.id, title: i.note, area: 'money', date: i.date, start: null, end: null, allDay: true, flexible: false, movable: false, amountMinor: i.amountMinor, currency: x.currency, direction: 'in', sample: true })),
    ];
    const m = v.money;
    const money = m.financeActive
      ? { ...m, billsDue: [...m.billsDue, ...bills.map((b) => ({ billId: b.id, name: b.name, date: b.date, amountMinor: b.amountMinor, currency: x.currency }))], income: [...m.income, ...income.map((i) => ({ date: i.date, amountMinor: i.amountMinor, note: i.note }))] }
      : { currency: x.currency, financeActive: true, safeDailyMinor: x.safeDailyMinor, todayLeftMinor: x.todayLeftMinor, availableMinor: x.availableMinor, sample: true,
        billsDue: bills.map((b) => ({ billId: b.id, name: b.name, date: b.date, amountMinor: b.amountMinor, currency: x.currency })), income: income.map((i) => ({ date: i.date, amountMinor: i.amountMinor, note: i.note })) };
    return { ...v, items: [...v.items, ...items], money };
  }

  /** The sample goal (Today's Goal column) while the sample week is loaded and Life OS has no active goal. */
  sampleGoal(): GoalView | null {
    const g = this.sampleExtras?.goal;
    if (!g) return null;
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const pct = g.done / g.of;
    return { id: 'sample-goal', title: g.title, meta: `${g.done} of ${g.of} milestones · ${Math.round(pct * 100)}% · on pace · sample`, pct, pace: 'on pace', due: `due ${months[Number(g.due.slice(5, 7)) - 1]} ${g.due.slice(0, 4)}`, next: g.next };
  }

  /** §5.35: Meridian data is cleared when Life OS was reset or restored since Meridian last looked. */
  private async selfClearCheck(): Promise<void> {
    const last = await getMeta<string>('lastChecked');
    const changedAt = [this.lastRaw.lastResetAt, this.lastRaw.lastRestoreAt].filter(Boolean).sort().pop() ?? null;
    if (last && changedAt && changedAt > last) {
      await clearAllLabs();
      await this.reload();
      lbToast.show(this.lastRaw.lastRestoreAt === changedAt ? 'Meridian data was cleared because Life OS was restored from a backup.' : 'Meridian data was cleared because Life OS was reset.');
    }
    await setMeta('lastChecked', nowIso());
  }

  // ---------------------------------------------------------------- navigation

  go(page: LabsPage, arg?: string): void {
    router.go({ name: 'labs', page, arg });
  }
  setZoom(z: Zoom): void { this.zoom = z; }
  setAnchor(d: DateKey): void {
    this.anchor = d;
    void this.ensureRange(addDays(d, -7), addDays(d, Math.max(14, this.prefs.daysCount + 7)));
  }
  select(id: string | null): void { this.selection = id; }
  openCommand(mode: MeridianStore['commandMode'] = 'any'): void { this.commandMode = mode; this.commandOpen = true; }
  closeCommand(): void { this.commandOpen = false; }

  // ---------------------------------------------------------------- per-day facts

  itemsOn(date: DateKey): MItem[] { return this.life?.items.filter((i) => i.date === date) ?? []; }
  item(id: string): MItem | undefined { return this.life?.items.find((i) => i.id === id); }
  rhythmOn(date: DateKey): RhythmDay | undefined { return this.rhythm.find((r) => r.date === date); }
  snapshotOn(date: DateKey): PlanSnapshot | null { return this.snapshots.find((s) => s.date === date) ?? null; }
  statusOn(date: DateKey): { status: LifeStatus; since: DateKey | null } { return effectiveStatus(date, this.rhythm); }
  dayTypeOn(date: DateKey): DayType | null {
    const r = this.rhythmOn(date);
    if (r?.dayTypeId) return this.dayTypes.find((d) => d.id === r.dayTypeId) ?? (r.dayTypeId === STANDARD_DAY ? null : this.starter(r.dayTypeId));
    const wd = weekday(date);
    const own = this.dayTypes.find((d) => d.defaultFor.includes(wd));
    if (own) return own;
    // Saturday and Sunday are Rest days (5h) unless the user chose otherwise
    if (wd === 0 || wd === 6) return this.dayTypes.find((d) => d.id === 'dt_rest') ?? this.starter('dt_rest');
    return null;
  }
  private starter(id: string): DayType | null {
    const s = DAY_TYPE_STARTERS.find((x) => x.id === id);
    return s ? { ...s, updatedAt: '' } : null;
  }
  capacityBaseOn(date: DateKey): number { return this.dayTypeOn(date)?.capacityMin ?? this.prefs.defaultCapacityMin; }

  /** Everything a view needs to draw one day (pure logic/day.ts over the loaded data). */
  day(date: DateKey): DayModel {
    return buildDay({
      date, today: this.today, nowMin: this.nowMin, items: this.itemsOn(date), lived: this.life?.lived ?? [], snapshot: this.snapshotOn(date),
      baseCapacityMin: this.capacityBaseOn(date), status: this.statusOn(date).status, wake: this.prefs.wakeMin, sleep: this.prefs.sleepMin,
      closed: !!this.rhythmOn(date)?.closedAt,
    });
  }

  /** Everything the Shelf holds, as one list: Meridian Shelf items + open Life OS tasks with no date / overdue. */
  shelfAll(): { id: string; title: string; area: Area; durationMin: number | null; priority: boolean; group: ShelfItem['group'] | 'task'; shelf?: ShelfItem; taskItemId?: string; createdAt: string }[] {
    const mine = this.shelf.map((x) => ({ id: x.id, title: x.title, area: x.area, durationMin: x.durationMin, priority: x.priority, group: x.group, shelf: x, createdAt: x.createdAt }));
    const tasks = (this.life?.shelf ?? []).map((t) => ({ id: t.itemId, title: t.title, area: t.area, durationMin: t.durationMin, priority: t.priority, group: (t.kind === 'carried' ? 'carried' : 'task') as ShelfItem['group'] | 'task', taskItemId: t.itemId, createdAt: t.createdOn }));
    return [...mine, ...tasks];
  }

  /** "Today in one line" for `date` (§5.4): template sentence over the capacity model, never AI. */
  headlineOn(date: DateKey): Headline {
    const d = this.day(date);
    const status = this.statusOn(date).status;
    const fixed = d.blocks.filter((b) => !b.item.flexible && b.state !== 'buffer');
    const reflow = d.capacity.over ? this.reflowPreview(date) : null;
    // the sentence is written from the same preview the Reflow popover shows; the spill day is named when all land on one
    const spillDays = new Set(reflow?.spills.map((s) => s.to.date) ?? []);
    const spillDay = reflow && spillDays.size === 1 ? [...spillDays][0]! : null;
    const type = this.dayTypeOn(date);
    const fits = fitsToday(d.gaps, this.shelfAll(), 30);
    const soon = (x: DateKey) => x >= date && x <= addDays(date, 2);
    const when = (x: DateKey) => (x === date ? 'today' : x === addDays(date, 1) ? 'tomorrow' : weekdayShort(x));
    const m = this.life?.money;
    const bill = m?.billsDue.filter((b) => soon(b.date)).sort((a, b) => a.date.localeCompare(b.date))[0];
    const pay = m?.income.filter((x) => soon(x.date))[0];
    return writeHeadline({
      weekday: weekdayLong(date), plannedMin: d.capacity.plannedMin, capacityMin: d.capacity.capacityMin, overMin: d.capacity.overMin,
      freeMin: d.capacity.freeMin, status, fixedCount: fixed.length, reflowMoved: reflow?.moves.length, reflowSpill: reflow?.spills.length, reflowShelf: reflow?.toShelf.length, reflowTo: spillDay ? weekdayShort(spillDay) : null,
      firstFixed: fixed[0]?.start ?? null, restDay: !!type && /rest/i.test(type.name), shelfFitCount: [...fits.values()].filter(Boolean).length,
      datedCount: this.sampleLoaded ? undefined : this.life?.datedCount,
      money: m && (bill || pay) ? {
        currency: m.currency,
        bill: bill ? { name: bill.name, amountMinor: bill.amountMinor, when: when(bill.date) } : null,
        clearMinor: bill && m.availableMinor != null ? m.availableMinor : null,
        payday: pay ? { when: when(pay.date), amountMinor: pay.amountMinor } : null,
      } : null,
    });
  }

  /** Proof habits for the last `days` days ending today (async: reads 30 days of Life OS history). */
  async proof(days = 30): Promise<ProofRow[]> {
    return proofHabits(await fetchProofSource(this.today, days, this.timers), this.today, days);
  }

  /** Echoes for `date` (async: reads notes, workouts and finished goals of earlier years and months). */
  async echoes(date: DateKey = this.today, limit = 2): Promise<Echo[]> {
    const real = findEchoes(await fetchEchoSource(), date, limit);
    const x = this.sampleExtras;
    if (!x || real.length >= limit || date !== this.today) return real;
    const ty = Number(date.slice(0, 4)), tm = Number(date.slice(5, 7));
    const smp: Echo[] = x.echoes.filter((e) => e.date < date).map((e) => ({ ...e, sample: true, yearsAgo: e.date.slice(5) === date.slice(5) ? ty - Number(e.date.slice(0, 4)) : 0, monthsAgo: (ty - Number(e.date.slice(0, 4))) * 12 + (tm - Number(e.date.slice(5, 7))) }));
    return [...real, ...smp].slice(0, limit);
  }

  // ---------------------------------------------------------------- placing on the Line (Meridian-only records)

  private placementFor(item: MItem): Placement | undefined {
    return this.placements.find((p) => `${p.sourceKind}:${p.sourceId}` === item.id);
  }

  /** Give an item (or a Shelf item) a time. Life OS events / bills / routines can't be moved (returns false). */
  async place(target: MItem | ShelfItem, date: DateKey, start: number, end: number): Promise<boolean> {
    const isShelf = !('sourceKind' in target);
    if (!isShelf && !(target as MItem).movable) return false;
    const sourceKind = isShelf ? 'shelf' : (target as MItem).sourceKind;
    const sourceId = isShelf ? target.id : (target as MItem).sourceId;
    const existing = this.placements.find((p) => p.sourceKind === sourceKind && p.sourceId === sourceId);
    const at = nowIso();
    await this.commit(lput('placements', {
      id: existing?.id ?? newLabsId('pl'), sourceKind, sourceId, date, start, end,
      flexible: existing?.flexible ?? target.flexible, area: target.area, title: target.title, skipped: false, livedMark: existing?.livedMark,
      sample: existing?.sample ?? target.sample, createdAt: existing?.createdAt ?? at, updatedAt: at,
    }));
    return true;
  }
  move(item: MItem, date: DateKey, start: number, end: number): Promise<boolean> { return this.place(item, date, start, end); }

  /** Take an item off the Line. A Shelf item goes back to the Shelf; a task falls back to its Life OS date/time. */
  async unschedule(item: MItem): Promise<void> {
    const p = this.placementFor(item);
    if (p) await this.commit(ldelete('placements', p.id));
  }
  async setFlexible(item: MItem, flexible: boolean): Promise<void> { await this.patchPlacement(item, { flexible }); }
  async setSkipped(item: MItem, skipped: boolean): Promise<void> { await this.patchPlacement(item, { skipped }); }
  async setArea(item: MItem, area: Area): Promise<void> { await this.patchPlacement(item, { area }); }
  /** Inspector note (one line, Meridian only). */
  async setNote(item: MItem, note: string): Promise<void> { await this.patchPlacement(item, { note }); }
  /** Inspector title edit: only for Meridian-owned things (Shelf items, sample items). Life OS titles stay in Life OS. */
  async retitle(item: MItem, title: string): Promise<void> {
    const t = title.trim();
    if (!t) return;
    if (item.sourceKind === 'shelf') await this.updateShelf(item.sourceId, { title: t });
    else if (item.sourceKind === 'sample') await this.patchPlacement(item, { title: t });
  }
  private async patchPlacement(item: MItem, patch: Partial<Placement>): Promise<void> {
    const p = this.placementFor(item);
    const at = nowIso();
    if (p) { await this.commit(lput('placements', { ...p, ...patch, updatedAt: at })); return; }
    if (item.start === null || item.end === null) return;
    await this.commit(lput('placements', {
      id: newLabsId('pl'), sourceKind: item.sourceKind, sourceId: item.sourceId, date: item.date, start: item.start, end: item.end,
      flexible: item.flexible, area: item.area, title: item.title, sample: item.sample, createdAt: at, updatedAt: at, ...patch,
    }));
  }

  // ---------------------------------------------------------------- done / lived (Life OS write #1: tasks only)

  /** Tick: a Life OS task is ticked in Life OS (allowed write); anything else gets a Meridian-only lived mark. */
  async toggleDone(item: MItem): Promise<void> {
    if (item.sourceKind === 'task') {
      const was = !!item.done;
      await this.lifeWrite(() => writeTaskDone(item.sourceId, !was, item.date));
      lbToast.show(was ? `“${item.title}” is open again.` : `Done: ${item.title}.`, { label: 'Undo', run: () => this.lifeWrite(() => writeTaskDone(item.sourceId, was, item.date)) });
      return;
    }
    await this.patchPlacement(item, { livedMark: !item.done });
  }

  /** Life OS write #2: add a task (Ctrl K "Add as task"). Returns the new task id. */
  async addTask(p: ParseResult): Promise<string> {
    return this.lifeWrite(() => writeAddTask({
      title: p.title, dueDate: p.date, dueTime: p.start !== null ? `${String(Math.floor(p.start / 60)).padStart(2, '0')}:${String(p.start % 60).padStart(2, '0')}` : null,
      estimateMin: p.durationMin, priority: p.priority,
      // a typed #area ("#home") is kept as a tag, so the task keeps its area in Life OS and on the Shelf
      tags: p.areaExplicit && p.area && p.area !== 'buffer' && !p.tags.includes(p.area) ? [...p.tags, p.area] : p.tags,
    }));
  }

  /** Shelf "Make task": file a Shelf item into Life OS as a task (Life OS write #2). */
  async makeTask(s: ShelfItem, dueDate: DateKey | null = null): Promise<string> {
    const id = await this.lifeWrite(() => writeAddTask({ title: s.title, dueDate, estimateMin: s.durationMin, priority: s.priority }));
    await this.commit(lput('shelf', { ...s, taskId: id, updatedAt: nowIso() }));
    return id;
  }

  private async lifeWrite<T>(fn: () => Promise<T>): Promise<T> {
    this.ownWrite++;
    try { return await fn(); } finally { this.ownWrite--; this.seenVersion = changes.version; await this.reload(); }
  }

  // ---------------------------------------------------------------- the Shelf (Meridian-only)

  async addShelf(raw: string, extra: Partial<ShelfItem> = {}): Promise<ShelfItem | null> {
    const p = parseLine(raw, { today: this.today });
    if (!p.title) return null;
    const at = nowIso();
    const s: ShelfItem = { id: newLabsId('sh'), title: p.title, raw, area: p.area ?? 'work', durationMin: p.durationMin, group: 'unsorted', priority: p.priority, flexible: true, createdAt: at, updatedAt: at, ...extra };
    await this.commit(lput('shelf', s));
    return s;
  }
  async updateShelf(id: string, patch: Partial<ShelfItem>): Promise<void> {
    const s = this.shelfItems.find((x) => x.id === id);
    if (s) await this.commit(lput('shelf', { ...s, ...patch, updatedAt: nowIso() }));
  }
  async dropShelf(id: string): Promise<void> {
    const s = this.shelfItems.find((x) => x.id === id);
    if (!s) return;
    await this.commit(lput('shelf', { ...s, dropped: true, updatedAt: nowIso() }));
    lbToast.show(`Dropped “${s.title}”.`, { label: 'Undo', run: () => this.updateShelf(id, { dropped: false }) });
  }

  // ---------------------------------------------------------------- plan snapshot

  /** Freeze the plan for `date` (P, or automatically on the first open after 04:00). */
  async commitPlan(date: DateKey = this.today, auto = false): Promise<void> {
    const d = this.day(date);
    const items = d.blocks.filter((b) => b.state !== 'buffer' && b.item.start !== null && b.item.end !== null)
      .map((b) => ({ itemId: b.item.id, title: b.item.title, area: b.item.area, start: b.item.start!, end: b.item.end!, flexible: b.item.flexible }));
    await this.commit(lput('snapshots', { date, committedAt: nowIso(), auto, items, ...(this.sampleLoaded ? { sample: true } : {}) }));
  }
  private async autoCommit(): Promise<void> {
    if (this.nowMin >= AUTO_COMMIT_AFTER && !this.snapshotOn(this.today) && this.itemsOn(this.today).some((i) => i.start !== null && i.end !== null)) await this.commitPlan(this.today, true);
  }

  // ---------------------------------------------------------------- timer (lived time)

  async startTimer(t: { itemId: string | null; title: string; area: Area; sample?: boolean }): Promise<void> {
    const at = nowIso();
    const ops: Parameters<typeof lbatch>[0] = [];
    if (this.runningTimer) ops.push({ store: 'timers', put: [{ ...this.runningTimer, endedAt: at }] });
    ops.push({ store: 'timers', put: [{ id: newLabsId('tm'), itemId: t.itemId, title: t.title, area: t.area, date: this.today, startedAt: at, endedAt: null, ...(t.sample ? { sample: true } : {}) }] });
    await this.commit(lbatch(ops));
  }
  /** Timer pill "+5 min": count `min` more minutes on the running timer (moves its start earlier, never before its day). */
  async nudgeTimer(min: number): Promise<void> {
    const r = this.runningTimer;
    if (!r) return;
    const [y, m, d] = r.date.split('-').map(Number);
    const midnight = new Date(y!, m! - 1, d!).getTime();
    const startedAt = new Date(Math.max(midnight, Date.parse(r.startedAt) - min * 60_000)).toISOString();
    await this.commit(lput('timers', { ...r, startedAt }));
  }
  async stopTimer(): Promise<void> {
    const r = this.runningTimer;
    if (r) await this.commit(lput('timers', { ...r, endedAt: nowIso() }));
  }

  // ---------------------------------------------------------------- rhythm

  private async patchRhythm(date: DateKey, patch: Partial<RhythmDay>): Promise<void> {
    const r = this.rhythmOn(date) ?? { date, energy: [], mood: null, sleepStart: null, sleepEnd: null, status: null, dayTypeId: null, note: '', closedAt: null, keptPct: null, updatedAt: '' };
    await this.commit(lput('rhythm', { ...r, ...patch, updatedAt: nowIso() }));
  }
  /** Log an energy tap (today by default; the Close screen of an earlier day passes that `date`). */
  tapEnergy(level: 1 | 2 | 3 | 4 | 5, at: number = this.nowMin, date: DateKey = this.today): Promise<void> {
    const r = this.rhythmOn(date);
    return this.patchRhythm(date, { energy: [...(r?.energy ?? []), { at, level }] });
  }
  setStatus(status: LifeStatus, date: DateKey = this.today): Promise<void> { return this.patchRhythm(date, { status }); }
  setDayType(date: DateKey, dayTypeId: string | null): Promise<void> { return this.patchRhythm(date, { dayTypeId }); }
  setMood(date: DateKey, mood: RhythmDay['mood']): Promise<void> { return this.patchRhythm(date, { mood }); }
  setSleep(date: DateKey, sleepStart: number | null, sleepEnd: number | null): Promise<void> { return this.patchRhythm(date, { sleepStart, sleepEnd }); }
  async saveDayType(t: Omit<DayType, 'updatedAt'>): Promise<void> { await this.commit(lput('daytypes', { ...t, updatedAt: nowIso() })); }
  async deleteDayType(id: string): Promise<void> { await this.commit(ldelete('daytypes', id)); }

  /** Close the day (§5.26): records kept % and the note in Meridian only (never a Life OS journal entry). `carry`
   *  applies the carried decisions after the close is recorded; what it changed is kept with the close, so Reopen
   *  puts every placement, skipped flag and Shelf row back as it was. */
  async closeDay<T>(date: DateKey, note = '', carry?: () => Promise<T>): Promise<T | undefined> {
    await this.patchRhythm(date, { closedAt: nowIso(), keptPct: this.day(date).diff.keptPct, note, carryUndo: null });
    if (!carry) return undefined;
    const { result, undo } = await this.tracked(carry);
    await this.patchRhythm(date, { carryUndo: undo });
    return result;
  }
  /** Reopen a closed day (Review "Reopen"): clears the close and reverses its carried decisions; the note and taps
   *  stay. Meridian only. */
  async reopenDay(date: DateKey): Promise<void> {
    const u = this.rhythmOn(date)?.carryUndo;
    if (u) await this.revert(u);
    await this.patchRhythm(date, { closedAt: null, keptPct: null, carryUndo: null });
  }

  // ---------------------------------------------------------------- undoable groups of Meridian writes

  /** Run `fn` (Meridian writes only) and return how to reverse exactly what it changed in placements and the Shelf. */
  async tracked<T>(fn: () => Promise<T>): Promise<{ result: T; undo: CarryUndo }> {
    const snap = <X>(xs: X[]) => xs.map((x) => $state.snapshot(x) as X);
    const p0 = snap(this.placements), s0 = snap(this.shelfItems);
    const result = await fn();
    const rev = <X extends { id: string; updatedAt: string }>(before: X[], after: X[]) => {
      const was = new Map(before.map((x) => [x.id, x]));
      const now = new Map(after.map((x) => [x.id, x]));
      const put = before.filter((x) => { const n = now.get(x.id); return !n || n.updatedAt !== x.updatedAt || JSON.stringify(n) !== JSON.stringify(x); });
      const del = after.filter((x) => !was.has(x.id)).map((x) => x.id);
      return { put, del };
    };
    return { result, undo: { placements: rev(p0, snap(this.placements)), shelf: rev(s0, snap(this.shelfItems)) } };
  }
  /** Put back what `tracked` recorded. */
  async revert(u: CarryUndo): Promise<void> {
    await this.commit(lbatch([{ store: 'placements', put: u.placements.put, del: u.placements.del }, { store: 'shelf', put: u.shelf.put, del: u.shelf.del }]));
  }

  // ---------------------------------------------------------------- reflow

  /** Preview a reflow of `date` from now (today) — nothing is written. */
  reflowPreview(date: DateKey = this.today): ReflowResult {
    const toR = (d: DayModel) => ({
      date: d.date, wake: this.prefs.wakeMin, sleep: this.prefs.sleepMin, capacityMin: d.capacity.capacityMin,
      items: d.blocks.filter((b) => b.state !== 'skipped').map((b) => ({
        id: b.item.id, title: b.item.title, start: b.start, end: b.end,
        flexible: b.item.flexible && b.item.movable, started: b.state === 'lived' || b.state === 'running', buffer: b.state === 'buffer',
      })),
    });
    const next = eachDay(addDays(date, 1), addDays(date, 7)).map((d) => toR(this.day(d)));
    return runReflow({ day: toR(this.day(date)), now: date === this.today ? this.nowMin : this.prefs.wakeMin, next });
  }
  async applyReflow(r: ReflowResult): Promise<void> {
    const at = nowIso();
    const puts: Placement[] = [];
    const dels: string[] = [];
    for (const m of [...r.moves, ...r.spills]) {
      const it = this.item(m.id);
      if (!it) continue;
      const p = this.placementFor(it);
      puts.push({ ...(p ?? { id: newLabsId('pl'), sourceKind: it.sourceKind, sourceId: it.sourceId, flexible: it.flexible, area: it.area, title: it.title, sample: it.sample, createdAt: at }), date: m.to.date, start: m.to.start, end: m.to.end, updatedAt: at });
    }
    for (const s of r.toShelf) { const it = this.item(s.id); const p = it && this.placementFor(it); if (p) dels.push(p.id); }
    // tracked: Undo puts back exactly what changed, including placements sent back to the Shelf (deleted)
    const { undo } = await this.tracked(() => this.commit(lbatch([{ store: 'placements', put: puts, del: dels }])));
    this.lastReflow = r;
    this.lastReflowUndo = undo;
    lbToast.show(`Reflowed ${r.movedCount} ${r.movedCount === 1 ? 'item' : 'items'}.`, { label: 'Undo', run: () => this.undoReflow() });
  }
  private lastReflowUndo: CarryUndo | null = null;
  async undoReflow(): Promise<void> {
    const r = this.lastReflow;
    if (!r) return;
    if (this.lastReflowUndo) {
      await this.revert(this.lastReflowUndo);
      this.lastReflow = null;
      this.lastReflowUndo = null;
      return;
    }
    const at = nowIso();
    const puts: Placement[] = [];
    for (const u of undoMoves(r)) {
      const p = this.placements.find((x) => `${x.sourceKind}:${x.sourceId}` === u.id);
      if (p) puts.push({ ...p, date: u.to.date, start: u.to.start, end: u.to.end, updatedAt: at });
    }
    await this.commit(lbatch([{ store: 'placements', put: puts }]));
    this.lastReflow = null;
  }

  // ---------------------------------------------------------------- prefs

  async setPrefs(patch: Partial<Omit<LabsPrefs, 'id'>>): Promise<void> {
    this.prefs = { ...this.prefs, ...patch, updatedAt: nowIso() };
    await lput('prefs', $state.snapshot(this.prefs) as LabsPrefs);
  }

  // ---------------------------------------------------------------- sample, export, clear

  async loadSample(): Promise<void> {
    const s = makeSample(this.today, this.nowMin);
    await this.commit(lbatch([
      { store: 'placements', put: s.placements }, { store: 'shelf', put: s.shelf }, { store: 'timers', put: s.timers }, { store: 'rhythm', put: s.rhythm },
      { store: 'snapshots', put: s.snapshots },
      { store: 'meta', put: [{ key: 'sampleLoaded', value: true }, { key: 'sampleExtras', value: s.extras }] },
    ]));
    // the sample is the first thing timed today: freeze the plan now, as the next open after 04:00 would (marked sample)
    await this.autoCommit();
  }
  async clearSample(): Promise<void> {
    await this.commit(dbClearSample());
    lbToast.show('Sample cleared.');
  }
  /** "Export Meridian data (JSON)": a JSON string of every Meridian store (the caller downloads it). */
  async exportJson(): Promise<string> { return JSON.stringify(await exportLabs(), null, 2); }
  /** "Clear Meridian data": empties lifeos-labs. Life OS is untouched. */
  async clearAll(): Promise<void> {
    await clearAllLabs();
    await this.commit(setMeta('lastChecked', nowIso()));
    this.prefs = { ...DEFAULT_PREFS };
    lbToast.show('Meridian data cleared. Life OS was not changed.');
  }

  // ---------------------------------------------------------------- Year Ribbon data (read-only, not kept in the store)

  /** Lived (or planned, for future days) spans for a whole year, for logic/ribbon.ts ribbonCells(). */
  async yearSpans(year: number): Promise<RibbonSpan[]> {
    const from = `${year}-01-01` as DateKey, to = `${year}-12-31` as DateKey;
    const raw = await fetchLife(from, to, this.today);
    const view = buildLife(raw, { placements: this.placements, shelf: this.shelfItems, timers: this.timers }, this.today);
    const spans: RibbonSpan[] = view.lived.filter((l) => l.end !== null).map((l) => ({ date: l.date, start: l.start, end: l.end!, area: l.area }));
    for (const i of view.items) if (i.start !== null && i.end !== null && (i.date >= this.today || i.done)) spans.push({ date: i.date, start: i.start, end: i.end, area: i.area });
    for (const r of this.rhythm) if (r.date >= from && r.date <= to && r.sleepEnd !== null) spans.push({ date: r.date, start: 0, end: r.sleepEnd, area: 'sleep' });
    return spans;
  }

  /** The whole year read from Life OS (read-only, not kept in the store) for the Year Ribbon lenses (line/zoom/year.ts):
   *  the year's LifeView plus expense totals per day (Spending lens) in the Life OS currency. */
  async yearSource(year: number): Promise<{ view: LifeView; expenses: { date: DateKey; amountMinor: number }[]; currency: string }> {
    const from = `${year}-01-01` as DateKey, to = `${year}-12-31` as DateKey;
    const raw = await fetchLife(from, to, this.today);
    const view = buildLife(raw, { placements: this.placements, shelf: this.shelfItems, timers: this.timers }, this.today);
    const expenses = raw.txns.filter((t) => t.type === 'expense' && t.currency === raw.currency && t.date >= from && t.date <= to && t.amountMinor > 0)
      .map((t) => ({ date: t.date, amountMinor: t.amountMinor }));
    return { view, expenses, currency: raw.currency };
  }
}

/** The one store instance. LabsApp calls init() on mount and dispose() on unmount. */
export const meridian = new MeridianStore();

/** Test helper: close the database connection between tests. */
export const _closeForTests = closeLabsDB;
