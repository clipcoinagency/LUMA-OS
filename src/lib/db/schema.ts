// Life OS data schema — version 4 (v4 adds the Debts tracker + Bills & subscriptions: debts, debt_payments, bills; v2 added projects, focus_sessions and reviews; v3 adds the Study & Read
// stores: books, reading_logs, decks, cards, card_reviews). Every earlier store is untouched and every field
// added to an older record type is optional, so v1/v2 data and backups load as-is.
//
// Rules (from Phase 0):
//  • History is never overwritten: every historical fact is its own dated row (habit log, goal
//    check-in, wellness day, transaction, task completion) so any past day can be reconstructed.
//  • Calendar days are local DateKeys ("YYYY-MM-DD"); moments are ISO UTC timestamps.
//  • Money is integer minor units + currency code.
//  • SCHEMA_VERSION only increases. Changing a store = a new migration step, never an edit of v1.

import type { DateKey } from '../util/dates';

export const DB_NAME = 'lifeos';
export const SCHEMA_VERSION = 6;

export const MODULE_IDS = ['tasks', 'goals', 'habits', 'calendar', 'notes', 'wellness', 'finance', 'work', 'study'] as const;
/** The areas switched on for a brand-new workspace (Work and Study are opt-in). */
export const DEFAULT_MODULES: readonly ModuleId[] = ['tasks', 'goals', 'habits', 'calendar', 'notes', 'wellness', 'finance'];
export type ModuleId = (typeof MODULE_IDS)[number];

export type ThemeId = 'paper' | 'ink' | 'nebula' | 'soft' | 'light' | 'dark' | 'glass';

// ---------------------------------------------------------------- records

interface Stamped {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface Settings {
  id: 'settings';
  displayName: string;
  theme: ThemeId;
  currency: string;
  weekStartsOn: 0 | 1;
  locale: string | null;          // null = device default
  units: { weight: 'kg' | 'lb'; water: 'ml' | 'oz' | 'glasses' };
  reduceMotion: boolean;          // in addition to the OS setting
  backupReminderDays: number;     // 0 = off
  focusTargetMin?: number;        // daily focus goal in minutes (default 120)
  readingGoal?: number;           // books to finish this year (0/undefined = no goal)
  waterGoal?: number;             // daily water goal in units.water (undefined = 8 glasses / 2000 ml / 64 oz)
  notify?: NotifyPrefs;           // reminders & system notifications (undefined = never set up; see lib/notifications)
  almanacAuto?: boolean;          // Paper/Night Ink: turn to Night Ink after dark, back to Paper in the morning
  calmVisuals?: boolean;          // "Calmer visuals": still background, no pointer light, lighter blurs (undefined = automatic: on for a low-power touch device)
  glassTint?: boolean;            // Glass (old builds): "Tinted" — read as glassClarity 'frosted' when glassClarity is unset
  glassClarity?: 'clear' | 'balanced' | 'frosted';   // Glass: how see-through the chrome is (undefined = balanced, or frosted if glassTint)
  glassRibbon?: 'fisheye' | 'linear';                // Glass: the Home day ribbon's time scale (undefined = fisheye)
  gentleStreaks?: boolean;        // habits: one rest day a week doesn't break a streak (undefined = on)
  updatedAt: string;
}

/** Which reminders become system notifications. Times are "HH:MM" 24h local. */
export interface NotifyPrefs {
  enabled: boolean;               // master switch
  tasks: boolean;                 // a task's own reminder, at its time
  events: boolean;                // calendar events, eventLeadMin before they start
  eventLeadMin: number;
  habits: boolean;                // an evening nudge if habits are still open
  habitTime: string;
  morning: boolean;               // a short briefing to start the day
  morningTime: string;
  reset: boolean;                 // the Weekly Reset, the evening before the week starts
  debts?: boolean;               // a debt's due date, at the morning-briefing time (default on)
  focus: boolean;                 // when a focus session reaches its time
  reminders?: boolean;            // stand-alone reminders (the Reminders tab), at their time (default on)
  evening?: boolean;              // a check-in before midnight: nothing planned, habits open, reminders waiting (default on)
  eveningTime?: string;           // "HH:MM", default 21:30
  routines?: boolean;             // a routine's own time, on the days it is due (default on)
}

export type WidgetId =
  | 'today-tasks' | 'habit-progress' | 'goal-progress' | 'upcoming-events'
  | 'wellness-summary' | 'finance-summary' | 'recent-notes' | 'quick-actions' | 'week-stats' | 'work-projects' | 'study-subjects' | 'reading-now';

export interface Workspace {
  id: 'workspace';
  onboarded: boolean;
  enabledModules: ModuleId[];
  moduleOrder: ModuleId[];
  dashboardLayout: 'focus' | 'balanced' | 'compact';
  widgets: WidgetId[];            // ordered; filtered by enabled modules at render time
  persona?: string | null;        // v2: the starting point chosen in onboarding (informational)
  updatedAt: string;
}

export type Priority = 'none' | 'low' | 'medium' | 'high';

export interface Task extends Stamped {
  title: string;
  notes: string;
  priority: Priority;
  dueDate: DateKey | null;
  dueTime: string | null;         // "HH:MM" 24h — only meaningful when dueDate is set
  reminder: boolean;              // ring an alert at dueTime, once
  remindedOn: DateKey | null;     // the day this reminder last fired (prevents re-firing same day)
  tags: string[];
  projectId?: string | null;      // v2: the project / subject this belongs to
  estimateMin?: number | null;    // how long it should take, in minutes (used to plan the day); optional, no migration needed
  done: boolean;
  completedOn: DateKey | null;    // the day it was ticked off (history)
  createdOn: DateKey;
}

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
  doneOn: DateKey | null;
}

