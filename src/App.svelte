<script lang="ts">
  // Boot → (onboarding | workspace). Routes are hash-based so they work from file:// too.
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { app } from './lib/app.svelte';
  import { router } from './lib/router.svelte';
  import { dur, reducedMotion, springOut } from './lib/motion';
  import Button from './lib/ui/Button.svelte';
  import ErrorState from './lib/ui/ErrorState.svelte';
  import Toaster from './lib/ui/Toaster.svelte';
  import ReminderAlert from './lib/ui/ReminderAlert.svelte';
  import Onboarding from './features/onboarding/Onboarding.svelte';
  import AppShell from './features/shell/AppShell.svelte';
  import Dashboard from './features/dashboard/Dashboard.svelte';
  import InsightsPage from './features/insights/InsightsPage.svelte';
  import ResetPage from './features/reset/ResetPage.svelte';
  import ClosePage from './features/rituals/ClosePage.svelte';
  import SealsPage from './features/rituals/SealsPage.svelte';
  import Aurora from './lib/ui/Aurora.svelte';
  import GlassTable from './lib/ui/GlassTable.svelte';
  import { initLens } from './lib/ui/lens';
  import { styleOf } from './lib/theme';
  import FocusMode from './features/focus/FocusMode.svelte';
  import FocusPill from './features/focus/FocusPill.svelte';
  import ResetFlow from './features/reset/ResetFlow.svelte';
  import { focus } from './lib/focus.svelte';
  import WidgetView from './features/widget/WidgetView.svelte';
  import LabsApp from './features/labs/LabsApp.svelte';
  import RemindersPage from './features/reminders/RemindersPage.svelte';
  import RoutinesPage from './features/routines/RoutinesPage.svelte';
  import RoutineRunner from './features/routines/RoutineRunner.svelte';
  import YearPage from './features/year/YearPage.svelte';
  import { parseAction, parseShare, withoutShare } from './lib/domain/deeplink';
  import { openQuick } from './features/quick/quick.svelte';
  import { openPlanDay } from './features/dashboard/plan.svelte';
  import ModulePage from './features/modules/ModulePage.svelte';
  import Settings from './features/settings/Settings.svelte';
  import DesignSystem from './dev/DesignSystem.svelte';
  import DataLab from './dev/DataLab.svelte';
  import { backUpNow, snoozeBackupReminder } from './features/settings/backupActions';
  import Logo from './lib/ui/Logo.svelte';

  let backingUp = $state(false);
  async function backupNowFromBanner() {
    backingUp = true;
    await backUpNow();
    backingUp = false;
  }

  // Both top banners share one fixed height (BANNER_H), so the desktop sidebar (position:fixed,
  // viewport-relative — see AppShell.svelte) can offset itself by exactly that amount via a CSS
  // variable, instead of being covered by whichever banner is showing.
  const BANNER_H = '52px';
  $effect(() => {
    const showing = app.status === 'ready' && app.workspace?.onboarded && (app.staleWindow || app.showBackupReminder);
    document.documentElement.style.setProperty('--banner-offset', showing ? BANNER_H : '0px');
  });

  onMount(() => { void app.start(); });
  // Glass: the light-table field replaces the drifting Aurora, and the refraction tier is decided once
  // (html.has-lens / .no-lens / .lens-xl, see lib/ui/lens.ts). Until settings load, the html attribute is
  // the best guess, so the right field paints from the first frame.
  onMount(() => { initLens(); });
  const glassOn = $derived(app.settings ? styleOf(app.settings.theme) === 'glass'
    : typeof document !== 'undefined' && document.documentElement.dataset.style === 'glass');
  // Things that start something from outside the app: the icon's shortcuts (#/do/add-task, #/do/plan, #/do/focus; the old
  // #/focus too), widget buttons, and "Share to Life OS" from another app (?title=&text=&url= → a task, ready to save).
  function handleLaunch() {
    if (app.status !== 'ready' || !app.workspace?.onboarded) return;
    const tasksOn = app.workspace.enabledModules.includes('tasks');
    const act = location.hash === '#/focus' ? 'focus' : parseAction(location.hash);
    if (act) {
      location.hash = '#/dashboard';
      if (act === 'focus') focus.openFor();
      else if (act === 'plan' && tasksOn) openPlanDay();
      else if (act === 'add-task' && tasksOn) openQuick('task');
      else if (act === 'add-reminder') openQuick('reminder');
    }
    const shared = tasksOn ? parseShare(location.search) : null;
    if (shared) {
      try { history.replaceState(null, '', withoutShare(location.href)); } catch { /* file:// or sandboxed: the draft is still used */ }
      openQuick('task', { draft: shared });
    }
  }
  $effect(() => { void app.status; void app.workspace?.onboarded; handleLaunch(); });
  onMount(() => { window.addEventListener('hashchange', handleLaunch); return () => window.removeEventListener('hashchange', handleLaunch); });

  const route = $derived(router.route);
  const routeKey = $derived(route.name === 'module' ? `m-${route.module}` : route.name === 'dev' ? `dev-${route.page}` : route.name);
  // a disabled module's URL falls back to the dashboard
  $effect(() => {
    if (app.status === 'ready' && route.name === 'module' && !app.workspace?.enabledModules.includes(route.module)) router.go({ name: 'dashboard' });
  });
  // finishing setup (or restoring a backup from the Welcome screen) always lands on the dashboard
  let wasOnboarded: boolean | undefined;
  $effect(() => {
    const ob = app.workspace?.onboarded;
    if (ob && wasOnboarded === false) router.go({ name: 'dashboard' });
    if (ob !== undefined) wasOnboarded = ob;
  });
  // The page's own entrance, for engines without View Transitions (the router runs those): a 12px rise on
  // the no-bounce spring, transform only — never opacity, which would make the page a backdrop root and
  // flash every glass card inside it. Stands down while a View Transition is doing the job.
  // The whole app fades in after boot / onboarding in every look but Glass (an opacity on this ancestor
  // would make it a backdrop root and break every glass blur inside, so Glass skips it).
  function shellIn(node: Element) {
    return glassOn ? { duration: 0 } : fade(node, { duration: dur(300) });
  }
  // Every other look keeps main's entrance exactly: a 10px fly-in with a fade.
  function pageIn(node: Element) {
    if (!glassOn) return fly(node, { y: 10, duration: dur(260), delay: dur(40) });
    if (router.transitioning || reducedMotion()) return { duration: 0 };
    return { duration: dur(460), easing: springOut, css: (t: number) => `transform: translateY(${((1 - t) * 12).toFixed(2)}px)` };
  }
  // move focus to the new page for keyboard + screen-reader users
  $effect(() => {
    void routeKey;
    queueMicrotask(() => document.getElementById('main')?.focus({ preventScroll: true }));
    window.scrollTo({ top: 0 });
  });
