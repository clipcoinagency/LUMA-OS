// Meridian pure logic: time words, capacity, status, energy, gaps, layout, reflow, headline.
import { describe, expect, it } from 'vitest';
import { fmtDur, fmtDrift, fmtMoney, fmtRange, hm, parseHM, isoWeek, dayOfYear, sheetInfo, unionMinutes, mergeSpans, snap, fmtDayShort } from '../../src/features/labs/logic/time';
import { capacity, withExtra, defaultCapacity } from '../../src/features/labs/logic/capacity';
import { effectiveStatus, capacityUnder } from '../../src/features/labs/logic/status';
import { DEFAULT_CURVE, learnCurve, energySteps, peakAndDip, isLowEnergySlot, snapToEnergy, energyAt } from '../../src/features/labs/logic/energy';
import { freeGaps, fitsIn, fitsToday, firstSlot } from '../../src/features/labs/logic/gaps';
import { layoutColumn, stackPins } from '../../src/features/labs/logic/layout';
import { reflow, undoMoves } from '../../src/features/labs/logic/reflow';
import { headline, closeHeadline } from '../../src/features/labs/logic/headline';
import { inferArea, areaFromTag, isHeavy } from '../../src/features/labs/logic/areas';

describe('labs time words', () => {
  it('durations, drift, ranges, times', () => {
    expect([fmtDur(430), fmtDur(55), fmtDur(60), fmtDur(485), fmtDur(0), fmtDur(-20)]).toEqual(['7h 10m', '55m', '1h', '8h 05m', '0m', '−20m']);
    expect([fmtDrift(20), fmtDrift(-10), fmtDrift(0)]).toEqual(['+20', '−10', '0']);
    expect(fmtRange(590, 690)).toBe('09:50–11:30');
    expect(fmtRange(590, 690, true)).toBe('09:50 – 11:30');
    expect([hm(0), hm(590), hm(1440), hm(1500)]).toEqual(['00:00', '09:50', '24:00', '01:00']);
    expect([parseHM('09:50'), parseHM('24:00'), parseHM('25:00'), parseHM(null)]).toEqual([590, 1440, null, null]);
    expect(snap(592)).toBe(585);
  });
  it('money uses a real minus and whole units when whole', () => {
    expect(fmtMoney(125000, 'USD', 'out')).toBe('−$1,250');
    expect(fmtMoney(214000, 'USD', 'in')).toBe('+$2,140');
    expect(fmtMoney(899, 'USD')).toBe('$8.99');
    expect(fmtMoney(-3800, 'USD')).toBe('−$38');
  });
  it('sheet numbers and ISO weeks', () => {
    expect(dayOfYear('2026-12-15')).toBe(349);
    expect(isoWeek('2026-12-15')).toBe(51);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(sheetInfo('2028-12-31')).toEqual({ week: 52, sheet: 366, of: 366 });
    expect(fmtDayShort('2026-12-15')).toBe('Tue 15 Dec');
  });
  it('union and merge count overlaps once', () => {
    expect(unionMinutes([{ start: 0, end: 60 }, { start: 30, end: 90 }, { start: 120, end: 150 }])).toBe(120);
    expect(mergeSpans([{ start: 30, end: 90 }, { start: 0, end: 60 }, { start: 90, end: 100 }])).toEqual([{ start: 0, end: 100 }]);
  });
});

describe('labs capacity', () => {
  const items = [
    { start: 540, end: 690, flexible: false },     // 2h30 fixed
    { start: 600, end: 660, flexible: true },      // overlaps → counted once
    { start: 780, end: 840, flexible: true },      // 1h
    { start: 900, end: 930, buffer: true },        // buffer: not planned work
    { start: 1000, end: 1060, skipped: true },     // skipped: not planned
    { start: null, end: null },                    // untimed
  ];
  it('plans the union, ignores buffers/skipped, computes fit and free', () => {
    const c = capacity({ items, baseMin: 300, nowMin: 600 });
    expect(c.plannedMin).toBe(210);
    expect(c.fixedMin).toBe(150);
    expect(c.freeMin).toBe(90);
    expect(c.fitPct).toBe(70);
    expect(c.over).toBe(false);
    expect(c.aheadMin).toBe(150);   // 10:00–11:30 and 13:00–14:00
  });
  it('over state and the consequence line', () => {
    const c = capacity({ items, baseMin: 180 });
    expect(c.overMin).toBe(30);
    expect(c.over).toBe(true);
    expect(c.aheadMin).toBe(210);
    expect(withExtra(capacity({ items, baseMin: 300 }), 120)).toEqual({ plannedMin: 330, capacityMin: 300, overMin: 30, leftMin: 0 });
  });
  it('lived time counts running spans to now; past days have nothing ahead', () => {
    const c = capacity({ items, baseMin: 300, nowMin: 630, lived: [{ start: 540, end: 600 }, { start: 600, end: null }] });
    expect(c.livedMin).toBe(90);
    expect(capacity({ items, baseMin: 300, past: true }).aheadMin).toBe(0);
  });
  it('status changes capacity and says why', () => {
    const c = capacity({ items, baseMin: 400, status: 'low' });
    expect(c.capacityMin).toBe(300);
    expect(c.reason).toBe('low');
    expect(capacityUnder('sick', 485)).toBe(120);
    expect(capacityUnder('away', 485, 90)).toBe(90);
    expect(capacityUnder('rest', 500)).toBe(300);
    expect(defaultCapacity(400, 1395)).toBe(495);
  });
});

