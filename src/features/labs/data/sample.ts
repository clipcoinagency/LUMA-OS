// The sample week (§5.30): offered when Life OS has little dated data. It lives ONLY in "lifeos-labs", every record
// carries sample: true, the banner says so, and "Clear sample" removes it in one click. Nothing is written to Life OS.
// Deterministic for a given `today` (no Math.random), so screenshots and tests are stable.
//  - It covers Monday to Sunday of this week (and at least three days either side of today), each weekday with its own
//    plan: Thursday runs about an hour over, the weekend is a Rest day.
//  - Money (bills, payday, the safe figure), two Echoes and a goal step are sample "extras" kept in the meta store
//    (key `sampleExtras`): Life OS Finance, notes and goals are never touched.
import { addDays, addMonths, startOfWeek, weekday, type DateKey } from '../../../lib/util/dates';
import type { Area, Placement, PlanSnapshot, RhythmDay, ShelfItem, TimerSession } from '../types';

/** Sample money, Echoes and a goal (shown with a "sample" label wherever they appear). */
export interface SampleExtras {
  currency: string;
  bills: { id: string; name: string; date: DateKey; amountMinor: number }[];
  income: { id: string; note: string; date: DateKey; amountMinor: number }[];
  safeDailyMinor: number;
  todayLeftMinor: number;
  availableMinor: number;
  echoes: { date: DateKey; source: 'Journal' | 'Notes' | 'Fitness' | 'Goals'; text: string; quoted: boolean }[];
  goal: { title: string; done: number; of: number; due: DateKey; next: string };
}

/** `snapshots`: the morning plans of the past sample days (frozen at 07:58), so Review can compare plan and lived. */
export interface SampleData { placements: Placement[]; shelf: ShelfItem[]; timers: TimerSession[]; rhythm: RhythmDay[]; snapshots: PlanSnapshot[]; extras: SampleExtras }

type Row = [title: string, area: Area, start: string, end: string, flexible: boolean];
/** One plan per weekday (index = weekday, 0 = Sunday). */
const WEEK: Row[][] = [
  // Sunday · Rest
  [
    ['Slow breakfast', 'home', '10:00', '11:00', true],
    ['Family lunch', 'home', '13:00', '15:30', false],
    ['Close the week', 'mind', '17:00', '17:30', true],
    ['Spanish, chapter 10', 'mind', '20:00', '20:45', true],
  ],
  // Monday
  [
    ['Gym', 'body', '07:00', '07:50', false],
    ['Commute', 'buffer', '08:20', '08:50', false],
    ['Inbox and plan', 'work', '09:00', '09:45', true],
    ['Pricing research', 'work', '09:50', '11:30', true],
    ['Lunch walk', 'body', '12:00', '12:45', true],
    ['Team planning', 'work', '14:00', '15:00', false],
    ['Inbox and admin', 'work', '15:15', '16:00', true],
    ['Commute', 'buffer', '17:30', '18:00', false],
    ['Batch cook', 'home', '18:30', '19:40', true],
    ['Spanish, chapter 8', 'mind', '20:30', '21:15', true],
  ],
  // Tuesday
  [
    ['Gym', 'body', '07:00', '07:50', false],
    ['Commute', 'buffer', '08:20', '08:50', false],
    ['Standup', 'work', '09:30', '09:45', false],
    ['Deep work: pricing deck', 'work', '09:50', '11:30', true],
    ['Lunch', 'home', '12:30', '13:15', true],
    ['Pricing review', 'work', '14:00', '15:00', false],
    ['Inbox and admin', 'work', '15:15', '16:00', true],
    ['Commute', 'buffer', '17:30', '18:00', false],
    ['Groceries', 'home', '18:15', '19:00', true],
    ['Spanish, chapter 9', 'mind', '20:30', '21:15', true],
  ],
  // Wednesday
  [
    ['Commute', 'buffer', '08:30', '09:00', false],
    ['Standup', 'work', '09:30', '09:45', false],
    ['Deep work: deck v2', 'work', '09:50', '11:30', true],
    ['Lunch with Sam', 'home', '12:00', '13:00', false],
    ['Pricing workshop', 'work', '13:00', '15:00', false],
    ['Follow-ups', 'work', '15:15', '16:30', true],
    ['Commute', 'buffer', '17:30', '18:00', false],
    ['Climbing', 'body', '19:00', '20:30', false],
    ['Rent check', 'money', '21:00', '21:15', true],
  ],
  // Thursday: about an hour over capacity
  [
    ['Gym', 'body', '07:00', '07:45', false],
    ['Commute', 'buffer', '08:20', '08:50', false],
    ['Review prep', 'work', '09:00', '11:00', true],
    ['Standup', 'work', '11:00', '11:15', false],
    ['Lunch', 'home', '12:00', '12:45', true],
    ['Quarterly review', 'work', '13:00', '15:00', false],
    ['Deck final', 'work', '15:00', '17:00', true],
    ['Commute', 'buffer', '17:30', '18:00', false],
    ['Christmas shopping', 'home', '18:00', '19:30', true],
  ],
  // Friday
  [
    ['Gym', 'body', '07:00', '07:45', false],
    ['1:1s', 'work', '09:00', '10:00', false],
    ['Deep work: pricing model', 'work', '10:00', '11:45', true],
    ['Lunch', 'home', '12:45', '13:30', true],
    ['Admin and inbox zero', 'work', '13:30', '14:30', true],
    ['Budget review', 'money', '15:00', '15:45', true],
    ['Team Christmas party', 'home', '19:00', '21:00', false],
  ],
  // Saturday · Rest
  [
    ['Long run', 'body', '09:00', '10:30', true],
    ['Farmers market', 'home', '11:00', '12:00', true],
    ['Wrap gifts', 'home', '14:00', '15:30', true],
    ['Call Mum', 'home', '18:00', '18:30', false],
  ],
];

