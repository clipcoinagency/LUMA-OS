// Meridian Line zoom levels 3–5: periods, grid keys, gestures, Month/Quarter sums, the Year Ribbon model and painting.
import { describe, expect, it } from 'vitest';
import { anchorForZoom, inMonth, monthWeeks, periodLabel, periodRange, periodShift, quarterOf, quarterWeeks } from '../../src/features/labs/line/zoom/period';
import { gridMove } from '../../src/features/labs/line/zoom/gridKeys';
import { clampZoom, pinchSteps, WheelDetents, wheelPx, zoomFromScale } from '../../src/features/labs/line/zoom/gesture';
import { quarterTotals, weekTotals } from '../../src/features/labs/line/zoom/quarter';
import { dayBar, fixedLines, focusMin, keptOf, lensKeeps, moneyMarks, runway } from '../../src/features/labs/line/zoom/month';
import {
  buildYear, cellWords, dayAreaMinutes, fmtSpan, lensReading, lineAsPlan, monthFigures, placeLabels, statusRows, stripBars, yearCopy, type YearInput,
} from '../../src/features/labs/line/zoom/year';
import { cellRow, cellRows, lensShades, mix, paintRibbon, parseColor, parseRgba, readPalette, STRIPE_PX, dayAt, type Palette } from '../../src/features/labs/line/zoom/paint';
import { loupeFrom, loupeSlot, timeLens } from '../../src/features/labs/line/zoom/draw';
import { buildDay } from '../../src/features/labs/logic/day';
import { CELL } from '../../src/features/labs/logic/ribbon';
import type { LivedSpan, MItem, RhythmDay } from '../../src/features/labs/types';

const item = (id: string, date: string, start: number | null, end: number | null, extra: Partial<MItem> = {}): MItem => ({
  id, sourceKind: 'shelf', sourceId: id, title: id, area: 'work', date, start, end, allDay: start === null, flexible: true, movable: true, ...extra,
});
const lived = (itemId: string | null, date: string, start: number, end: number | null, extra: Partial<LivedSpan> = {}): LivedSpan => ({
  id: `l-${itemId}-${date}-${start}`, itemId, date, start, end, area: 'work', title: String(itemId), source: 'timer', ...extra,
});
const rhythm = (date: string, extra: Partial<RhythmDay> = {}): RhythmDay => ({
  date, energy: [], mood: null, sleepStart: null, sleepEnd: null, status: null, dayTypeId: null, note: '', closedAt: null, keptPct: null, updatedAt: '', ...extra,
});

describe('labs zoom periods', () => {
  it('lays out months and quarters as Monday-first weeks', () => {
    const w = monthWeeks('2026-12-15');
    expect(w[0]![0]).toBe('2026-11-30');
    expect(w[w.length - 1]![6]).toBe('2027-01-03');
    expect(w.every((r) => r.length === 7)).toBe(true);
    const q = quarterOf('2026-11-02');
    expect(q).toMatchObject({ q: 4, year: 2026, from: '2026-10-01', to: '2026-12-31', months: [9, 10, 11] });
    const qw = quarterWeeks('2026-11-02');
    expect(qw.length).toBeGreaterThanOrEqual(13);
    expect(qw.length).toBeLessThanOrEqual(14);
    expect(inMonth('2026-12-01', '2026-12-31')).toBe(true);
    expect(inMonth('2026-11-30', '2026-12-31')).toBe(false);
  });
  it('steps, ranges and labels each zoom level', () => {
    expect(periodShift(3, '2026-01-31', 1)).toBe('2026-02-28');
    expect(periodShift(4, '2026-11-15', -1)).toBe('2026-08-15');
    expect(periodShift(5, '2026-12-15', 1)).toBe('2027-12-15');
    expect(periodShift(2, '2026-12-14', 1, 5)).toBe('2026-12-19');
    expect(periodRange(5, '2026-06-01')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange(3, '2026-12-15')).toEqual({ from: '2026-11-30', to: '2027-01-03' });
    expect(periodLabel(3, '2026-12-15')).toBe('December 2026');
    expect(periodLabel(4, '2026-12-15')).toBe('Q4 2026 · October – December');
    expect(periodLabel(5, '2026-12-15')).toBe('1 Jan – 31 Dec 2026');
    expect(periodLabel(2, '2026-12-14', 7)).toBe('14 – 20 December 2026 · 7 days');
  });
  it('keeps the picked day in view when zooming back in', () => {
    expect(anchorForZoom(3, 2, '2026-12-15', '2026-12-17')).toBe('2026-12-14');
    expect(anchorForZoom(5, 1, '2026-12-15', '2026-03-04')).toBe('2026-03-04');
    expect(anchorForZoom(2, 3, '2026-12-14', '2026-12-17')).toBe('2026-12-17');
  });
});