</script>

{#if route.name !== 'widget' && route.name !== 'labs'}{#if glassOn}<GlassTable />{:else}<Aurora />{/if}{/if}
{#if app.status === 'loading'}
  <div class="boot" aria-busy="true" aria-label="Opening Life OS"><div class="logo"><Logo size={72} /></div></div>
{:else if app.status === 'error'}
  <main class="center">
    <ErrorState title="Life OS can't open its storage" message={app.error?.message ?? ''} details={String(app.error?.cause ?? '')}>
      {#snippet actions()}
        <Button variant="primary" onclick={() => app.start()}>Try again</Button>
        <Button onclick={() => location.reload()}>Reload</Button>
      {/snippet}
    </ErrorState>
    <p class="meta hint">Tip: private/incognito windows can't keep your data. Open Life OS in a normal window.</p>
  </main>
{:else if !app.workspace?.onboarded}
  <div in:fade={{ duration: dur(250) }}><Onboarding /></div>
{:else if route.name === 'widget'}
  <WidgetView />
{:else if route.name === 'labs'}
  <LabsApp />
{:else}
  {#if app.staleWindow}
    <div class="stale" role="alert">Life OS was updated in another window. <button onclick={() => location.reload()}>Reload</button></div>
  {:else if app.showBackupReminder}
    <div class="reminder" role="status">
      <span>Your data stays on this device only — back it up so you don't risk losing it.</span>
      <span class="acts">
        <button class="link" disabled={backingUp} onclick={backupNowFromBanner}>{backingUp ? 'Saving…' : 'Back up now'}</button>
        <button class="link ghost" onclick={() => snoozeBackupReminder()}>Not now</button>
      </span>
    </div>
  {/if}
  <div in:shellIn>
    <AppShell>
      {#key routeKey}
        <div class="page" in:pageIn>
          {#if route.name === 'dashboard'}<Dashboard />
          {:else if route.name === 'module'}<ModulePage module={route.module} />
          {:else if route.name === 'reminders'}<RemindersPage />
          {:else if route.name === 'routines'}<RoutinesPage />
          {:else if route.name === 'year'}<YearPage />
          {:else if route.name === 'insights'}<InsightsPage />
          {:else if route.name === 'reset'}<ResetPage />
          {:else if route.name === 'close'}<ClosePage />
          {:else if route.name === 'seals'}<SealsPage />
          {:else if route.name === 'settings'}<Settings />
          {:else if route.page === 'design'}<DesignSystem />
          {:else}<DataLab />{/if}
        </div>
      {/key}
    </AppShell>
  </div>
{/if}
{#if app.status === 'ready' && app.workspace?.onboarded}<RoutineRunner /><FocusMode /><div class="fpill" class:glass={glassOn}><FocusPill /></div><ResetFlow />{/if}
<Toaster />
{#if route.name !== 'widget'}<ReminderAlert />{/if}

<style>
  .boot { min-height: 100dvh; display: grid; place-items: center; }
  .logo { filter: drop-shadow(0 8px 28px color-mix(in srgb, var(--accent) 45%, transparent)); animation: breathe 1.6s var(--ease-in-out) infinite; }
  @keyframes breathe { 50% { transform: scale(.92); opacity: .8; } }
  .center { min-height: 100dvh; display: grid; place-content: center; padding: var(--space-5); }
  .hint { text-align: center; }
  /* min-height + box-sizing: a predictable, shared height so the --banner-offset set above
     (read by AppShell's sidebar) always matches what's actually on screen. */
  .stale { position: sticky; top: 0; z-index: var(--z-overlay); min-height: 52px; box-sizing: border-box; background: var(--warning-soft); color: var(--warning); padding: var(--space-3) var(--space-4); font-weight: 600; text-align: center; display: flex; align-items: center; justify-content: center; }
  .stale button { margin-left: var(--space-2); font-weight: 700; text-decoration: underline; background: none; border: 0; color: inherit; cursor: pointer; }
  .reminder {
    position: sticky; top: 0; z-index: var(--z-overlay); min-height: 52px; box-sizing: border-box; background: var(--info-soft); color: var(--info);
    padding: var(--space-3) var(--space-4); display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4);
    align-items: center; justify-content: center; text-align: center; font-weight: 550;
  }
  .reminder .acts { display: flex; gap: var(--space-3); flex: none; }
  .reminder .link { background: none; border: 0; color: inherit; font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; padding: 2px; }
  .reminder .link.ghost { font-weight: 600; opacity: .8; }
  .reminder .link:disabled { opacity: .6; cursor: progress; text-decoration: none; }
  .page { min-width: 0; }
  /* the minimised-focus pill: on a Glass phone the shell's Now pill shows the running session instead */
  .fpill { display: contents; }
  @media (max-width: 1023.98px) { .fpill.glass { display: none; } }
</style>
