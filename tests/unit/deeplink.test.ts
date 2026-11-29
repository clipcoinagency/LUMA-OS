import { describe, expect, it } from 'vitest';
import { parseAction, parseShare, withoutShare } from '../../src/lib/domain/deeplink';

describe('deep links', () => {
  it('reads the quick actions and ignores anything else', () => {
    expect(parseAction('#/do/add-task')).toBe('add-task');
    expect(parseAction('#/do/plan/')).toBe('plan');
    expect(parseAction('#/do/add-reminder')).toBe('add-reminder');
    expect(parseAction('#/do/focus')).toBe('focus');
    expect(parseAction('#/do/format-disk')).toBeNull();
    expect(parseAction('#/do/')).toBeNull();
    expect(parseAction('#/tasks')).toBeNull();
    expect(parseAction('')).toBeNull();
  });
});

describe('share target', () => {
  it('turns a shared title and link into a task draft', () => {
    expect(parseShare('?title=Great%20article&url=https%3A%2F%2Fexample.com%2Fa')).toEqual({ title: 'Great article', notes: 'https://example.com/a' });
  });
  it('treats a link-only text as notes, not as the title of a second thing', () => {
    expect(parseShare('?text=https%3A%2F%2Fexample.com%2Fa')).toEqual({ title: 'https://example.com/a', notes: '' });
    expect(parseShare('?title=Read%20this&text=https%3A%2F%2Fexample.com%2Fa')).toEqual({ title: 'Read this', notes: 'https://example.com/a' });
  });
  it('keeps shared text as the title when there is no title, and as notes when there is', () => {
    expect(parseShare('?text=Call%20the%20bank')).toEqual({ title: 'Call the bank', notes: '' });
    expect(parseShare('?title=Bank&text=Ask%20about%20the%20fee')).toEqual({ title: 'Bank', notes: 'Ask about the fee' });
  });
  it('returns nothing when nothing useful was shared', () => {
    expect(parseShare('')).toBeNull();
    expect(parseShare('?foo=bar')).toBeNull();
    expect(parseShare('?title=%20%20&text=')).toBeNull();
  });
  it('caps what it accepts', () => {
    const d = parseShare('?title=' + 'a'.repeat(500) + '&text=' + encodeURIComponent('b'.repeat(5000)))!;
    expect(d.title).toHaveLength(160);
    expect(d.notes.length).toBeLessThanOrEqual(2000);
  });
  it('strips the share parameters but keeps the rest of the address', () => {
    expect(withoutShare('https://x.app/?title=a&text=b&url=c&keep=1#/dashboard')).toBe('https://x.app/?keep=1#/dashboard');
    expect(withoutShare('https://x.app/?title=a#/dashboard')).toBe('https://x.app/#/dashboard');
  });
});
