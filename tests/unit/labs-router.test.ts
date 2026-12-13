// Meridian's route: #/labs[/<page>[/<arg>]] — parsed, linked and given a depth like the other full-screen routes.
import { describe, expect, it, vi } from 'vitest';

vi.mock('svelte', () => ({ flushSync: (fn?: () => void) => { fn?.(); } }));

describe('labs route', { timeout: 60_000 }, () => {
  it('parses #/labs with an optional page and argument', async () => {
    const { parse } = await import('../../src/lib/router.svelte');
    expect(parse('#/labs')).toEqual({ name: 'labs', page: undefined, arg: undefined });
    expect(parse('#/labs/line')).toEqual({ name: 'labs', page: 'line', arg: undefined });
    expect(parse('#/labs/today/2026-12-15')).toEqual({ name: 'labs', page: 'today', arg: '2026-12-15' });
    expect(parse('#/labs/review/week')).toEqual({ name: 'labs', page: 'review', arg: 'week' });
  });
  it('builds hrefs that round-trip, and never emits an argument without a page', async () => {
    const { href, parse } = await import('../../src/lib/router.svelte');
    expect(href({ name: 'labs' })).toBe('#/labs');
    expect(href({ name: 'labs', page: 'shelf' })).toBe('#/labs/shelf');
    expect(href({ name: 'labs', page: 'line', arg: '2026-12-20' })).toBe('#/labs/line/2026-12-20');
    expect(href({ name: 'labs', arg: 'x' })).toBe('#/labs');
    for (const h of ['#/labs', '#/labs/line', '#/labs/today/2026-12-15']) expect(href(parse(h))).toBe(h);
  });
  it('leaves every other route as it was', async () => {
    const { parse, href } = await import('../../src/lib/router.svelte');
    expect(parse('#/settings').name).toBe('settings');
    expect(parse('#/').name).toBe('dashboard');
    expect(href({ name: 'settings' })).toBe('#/settings');
    expect(parse('#/labsx').name).not.toBe('labs');
  });
});

describe('labs entry and exit', { timeout: 60_000 }, () => {
  it('remembers the Life OS page a #/labs visit came from, and exits there (else Home)', async () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).sessionStorage = {
      getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k),
    };
    const { noteLabsEntry, labsReturnHash, forgetLabsReturn, rememberLabsReturn } = await import('../../src/features/labs/entry.svelte');
    expect(labsReturnHash()).toBe('#/');
    noteLabsEntry('file:///x/index.html#/labs', 'file:///x/index.html#/tasks');
    expect(labsReturnHash()).toBe('#/tasks');
    noteLabsEntry('file:///x/index.html#/labs/line', 'file:///x/index.html#/labs');   // moving inside Meridian keeps it
    expect(labsReturnHash()).toBe('#/tasks');
    noteLabsEntry('file:///x/index.html#/labs', 'file:///x/index.html');              // from Home
    expect(labsReturnHash()).toBe('#/');
    rememberLabsReturn('#/labs/today');                                               // never back into Meridian
    expect(labsReturnHash()).toBe('#/');
    rememberLabsReturn('#/finance');
    forgetLabsReturn();
    expect(labsReturnHash()).toBe('#/');
  });
});
