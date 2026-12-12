// The router keeps a synchronous target route so that two navigations inside one frame can't leave the
// page disagreeing with the URL. The View Transitions API is faked with a callback we release by hand.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// in node, svelte resolves to its server build where flushSync is a no-op; run the callback for real
vi.mock('svelte', () => ({ flushSync: (fn?: () => void) => { fn?.(); } }));

type Listener = () => void;

function installDom() {
  const listeners: Record<string, Listener[]> = {};
  const style = { props: {} as Record<string, string>, setProperty(k: string, v: string) { this.props[k] = v; }, removeProperty(k: string) { delete this.props[k]; } };
  const main = { style };
  const pending: (() => void)[] = [];
  const doc = {
    documentElement: { dataset: { style: 'glass' } as Record<string, string> }, // page transitions are Glass-only
    visibilityState: 'visible',
    getElementById: (id: string) => (id === 'main' ? main : null),
    startViewTransition: (cb: () => void) => {
      pending.push(cb);
      return { finished: Promise.resolve(), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() };
    },
  };
  const loc = { hash: '#/habits' };
  Object.assign(globalThis, {
    window: { addEventListener: (n: string, f: Listener) => { (listeners[n] ??= []).push(f); } },
    document: doc,
    location: loc,
    matchMedia: () => ({ matches: false }),
  });
  return {
    doc, loc, main, pending,
    /** the browser's hashchange: update the hash, then tell the router */
    navigate(hash: string) { loc.hash = hash; for (const f of listeners.hashchange ?? []) f(); },
    /** the browser reaches the next frame and runs one pending transition callback */
    runNext() { pending.shift()?.(); },
  };
}

describe('router: fast navigation inside one frame', { timeout: 60000 }, () => {
  let dom: ReturnType<typeof installDom>;
  beforeEach(() => { vi.resetModules(); dom = installDom(); }, 60000);
  afterEach(() => {
    for (const k of ['window', 'document', 'location', 'matchMedia']) delete (globalThis as Record<string, unknown>)[k];
  });

  it('A -> B -> A before the frame ends on A, not on the stale B', async () => {
    const { router } = await import('../../src/lib/router.svelte');
    expect(router.route.name).toBe('module');
    dom.navigate('#/tasks');
    dom.navigate('#/habits');
    dom.runNext();
    dom.runNext();
    expect(router.route).toMatchObject({ name: 'module', module: 'habits' });
    expect(dom.loc.hash).toBe('#/habits');
  });

  it('the pending callback applies the latest URL even when it runs first', async () => {
    const { router } = await import('../../src/lib/router.svelte');
    dom.navigate('#/tasks');
    dom.navigate('#/year');
    dom.runNext();
    expect(router.route.name).toBe('year');
    dom.runNext();
    expect(router.route.name).toBe('year');
  });

  it('judges "same page" against the requested route, not the one still on screen', async () => {
    const { router } = await import('../../src/lib/router.svelte');
    dom.navigate('#/tasks'); // transition pending, screen still shows habits
    expect(dom.pending.length).toBe(1);
    dom.navigate('#/habits'); // differs from the REQUESTED tasks, so it also transitions
    expect(dom.pending.length).toBe(2);
    dom.runNext(); dom.runNext();
    expect(router.route).toMatchObject({ module: 'habits' });
  });

  it('skips the transition when the page does not change', async () => {
    const { router } = await import('../../src/lib/router.svelte');
    dom.navigate('#/settings');
    dom.runNext();
    dom.navigate('#/settings/backup');
    expect(dom.pending.length).toBe(0);
    expect(router.route).toMatchObject({ name: 'settings', section: 'backup' });
  });

  it('in any look but Glass the route changes at once, with no transition', async () => {
    for (const style of ['aurora', 'almanac', 'nebula']) {
      vi.resetModules();
      dom.doc.documentElement.dataset.style = style;
      dom.loc.hash = '#/habits';
      const { router } = await import('../../src/lib/router.svelte');
      dom.navigate('#/tasks');
      expect(dom.pending.length).toBe(0);
      expect(router.route).toMatchObject({ module: 'tasks' });
    }
  });

  it('without the View Transitions API the route changes at once', async () => {
    delete (dom.doc as { startViewTransition?: unknown }).startViewTransition;
    const { router } = await import('../../src/lib/router.svelte');
    dom.navigate('#/tasks');
    expect(router.route).toMatchObject({ module: 'tasks' });
  });
});