export interface Goal extends Stamped {
  title: string;
  description: string;
  target: number | null;          // null = milestone-only goal
  unit: string;
  current: number;
  deadline: DateKey | null;
  status: 'active' | 'completed' | 'paused' | 'archived';
  milestones: Milestone[];
  createdOn: DateKey;
  completedOn: DateKey | null;
  photo?: string;                 // vision board: a small JPEG data-URL shown on the goal's polaroid (Soft look)
}

/** One check-in per change → progress history for any past date. */
export interface GoalProgress extends Stamped {
  goalId: string;
  date: DateKey;
  value: number;                  // the goal's value after this check-in
  note: string;
}

export type HabitFrequency =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }      // 0 = Sun … 6 = Sat
  | { kind: 'times-per-week'; times: number };

export interface Habit extends Stamped {
  name: string;
  frequency: HabitFrequency;
  color: string;
  icon: string;
  archived: boolean;
  order: number;
  createdOn: DateKey;
  reminderTime?: string | null;   // "HH:MM": nudge me at this time on the days it is due (until it is done)
}

/** One row per habit per completed day. id = `${habitId}|${date}` so a day can't be double-logged. */
export interface HabitLog {
  id: string;
  habitId: string;
  date: DateKey;
  createdAt: string;
}

export interface CalendarEvent extends Stamped {
  title: string;
  date: DateKey;
  allDay: boolean;
  startTime: string | null;       // "HH:MM" local
  endTime: string | null;
  notes: string;
  color: string;
  kind?: EventKind;               // v2: meeting / exam / deadline are events with a purpose
  projectId?: string | null;
}

export type EventKind = 'event' | 'meeting' | 'exam' | 'deadline';

export interface Note extends Stamped {
  title: string;
  content: string;
  date: DateKey;                  // the day it belongs to (defaults to created day)
  pinned: boolean;
  tags: string[];
  kind?: 'note' | 'journal';       // v2: a journal entry is a dated note with a mood
  mood?: 1 | 2 | 3 | 4 | 5 | null;
  projectId?: string | null;
}

/** One row per day (id = date). */
export interface WellnessDay {
  id: DateKey;
  date: DateKey;
  water: number | null;           // in settings.units.water
  sleepHours: number | null;
  mood: 1 | 2 | 3 | 4 | 5 | null;
  steps: number | null;
  weight: number | null;          // in settings.units.weight
  calories?: number | null;       // v2
  note: string;
  updatedAt: string;
}

export interface Workout extends Stamped {
  date: DateKey;
  type: string;
  durationMin: number;
  intensity: 'easy' | 'moderate' | 'hard' | null;
  note: string;
}

export type TransactionType = 'income' | 'expense' | 'saving';

export interface Transaction extends Stamped {
  date: DateKey;
  type: TransactionType;
  amountMinor: number;            // always positive; type gives the direction
  currency: string;
  categoryId: string | null;
  note: string;
}

