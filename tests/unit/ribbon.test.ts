import { describe, expect, it } from 'vitest';
import {
  briefing, buildSlabs, captureTokens, capturePerson, categorize, contrastWithWhite, currentSlab, fisheye, gentleNudges, inkSafe, landsBetween,
  layoutLabels, linearRange, linearScale, nextSlab, parseColor, slabAt, stateOf, takeDuration, type Slab,
} from '../../src/lib/domain/ribbon';

const DAY = '2026-12-12';
const iso = (hm: string) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, 12, h, m).toISOString(); };
const task = (id: string, title: string, dueTime: string | null, done = false, estimateMin: number | null = null) => ({ id, title, dueDate: DAY, dueTime, estimateMin, done, projectId: null });
const event = (id: string, title: string, startTime: string | null, endTime: string | null = null, extra: Record<string, unknown> = {}) =>
  ({ id, title, date: DAY, allDay: !startTime, startTime, endTime, color: '#6c78b8', ...extra });

const sample = () => buildSlabs({
  day: DAY,
  events: [event('e1', 'Lunch with Sam', '13:00', '14:00'), event('e2', 'Dentist', '17:00', '17:45'), event('e3', 'Holiday', null), event('e4', 'Elsewhere', '09:00', null, { date: '2026-12-13' })],
  tasks: [task('t1', 'Reply to emails', '18:30', false, 45), task('t2', 'Cook dinner', '19:30'), task('t3', 'No time', null), task('t4', 'Morning run', '07:00', true, 40)],
  sessions: [{ id: 's1', date: DAY, startedAt: iso('10:00'), endedAt: iso('11:30'), label: 'Deep work', taskId: null }],
});

describe('buildSlabs', () => {
  it('keeps only today’s timed things, in time order', () => {
    const s = sample();
    expect(s.map((x) => x.title)).toEqual(['Morning run', 'Deep work', 'Lunch with Sam', 'Dentist', 'Reply to emails', 'Cook dinner']);
  });
  it('gives durations: estimate, event end, defaults', () => {
    const s = sample();
    const by = (t: string) => s.find((x) => x.title === t)!;
    expect(by('Reply to emails').end - by('Reply to emails').start).toBe(45);
    expect(by('Cook dinner').end - by('Cook dinner').start).toBe(30);
    expect(by('Dentist').end - by('Dentist').start).toBe(45);
    expect(by('Deep work').start).toBe(600);
    expect(by('Deep work').end).toBe(690);
  });
  it('colours by what the title is about; a chosen event colour wins', () => {
    const s = buildSlabs({ day: DAY, events: [event('a', 'Team meeting', '09:00', null, { color: '#ff0000' }), event('b', 'Yoga class', '07:00')], tasks: [], sessions: [] });
    expect(s.find((x) => x.title === 'Team meeting')!.color).toBe('#ff0000');
    expect(s.find((x) => x.title === 'Yoga class')!.color).toBe('var(--mod-habits)');
  });
  it('does not double a focus session that belongs to a timed task', () => {
    const s = buildSlabs({ day: DAY, events: [], tasks: [task('t', 'Write chapter', '10:00')], sessions: [{ id: 's', date: DAY, startedAt: iso('10:00'), endedAt: iso('10:30'), label: 'Write chapter', taskId: 't' }] });
    expect(s).toHaveLength(1);
  });
  it('puts overlaps in lane 1', () => {
    const s = buildSlabs({ day: DAY, events: [event('a', 'A', '10:00', '11:00'), event('b', 'B', '10:30', '11:30'), event('c', 'C', '12:00', '12:30')], tasks: [], sessions: [] });
    expect(s.map((x) => x.lane)).toEqual([0, 1, 0]);
  });
});

describe('categorize', () => {
  it('reads common titles', () => {
    expect(categorize('Reply to emails')?.icon).toBe('mail');
    expect(categorize('Grocery run')?.icon).toBe('cart');
    expect(categorize('Lunch with Sam')?.group).toBe('People');
    expect(categorize('Cook dinner')?.group).toBe('Home');
    expect(categorize('Call mom')?.icon).toBe('phone');
    expect(categorize('zzz')).toBeNull();
  });
});

