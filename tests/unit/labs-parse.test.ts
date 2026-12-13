// Meridian natural-language parser: deterministic, on-device (src/features/labs/logic/parse.ts).
import { describe, expect, it } from 'vitest';
import { parseLine, readDate, nextMonthDay, nextWeekday, repeatLabel, tokenRole } from '../../src/features/labs/logic/parse';

const ctx = { today: '2026-12-15' }; // a Tuesday
const p = (s: string) => parseLine(s, ctx);

describe('labs parser: the DESIGN examples', () => {
  it('call Mum sat 6pm 20m → event Sat 18:00–18:20', () => {
    const r = p('call Mum sat 6pm 20m');
    expect(r.title).toBe('call Mum');
    expect(r.becomes).toBe('event');
    expect(r.date).toBe('2026-12-19');
    expect([r.start, r.end, r.durationMin]).toEqual([18 * 60, 18 * 60 + 20, 20]);
  });
  it('rent $1200 on the 1st monthly → bill', () => {
    const r = p('rent $1200 on the 1st monthly');
    expect(r.becomes).toBe('bill');
    expect(r.title).toBe('rent');
    expect(r.amountMinor).toBe(120000);
    expect(r.currency).toBe('USD');
    expect(r.date).toBe('2027-01-01');
    expect(r.repeat).toMatchObject({ freq: 'monthly', interval: 1 });
    expect(r.area).toBe('money');
  });
  it('7–8:30, 7pm for 45m, at 7', () => {
    expect([p('swim 7–8:30').start, p('swim 7–8:30').end]).toEqual([420, 510]);
    const r = p('dinner 7pm for 45m');
    expect([r.start, r.end, r.title]).toEqual([1140, 1185, 'dinner']);
    expect(p('gym at 7').start).toBe(420);
  });
  it('#work, ! and ~', () => {
    const r = p('Deep work 9-11:30 #work ~ !');
    expect(r).toMatchObject({ title: 'Deep work', start: 540, end: 690, durationMin: 150, area: 'work', areaExplicit: true, flexible: true, priority: true, becomes: 'event' });
  });
  it('todo goes to the Shelf, even with a date', () => {
    const r = p('passport photos todo #home tomorrow');
    expect(r.becomes).toBe('shelf');
    expect(r.title).toBe('passport photos');
    expect(r.area).toBe('home');
    expect(r.date).toBe('2026-12-16');
  });
});

describe('labs parser: times', () => {
  it('guesses the afternoon for 1–6 without am/pm, keeps leading zeros literal', () => {
    expect(p('call at 5').start).toBe(17 * 60);
    expect(p('run 05:30').start).toBe(5 * 60 + 30);
    expect(p('run 5:30').start).toBe(17 * 60 + 30);
    expect(p('wake 6am').start).toBe(360);
    expect(p('lunch 12pm').start).toBe(720);
    expect(p('x 12am').start).toBe(0);
    expect(p('review 19:30').start).toBe(19 * 60 + 30);
    expect(p('lunch at noon').start).toBe(720);
  });
  it('ranges: am/pm on the end only, from…to, wrap to the afternoon', () => {
    expect([p('meet 2-4pm').start, p('meet 2-4pm').end]).toEqual([840, 960]);
    expect([p('meet 11-1pm').start, p('meet 11-1pm').end]).toEqual([660, 780]);
    expect([p('work from 9 to 5').start, p('work from 9 to 5').end]).toEqual([540, 1020]);
    expect([p('x 10:30-12').start, p('x 10:30-12').end]).toEqual([630, 720]);
  });
  it('does not read plain number ranges as times', () => {
    const r = p('read chapters 3-5');
    expect(r.start).toBeNull();
    expect(r.title).toBe('read chapters 3-5');
  });
  it('a timed line without a date is today', () => {
    expect(p('stretch at 11:30 10m')).toMatchObject({ date: '2026-12-15', start: 690, end: 700 });
  });
});

describe('labs parser: durations', () => {
  it.each([
    ['task 45m', 45], ['task for 1h', 60], ['task 1h30', 90], ['task 1h 30m', 90], ['task 90 min', 90], ['task 2 hours', 120], ['task 1.5h', 90],
  ])('%s → %i', (s, min) => {
    expect(p(s).durationMin).toBe(min);
    expect(p(s).title).toBe('task');
  });
  it('an untimed line with a duration and no date stays on the Shelf', () => {
    expect(p('Return Zara parcel 20m')).toMatchObject({ becomes: 'shelf', durationMin: 20, start: null, date: null, title: 'Return Zara parcel' });
  });
  it('~30m is flexible and 30 minutes', () => {
    expect(p('tidy ~30m')).toMatchObject({ flexible: true, durationMin: 30, title: 'tidy' });
  });
});