export interface FinanceCategory extends Stamped {
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  order: number;
  archived: boolean;
  budgetMinor?: number | null;    // v2: monthly budget for an expense category
}

// ---------------------------------------------------------------- Debts (v4)

/** 'owe' = I borrowed it (I owe them) · 'owed' = I lent it (they owe me). */
export type DebtDirection = 'owe' | 'owed';

/** Money borrowed or lent. The balance is never stored: it is the amount minus the DebtPayment rows. */
export interface Debt extends Stamped {
  person: string;
  direction: DebtDirection;
  amountMinor: number;            // the original amount, always positive
  currency: string;
  date: DateKey;                  // the day it began
  dueDate: DateKey | null;
  note: string;
  settledOn: DateKey | null;      // the day it was paid off in full (or written off); null while open
}

/** One repayment. Dated rows, like every other history in Life OS: the balance on any past day can be rebuilt. */
export interface DebtPayment {
  id: string;
  debtId: string;
  date: DateKey;
  amountMinor: number;            // always positive
  note: string;
  createdAt: string;
}

// ---------------------------------------------------------------- Bills & subscriptions (v4)

export type BillCadence = 'weekly' | 'monthly' | 'yearly';

/** A recurring cost (rent, a subscription, insurance). Paying it records a real expense and moves nextDue on. */
export interface Bill extends Stamped {
  name: string;
  amountMinor: number;            // per cycle, always positive
  currency: string;
  cadence: BillCadence;
  anchor: DateKey;                // the first due date: keeps "the 31st" from drifting to the 28th after a short month
  nextDue: DateKey;
  categoryId: string | null;      // the expense category a payment is filed under
  note: string;
  paused: boolean;                // cancelled / on hold: kept for history, not counted or reminded
}

// ---------------------------------------------------------------- v5 records

export type ReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

/** A stand-alone reminder: its date and time are its next ring. Repeating ones move forward when completed; one-off ones are marked done. */
export interface Reminder extends Stamped {
  title: string;
  notes: string;
  date: DateKey;                  // when it next rings (local date)…
  time: string;                   // …at this time, 'HH:MM' 24h
  repeat: ReminderRepeat;
  anchor: DateKey;                // the first date: keeps "every month on the 31st" from drifting after a short month
  done: boolean;                  // one-off reminders only; a repeating one never finishes
  doneOn: DateKey | null;         // the day it was last completed
  snoozedUntil: string | null;    // ISO instant: rings again then instead of at date/time
}

// ---------------------------------------------------------------- v6 records

export interface RoutineStep { id: string; title: string; minutes: number }

/** A guided sequence ("Morning reset": drink water 2 min, stretch 5 min …) you run step by step with a timer. */
export interface Routine extends Stamped {
  name: string;
  steps: RoutineStep[];
  time: string | null;            // "HH:MM": a nudge at this time on the days it is due
  days: number[];                 // 0 = Sunday … 6 = Saturday; empty = every day
  runs: DateKey[];                // the days it was completed (newest last; the last 120 are kept)
}

// ---------------------------------------------------------------- v2 records

/** A work project or a study subject — the container between a Goal and its Tasks. */
export interface Project extends Stamped {
  title: string;
  kind: 'work' | 'study';
  color: string;
  client: string;                 // work: who it's for · study: the instructor / course code
  deadline: DateKey | null;
  status: 'active' | 'done' | 'archived';
  goalId: string | null;          // the goal this serves
  notes: string;
  createdOn: DateKey;
}

/** One finished (or stopped) focus session. Recorded once, when it ends. */
export interface FocusSession {
  id: string;
  date: DateKey;                  // local day it started
  startedAt: string;
  endedAt: string;
  seconds: number;                // time actually focused (pauses excluded)
  plannedMin: number;
  taskId: string | null;
  projectId: string | null;
  label: string;                  // what it was for, kept even if the task is later deleted
  createdAt: string;
}

// ---------------------------------------------------------------- Study & Read (v3)

export type BookKind = 'book' | 'article' | 'paper' | 'course' | 'other';
export type BookStatus = 'want' | 'reading' | 'finished' | 'paused';
export interface Highlight { id: string; text: string; page: number | null; at: string }

