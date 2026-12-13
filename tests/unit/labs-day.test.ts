// Meridian day model, plan-vs-lived diff, proof habits, year ribbon and echoes.
import { describe, expect, it } from 'vitest';
import { buildDay, departuresWindow } from '../../src/features/labs/logic/day';
import { diffPlan, verdictLabel } from '../../src/features/labs/logic/diff';
import { proofHabits } from '../../src/features/labs/logic/proof';
import { ribbonCells, quantize5, compressedPos, compressedMinute, yearDates, monthOffsets, CELL } from '../../src/features/labs/logic/ribbon';
import { echoes } from '../../src/features/labs/logic/echoes';
import type { MItem, LivedSpan, PlanSnapshot } from '../../src/features/labs/types';

const D = '2026-12-15';
const item = (id: string, start: number, end: number, extra: Partial<MItem> = {}): MItem => ({
  id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date: D, start, end, allDay: false, flexible: false, movable: true, ...extra,
});
const span = (itemId: string | null, start: number, end: number | null): LivedSpan => ({ id: `l-${itemId}-${start}`, itemId, date: D, start, end, area: 'work', title: String(itemId), source: 'timer' });

describe('labs day model', () => {
  const items: MItem[] = [
    item('gym', 420, 470, { area: 'body' }),
    item('deep', 570, 690),
    item('call', 780, 840, { sourceKind: 'event', movable: false }),
    item('old-event', 480, 510, { sourceKind: 'event', movable: false }),
    item('admin', 500, 530, { flexible: true, sourceKind: 'task' }),
    item('commute', 520, 560, { area: 'buffer' }),
    item('skipme', 900, 930, { skipped: true }),
    item('later', 1000, 1060, { flexible: true }),
    item('allday', 0, 0, { allDay: true, start: null, end: null }),
  ];
  const snapshot: PlanSnapshot = { date: D, committedAt: '2026-12-15T07:58:00Z', auto: false, items: [
    { itemId: 'gym', title: 'gym', area: 'body', start: 420, end: 470, flexible: false },
    { itemId: 'deep', title: 'deep', area: 'work', start: 570, end: 690, flexible: false },
    { itemId: 'call', title: 'call', area: 'work', start: 780, end: 840, flexible: false },
    { itemId: 'admin', title: 'admin', area: 'work', start: 500, end: 530, flexible: true },
    { itemId: 'skipme', title: 'skipme', area: 'work', start: 900, end: 930, flexible: false },
    { itemId: 'later', title: 'later', area: 'work', start: 960, end: 1020, flexible: true },
  ] };
  const lived = [span('gym', 425, 470), span('deep', 590, null), span(null, 300, 320)];
  const m = buildDay({ date: D, today: D, nowMin: 640, items, lived, snapshot, baseCapacityMin: 485, wake: 400, sleep: 1395 });
  const by = Object.fromEntries(m.blocks.map((b) => [b.item.id, b]));

  it('assigns block states', () => {
    expect(by.gym!.state).toBe('lived');
    expect(by.deep!.state).toBe('running');
    expect(by['old-event']).toMatchObject({ state: 'lived', assumed: true });
    expect(by.admin!.state).toBe('missed');
    expect(by.commute!.state).toBe('buffer');
    expect(by.skipme!.state).toBe('skipped');
    expect(by.call!.state).toBe('ahead-fixed');
    expect(by.later!.state).toBe('ahead-flexible');
    expect(m.untimed.map((x) => x.id)).toEqual(['allday']);
    expect(m.unplanned).toHaveLength(1);
  });
  it('drift, brackets and "added"', () => {
    expect(by.gym).toMatchObject({ drift: 5, bracket: { start: 420, end: 470 } });   // 5 minutes late is drift
    expect(by.call).toMatchObject({ drift: null, bracket: null, added: false });
  });
  it('running block: progress and drift chip', () => {
    expect(by.deep!.drift).toBe(20);
    expect(by.deep!.bracket).toEqual({ start: 570, end: 690 });
    expect(by.deep!.progress).toBeCloseTo(50 / 100, 2);
    expect(by.later!.bracket).toEqual({ start: 960, end: 1020 });        // moved after the plan was set
    expect(by['old-event']!.added).toBe(true);
    expect(m.running?.item.id).toBe('deep');
    expect(m.next?.item.id).toBe('call');
    expect(m.skippedCount).toBe(2);
  });
  it('capacity and gaps come along', () => {
    expect(m.capacity.capacityMin).toBe(485);
    expect(m.capacity.plannedMin).toBeGreaterThan(0);
    expect(m.gaps.every((g) => g.start >= 645)).toBe(true);
  });
  it('closed days press their lived blocks; past days have no gaps', () => {
    const past = buildDay({ date: D, today: '2026-12-16', nowMin: 0, items, lived, snapshot, baseCapacityMin: 485, wake: 400, sleep: 1395, closed: true });
    expect(past.isPast).toBe(true);
    expect(past.gaps).toEqual([]);
    expect(past.blocks.find((b) => b.item.id === 'gym')!.pressed).toBe(true);
    expect(past.blocks.find((b) => b.item.id === 'later')!.state).toBe('missed');
  });
  it('departures window: last 2 departed, the running row, then upcoming', () => {
    const w = departuresWindow(m.blocks, 640, { past: 2, min: 6 });
    expect(w.map((b) => b.item.id)).toEqual(['admin', 'commute', 'deep', 'call', 'skipme', 'later']);
  });
});

