// Meridian (Labs) — shared types. Pure declarations: imported by logic/, data/ and every component.
// Times of day are MINUTES SINCE LOCAL MIDNIGHT (0–1440). Days are DateKey strings ('YYYY-MM-DD').
import type { DateKey } from '../../lib/util/dates';

export type { DateKey };

/** Life areas are map layers. 'buffer' is travel / slack (drawn hatched, never counted as planned work). */
export type Area = 'work' | 'body' | 'money' | 'home' | 'mind' | 'buffer';
export const AREAS: readonly Area[] = ['work', 'body', 'money', 'home', 'mind', 'buffer'];
/** The five real areas (no buffer) — for pickers and per-area totals. */
export const LIFE_AREAS: readonly Exclude<Area, 'buffer'>[] = ['work', 'body', 'money', 'home', 'mind'];

/** Where a Line item came from. 'shelf' = a Meridian-only Shelf item placed on the Line. */
export type SourceKind =
  | 'task' | 'event' | 'reminder' | 'routine' | 'habit' | 'bill' | 'payday'
  | 'workout' | 'focus' | 'note' | 'journal' | 'goal' | 'shelf' | 'sample';

/** Anything dated that Meridian draws on the Line / Day Sheet. Built by the read adapter (+ placements). */
export interface MItem {
  /** Stable id: `${sourceKind}:${sourceId}` (+ `@date` for repeating sources such as routines/habits/bills). */
  id: string;
  sourceKind: SourceKind;
  sourceId: string;
  title: string;
  /** Second line ("Q1 pricing deck", "Room 4B"). */
  context?: string;
  area: Area;
  date: DateKey;
  /** null when untimed (an all-day event, a task due that day with no time). */
  start: number | null;
  end: number | null;
  allDay: boolean;
  /** Flexible items move in Reflow; fixed ones never do. */
  flexible: boolean;
  /** A Life OS task that is ticked done (tasks only). */
  done?: boolean;
  /** Marked skipped in Meridian (Close / Inspector), from its placement. */
  skipped?: boolean;
  /** Priority ("!") */
  priority?: boolean;
  /** The id of the Meridian placement that gives this item its time (if any). */
  placementId?: string;
  /** Can Meridian move/resize it? false for Life OS events, bills, routines (they belong to Life OS). */
  movable: boolean;
  /** Money items: amount in minor units, always positive; direction says which way. */
  amountMinor?: number;
  currency?: string;
  direction?: 'out' | 'in';
  /** Planned duration when untimed (task estimate), minutes. */
  estimateMin?: number | null;
  /** True for sample-data items (never written to Life OS). */
  sample?: boolean;
}

/** A stretch of time actually lived (timer session, ticked task, routine run, workout, focus session). */
export interface LivedSpan {
  id: string;
  /** The MItem it belongs to (null = unplanned time, e.g. a free timer). */
  itemId: string | null;
  date: DateKey;
  start: number;
  /** null while running (use "now"). */
  end: number | null;
  area: Area;
  title: string;
  source: 'timer' | 'focus' | 'tick' | 'routine' | 'workout' | 'sample';
}

// ---------------------------------------------------------------- Meridian's own records (IndexedDB "lifeos-labs")