describe('labs life status', () => {
  const days = [{ date: '2026-12-01', status: 'sick' as const }, { date: '2026-12-05', status: 'active' as const }, { date: '2026-12-10', status: 'rest' as const }];
  it('carries forward from the day it was set', () => {
    expect(effectiveStatus('2026-11-30', days).status).toBe('active');
    expect(effectiveStatus('2026-12-03', days)).toEqual({ status: 'sick', since: '2026-12-01' });
    expect(effectiveStatus('2026-12-06', days).status).toBe('active');
    expect(effectiveStatus('2026-12-16', days).status).toBe('rest');
  });
  it('rest week ends by itself after 7 days', () => {
    expect(effectiveStatus('2026-12-17', days)).toEqual({ status: 'active', since: '2026-12-17' });
  });
});

describe('labs energy curve', () => {
  it('is the default until taps exist, and says "learned" only after 14', () => {
    const r = learnCurve({ samples: [] });
    expect(r.curve).toEqual(DEFAULT_CURVE);
    expect(r.learned).toBe(false);
    const taps = Array.from({ length: 14 }, () => ({ at: 15 * 60 + 10, level: 5 as const }));
    const l = learnCurve({ samples: taps });
    expect(l.learned).toBe(true);
    expect(l.curve[15]).toBeGreaterThan(DEFAULT_CURVE[15]!);
    expect(l.curve[3]).toBe(1);
  });
  it('completions nudge their hours up a little', () => {
    const c = learnCurve({ samples: [], completions: Array.from({ length: 10 }, () => 14 * 60 + 30) });
    expect(c.curve[14]).toBe(3);
  });
  it('steps, peak and dip', () => {
    const steps = energySteps(DEFAULT_CURVE, 400, 1395);
    expect(steps[0]!.start).toBe(400);
    expect(steps[steps.length - 1]!.end).toBe(1395);
    for (let k = 1; k < steps.length; k++) expect(steps[k]!.level).not.toBe(steps[k - 1]!.level);
    const { peak, dip } = peakAndDip(DEFAULT_CURVE, 400, 1395);
    expect(peak).toMatchObject({ start: 600, end: 720, level: 5 });
    expect(dip).toMatchObject({ start: 780, end: 900, level: 2 });
    expect(energyAt(DEFAULT_CURVE, 630)).toBe(5);
  });
  it('low-energy slots and snap-to-energy', () => {
    expect(isLowEnergySlot(DEFAULT_CURVE, 13 * 60, 14 * 60 + 30)).toBe(true);
    expect(isLowEnergySlot(DEFAULT_CURVE, 10 * 60, 11 * 60)).toBe(false);
    expect(snapToEnergy(DEFAULT_CURVE, 9 * 60 + 45, 30, 9 * 60, 12 * 60)).toBe(10 * 60);
    expect(snapToEnergy(DEFAULT_CURVE, 9 * 60 + 45, 30, 9 * 60, 10 * 60 + 15)).toBe(9 * 60 + 45);
  });
});