describe('labs plan vs lived', () => {
  const plan = [
    { itemId: 'a', title: 'A', area: 'work' as const, start: 540, end: 600, flexible: false },
    { itemId: 'b', title: 'B', area: 'work' as const, start: 600, end: 660, flexible: false },
    { itemId: 'c', title: 'C', area: 'work' as const, start: 700, end: 760, flexible: true },
    { itemId: 'd', title: 'D', area: 'work' as const, start: 800, end: 860, flexible: true },
    { itemId: 'e', title: 'E', area: 'work' as const, start: 900, end: 960, flexible: true },
    { itemId: 'f', title: 'F', area: 'home' as const, start: 1000, end: 1030, flexible: true },
  ];
  const current = [
    { id: 'a', date: D, start: 540, end: 600, title: 'A', area: 'work' as const },
    { id: 'b', date: D, start: 600, end: 660, title: 'B', area: 'work' as const },
    { id: 'c', date: D, start: 700, end: 760, title: 'C', area: 'work' as const },
    { id: 'd', date: '2026-12-18', start: 600, end: 660, title: 'D', area: 'work' as const },
    { id: 'e', date: D, start: 900, end: 960, title: 'E', area: 'work' as const, skipped: true },
    { id: 'f', date: D, start: 1000, end: 1030, title: 'F', area: 'home' as const },
    { id: 'new', date: D, start: 1100, end: 1130, title: 'New', area: 'mind' as const },
  ];
  const lived = [{ itemId: 'a', start: 542, end: 600 }, { itemId: 'b', start: 620, end: 705 }, { itemId: 'c', start: 690, end: 760 }];
  it('labels kept / late / early / moved / skipped / added and computes kept %', () => {
    const r = diffPlan({ date: D, plan, lived, current, now: Infinity });
    const v = Object.fromEntries(r.rows.map((x) => [x.itemId, x]));
    expect(v.a!.verdict).toBe('kept');
    expect(v.b).toMatchObject({ verdict: 'late', startDelta: 20, endDelta: 45, delta: 45 });
    expect(v.c).toMatchObject({ verdict: 'early', startDelta: -10 });
    expect(v.d).toMatchObject({ verdict: 'moved', now: { date: '2026-12-18', start: 600, end: 660 } });
    expect(v.e!.verdict).toBe('skipped');
    expect(v.f!.verdict).toBe('skipped');
    expect(v.new!.verdict).toBe('added');
    // due = 60+60+60+60+60+30 = 330; kept = a 60 + c 60 + b half 30 = 150
    expect(r.keptPct).toBe(45);
    expect(r.counts.skipped).toBe(2);
    expect(Math.abs(r.rows[0]!.delta)).toBeGreaterThanOrEqual(Math.abs(r.rows[1]!.delta));
  });
  it('items not yet due are pending, not skipped', () => {
    const r = diffPlan({ date: D, plan, lived: [], current, now: 650 });
    expect(r.rows.find((x) => x.itemId === 'f')!.verdict).toBe('pending');
  });
  it('verdict labels', () => {
    expect(verdictLabel({ verdict: 'late', startDelta: 20, endDelta: 0, now: null })).toBe('moved +20');
    expect(verdictLabel({ verdict: 'overran', startDelta: 0, endDelta: 45, now: null })).toBe('overran +45');
    expect(verdictLabel({ verdict: 'early', startDelta: -10, endDelta: 0, now: null })).toBe('early −10');
    expect(verdictLabel({ verdict: 'moved', startDelta: 0, endDelta: 0, now: { date: '2026-12-18', start: 0, end: 0 } }, () => 'Fri')).toBe('moved to Fri');
  });
  it('no plan → no kept %', () => {
    expect(diffPlan({ date: D, plan: null, lived, current, now: Infinity }).keptPct).toBeNull();
  });
});