/** [title, area, minutes, priority, created days before today] */
const SHELF: [string, Area, number | null, boolean, number][] = [
  ['Return parcel', 'home', 20, false, 6],
  ['Book dentist', 'body', 10, false, 3],
  ['Draft Q1 goals', 'work', 60, true, 1],
  ['Renew passport photos', 'home', 30, false, 3],
  ['Cancel unused subscription', 'money', 15, false, 1],
  ['Plan weekend trip', 'mind', 45, false, 6],
];

const hmToMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
/** A small deterministic "jitter" from a string (−10…+20 minutes, on a 5-minute grid). */
function jitter(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 7) - 2) * 5;
}
const iso = (date: DateKey, min: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!, Math.floor(min / 60), min % 60).toISOString();
};

/** The sample days: Monday to Sunday of this week, widened to at least today − 3 … today + 3. */
export function sampleRange(today: DateKey): { from: DateKey; to: DateKey } {
  const mon = startOfWeek(today, 1), sun = addDays(mon, 6);
  const a = addDays(today, -3), b = addDays(today, 3);
  return { from: a < mon ? a : mon, to: b > sun ? b : sun };
}

/** Today's unlived admin block (left for tonight's Close to carry): a flexible work block from 15:00 on. */
const isCarryBlock = (r: Row) => r[1] === 'work' && r[4] && hmToMin(r[2]) >= 900;