describe('state and the current slab', () => {
  it('past / current / future, and a finished task is past early', () => {
    const s = sample();
    const now = 18 * 60 + 42;
    expect(stateOf(s.find((x) => x.title === 'Dentist')!, now)).toBe('past');
    expect(stateOf(s.find((x) => x.title === 'Reply to emails')!, now)).toBe('current');
    expect(stateOf(s.find((x) => x.title === 'Cook dinner')!, now)).toBe('future');
    expect(stateOf({ start: 1000, end: 1100, done: true, kind: 'task' }, 10)).toBe('past');
    expect(currentSlab(s, now)?.title).toBe('Reply to emails');
    expect(nextSlab(s, now, currentSlab(s, now))?.title).toBe('Cook dinner');
    expect(slabAt(s, 13 * 60 + 20)?.title).toBe('Lunch with Sam');
    expect(slabAt(s, 12 * 60)).toBeNull();
  });
});

describe('scales', () => {
  it('fisheye: now sits at cx, it is monotonic and invertible, and the far day compresses', () => {
    const f = fisheye(600, 500, 240, 66);
    expect(f.x(600)).toBe(500);
    expect(f.x(660)).toBeGreaterThan(f.x(630));
    expect(Math.abs(f.t(f.x(845)) - 845)).toBeLessThan(1e-6);
    const near = f.x(660) - f.x(600), far = f.x(960) - f.x(900);
    expect(near).toBeGreaterThan(far * 2);
  });
  it('linear scale and range', () => {
    const l = linearScale(360, 1440, 0, 1080);
    expect(l.x(900)).toBe(540);
    expect(l.t(540)).toBe(900);
    const r = linearRange([{ start: 600, end: 660 }], 610);
    expect(r.to - r.from).toBeGreaterThanOrEqual(480);
    expect(r.from).toBeLessThanOrEqual(540);
  });
});

describe('layoutLabels', () => {
  it('wide slabs keep labels inside; narrow ones alternate and never collide', () => {
    const out = layoutLabels([
      { id: 'a', x0: 0, x1: 300, text: 120 },
      { id: 'b', x0: 310, x1: 330, text: 100 },
      { id: 'c', x0: 340, x1: 360, text: 100 },
      { id: 'd', x0: 460, x1: 480, text: 100 },
    ]);
    expect(out.a).toBe('in');
    expect(out.b).toBe('above');
    expect(out.c).toBe('below');
    expect(out.d).toBe('above');
  });
  it('a label that would collide on its side flips', () => {
    const out = layoutLabels([
      { id: 'a', x0: 0, x1: 20, text: 200 },
      { id: 'b', x0: 30, x1: 50, text: 50 },
      { id: 'c', x0: 100, x1: 120, text: 50 },
    ]);
    expect(out.a).toBe('above');
    expect(out.b).toBe('below');
    expect(out.c).toBe('below');   // 'above' is still taken by a's long label
  });
  it('with no squeeze allowed, a label that fits neither side is left out', () => {
    const out = layoutLabels([
      { id: 'a', x0: 0, x1: 20, text: 200 },
      { id: 'b', x0: 30, x1: 50, text: 200 },
      { id: 'c', x0: 60, x1: 80, text: 50 },
    ], 64, 10, 0);
    expect([out.a, out.b, out.c]).toEqual(['above', 'below', 'none']);
  });
});

describe('briefing', () => {
  const text = (r: { text: string; bold?: boolean }[]) => r.map((x) => (x.bold ? `**${x.text}**` : x.text)).join('');
  it('in a block', () => {
    expect(text(briefing(sample(), 18 * 60 + 42, 1))).toBe('Three things left. You are in **Reply to emails** until 19:15, then Cook dinner.');
  });
  it('between blocks: what is done, what is next (bold), then what', () => {
    expect(text(briefing(sample(), 18 * 60, 0))).toBe('Two things left. Dentist is done, so **Reply to emails** is next, then Cook dinner.');
  });
  it('morning, nothing done yet', () => {
    const s = buildSlabs({ day: DAY, events: [event('e', 'Stand-up', '09:00', '09:15')], tasks: [], sessions: [] });
    expect(text(briefing(s, 8 * 60, 0))).toBe('One thing left. First up: **Stand-up** at 09:00.');
  });
  it('all done / empty', () => {
    expect(text(briefing(sample(), 23 * 60, 0))).toContain('**Nothing is late.**');
    expect(text(briefing([], 600, 0))).toMatch(/^A clear day/);
    expect(text(briefing([], 600, 2))).toBe('Two things left. Nothing else is on the clock, so pick **one of two** for any time today.');
  });
});