describe('labs proof habits', () => {
  it('derives rows from data, counts of 30, never streaks', () => {
    const rows = proofHabits({
      workoutDates: ['2026-12-15', '2026-12-10', '2026-10-01'],
      focus: [{ date: '2026-12-14', minutes: 30 }, { date: '2026-12-13', minutes: 20 }],
      expenseDates: ['2026-12-14'],
      financeActive: true,
      journalDates: [],
    }, D);
    expect(rows.map((r) => r.id)).toEqual(['workout', 'focus', 'nospend']);
    const w = rows[0]!;
    expect(w.days).toHaveLength(30);
    expect(w.count).toBe(2);
    expect(w.doneToday).toBe(true);
    expect(rows[1]!.count).toBe(1);
    expect(rows[2]!.count).toBe(28);           // 29 past days minus the one with spending; today not yet
    expect(rows[2]!.doneToday).toBe(false);
  });
  it('hides rows whose source has no data', () => {
    expect(proofHabits({ workoutDates: [], focus: [], expenseDates: [], financeActive: false, journalDates: [] }, D)).toEqual([]);
  });
});

describe('labs year ribbon', () => {
  it('fills quarter-hour cells by area; sleep only where nothing else is', () => {
    const { days, cells } = ribbonCells('2026-12-14', '2026-12-15', [
      { date: '2026-12-15', start: 0, end: 390, area: 'sleep' },
      { date: '2026-12-15', start: 375, end: 420, area: 'body' },
      { date: '2026-12-14', start: 540, end: 547, area: 'work' },
      { date: '2027-01-01', start: 0, end: 60, area: 'work' },
    ]);
    expect(days).toBe(2);
    expect(cells.length).toBe(192);
    expect(cells[96 + 0]).toBe(CELL.sleep);
    expect(cells[96 + 25]).toBe(CELL.body);     // 06:15
    expect(cells[96 + 27]).toBe(CELL.body);
    expect(cells[96 + 28]).toBe(CELL.empty);
    expect(cells[36]).toBe(CELL.work);
  });
  it('quantizes metrics to five steps', () => {
    expect(quantize5([null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
    expect(quantize5([null, 0])).toEqual([0, 0]);
  });
  it('compresses the night to a quarter and inverts', () => {
    expect(compressedPos(0)).toBe(0);
    expect(compressedPos(1440)).toBe(1);
    expect(compressedPos(360)).toBeCloseTo(90 / 1170, 6);
    for (const m of [0, 100, 360, 720, 1439]) expect(compressedMinute(compressedPos(m))).toBeCloseTo(m, 6);
  });
  it('year helpers', () => {
    expect(yearDates(2028)).toHaveLength(366);
    expect(monthOffsets(2026)[11]).toEqual({ month: 11, offset: 334 });
  });
});

describe('labs echoes', () => {
  const src = {
    notes: [
      { date: '2025-11-15', title: 'Pricing', content: 'Asked to lead the pricing project. Got it.', kind: 'journal' as const },
      { date: '2026-11-15', title: 'Pricing', content: 'Asked to lead the pricing project. Got it.', kind: 'journal' as const },
      { date: '2024-12-15', title: 'Shopping list', content: 'eggs', kind: 'note' as const },
      { date: '2026-12-15', title: 'today', content: 'not an echo', kind: 'journal' as const },
      { date: '2026-12-14', title: 'yesterday', content: 'not an echo', kind: 'note' as const },
    ],
    workouts: [{ date: '2025-12-15', type: 'Run', durationMin: 58, note: 'First 10k under an hour. 58:12 round Victoria Park.' }],
    goalsDone: [],
  };
  it('earlier years first (nearest first), then earlier months; journal text quoted', () => {
    const e = echoes(src, D, 3);
    expect(e.map((x) => [x.date, x.source])).toEqual([['2025-12-15', 'Fitness'], ['2024-12-15', 'Notes'], ['2026-11-15', 'Journal']]);
    expect(e[2]!.quoted).toBe(true);
    expect(e[0]!.text).toBe('First 10k under an hour. 58:12 round Victoria Park.');
  });
  it('limit defaults to 2 and nothing from today', () => {
    expect(echoes(src, D)).toHaveLength(2);
    expect(echoes({ notes: [], workouts: [], goalsDone: [] }, D)).toEqual([]);
  });
});