describe('labs zoom grid keys and gestures', () => {
  it('moves a roving focus through the grid', () => {
    expect(gridMove('ArrowRight', '2026-12-31')).toBe('2027-01-01');
    expect(gridMove('ArrowUp', '2026-12-15')).toBe('2026-12-08');
    expect(gridMove('Home', '2026-12-17')).toBe('2026-12-14');
    expect(gridMove('End', '2026-12-17')).toBe('2026-12-20');
    expect(gridMove('PageDown', '2026-12-15')).toBe('2027-01-15');
    expect(gridMove('PageUp', '2026-12-15', true)).toBe('2025-12-15');
    expect(gridMove('x', '2026-12-15')).toBeNull();
  });
  it('accumulates Ctrl+wheel into one level per 100 units', () => {
    const w = new WheelDetents();
    expect(w.push(60, 0)).toBe(0);
    expect(w.push(60, 50)).toBe(1);            // 120 → one detent out
    expect(w.push(30, 100)).toBe(0);           // 20 left + 30
    expect(w.push(-120, 150)).toBe(-1);        // direction change resets, then zooms in
    expect(w.push(90, 2000)).toBe(0);          // stale: reset after 400 ms
    expect(wheelPx(3, 1)).toBe(99);
    expect(wheelPx(1, 2)).toBe(800);
  });
  it('snaps pinches and clamps levels', () => {
    expect(pinchSteps(1.1)).toBe(0);
    expect(pinchSteps(1.3)).toBe(-1);
    expect(pinchSteps(0.7)).toBe(1);
    expect(pinchSteps(3)).toBeLessThan(-1);
    expect(pinchSteps(NaN)).toBe(0);
    expect(clampZoom(0)).toBe(1);
    expect(clampZoom(7)).toBe(5);
    expect(zoomFromScale(5, 3)).toBeLessThan(1);
    expect(zoomFromScale(3, 5)).toBeGreaterThan(1);
  });
});

describe('labs Month and Quarter cells', () => {
  const D = '2026-12-15';
  const items = [
    item('deep', D, 540, 660),                                        // lived (ticked by timer below)
    item('gym', D, 420, 480, { area: 'body', flexible: false }),
    item('review', D, 780, 840, { flexible: false, sourceKind: 'event', movable: false }),
    item('later', D, 900, 960, { area: 'home' }),
    item('buf', D, 660, 690, { area: 'buffer' }),
    item('skip', D, 1000, 1030, { skipped: true }),
  ];
  const day = buildDay({ date: D, today: D, nowMin: 720, items, lived: [lived('deep', D, 540, 660)], snapshot: null, baseCapacityMin: 480, wake: 400, sleep: 1395 });

  it('builds a stacked bar: lived solid, plan outlined, buffers and skips left out', () => {
    const b = dayBar(day, 'both', 720);
    const work = b.segs.filter((s) => s.area === 'work');
    expect(work.find((s) => s.kind === 'lived')?.min).toBe(120);
    expect(b.segs.some((s) => s.area === 'home' && s.kind === 'plan' && s.min === 60)).toBe(true);
    expect(b.segs.every((s) => (s.area as string) !== 'buffer')).toBe(true);
    expect(b.scaleMin).toBeGreaterThanOrEqual(day.capacity.capacityMin);
    expect(dayBar(day, 'plan').segs.every((s) => s.kind === 'plan')).toBe(true);
    expect(dayBar(day, 'lived').segs.every((s) => s.kind === 'lived')).toBe(true);
    expect(focusMin(b)).toBeGreaterThanOrEqual(120);
  });
  it('lists fixed items and lenses', () => {
    const f = fixedLines(day, 1);
    expect(f.shown.map((x) => x.item.id)).toEqual(['gym']);
    expect(f.more).toBe(1);
    expect(lensKeeps('money', 'work')).toBe(false);
    expect(lensKeeps('focus', 'mind')).toBe(true);
    expect(lensKeeps('time', 'home')).toBe(true);
  });
  it('prefers the Close record for kept %', () => {
    expect(keptOf(day, 80)).toBeNull();               // not closed
    const closed = { ...day, closed: true };
    expect(keptOf(closed, 82)).toBe(82);
  });
  it('marks money and draws an honest runway', () => {
    const money = {
      billsDue: [{ name: 'Rent', date: '2026-12-20', amountMinor: 90000, currency: 'USD' }, { name: 'Gym', date: '2026-12-20', amountMinor: 3000, currency: 'USD' }, { name: 'Ext', date: '2026-12-21', amountMinor: 500, currency: 'EUR' }],
      income: [{ date: '2026-12-28', amountMinor: 250000, note: 'Salary' }], currency: 'USD', availableMinor: 50000,
    };
    const m = moneyMarks(money);
    expect(m.get('2026-12-20')?.outMinor).toBe(93000);
    expect(m.get('2026-12-20')?.out.map((x) => x.name)).toEqual(['Rent', 'Gym']);
    expect(m.has('2026-12-21')).toBe(false);          // other currency
    expect(m.get('2026-12-28')?.in[0]?.name).toBe('Salary');
    const r = runway('2026-12-15', money)!;
    expect(r[0]).toMatchObject({ date: '2026-12-15', valueMinor: 143000, below: false });
    expect(r.find((p) => p.date === '2026-12-20')).toMatchObject({ billMinor: 93000, valueMinor: 50000 });
    expect(r[r.length - 1]).toMatchObject({ date: '2026-12-31', valueMinor: 50000 });
    expect(runway('2026-12-15', { ...money, availableMinor: -1000 })!.some((p) => p.below)).toBe(true);
    expect(runway('2026-12-15', { ...money, availableMinor: null })).toBeNull();
  });
  it('sums weeks and the quarter', () => {
    const days = [{ planMin: 60, livedMin: 30, focusMin: 20, over: false, closed: true }, { planMin: 600, livedMin: 0, over: true }];
    expect(weekTotals(days)).toEqual({ planMin: 660, livedMin: 30, focusMin: 20, overDays: 1 });
    expect(quarterTotals(days)).toEqual({ planMin: 660, livedMin: 30, overDays: 1, closed: 1, days: 2 });
  });
});