/** A task / Shelf item / event placed on the Line by Meridian. Scheduling never changes the Life OS record. */
export interface Placement {
  id: string;
  sourceKind: SourceKind;
  sourceId: string;
  date: DateKey;
  start: number;
  end: number;
  flexible: boolean;
  area: Area;
  title: string;
  /** Item was marked skipped (Close / Inspector). */
  skipped?: boolean;
  /** Meridian-local "lived" mark (e.g. Mark lived on sample data or non-task items). */
  livedMark?: boolean;
  note?: string;
  sample?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Something not yet in Life OS and not yet scheduled (brain dump line, a Ctrl K "todo"). */
export interface ShelfItem {
  id: string;
  title: string;
  /** The raw line as typed (kept for Triage). */
  raw: string;
  area: Area;
  durationMin: number | null;
  group: 'unsorted' | 'manual' | 'carried' | 'goal';
  priority: boolean;
  flexible: boolean;
  /** Set once the user files it into Life OS with "Make task" (the created task id). */
  taskId?: string | null;
  dropped?: boolean;
  /** the Line item it was carried from (Close / Shelve), so carrying the same item twice never makes a second row */
  from?: string;
  sample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanSnapshotItem {
  itemId: string;
  title: string;
  area: Area;
  start: number;
  end: number;
  flexible: boolean;
}

/** The morning plan, frozen at commit (P, or automatically on the first open after 04:00). */
export interface PlanSnapshot {
  date: DateKey;
  committedAt: string;          // ISO
  auto: boolean;
  items: PlanSnapshotItem[];
  /** Set while the sample week is loaded, so Clear sample also drops a plan frozen over sample items. */
  sample?: boolean;
}

/** A Meridian timer session (lived time). The running one has endedAt null. */
export interface TimerSession {
  id: string;
  itemId: string | null;
  title: string;
  area: Area;
  date: DateKey;
  startedAt: string;            // ISO
  endedAt: string | null;       // ISO, null while running
  sample?: boolean;
}

export type LifeStatus = 'active' | 'low' | 'sick' | 'away' | 'rest';
export const LIFE_STATUSES: readonly LifeStatus[] = ['active', 'low', 'sick', 'away', 'rest'];

export interface EnergySample { at: number; level: 1 | 2 | 3 | 4 | 5 }

/** One record per date: energy taps, mood, sleep, Life status (carries forward), day type, Close. */
export interface RhythmDay {
  date: DateKey;
  energy: EnergySample[];
  mood: 1 | 2 | 3 | 4 | 5 | null;
  /** Bedtime of the night BEFORE this date and wake time on this date, minutes (bed may be > 1440? no: e.g. 23:40 = 1420). */
  sleepStart: number | null;
  sleepEnd: number | null;
  /** Set only on the day the status changed; later days inherit it (see logic/status.ts). */
  status: LifeStatus | null;
  dayTypeId: string | null;
  note: string;
  /** Close the day. */
  closedAt: string | null;
  keptPct: number | null;
  /** what Close changed while carrying (reversed by Reopen): the records to put back and the ids to delete */
  carryUndo?: CarryUndo | null;
  sample?: boolean;
  updatedAt: string;
}

/** The reverse of a set of Meridian writes (Close carry, Move all, Shelve): put these back, delete these ids. */
export interface CarryUndo {
  placements: { put: Placement[]; del: string[] };
  shelf: { put: ShelfItem[]; del: string[] };
}

export interface FrameBlock { title: string; area: Area; start: number; end: number; flexible: boolean }

/** A named day type ("Office day", "Rest Sunday") with its capacity and a template layout (Frame). */
export interface DayType {
  id: string;
  name: string;
  capacityMin: number;
  /** Weekdays it applies to by default (0 = Sun). */
  defaultFor: number[];
  frame: FrameBlock[];
  updatedAt: string;
}

export type Zoom = 1 | 2 | 3 | 4 | 5;
export type Lens = 'time' | 'money' | 'body' | 'focus';
export type ShowFilter = 'plan' | 'lived' | 'both';
export type ShelfSort = 'fits' | 'area' | 'oldest' | 'energy';
export type YearLens = 'lived' | 'busy' | 'spend' | 'habits' | 'mood' | 'accuracy';

/** Meridian preferences (one record, id 'prefs'). */
export interface LabsPrefs {
  id: 'prefs';
  wakeMin: number;              // default waking window start (06:40 = 400)
  sleepMin: number;             // default waking window end (23:15 = 1395)
  closeMin: number;             // close-the-day time (22:00 = 1320)
  defaultCapacityMin: number;   // capacity when no day type applies
  daysCount: number;            // Days zoom column count (3–14)
  lens: Lens;
  show: ShowFilter;
  shelfSort: ShelfSort;
  shelfDocked: boolean;
  yearLens: YearLens;
  updatedAt: string;
}

/** Small key/value rows (lastChecked, sampleLoaded, schema notes …). */
export interface LabsMetaRow { key: string; value: unknown }

export type LabsPage = 'today' | 'line' | 'shelf' | 'review';
export const LABS_PAGES: readonly LabsPage[] = ['today', 'line', 'shelf', 'review'];