describe('labs gaps and fits', () => {
  const busy = [{ start: 540, end: 600 }, { start: 610, end: 700 }, { start: 780, end: 840 }, { start: null, end: null, allDay: true }];
  it('gaps ≥ 30m inside the waking window, from now', () => {
    expect(freeGaps({ busy, wake: 420, sleep: 900 })).toEqual([{ start: 420, end: 540, min: 120 }, { start: 700, end: 780, min: 80 }, { start: 840, end: 900, min: 60 }]);
    expect(freeGaps({ busy, wake: 420, sleep: 900, from: 707 })).toEqual([{ start: 720, end: 780, min: 60 }, { start: 840, end: 900, min: 60 }]);
  });
  it('fits sort heavy work into high energy, and flag "no gap"', () => {
    const items = [{ id: 'a', durationMin: 20, area: 'home' as const }, { id: 'b', durationMin: 90, area: 'work' as const }, { id: 'c', durationMin: 60, area: 'work' as const }, { id: 'd', durationMin: null, area: 'mind' as const }];
    const r = fitsIn({ start: 600, end: 690, min: 90 }, items, DEFAULT_CURVE);
    expect(r.map((x) => x.item.id)).toEqual(['b', 'c', 'a', 'd']);
    const t = fitsToday([{ start: 700, end: 780, min: 80 }], items);
    expect(t.get('b')).toBeNull();
    expect(t.get('a')).toEqual({ start: 700, end: 780, min: 80 });
    expect(firstSlot([{ start: 700, end: 780, min: 80 }], 45)).toEqual({ start: 700, end: 745 });
  });
});

describe('labs day-column layout', () => {
  it('overlapping blocks share lanes; short ones become pins', () => {
    const out = layoutColumn([
      { id: 'a', start: 540, end: 660 }, { id: 'b', start: 600, end: 690 }, { id: 'c', start: 680, end: 720 },
      { id: 'd', start: 800, end: 860 }, { id: 'pin', start: 900, end: 910 },
    ], { origin: 420, pxPerMin: 1 });
    const by = Object.fromEntries(out.map((o) => [o.id, o]));
    expect(by.a).toMatchObject({ lane: 0, lanes: 2, top: 120, height: 120, pin: false });
    expect(by.b).toMatchObject({ lane: 1, lanes: 2 });
    expect(by.c).toMatchObject({ lane: 0, lanes: 2 });
    expect(by.d).toMatchObject({ lane: 0, lanes: 1 });
    expect(by.pin).toMatchObject({ pin: true, lanes: 1 });
  });
  it('pin labels stack and collapse', () => {
    expect(stackPins([{ id: 'a', y: 100 }, { id: 'b', y: 105 }, { id: 'c', y: 200 }]).map((x) => x.labelY)).toEqual([100, 116, 200]);
    const many = stackPins([{ id: 'a', y: 0 }, { id: 'b', y: 10 }, { id: 'c', y: 20 }, { id: 'd', y: 30 }, { id: 'e', y: 300 }]);
    expect(many[0]).toMatchObject({ collapsed: true, ids: ['a', 'b', 'c', 'd'] });
    expect(many[1]).toMatchObject({ collapsed: false, ids: ['e'] });
  });
});

describe('labs reflow', () => {
  const day = {
    date: '2026-12-15', wake: 420, sleep: 1380, capacityMin: 480,
    items: [
      { id: 'lived', start: 540, end: 600, flexible: true, started: true },
      { id: 'f1', start: 600, end: 660, flexible: true, title: 'Deck' },
      { id: 'fixed', start: 720, end: 780, flexible: false },
      { id: 'f2', start: 690, end: 750, flexible: true },
      { id: 'f3', start: 1260, end: 1380, flexible: true, title: 'Spanish' },
      { id: 'skip', start: 610, end: 620, flexible: true, skipped: true },
    ],
  };
  it('pushes flexible items after now in order, around fixed ones, never moving fixed/started', () => {
    const r = reflow({ day, now: 640, next: [] });
    const to = Object.fromEntries(r.moves.map((m) => [m.id, m.to]));
    expect(to.f1).toEqual({ date: '2026-12-15', start: 645, end: 705 });
    expect(to.f2).toEqual({ date: '2026-12-15', start: 780, end: 840 });
    expect(r.moves.find((m) => m.id === 'fixed' || m.id === 'lived')).toBeUndefined();
    expect(r.fixedCount).toBe(1);
    expect(to.f3).toBeUndefined();          // already after the cursor, no clash: stays
  });
  it('spills what no longer fits to the next day with capacity, then to the Shelf', () => {
    const tight = { ...day, sleep: 1300 };
    const next = [
      { date: '2026-12-16', wake: 420, sleep: 1380, capacityMin: 60, items: [{ id: 'x', start: 540, end: 600, flexible: false }] },
      { date: '2026-12-17', wake: 420, sleep: 1380, capacityMin: 480, items: [{ id: 'y', start: 420, end: 480, flexible: false }] },
    ];
    const r = reflow({ day: tight, now: 640, next });
    expect(r.spills).toEqual([{ id: 'f3', title: 'Spanish', from: { date: '2026-12-15', start: 1260, end: 1380 }, to: { date: '2026-12-17', start: 480, end: 600 } }]);
    expect(r.totalSpillMin).toBe(120);
    expect(r.overAfter).toEqual([{ date: '2026-12-17', overMin: 0 }]);
    const none = reflow({ day: tight, now: 640, next: [] });
    expect(none.toShelf.map((x) => x.id)).toEqual(['f3']);
    expect(undoMoves(r).find((u) => u.id === 'f3')!.to).toEqual({ date: '2026-12-15', start: 1260, end: 1380 });
  });
  it('is a no-op when nothing flexible lies after now', () => {
    expect(reflow({ day: { ...day, items: [day.items[0]!, day.items[2]!] }, now: 640, next: [] }).noop).toBe(true);
  });
});