describe('labs Year Ribbon model', () => {
  const Y = 2026, T = '2026-12-15';
  const base = (extra: Partial<YearInput> = {}): YearInput => ({
    year: Y, today: T, nowMin: 600, items: [], lived: [], habits: [], workouts: [], focus: [], notes: [], expenses: [], financeActive: true,
    rhythm: [], snapshots: [], goals: [], wellness: [], ...extra,
  });
  const ix = (d: string) => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(Y, 0, 1)) / 864e5;

  const m = buildYear(base({
    items: [
      item('past-plan', '2026-03-02', 540, 600),
      item('ev', '2026-03-03', 600, 660, { sourceKind: 'event', movable: false, flexible: false, area: 'home' }),
      item('future', '2026-12-20', 540, 720, { area: 'mind' }),
      item('today-later', T, 780, 840),
    ],
    lived: [lived('past-plan', '2026-03-02', 540, 600), lived(null, T, 480, 570, { area: 'body' })],
    rhythm: [rhythm('2026-03-02', { sleepEnd: 420, mood: 4, closedAt: 'x', keptPct: 90 }), rhythm('2026-02-09', { status: 'sick' }), rhythm('2026-02-14', { status: 'active' })],
    expenses: [{ date: '2026-03-02', amountMinor: 1200 }, { date: '2026-12-25', amountMinor: 999 }],
    workouts: [{ date: '2026-03-02' }],
    goals: [{ title: 'Run 10k', completedOn: '2026-05-01', milestones: [{ title: '5k', done: true, doneOn: '2026-04-01' }] }],
  }));

  it('fills cells: lived solid, the future and the rest of today as plan', () => {
    expect(m.dates.length).toBe(365);
    expect(m.todayIx).toBe(ix(T));
    const k = ix('2026-03-02') * 96;
    expect(m.cells[k + 36]).toBe(CELL.work);           // 09:00 lived
    expect(m.planMask[k + 36]).toBe(0);
    expect(m.cells[k + 10]).toBe(CELL.sleep);          // 02:30 asleep
    const e = ix('2026-03-03') * 96;
    expect(m.cells[e + 40]).toBe(CELL.home);           // past fixed event counts as lived
    expect(m.planMask[e + 40]).toBe(0);
    const f = ix('2026-12-20') * 96;
    expect(m.cells[f + 40]).toBe(CELL.mind);
    expect(m.planMask[f + 40]).toBe(1);
    const t = ix(T) * 96;
    expect(m.cells[t + 33]).toBe(CELL.body);           // 08:15 lived today
    expect(m.planMask[t + 53]).toBe(1);                // 13:15 still planned
    expect(m.days[ix('2026-03-02')]).toMatchObject({ livedMin: 60, planMin: 60, closed: true, keptPct: 90, mood: 4, spendMinor: 1200, workouts: 1 });
    expect(m.days[ix('2026-12-25')]!.spendMinor).toBe(0);   // days ahead never show spending
  });
  it('reads cells and lens values in words', () => {
    const d = ix('2026-03-02');
    expect(cellWords(m, d, 545)).toBe('09:00 Work');
    expect(cellWords(m, d, 100)).toBe('01:30 asleep');
    expect(cellWords(m, ix('2026-12-20'), 600)).toBe('10:00 Mind, planned');
    expect(dayAreaMinutes(m, d).work).toBe(60);
    const money = (v: number) => `$${(v / 100).toFixed(2)}`;
    expect(lensReading(m, d, 'spend', money)).toBe('$12.00 spent');
    expect(lensReading(m, d, 'accuracy', money)).toBe('90% of the plan kept');
    expect(lensReading(m, d, 'mood', money)).toBe('mood 4 of 5');
    expect(lensReading(m, ix('2026-12-20'), 'lived', money)).toBe('3h planned');
    expect(m.steps.accuracy[d]).toBe(5);
    expect(m.steps.mood[d]).toBe(4);
    expect(m.steps.spend[ix('2026-12-25')]).toBe(0);
  });
  it('annotates status runs and goals and fills the stats', () => {
    const titles = m.annotations.map((a) => `${a.kind}:${a.title}:${a.from}-${a.to}`);
    expect(titles).toContain(`status:Sick:${ix('2026-02-09')}-${ix('2026-02-13')}`);
    expect(titles).toContain(`goal:Run 10k:${ix('2026-05-01')}-${ix('2026-05-01')}`);
    expect(titles).toContain(`milestone:5k:${ix('2026-04-01')}-${ix('2026-04-01')}`);
    expect(m.statusDays.sick).toBe(5);
    const nospend = m.habitRows.find((r) => r.id === 'nospend')!;
    expect(nospend.days.slice(0, ix('2026-03-02')).some(Boolean)).toBe(false);   // nothing to prove before the first expense
    expect(nospend.days[ix('2026-03-03')]).toBe(true);
    expect(statusRows(m)[1]).toEqual({ label: 'Sick · 9 – 13 Feb', days: 5 });
    expect(m.keptByMonth[2]).toBe(90);
    expect(m.hoursByArea.work).toBeGreaterThanOrEqual(60);
    expect(m.aheadDays).toBe(16);
    const f = monthFigures(m, 2);
    expect(f).toMatchObject({ keptPct: 90, closed: 1, total: 31, elapsed: 31, workouts: 1, workMin: 60, spendMinor: 1200 });
    expect(stripBars(m, 'spend')[ix('2026-03-02')]).toBe(1);
  });
  it('writes the headline from the data', () => {
    const money = (v: number) => `$${v / 100}`;
    expect(yearCopy(m, 'lived', money).lead).toBe('2026, as lived.');
    expect(yearCopy(m, 'lived', money).sub).toContain('16 days after today');
    expect(yearCopy(m, 'spend', money).sub).toContain('$12 spent on 1 day');
    expect(yearCopy(m, 'accuracy', money).sub).toContain('90% kept on average');
    const ahead = buildYear(base({ year: 2027 }));
    expect(ahead.todayIx).toBe(-1);
    expect(yearCopy(ahead, 'lived', money).lead).toBe('2027, as planned.');
  });
  it('measures closed days without a plan against the Line at Close', () => {
    expect(lineAsPlan('2026-03-02', [item('a', '2026-03-02', 540, 600), item('b', '2026-03-02', null, null)])?.items.map((x) => x.itemId)).toEqual(['a']);
    expect(lineAsPlan('2026-03-02', [])).toBeUndefined();
  });
  it('places annotation labels on two tiers without overlap', () => {
    expect(placeLabels([{ x: 0, w: 100 }, { x: 50, w: 100 }, { x: 60, w: 50 }, { x: 200, w: 10 }], 2, 10)).toEqual([0, 1, -1, 0]);
    // leaders: a label may not sit across a higher row's leader, nor drop its leader through a lower row's label
    expect(placeLabels([{ x: 0, w: 50, at: 50 }, { x: 20, w: 200 }], 2, 10)).toEqual([0, -1]);
    expect(placeLabels([{ x: 0, w: 60 }, { x: 40, w: 100 }, { x: 150, w: 30, at: 180 }, { x: 200, w: 20, at: 100 }], 2, 12)).toEqual([0, 1, 0, 1]);
    expect(fmtSpan('2026-02-09', '2026-02-13')).toBe('9 – 13 Feb');
    expect(fmtSpan('2026-01-28', '2026-02-03')).toBe('28 Jan – 3 Feb');
  });
});