describe('labs parser: dates', () => {
  it('words', () => {
    expect(p('x today').date).toBe('2026-12-15');
    expect(p('x tomorrow').date).toBe('2026-12-16');
    expect(p('x tmrw').date).toBe('2026-12-16');
    expect(p('x tonight').date).toBe('2026-12-15');
  });
  it('weekdays: today counts, "next" adds a week', () => {
    expect(p('x tue').date).toBe('2026-12-15');
    expect(p('x wednesday').date).toBe('2026-12-16');
    expect(p('x mon').date).toBe('2026-12-21');
    expect(p('x next tue').date).toBe('2026-12-22');
    expect(p('x on fri').title).toBe('x');
  });
  it('numeric and month names roll to next year when past', () => {
    expect(p('x 12/20').date).toBe('2026-12-20');
    expect(p('x 3/1').date).toBe('2027-03-01');
    expect(p('x 12/20/27').date).toBe('2027-12-20');
    expect(p('x 20 dec').date).toBe('2026-12-20');
    expect(p('x dec 2').date).toBe('2027-12-02');
    expect(p('x 2nd january').date).toBe('2027-01-02');
    expect(p('x 2/30').date).toBeNull();
  });
  it('in N days / next week / the 21st', () => {
    expect(p('x in 3 days').date).toBe('2026-12-18');
    expect(p('x in 2 weeks').date).toBe('2026-12-29');
    expect(p('x next week').date).toBe('2026-12-21');
    expect(p('x the 21st').date).toBe('2026-12-21');
    expect(p('x on the 15th').date).toBe('2026-12-15');
  });
  it('a dated line without a time becomes a task', () => {
    expect(p('book dentist fri').becomes).toBe('task');
  });
  it('helpers', () => {
    expect(nextWeekday('2026-12-15', 2)).toBe('2026-12-15');
    expect(nextWeekday('2026-12-15', 1)).toBe('2026-12-21');
    expect(nextMonthDay('2026-12-15', 31)).toBe('2026-12-31');
    expect(nextMonthDay('2027-01-31', 30)).toBe('2027-02-28');
    expect(readDate('tomorrow at 9', ctx)).toEqual({ date: '2026-12-16', length: 8 });
    expect(readDate('hello', ctx)).toBeNull();
  });
});

describe('labs parser: repeat', () => {
  it('every tue thu, with until', () => {
    const r = p('gym every tue thu at 7 until 3/1');
    expect(r.title).toBe('gym');
    expect(r.repeat).toEqual({ freq: 'weekly', days: [2, 4], interval: 1, until: '2027-03-01' });
    expect(r.date).toBe('2026-12-15');
    expect(r.start).toBe(420);
    expect(repeatLabel(r.repeat!)).toBe('Every Tue, Thu until 1 Mar');
  });
  it('daily / weekdays / every other week / yearly', () => {
    expect(p('meds daily').repeat?.freq).toBe('daily');
    expect(p('standup weekdays at 9:30').repeat?.freq).toBe('weekdays');
    expect(p('clean every other week').repeat).toMatchObject({ freq: 'weekly', interval: 2 });
    expect(p('insurance $300 yearly').repeat?.freq).toBe('yearly');
    expect(p('x every day').repeat?.freq).toBe('daily');
  });
  it('weekdays starting on a weekend starts on Monday', () => {
    expect(parseLine('standup weekdays', { today: '2026-12-19' }).date).toBe('2026-12-21');
  });
});

describe('labs parser: money, areas, rhythm, tokens', () => {
  it('amount formats', () => {
    expect(p('Disney+ $8.99 monthly').amountMinor).toBe(899);
    expect(p('rent $1,250 on the 1st').amountMinor).toBe(125000);
    expect(p('gas £40').currency).toBe('GBP');
    expect(p('gift 25 euros').amountMinor).toBe(2500);
  });
  it('unknown #tags are kept as tags; the first area tag wins', () => {
    const r = p('pack #lisbon #home #work');
    expect(r.tags).toContain('lisbon');
    expect(r.area).toBe('home');
  });
  it('guesses an area from the words when no tag', () => {
    expect(p('Gym 7am').area).toBe('body');
    expect(p('groceries').area).toBe('home');
  });
  it('energy and sleep commands', () => {
    expect(p('energy 3')).toMatchObject({ becomes: 'energy', energy: 3 });
    expect(p('slept 23:40 6:30')).toMatchObject({ becomes: 'sleep', sleep: { start: 1420, end: 390 } });
    expect(p('energy 9').becomes).not.toBe('energy');
  });
  it('tokens carry their character range and are sorted', () => {
    const s = 'call Mum sat 6pm 20m #home';
    const r = parseLine(s, ctx);
    for (const t of r.tokens) expect(s.slice(t.start, t.end)).toBe(t.text);
    expect(r.tokens.map((t) => t.kind)).toEqual(['date', 'time', 'duration', 'area']);
    expect(r.tokens.map((t) => tokenRole(t.kind))).toEqual(['when', 'when', 'when', 'area']);
  });
  it('an empty line is an empty Shelf item', () => {
    expect(p('')).toMatchObject({ title: '', becomes: 'shelf', tokens: [] });
  });
});