/** Something to read: a book, article, paper or course. Progress is in pages (or % when there is no page count). */
export interface Book extends Stamped {
  title: string;
  author: string;
  kind: BookKind;
  status: BookStatus;
  total: number | null;           // total pages; null = track as a percentage
  progress: number;               // pages read so far (0–100 when total is null)
  rating: 1 | 2 | 3 | 4 | 5 | null;
  startedOn: DateKey | null;
  finishedOn: DateKey | null;
  subjectId: string | null;       // a Study subject this reading belongs to
  color: string;                  // cover colour
  notes: string;
  highlights: Highlight[];
  createdOn: DateKey;
}

/** One reading session's worth of progress. Dated rows, like every other history in Life OS. */
export interface ReadingLog {
  id: string;
  bookId: string;
  date: DateKey;
  amount: number;                 // pages (or percentage points) added
  createdAt: string;
}

export interface Deck extends Stamped {
  title: string;
  color: string;
  subjectId: string | null;
  description: string;
  createdOn: DateKey;
}

/** A flashcard with spaced-repetition state (a simplified SM-2). */
export interface Card extends Stamped {
  deckId: string;
  front: string;
  back: string;
  due: DateKey;                   // next review day (new cards are due today)
  interval: number;               // days
  ease: number;                   // 1.3 – 3.0
  reps: number;                   // successful reviews in a row
  lapses: number;
  lastReviewed: DateKey | null;
  createdOn: DateKey;
}

export type CardRating = 'again' | 'hard' | 'good' | 'easy';
export interface CardReview { id: string; cardId: string; deckId: string; date: DateKey; rating: CardRating; createdAt: string }

/** A completed Weekly Reset. id = reviewed week's start date, so redoing a week replaces it. */
export interface WeeklyReview extends Stamped {
  date: DateKey;                  // start of the week that was reviewed
  planWeek: DateKey;              // start of the week that was planned
  priorities: { title: string; taskId: string | null; day: DateKey | null }[];
  wins: string[];
  reflection: string;
  focusGoalMin: number;
  snapshot: { tasksDone: number; habitRate: number | null; focusMin: number; spentMinor: number | null; moodAvg: number | null };
}

/** Automatic safety copies taken before restore/migration/reset (never exported). */
export interface SafetySnapshot {
  id: string;
  createdAt: string;
  reason: 'before-restore' | 'before-migration' | 'before-reset';
  appVersion: string;
  schemaVersion: number;
  backup: unknown;
}

// ---------------------------------------------------------------- stores

export interface StoreRecordMap {
  meta: MetaRow;
  settings: Settings;
  workspace: Workspace;
  tasks: Task;
  goals: Goal;
  goal_progress: GoalProgress;
  habits: Habit;
  habit_logs: HabitLog;
  events: CalendarEvent;
  notes: Note;
  wellness: WellnessDay;
  workouts: Workout;
  transactions: Transaction;
  finance_categories: FinanceCategory;
  projects: Project;
  focus_sessions: FocusSession;
  reviews: WeeklyReview;
  books: Book;
  reading_logs: ReadingLog;
  decks: Deck;
  cards: Card;
  card_reviews: CardReview;
  debts: Debt;
  debt_payments: DebtPayment;
  bills: Bill;
  reminders: Reminder;
  routines: Routine;
  safety: SafetySnapshot;
}
export type StoreName = keyof StoreRecordMap;

interface StoreDef {
  keyPath: string;
  indexes: Record<string, string>;
  /** Field that must be a valid DateKey on every row (validated on restore). */
  dateField?: string;
  /** Owning module: its data is removed by "reset module" and hidden when disabled. */
  module?: ModuleId;
  /** Excluded from backups (device-local). */
  local?: boolean;
}