describe('labs headline templates', () => {
  const base = { weekday: 'Tuesday', plannedMin: 430, capacityMin: 485, overMin: 0, freeMin: 55, status: 'active' as const, fixedCount: 4 };
  it('full, with the money clause', () => {
    const h = headline({ ...base, money: { bill: { name: 'rent', amountMinor: 125000, when: 'tomorrow' }, clearMinor: 21200, payday: { when: 'Fri', amountMinor: 214000 }, currency: 'USD' } });
    expect(h.template).toBe('full');
    expect(h.lead).toBe('A full Tuesday:');
    expect(h.rest).toBe(" 7h 10m planned in 8h 05m of open time. Rent ($1,250) leaves tomorrow, and after it you're $212 clear until payday.");
  });
  it('over, gentle, light, rest, blank', () => {
    expect(headline({ ...base, plannedMin: 555, overMin: 70, reflowMoved: 1, reflowSpill: 2, reflowTo: 'Fri' })).toMatchObject({ template: 'over', lead: 'Over by 1h 10m:', rest: ' 9h 15m planned in 8h 05m of open time. Reflow moves 1 later and spills 2 to Fri.' });
    // a zero clause is left out (the same preview the Reflow popover shows)
    expect(headline({ ...base, plannedMin: 555, overMin: 70, reflowMoved: 0, reflowSpill: 4, reflowTo: 'Sat' }).rest).toBe(' 9h 15m planned in 8h 05m of open time. Reflow spills 4 to Sat.');
    expect(headline({ ...base, status: 'sick', capacityMin: 120, plannedMin: 60, fixedCount: 1 }).rest).toBe(" capacity is 2h while you're sick. 1 thing is fixed; the rest can wait.");
    expect(headline({ ...base, plannedMin: 120, freeMin: 365, shelfFitCount: 4 })).toMatchObject({ template: 'light', rest: ' 6h 05m free. 4 Shelf items fit today.' });
    expect(headline({ ...base, restDay: true, firstFixed: 780, plannedMin: 300 })).toMatchObject({ template: 'rest', lead: 'Tuesday, rest day.', rest: ' Nothing fixed until 13:00.' });
    expect(headline({ ...base, datedCount: 3 })).toMatchObject({ template: 'blank', lead: 'A blank sheet.' });
    expect(headline({ ...base, plannedMin: 300 }).template).toBe('steady');
  });
  it('close headline', () => {
    expect(closeHeadline(82, 'Deep work ran 20 min late.')).toEqual({ template: 'steady', lead: 'You kept 82% of the plan.', rest: ' Deep work ran 20 min late.' });
    expect(closeHeadline(null, null).lead).toBe('No plan was set today.');
  });
});

describe('labs areas', () => {
  it('tags, kinds and words', () => {
    expect(areaFromTag('#Family')).toBe('home');
    expect(inferArea({ title: 'Anything', sourceKind: 'workout' })).toBe('body');
    expect(inferArea({ title: 'Quarterly review', eventKind: 'meeting' })).toBe('work');
    expect(inferArea({ title: 'Commute' })).toBe('buffer');
    expect(inferArea({ title: 'Spanish ch. 9 reading' })).toBe('mind');
    expect(inferArea({ title: 'Pay rent' })).toBe('money');
    expect(inferArea({ title: 'Something vague' })).toBe('work');
    expect(isHeavy('work', 60)).toBe(true);
    expect(isHeavy('home', 120)).toBe(false);
  });
});