describe('gentleNudges', () => {
  it('soft wording, at most three, never a red colour', () => {
    const n = gentleNudges({ overdue: 4, later: 2, reset: 'ready', upcoming: [{ title: 'Mum’s birthday', days: 9 }], goalBehind: 'Read 12 books', cardsDue: 3 });
    expect(n).toHaveLength(3);
    expect(n[0]!.runs.map((r) => r.text).join('')).toBe('Four things drifted. Pick new days');
    expect(n.every((x) => !/danger|calendar\)/.test(x.color))).toBe(true);
  });
  it('nothing to say → nothing', () => {
    expect(gentleNudges({ overdue: 0, later: 0, reset: null, upcoming: [], goalBehind: null, cardsDue: 0 })).toEqual([]);
  });
});

describe('landsBetween', () => {
  const s = sample();
  it('names the neighbours', () => {
    expect(landsBetween(s, 15 * 60)).toBe('between Lunch with Sam and Dentist');
    expect(landsBetween(s, 13 * 60 + 30)).toBe('during Lunch with Sam');
    expect(landsBetween(s, 23 * 60)).toBe('after Cook dinner');
    expect(landsBetween(s, 5 * 60)).toBe('before Morning run');
    expect(landsBetween([], 600)).toBe('in a free stretch');
    expect(landsBetween(s, null)).toBe('any time');
  });
});

describe('captureTokens', () => {
  it('finds when / who / tag / priority without overlaps', () => {
    const line = 'Call Mum tomorrow 6pm #family !high';
    const t = captureTokens(line).map((x) => [x.kind, line.slice(x.start, x.end)]);
    expect(t).toEqual([['who', 'Mum'], ['when', 'tomorrow'], ['when', '6pm'], ['tag', '#family'], ['prio', '!high']]);
    expect(capturePerson(line)).toBe('Mum');
  });
  it('reminder lead and durations', () => {
    const line = 'remind me to stretch for 10 min at 18:30';
    const kinds = captureTokens(line).map((x) => x.kind);
    expect(kinds).toEqual(['kind', 'dur', 'when']);
    expect(takeDuration(line)).toEqual({ minutes: 10, rest: 'remind me to stretch at 18:30' });
    expect(takeDuration('Deep work for 2h').minutes).toBe(120);
    expect(takeDuration('nothing here').minutes).toBeNull();
  });
});

describe('inkSafe', () => {
  it('darkens just enough for a white label, and leaves dark colours alone', () => {
    for (const c of ['#d9730d', '#0a9a6c', '#b8860b', '#ec6a1e', '#0a9d94', '#c47a0a', '#e03d7a', '#0b8fa6']) {
      expect(contrastWithWhite(parseColor(inkSafe(c))!)).toBeGreaterThanOrEqual(4.8);
    }
    expect(inkSafe('#1652f0')).toBe('#1652f0');
    expect(inkSafe('rgb(61, 91, 217)')).toBe('#3d5bd9');
    expect(inkSafe('not a colour')).toBe('not a colour');
  });
});

// keep the type import used
export type _S = Slab;

describe('briefing wording', () => {
  it('never calls an unticked task "done" just because its time passed', () => {
    const slabs = [
      { id: 'a', kind: 'task', refId: 'a', title: 'Design review', start: 14 * 60 + 30, end: 15 * 60 + 15, color: 'x', icon: 'work', group: 'Work', done: false, lane: 0 },
      { id: 'b', kind: 'task', refId: 'b', title: 'Cook dinner', start: 19 * 60 + 30, end: 20 * 60 + 30, color: 'x', icon: 'food', group: 'Home', done: false, lane: 0 },
    ] as unknown as Parameters<typeof briefing>[0];
    const t = briefing(slabs, 15 * 60 + 30, 0).map((r) => r.text).join('');
    expect(t).toContain('Design review is behind you, so');
    expect(t).not.toContain('is done');
  });
});