/** A realistic week. Past days have lived timers (with honest drift) and energy taps; one item is skipped. */
export function makeSample(today: DateKey, nowMin: number, nowIso: string = new Date().toISOString()): SampleData {
  const placements: Placement[] = [];
  const timers: TimerSession[] = [];
  const rhythm: RhythmDay[] = [];
  const snapshots: PlanSnapshot[] = [];
  const { from, to } = sampleRange(today);
  for (let date = from, n = 0; date <= to; date = addDays(date, 1), n++) {
    const k = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
    const rows = WEEK[weekday(date)]!;
    // the planned 14:00 fixed block yesterday was planned 30 min earlier, so it ran late
    const lateIdx = k === -1 ? rows.findIndex((r) => !r[4] && r[1] === 'work' && hmToMin(r[2]) >= 780) : -1;
    if (k < 0) {
      const items = rows.flatMap(([title, area, s, e, flexible], i) => {
        if (area === 'buffer') return [];
        const shift = i === lateIdx ? -30 : 0;
        return [{ itemId: `sample:smp${n}x${i}@${date}`, title, area, start: hmToMin(s) + shift, end: hmToMin(e) + shift, flexible }];
      });
      snapshots.push({ date, committedAt: iso(date, 478), auto: false, items, sample: true });
    }
    rows.forEach((row, i) => {
      const [title, area, s, e, flexible] = row;
      const id = `smp${n}x${i}`;
      const start = hmToMin(s), end = hmToMin(e);
      placements.push({ id, sourceKind: 'sample', sourceId: `${id}@${date}`, date, start, end, flexible, area, title, sample: true, createdAt: nowIso, updatedAt: nowIso });
      const past = k < 0 || (k === 0 && end <= nowMin);
      if (!past || area === 'buffer') return;
      // one skipped item the day before yesterday; everything else lived, some with drift
      if (k === -2 && i === rows.length - 1) { placements[placements.length - 1]!.skipped = true; return; }
      // today's admin block is left unlived, so tonight's Close has something to carry
      if (k === 0 && isCarryBlock(row)) return;
      const j = flexible ? jitter(`${id}${date}`) : 0;
      const ls = Math.max(0, start + j), le = Math.min(1440, end + j + (i % 3 === 0 && flexible ? 15 : 0));
      timers.push({ id: `t${id}`, itemId: `sample:${id}@${date}`, title, area, date, startedAt: iso(date, ls), endedAt: iso(date, le), sample: true });
    });
    if (k <= 0) {
      const taps = [[480, 3], [630, 5], [840, 2], [1140, 3]] as const;
      rhythm.push({
        date, energy: taps.filter(([at]) => k < 0 || at <= nowMin).map(([at, level]) => ({ at, level })), mood: k < 0 ? ((((k % 3) + 3) % 3) + 3) as 3 | 4 | 5 : null,
        sleepStart: 1420, sleepEnd: 400, status: null, dayTypeId: null, note: '', closedAt: k < 0 ? iso(date, 1320) : null, keptPct: null, sample: true, updatedAt: nowIso,
      });
    }
  }
  const shelf: ShelfItem[] = SHELF.map(([title, area, durationMin, priority, ago], i) => {
    const at = iso(addDays(today, -ago), 540 + i * 7);
    return { id: `smpshelf${i}`, title, raw: title, area, durationMin, group: i < 2 ? 'carried' : 'unsorted', priority, flexible: true, sample: true, createdAt: at, updatedAt: at };
  });
  const mon = startOfWeek(today, 1);
  const year = Number(today.slice(0, 4));
  const extras: SampleExtras = {
    currency: 'USD',
    bills: [
      { id: 'smp-rent', name: 'Rent', date: addDays(mon, 2), amountMinor: 125000 },
      { id: 'smp-disney', name: 'Disney+', date: addDays(mon, 5), amountMinor: 899 },
    ],
    income: [{ id: 'smp-pay', note: 'Payday', date: addDays(mon, 4), amountMinor: 214000 }],
    safeDailyMinor: 4100,
    todayLeftMinor: 2600,
    availableMinor: 21200,
    echoes: [
      { date: `${year - 1}${today.slice(4)}` as DateKey, source: 'Journal', text: 'First proper run in weeks. Legs heavy, head clear.', quoted: true },
      { date: addMonths(today, -1), source: 'Fitness', text: 'Climbing, 90 min. Finished the blue route.', quoted: false },
    ],
    goal: { title: 'Launch the new pricing', done: 3, of: 5, due: `${year + 1}-03-31` as DateKey, next: 'Pricing review' },
  };
  return { placements, shelf, timers, rhythm, snapshots, extras };
}
