// The sample week (§5.30): offered when Life OS has little dated data. It lives ONLY in "lifeos-labs", every record
// carries sample: true, the banner says so, and "Clear sample" removes it in one click. Nothing is written to Life OS.
// Deterministic for a given `today` (no Math.random), so screenshots and tests are stable.
import { addDays, weekday, type DateKey } from '../../../lib/util/dates';
import type { Area, Placement, PlanSnapshot, RhythmDay, ShelfItem, TimerSession } from '../types';

/** `snapshots`: the morning plans of the past sample days (frozen at 07:58), so Review can compare plan and lived. */
export interface SampleData { placements: Placement[]; shelf: ShelfItem[]; timers: TimerSession[]; rhythm: RhythmDay[]; snapshots: PlanSnapshot[] }

type Row = [title: string, area: Area, start: string, end: string, flexible: boolean];
const WORKDAY: Row[] = [
  ['Gym', 'body', '07:00', '07:50', false],
  ['Commute', 'buffer', '08:20', '08:50', false],
  ['Standup', 'work', '09:30', '09:45', false],
  ['Deep work: pricing deck', 'work', '09:50', '11:30', true],
  ['Lunch', 'home', '12:30', '13:15', true],
  ['Pricing review', 'work', '14:00', '15:00', false],
  ['Inbox and admin', 'work', '15:15', '16:00', true],
  ['Commute', 'buffer', '17:30', '18:00', false],
  ['Spanish, chapter 9', 'mind', '20:30', '21:15', true],
];
const WEEKEND: Row[] = [
  ['Long run', 'body', '08:30', '09:40', true],
  ['Groceries', 'home', '11:00', '11:45', true],
  ['Call Mum', 'home', '18:00', '18:20', false],
  ['Budget check', 'money', '19:00', '19:30', true],
  ['Reading', 'mind', '21:00', '21:45', true],
];
const SHELF: [string, Area, number | null, boolean][] = [
  ['Return parcel', 'home', 20, false],
  ['Book dentist', 'body', 10, false],
  ['Draft Q1 goals', 'work', 60, true],
  ['Renew passport photos', 'home', 30, false],
  ['Cancel unused subscription', 'money', 15, false],
  ['Plan weekend trip', 'mind', 45, false],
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

/** A realistic week from today − 3 to today + 3. Past days have lived timers (with honest drift) and energy taps. */
export function makeSample(today: DateKey, nowMin: number, nowIso: string = new Date().toISOString()): SampleData {
  const placements: Placement[] = [];
  const timers: TimerSession[] = [];
  const rhythm: RhythmDay[] = [];
  const snapshots: PlanSnapshot[] = [];
  for (let k = -3; k <= 3; k++) {
    const date = addDays(today, k);
    const wd = weekday(date);
    const rows = wd === 0 || wd === 6 ? WEEKEND : WORKDAY;
    // past days: the plan as it was frozen that morning (yesterday's review was planned for 30 min earlier, so it ran late)
    if (k < 0) {
      const items = rows.flatMap(([title, area, s, e, flexible], i) => {
        if (area === 'buffer') return [];
        const shift = k === -1 && title === 'Pricing review' ? -30 : 0;
        return [{ itemId: `sample:smp${k + 3}${i}@${date}`, title, area, start: hmToMin(s) + shift, end: hmToMin(e) + shift, flexible }];
      });
      snapshots.push({ date, committedAt: iso(date, 478), auto: false, items, sample: true });
    }
    rows.forEach(([title, area, s, e, flexible], i) => {
      const id = `smp${k + 3}${i}`;
      const start = hmToMin(s), end = hmToMin(e);
      placements.push({ id, sourceKind: 'sample', sourceId: `${id}@${date}`, date, start, end, flexible, area, title, sample: true, createdAt: nowIso, updatedAt: nowIso });
      const past = k < 0 || (k === 0 && end <= nowMin);
      if (!past || area === 'buffer') return;
      // one skipped item on the day before yesterday; everything else lived, some with drift
      if (k === -2 && i === rows.length - 1) { placements[placements.length - 1]!.skipped = true; return; }
      // today's admin block is left unlived, so tonight's Close has something to carry
      if (k === 0 && title === 'Inbox and admin') return;
      const j = flexible ? jitter(`${id}${date}`) : 0;
      const ls = Math.max(0, start + j), le = Math.min(1440, end + j + (i % 3 === 0 && flexible ? 15 : 0));
      timers.push({ id: `t${id}`, itemId: `sample:${id}@${date}`, title, area, date, startedAt: iso(date, ls), endedAt: iso(date, le), sample: true });
    });
    if (k <= 0) {
      const taps = [[480, 3], [630, 5], [840, 2], [1140, 3]] as const;
      rhythm.push({
        date, energy: taps.filter(([at]) => k < 0 || at <= nowMin).map(([at, level]) => ({ at, level })), mood: k < 0 ? (((k + 6) % 3) + 3) as 3 | 4 | 5 : null,
        sleepStart: 1420, sleepEnd: 400, status: null, dayTypeId: null, note: '', closedAt: k < 0 ? iso(date, 1320) : null, keptPct: null, sample: true, updatedAt: nowIso,
      });
    }
  }
  const shelf: ShelfItem[] = SHELF.map(([title, area, durationMin, priority], i) => ({
    id: `smpshelf${i}`, title, raw: title, area, durationMin, group: i < 2 ? 'carried' : 'unsorted', priority, flexible: true, sample: true, createdAt: nowIso, updatedAt: nowIso,
  }));
  return { placements, shelf, timers, rhythm, snapshots };
}