export const STORES: Record<StoreName, StoreDef> = {
  meta: { keyPath: 'key', indexes: {} },
  settings: { keyPath: 'id', indexes: {} },
  workspace: { keyPath: 'id', indexes: {} },
  tasks: { keyPath: 'id', indexes: { by_due: 'dueDate', by_completed: 'completedOn', by_created: 'createdOn' }, dateField: 'createdOn', module: 'tasks' },
  goals: { keyPath: 'id', indexes: { by_status: 'status', by_deadline: 'deadline' }, dateField: 'createdOn', module: 'goals' },
  goal_progress: { keyPath: 'id', indexes: { by_goal: 'goalId', by_date: 'date' }, dateField: 'date', module: 'goals' },
  habits: { keyPath: 'id', indexes: { by_order: 'order' }, dateField: 'createdOn', module: 'habits' },
  habit_logs: { keyPath: 'id', indexes: { by_habit: 'habitId', by_date: 'date' }, dateField: 'date', module: 'habits' },
  events: { keyPath: 'id', indexes: { by_date: 'date' }, dateField: 'date', module: 'calendar' },
  notes: { keyPath: 'id', indexes: { by_date: 'date', by_updated: 'updatedAt' }, dateField: 'date', module: 'notes' },
  wellness: { keyPath: 'id', indexes: { by_date: 'date' }, dateField: 'date', module: 'wellness' },
  workouts: { keyPath: 'id', indexes: { by_date: 'date' }, dateField: 'date', module: 'wellness' },
  transactions: { keyPath: 'id', indexes: { by_date: 'date', by_category: 'categoryId' }, dateField: 'date', module: 'finance' },
  finance_categories: { keyPath: 'id', indexes: { by_order: 'order' }, module: 'finance' },
  projects: { keyPath: 'id', indexes: { by_kind: 'kind', by_status: 'status' }, dateField: 'createdOn' },
  focus_sessions: { keyPath: 'id', indexes: { by_date: 'date', by_task: 'taskId' }, dateField: 'date' },
  reviews: { keyPath: 'id', indexes: { by_date: 'date' }, dateField: 'date' },
  books: { keyPath: 'id', indexes: { by_status: 'status', by_updated: 'updatedAt' }, dateField: 'createdOn', module: 'study' },
  reading_logs: { keyPath: 'id', indexes: { by_book: 'bookId', by_date: 'date' }, dateField: 'date', module: 'study' },
  decks: { keyPath: 'id', indexes: { by_updated: 'updatedAt' }, dateField: 'createdOn', module: 'study' },
  cards: { keyPath: 'id', indexes: { by_deck: 'deckId', by_due: 'due' }, dateField: 'createdOn', module: 'study' },
  card_reviews: { keyPath: 'id', indexes: { by_card: 'cardId', by_date: 'date' }, dateField: 'date', module: 'study' },
  debts: { keyPath: 'id', indexes: { by_date: 'date', by_due: 'dueDate' }, dateField: 'date', module: 'finance' },
  debt_payments: { keyPath: 'id', indexes: { by_debt: 'debtId', by_date: 'date' }, dateField: 'date', module: 'finance' },
  bills: { keyPath: 'id', indexes: { by_next: 'nextDue' }, dateField: 'nextDue', module: 'finance' },
  reminders: { keyPath: 'id', indexes: { by_date: 'date' }, dateField: 'date' },
  routines: { keyPath: 'id', indexes: { by_updated: 'updatedAt' } },
  safety: { keyPath: 'id', indexes: { by_created: 'createdAt' }, local: true },
};

/** Stores that exist since schema v2 (migration 2 creates exactly these). */
export const V2_STORES: StoreName[] = ['projects', 'focus_sessions', 'reviews'];
/** Stores that exist since schema v3 (Study & Read). */
export const V3_STORES: StoreName[] = ['books', 'reading_logs', 'decks', 'cards', 'card_reviews'];

/** Stores that exist since schema v4 (Debts, Bills & subscriptions). */
export const V4_STORES: StoreName[] = ['debts', 'debt_payments', 'bills'];

/** Stores that exist since schema v5 (the Reminders tab). */
export const V5_STORES: StoreName[] = ['reminders'];

/** Stores that exist since schema v6 (Routines). */
export const V6_STORES: StoreName[] = ['routines'];

export const STORE_NAMES = Object.keys(STORES) as StoreName[];
export const BACKUP_STORES = STORE_NAMES.filter((s) => !STORES[s].local);
/** Stores holding configuration rather than user entries (not counted as "records"). */
export const CONFIG_STORES: StoreName[] = ['meta', 'settings', 'workspace', 'finance_categories'];

/** meta keys that describe this device, not the user's workspace — never exported/restored. */
export const DEVICE_META_KEYS = ['launches', 'installedAt', 'lastOpenedAt', 'persistRequested', 'lastBackupAt', 'lastRestoreAt', 'lastResetAt', 'backupReminderSnoozedAt', 'activeFocus', 'widgetSnapshot', 'reminderPlan', 'reminderShown'];