describe('labs Year Ribbon painting', () => {
  const g = (v: number): [number, number, number] => [v, v, v];
  const P: Palette = {
    sheet: g(250), page: g(240), page3: g(220), ink: g(20), ink2: g(60), ink3: g(110), ink4: g(160), rule: g(200), rule2: g(225),
    course: [200, 30, 110], courseT: [245, 220, 230], sleep: g(230),
    area: { 1: [40, 100, 150], 2: [50, 120, 60], 3: [160, 110, 30], 4: [170, 70, 60], 5: [90, 100, 110], 6: g(170) },
  };
  it('parses token colours and mixes', () => {
    expect(parseColor('#286892')).toEqual([40, 104, 146]);
    expect(parseColor('#abc')).toEqual([170, 187, 204]);
    expect(parseColor(' rgb(1, 2, 3) ')).toEqual([1, 2, 3]);
    expect(parseColor('nonsense')).toEqual([0, 0, 0]);
    // the build minifies rgba() tokens to short and long hex with alpha
    expect(parseRgba('#fff9')).toEqual({ rgb: [255, 255, 255], a: 0x99 / 255 });
    expect(parseRgba('#0f172a13')).toEqual({ rgb: [15, 23, 42], a: 0x13 / 255 });
    expect(parseRgba('rgba(255,255,255,.6)').a).toBeCloseTo(0.6);
    // translucent tokens flatten over the opaque glass colour, never over black
    const tok: Record<string, string> = { '--lb-glass-solid': '#f7f8fc', '--lb-sheet': '#fff9' };
    expect(readPalette((n) => tok[n] ?? '').sheet).toEqual([252, 252, 254]);
    expect(mix([0, 0, 0], [100, 100, 100], 0.3)).toEqual([70, 70, 70]);
    expect(lensShades(P, 'busy')).toHaveLength(5);
  });
  it('compresses 00–06 to a quarter of the height', () => {
    expect(STRIPE_PX).toBe(24 + 72 * 4);
    expect(cellRow(0)).toBe(0);
    expect(cellRow(24)).toBe(24);
    expect(cellRow(25)).toBe(28);
    expect(cellRows(10)).toBe(1);
    expect(cellRows(50)).toBe(4);
    expect(dayAt(999, 365, 730)).toBe(364);
  });
  it('paints one column per day (rows on the phone) in token colours', () => {
    const y = buildYear({ year: 2026, today: '2026-12-15', nowMin: 600, items: [], lived: [lived('x', '2026-01-01', 540, 600)], habits: [], workouts: [], focus: [], notes: [], expenses: [], financeActive: false, rhythm: [], snapshots: [], goals: [], wellness: [] });
    const bm = paintRibbon(y, 'lived', P);
    expect([bm.width, bm.height]).toEqual([365, STRIPE_PX]);
    const at = (x: number, r: number) => [...bm.data.slice((r * bm.width + x) * 4, (r * bm.width + x) * 4 + 3)];
    expect(at(0, cellRow(36))).toEqual([40, 100, 150]);    // 09:00 work on 1 Jan
    expect(at(1, cellRow(36))).toEqual([250, 250, 250]);   // nothing on 2 Jan
    const rot = paintRibbon(y, 'lived', P, true);
    expect([rot.width, rot.height]).toEqual([STRIPE_PX, 365]);
    expect([...rot.data.slice(cellRow(36) * 4, cellRow(36) * 4 + 3)]).toEqual([40, 100, 150]);
  });
  it('lays out the loupe', () => {
    const [a, l] = loupeSlot(2, 30, 1000);
    expect(l).toBeCloseTo((1000 - 58) / 30);
    expect(a).toBeCloseTo(2 * (l + 2));
    expect(timeLens('busy')).toBe(true);
    expect(timeLens('mood')).toBe(false);
    expect(loupeFrom('lived')).toBe(24);
    expect(loupeFrom('spend')).toBe(0);
  });
});
