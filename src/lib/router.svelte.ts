// Hash router: works identically on file://, https, Tauri and Capacitor (no server rewrites needed).
import { flushSync } from 'svelte';
import { MODULE_IDS, type ModuleId } from './db/schema';
import { reducedMotion } from './motion';

/** View Transitions are the Glass look's page change only; every other look swaps the page at once, as before
 *  (its own in:fly entrance in App.svelte plays instead). */
const glassOn = (): boolean => document.documentElement?.dataset?.style === 'glass';

export type Route =
  | { name: 'dashboard' }
  | { name: 'module'; module: ModuleId }
  | { name: 'insights' }
  | { name: 'reset' }
  | { name: 'close' }               // new looks: Close the day
  | { name: 'seals' }               // new looks: Seals
  | { name: 'reminders' }           // the Reminders tab
  | { name: 'routines' }            // guided step-by-step routines
  | { name: 'year' }                // the Year planner (word of the year, quarters, year at a glance, pixels, review)
  | { name: 'widget' }              // the small always-on-top "Today" window (pop-out)
  | { name: 'labs'; page?: string; arg?: string }   // Meridian (preview): its own shell, outside AppShell
  | { name: 'settings'; section?: string }
  | { name: 'dev'; page: 'design' | 'data' };

const MODULE_SET = new Set<string>(MODULE_IDS);

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b] = parts;
  if (!a || a === 'dashboard' || a === 'home') return { name: 'dashboard' };
  if (MODULE_SET.has(a)) return { name: 'module', module: a as ModuleId };
  if (a === 'insights') return { name: 'insights' };
  if (a === 'reset') return { name: 'reset' };
  if (a === 'close') return { name: 'close' };
  if (a === 'seals') return { name: 'seals' };
  if (a === 'reminders') return { name: 'reminders' };
  if (a === 'routines') return { name: 'routines' };
  if (a === 'year') return { name: 'year' };
  if (a === 'widget') return { name: 'widget' };
  if (a === 'labs') return { name: 'labs', page: b, arg: parts[2] };
  if (a === 'settings') return { name: 'settings', section: b };
  if (a === 'dev') return { name: 'dev', page: b === 'data' ? 'data' : 'design' };
  return { name: 'dashboard' };
}

export function href(r: Route): string {
  switch (r.name) {
    case 'dashboard': return '#/dashboard';
    case 'module': return `#/${r.module}`;
    case 'insights': return '#/insights';
    case 'reset': return '#/reset';
    case 'close': return '#/close';
    case 'seals': return '#/seals';
    case 'reminders': return '#/reminders';
    case 'routines': return '#/routines';
    case 'year': return '#/year';
    case 'widget': return '#/widget';
    case 'labs': return `#/labs${r.page ? '/' + r.page : ''}${r.page && r.arg ? '/' + r.arg : ''}`;
    case 'settings': return r.section ? `#/settings/${r.section}` : '#/settings';
    case 'dev': return `#/dev/${r.page}`;
  }
}

// ---- page transitions --------------------------------------------------------------------------
// Every route change passes through Router.set() (hashchange is the single choke point: links, the tab
// bar, Back/Forward, the command palette and deep links all end up there). Where the View Transitions
// API exists and motion isn't reduced, the swap happens inside startViewTransition + flushSync, and only
// #main is named — for the length of the transition only (see styles/motion.css for why).
type VT = { finished: Promise<unknown>; ready?: Promise<unknown>; updateCallbackDone?: Promise<unknown> };
type DocVT = Document & { startViewTransition?: (cb: () => void) => VT };

/** Which page is showing — the same identity App.svelte keys the page on. */
function pageKey(r: Route): string {
  return r.name === 'module' ? `m-${r.module}` : r.name === 'dev' ? `dev-${r.page}` : r.name;
}
/** How "deep" a page is, so going back to a shallower page can move the other way. */
function depth(r: Route): number {
  if (r.name === 'dashboard') return 0;
  if (r.name === 'dev' || r.name === 'widget' || r.name === 'labs') return 2;
  return 1;
}

class Router {
  route = $state<Route>(typeof location !== 'undefined' ? parse(location.hash) : { name: 'dashboard' });
  /** The route the URL has asked for, updated synchronously. `route` (what is on screen) lags behind it
   *  while a view transition waits for its frame, so "same page as before?" is judged against this. */
  private target: Route = this.route;
  /** True while a View Transition is swapping the page: the page's own entrance animation stands down. */
  transitioning = false;
  private vtToken = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', () => { this.set(parse(location.hash)); });
    }
  }

  go(r: Route) {
    const h = href(r);
    if (location.hash !== h) location.hash = h;
    else this.set(r);
  }

  private set(next: Route) {
    const prev = this.target;
    this.target = next;
    const doc = document as DocVT;
    const main = document.getElementById('main');
    if (!main || typeof doc.startViewTransition !== 'function' || !glassOn() || pageKey(prev) === pageKey(next) || reducedMotion()
      || document.visibilityState !== 'visible') {
      this.route = next;
      return;
    }
    const root = document.documentElement;
    const token = ++this.vtToken;
    main.style.setProperty('view-transition-name', 'page');
    root.dataset.vt = depth(next) < depth(prev) ? 'back' : 'forward';
    const cleanup = () => {
      if (token !== this.vtToken) return; // a newer transition owns the name now
      main.style.removeProperty('view-transition-name');
      delete root.dataset.vt;
    };
    let t: VT;
    try {
      t = doc.startViewTransition(() => {
        this.transitioning = true;
        // apply the LATEST target, not the one captured here: a second navigation may arrive before this
        // callback gets its frame (A -> B -> A must end on A, never on a stale B)
        try { flushSync(() => { this.route = this.target; }); } finally { this.transitioning = false; }
      });
    } catch {
      cleanup();
      this.route = this.target;
      return;
    }
    // a transition can be skipped (another navigation, a hidden tab): the DOM update still happens
    t.ready?.catch(() => {});
    t.updateCallbackDone?.catch(() => {});
    t.finished.then(cleanup, cleanup);
  }
}

export const router = new Router();
