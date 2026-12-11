import { describe, expect, it } from 'vitest';
import { MAX_DUMP_LINES, dumpLines, keptItems, overflowLines, parseDump, planDump, planItem, summarizePlan, unsortedRemainder } from '../../src/lib/domain/braindump';

const today = '2026-12-10'; // Thursday
const at = (h: number, m = 0) => new Date(2026, 11, 10, h, m);

describe('brain dump: lines', () => {
  it('splits lines, strips bullets and checkboxes, drops blanks', () => {
    expect(dumpLines('- milk\n\n  * call mom  \n• pay rent\n1. email Sam\n2) dentist\n[ ] taxes\n[x] done thing\n   \n')).toEqual(['milk', 'call mom', 'pay rent', 'email Sam', 'dentist', 'taxes', 'done thing']);
  });
  it('keeps numbers and dashes that are part of the text', () => {
    expect(dumpLines('3.5 hours of study\n-5 degrees tomorrow\n2026 review')).toEqual(['3.5 hours of study', '-5 degrees tomorrow', '2026 review']);
  });
  it('handles Windows line endings and squeezes spaces', () => {
    expect(dumpLines('a   b\r\nc\r\n')).toEqual(['a b', 'c']);
  });
  it('handles 100+ lines and caps at the limit', () => {
    const text = Array.from({ length: 250 }, (_, i) => `thing ${i + 1}`).join('\n');
    expect(parseDump(text, today)).toHaveLength(MAX_DUMP_LINES);
    expect(overflowLines(text)).toBe(50);
    const hundred = Array.from({ length: 100 }, (_, i) => `task ${i}`).join('\n');
    expect(parseDump(hundred, today)).toHaveLength(100);
  });
});

describe('brain dump: parsing and choices', () => {
  it('uses the Home box parser: dates, times, priority, tags, reminders', () => {
    const [a, b, c] = parseDump('Call mom tomorrow 6pm #family !high\nremind me to take vitamins every day at 8am\nbuy stamps', today);
    expect(a!.capture).toMatchObject({ title: 'Call mom', dueDate: '2026-12-11', dueTime: '18:00', priority: 'high', tags: ['family'], kind: 'task' });
    expect(b!.capture).toMatchObject({ title: 'take vitamins', kind: 'reminder', repeat: 'daily', dueTime: '08:00' });
    expect(c!.capture.title).toBe('buy stamps');
  });
  it('suggests Today for anything today, Later otherwise', () => {
    const items = parseDump('pay rent today\ncall dentist 3pm\nbuy stamps\nreview budget friday', today);
    expect(items.map((i) => i.choice)).toEqual(['today', 'today', 'later', 'later']);
  });
  it('the user’s choices win and survive edits to other lines; duplicates are separate items', () => {
    const first = parseDump('milk\nmilk\neggs', today);
    expect(new Set(first.map((i) => i.key)).size).toBe(3);
    const choices = { [first[1]!.key]: 'drop' as const, [first[2]!.key]: 'today' as const };
    const again = parseDump('bread\nmilk\nmilk\neggs', today, choices);
    expect(again.map((i) => `${i.line}:${i.choice}`)).toEqual(['bread:later', 'milk:later', 'milk:drop', 'eggs:today']);
  });
  it('skips lines with nothing to do (only a date or a tag)', () => {
    expect(parseDump('tomorrow\n#work\nreal thing', today).map((i) => i.capture.title)).toEqual(['real thing']);
  });
});

describe('brain dump: what gets created', () => {
  it('Today tasks get today’s date (keeping a time and its reminder)', () => {
    const items = parseDump('buy stamps\ncall bank 4pm\nplan trip next week', today, {});
    items.forEach((i) => (i.choice = 'today'));
    const plan = planDump(items, today, at(10));
    expect(plan.tasks.map((t) => [t.title, t.dueDate, t.dueTime, t.reminder])).toEqual([
      ['buy stamps', today, null, false], ['call bank', today, '16:00', true], ['plan trip', today, null, false],
    ]);
  });
  it('Later tasks: no date, unless they named a future day', () => {
    const items = parseDump('buy stamps\nplan trip next week 9am\ncall bank 4pm', today);
    items.forEach((i) => (i.choice = 'later'));
    const plan = planDump(items, today, at(10));
    expect(plan.tasks.map((t) => [t.title, t.dueDate, t.dueTime, t.reminder])).toEqual([
      ['buy stamps', null, null, false], ['plan trip', '2026-12-14', '09:00', true], ['call bank', null, null, false],
    ]);
  });
  it('Drop creates nothing', () => {
    const items = parseDump('a\nb\nremind me to c', today);
    items.forEach((i) => (i.choice = 'drop'));
    expect(planDump(items, today, at(10))).toEqual({ tasks: [], reminders: [] });
    expect(keptItems(items)).toEqual([]);
  });
  it('reminders become reminders, with a time that will really ring', () => {
    const [a, b, c, d] = parseDump('remind me to water plants 5pm\nremind me to stretch\nremind me to call Sam at 9am\nremind me to renew passport friday', today);
    a!.choice = 'today'; b!.choice = 'today'; c!.choice = 'today'; d!.choice = 'later';
    expect(planItem(a!, today, at(10))).toEqual({ kind: 'reminder', reminder: { title: 'water plants', date: today, time: '17:00', repeat: 'none' } });
    expect(planItem(b!, today, at(10, 15))).toEqual({ kind: 'reminder', reminder: { title: 'stretch', date: today, time: '11:15', repeat: 'none' } });
    expect(planItem(c!, today, at(10))).toMatchObject({ reminder: { date: '2026-12-11', time: '09:00' } }); // 9am already gone today
    expect(planItem(b!, today, at(23, 30))).toMatchObject({ reminder: { date: '2026-12-11', time: '00:30' } });
    expect(planItem(d!, today, at(10))).toMatchObject({ reminder: { date: '2026-12-11', time: '09:00' } }); // Friday
    b!.choice = 'later';
    expect(planItem(b!, today, at(10))).toMatchObject({ reminder: { date: '2026-12-11', time: '09:00' } });
  });
  it('summarises for the toast', () => {
    const items = parseDump('a today\nb\nc\nremind me to d 5pm\ne', today);
    items[4]!.choice = 'drop';
    expect(summarizePlan(items)).toBe('1 for today, 2 for later, 1 reminder');
  });
});

describe('brain dump: what stays in the box after a sort', () => {
  it('keeps the lines past the cap, in order, and says how many', () => {
    const text = Array.from({ length: 250 }, (_, i) => `thing ${i + 1}`).join('\n');
    const r = unsortedRemainder(text, today);
    expect(r.overflow).toBe(50);
    expect(r.untitled).toBe(0);
    expect(r.text.split('\n')).toHaveLength(50);
    expect(r.text.split('\n')[0]).toBe('thing 201');
    expect(r.text.split('\n')[49]).toBe('thing 250');
    // sorting the remainder next round takes all of it
    expect(parseDump(r.text, today)).toHaveLength(50);
  });
  it('keeps lines that are only a date or a tag (nothing to save yet)', () => {
    const r = unsortedRemainder('Call mom\ntomorrow\n#tag\nBook dentist', today);
    expect(r.untitled).toBe(2);
    expect(r.overflow).toBe(0);
    expect(r.text).toBe('tomorrow\n#tag');
    expect(parseDump('Call mom\ntomorrow\n#tag\nBook dentist', today)).toHaveLength(2);
  });
  it('leaves nothing behind when every line was sorted', () => {
    expect(unsortedRemainder('Call mom\nBook dentist !high', today)).toEqual({ text: '', untitled: 0, overflow: 0 });
    expect(unsortedRemainder('', today).text).toBe('');
  });
  it('cap lines and untitled lines together: untitled first, then the overflow', () => {
    const lines = ['tomorrow', ...Array.from({ length: MAX_DUMP_LINES + 2 }, (_, i) => `t${i}`)];
    const r = unsortedRemainder(lines.join('\n'), today);
    expect(r.untitled).toBe(1);
    expect(r.overflow).toBe(3); // 'tomorrow' + 202 = 203 lines; lines 201..203 are over the cap
    expect(r.text.split('\n')[0]).toBe('tomorrow');
    expect(r.text.split('\n')).toHaveLength(4);
  });
});
