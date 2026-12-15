<script lang="ts">
  // Meridian (preview): its own shell, mounted by App.svelte for #/labs outside AppShell. See docs/labs and CONTRACTS.md.
  // - Sets <html data-labs> while mounted (never touches data-theme / data-style / class / style on <html>).
  // - Tokens live on .lb-root only; the guarded reset below stops the 7 Life OS looks leaking in.
  // - Its own keyboard (keys.svelte.ts) stops Life OS global shortcuts from firing inside Meridian.
  import { onMount } from 'svelte';
  import { initWidgets } from '../../lib/widgets.svelte';
  import { installLabsFonts } from './fonts';
  import { meridian } from './data/store.svelte';
  import { labsKeys } from './keys.svelte';
  import { exitLabs, forgetLabsReturn } from './entry.svelte';
  import { app } from '../../lib/app.svelte';
  import type { LabsPage, Zoom } from './types';
  import LbAppBar from './ui/LbAppBar.svelte';
  import LbNotice from './ui/LbNotice.svelte';
  import LbToast from './ui/LbToast.svelte';
  import LbButton from './ui/LbButton.svelte';
  import LbPopover from './ui/LbPopover.svelte';
  import LbLegend from './ui/LbLegend.svelte';
  import LbKey from './ui/LbKey.svelte';
  import LbDragGhost from './ui/LbDragGhost.svelte';
  import { lbToast } from './ui/toast.svelte';
  import TodayPage from './today/TodayPage.svelte';
  import LinePage from './line/LinePage.svelte';
  import ShelfPage from './shelf/ShelfPage.svelte';
  import ReviewPage from './review/ReviewPage.svelte';
  import CommandBar from './command/CommandBar.svelte';
  import TimerPill from './timer/TimerPill.svelte';

  let root: HTMLElement | undefined = $state();
  let cheatAnchor: HTMLButtonElement | undefined = $state();
  const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

  onMount(() => {
    const html = document.documentElement;
    html.dataset.labs = '';
    installLabsFonts();
    initWidgets();
    void meridian.init();
    const detach = labsKeys.attach(root!);
    return () => {
      detach();
      meridian.dispose();
      forgetLabsReturn();
      delete html.dataset.labs;
    };
  });

  // #/labs/line/<date> moves the Line to that date; #/labs/today/<date> is read by TodayPage.
  $effect(() => {
    if (meridian.page === 'line' && isDate(meridian.arg)) meridian.setAnchor(meridian.arg);
  });

  const go = (p: LabsPage) => meridian.go(p);
  // App-level keys (DESIGN §7). Page-level keys (zoom, nudge, timer, reflow…) are registered by the pages.
  $effect(() => labsKeys.register([
    { key: 'k', mod: true, allowInInput: true, label: 'Command bar', run: () => meridian.openCommand('any') },
    { key: 'n', label: 'Add', run: () => meridian.openCommand('add') },
    { key: '/', label: 'Search', run: () => meridian.openCommand('search') },
    { key: 'g t', label: 'Go to Today', run: () => go('today') },
    { key: 'g l', label: 'Go to Line', run: () => go('line') },
    { key: 'g s', label: 'Go to Shelf', run: () => go('shelf') },
    { key: 'g r', label: 'Go to Review', run: () => go('review') },
    { key: 'g *', run: () => meridian.openCommand('go') },
    { key: 'p', label: 'Set the plan', run: () => { void meridian.commitPlan().then(() => lbToast.show('Plan set. Changes from now on show against it.')); } },
    { key: 'c', label: 'Close the day', run: () => go('review') },
    { key: 'l', mod: true, shift: true, allowInInput: true, label: 'Exit to Life OS', run: () => exitLabs() },
    { key: '?', label: 'All keys', run: () => { meridian.cheatOpen = !meridian.cheatOpen; } },
    // Esc on the bare shell does nothing (it closes things; it never exits Meridian)
    { key: 'Escape', run: () => { meridian.select(null); } },
  ]));

  const zoom = $derived<Zoom>(meridian.zoom);
  const sampleOn = $derived(meridian.sampleLoaded);
  // the ? sheet: one row per key (the top layer's label wins), modifiers drawn in the caps ("Ctrl K", "Ctrl Shift L")
  const keyList = $derived.by(() => {
    if (!meridian.cheatOpen) return [];
    const seen = new Set<string>();
    const out: { label: string; caps: string[] }[] = [];
    for (const k of labsKeys.list()) {
      const caps = [...(k.mod ? ['Ctrl'] : []), ...(k.shift ? ['Shift'] : []), ...(k.key === ' ' ? ['Space'] : k.key.split(' ').map((x) => (x.length === 1 ? x.toUpperCase() : x)))];
      const id = caps.join('+');
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ label: k.label!, caps });
    }
    return out;
  });
  // the ? sheet opens from whichever "? All keys" button is on screen (the footer, or the Line's status bar)
  const cheatEl = $derived.by(() => {
    if (!meridian.cheatOpen) return cheatAnchor;
    void meridian.page; void meridian.zoom;
    const all = [...(root?.querySelectorAll<HTMLElement>('[data-lb-cheat]') ?? [])];
    return all.find((e) => e.getBoundingClientRect().width > 0) ?? cheatAnchor;
  });
  // the Line's Day and Days zooms fill the window: no page footer there (the status bar has "? All keys"; the backup
  // note is in About, Close and the exit menu, DESIGN §5.34)
  const footer = $derived(!(meridian.page === 'line' && meridian.zoom <= 2));
  // the notice strips under the app bar (the Line frame and the page height leave room for them)
  const offerBanner = $derived(!sampleOn && meridian.offerSample && !(meridian.page === 'today' && !isDate(meridian.arg)));
  let bannerH = $state(0);

  // a new page (or another Review tab) opens at the top; J/K paging between dates keeps the scroll
  let lastPage: string | null = null;
  $effect(() => {
    const arg = meridian.arg ?? '';
    const view = meridian.page === 'review' ? (arg === 'rhythm' ? 'rhythm' : arg.startsWith('week') ? 'week' : 'day') : '';
    const key = `${meridian.page}|${view}`;
    if (lastPage !== null && key !== lastPage) window.scrollTo(0, 0);
    lastPage = key;
  });
</script>

<main id="labs-main" class="lb-root" class:lb-timer-on={!!meridian.runningTimer} bind:this={root} tabindex="-1" aria-label="Meridian (preview)" style="--lb-banner-h:{bannerH}px">
  <LbAppBar />
  <div class="lb-notices" bind:clientHeight={bannerH}>
  {#if app.staleWindow}
    <!-- Life OS's database was upgraded by a newer window: only a full reload is safe (App.svelte shows the same notice) -->
    <LbNotice kind="stale">
      Life OS was updated in another window.
      {#snippet action()}<LbButton size="sm" onclick={() => location.reload()}>Reload</LbButton>{/snippet}
    </LbNotice>
  {:else if meridian.stale}
    <!-- Life OS or Meridian data changed in another window: re-read it -->
    <LbNotice kind="stale">
      Life OS was updated in another window.
      {#snippet action()}<LbButton size="sm" onclick={() => meridian.reload()}>Reload</LbButton>{/snippet}
    </LbNotice>
  {/if}
  {#if sampleOn}
    <LbNotice kind="sample">
      <b>Sample week.</b> Nothing here is yours, and nothing is written to Life OS.
      {#snippet action()}<LbButton size="sm" onclick={() => meridian.clearSample()}>Clear sample</LbButton>{/snippet}
    </LbNotice>
  {:else if offerBanner}
    <!-- Today offers the same action in its headline, so the strip shows on the other pages only -->
    <LbNotice kind="stale">
      Few dated things in Life OS yet. Try a sample week; it stays in Meridian.
      {#snippet action()}<LbButton size="sm" onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/snippet}
    </LbNotice>
  {/if}

  </div>

  <div class="lb-page" aria-busy={!meridian.ready}>
    {#if meridian.error}
      <p class="lb-error" role="alert">{meridian.error} <LbButton size="sm" variant="link" onclick={() => meridian.reload()}>Try again</LbButton></p>
    {/if}
    {#if meridian.ready}
      {#if meridian.page === 'today'}<TodayPage date={isDate(meridian.arg) ? meridian.arg : null} />
      {:else if meridian.page === 'line'}<LinePage {zoom} anchor={meridian.anchor} />
      {:else if meridian.page === 'shelf'}<ShelfPage />
      {:else}<ReviewPage arg={meridian.arg} />
      {/if}
    {/if}
  </div>

  {#if footer}
  <footer class="lb-boundary-note">
    <span>Preview — Meridian data is stored separately on this device and is not part of Life OS backups.</span>
    <LbButton size="sm" variant="link" onclick={() => (meridian.aboutOpen = true)}>Export or clear Meridian data</LbButton>
    <button type="button" class="lb-cheat-btn" bind:this={cheatAnchor} data-lb-cheat onclick={() => (meridian.cheatOpen = !meridian.cheatOpen)} aria-haspopup="dialog"><LbKey keys="?" /> All keys</button>
  </footer>
  {/if}

  <TimerPill variant="phone" />
  <CommandBar open={meridian.commandOpen} mode={meridian.commandMode} onclose={() => meridian.closeCommand()} />
  <LbPopover open={meridian.cheatOpen} anchor={cheatEl} onclose={() => (meridian.cheatOpen = false)} label="Keyboard" width={320} align="end">
    <div class="lb-cheat">
      <p class="lb-t">Keys</p>
      <ul>{#each keyList as k, i (i)}<li><span>{k.label}</span><LbKey keys={k.caps} /></li>{/each}</ul>
      <div class="lb-lg"><LbLegend /></div>
    </div>
  </LbPopover>
  <LbDragGhost />
  <LbToast />
  <!-- popovers, menus, sheets and the command bar portal here (inside .lb-root, so they inherit the tokens) -->
  <div id="lb-layer"></div>
</main>

<style>
  /* ---------------------------------------------------------------- tokens (DESIGN §3.13) — on .lb-root only */
  .lb-root {
    --lb-page:#EFF0EA; --lb-page-2:#E6E8E0; --lb-page-3:#D9DCD2; --lb-sheet:#F6F6F1;
    --lb-ink:#141D18; --lb-ink-2:#46514B; --lb-ink-3:#5E6862; --lb-ink-4:#8C948E; --lb-ink-hover:#2A352F;
    --lb-rule:#BCC2B7; --lb-rule-2:#D3D7CD; --lb-on-ink:#FBFBF7;
    --lb-course:#C3145F; --lb-course-t:#F4D9E3; --lb-sleep:#D2D6CB;
    --lb-relief-1:#EFE9DC; --lb-relief-2:#E6DCC6; --lb-relief-3:#DCCCAE; --lb-relief-4:#CFB993; --lb-relief-5:#C1A578;
    --lb-relief-edge:#A9845A; --lb-relief-ink:#7A5A33;
    --lb-a-work:#286892;  --lb-a-work-t:#D6E3EC;  --lb-a-work-p:#B4C9D3;
    --lb-a-body:#3A7640;  --lb-a-body-t:#D8E6D2;  --lb-a-body-p:#BACDB8;
    --lb-a-money:#8F5A14; --lb-a-money-t:#EFE0C6; --lb-a-money-p:#D5C4AA;
    --lb-a-home:#A2433A;  --lb-a-home-t:#EEDAD5;  --lb-a-home-p:#DBBDB6;
    --lb-a-mind:#566B74;  --lb-a-mind-t:#DEE3E5;  --lb-a-mind-p:#C3CAC9;
    --lb-a-buf:#77817B;   --lb-a-buf-t:#E3E5DE;   --lb-a-buf-p:#CDD1CB;
    --lb-buf-lived:#5F6A64; --lb-buf-lived-bg:#C9CEC4; --lb-key-on-ink:#59645E;
    --lb-f-ui:"Meridian UI",Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif;
    --lb-f-voice:"Meridian Serif","Source Serif 4","Sitka Text",Georgia,serif;
    --lb-f-key:"Almanac Mono",Consolas,ui-monospace,monospace;
    --lb-u:4px; --lb-s1:4px; --lb-s2:8px; --lb-s3:12px; --lb-s4:16px; --lb-s5:24px; --lb-s6:32px;
    --lb-radius:0;
    --lb-shadow-lift:4px 4px 0 rgba(20,29,24,.14); --lb-shadow-float:6px 6px 0 rgba(20,29,24,.12); --lb-shadow-float-l:-6px 6px 0 rgba(20,29,24,.12);
    --lb-ease:cubic-bezier(.2,0,0,1); --lb-ease-detent:cubic-bezier(.34,1.4,.64,1);
    --lb-d-snap:90ms; --lb-d-step:120ms; --lb-d-needle:180ms; --lb-d-panel:160ms; --lb-d-flap:45ms; --lb-d-print:600ms;
    --lb-z-grid:1; --lb-z-block:2; --lb-z-rail:3; --lb-z-now:6; --lb-z-fix:7; --lb-z-select:8; --lb-z-sticky:10; --lb-z-panel:12;
    --lb-z-drag:20; --lb-z-pop:30; --lb-z-scrim:50; --lb-z-cmd:51; --lb-z-toast:60;
    /* type scale (§3.3) as size/line-height pairs: font: 300 var(--lb-t-date) var(--lb-f-ui) */
    --lb-t-date:58px/0.92; --lb-t-fig-l:40px/1; --lb-t-fig-m:34px/1; --lb-t-fig-s:26px/1; --lb-t-voice:25px/1.22; --lb-t-voice-s:18px/1.28;
    --lb-t-echo:14px/1.35; --lb-t-title:15px/1.25; --lb-t-h:13px/1.3; --lb-t-body:13px/1.35; --lb-t-row:12.5px/1.3; --lb-t-meta:11px/1.25;
    --lb-t-caps:11px/1.2; --lb-t-key:11px/1;
    /* Life OS hooks neutralised inside Meridian: the Glass press-scale and the theme focus ring */
    --press-scale: 1; --focus: none; --radius-xs: 0;

    display: block; position: relative; min-height: 100dvh; margin: 0; padding: 0; outline: none;
    background: var(--lb-page); color: var(--lb-ink);
    font-family: var(--lb-f-ui); font-size: 13px; font-weight: 400; line-height: 1.35; letter-spacing: 0;
    font-variant-numeric: tabular-nums lining-nums; font-feature-settings: "tnum" 1; font-optical-sizing: auto;
    -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    .lb-root {
      --lb-page:#121513; --lb-page-2:#181B19; --lb-page-3:#2A2F2C; --lb-sheet:#1B1E1C;
      --lb-ink:#E4E7E0; --lb-ink-2:#A9B1AA; --lb-ink-3:#8D968F; --lb-ink-4:#5A625D; --lb-ink-hover:#C9CEC6;
      --lb-rule:#3A403C; --lb-rule-2:#2A2F2C; --lb-on-ink:#111412;
      --lb-course:#EA5A8E; --lb-course-t:#3A1F2A; --lb-sleep:#2E332F;
      --lb-relief-1:#23251F; --lb-relief-2:#2B2B22; --lb-relief-3:#353126; --lb-relief-4:#40392A; --lb-relief-5:#4C422F;
      --lb-relief-edge:#8A7350; --lb-relief-ink:#C9AE84;
      --lb-a-work:#5B95C2; --lb-a-work-p:#2E424E; --lb-a-body:#6FA872; --lb-a-body-p:#344736; --lb-a-money:#D19A4E; --lb-a-money-p:#52432B;
      --lb-a-home:#D27A6F; --lb-a-home-p:#523A35; --lb-a-mind:#8DA3AC; --lb-a-mind-p:#3D4647; --lb-a-buf:#8E968F; --lb-a-buf-p:#3D423F;
      --lb-a-work-t:#24323B; --lb-a-body-t:#263428; --lb-a-money-t:#3A3122; --lb-a-home-t:#3A2A27; --lb-a-mind-t:#2C3335; --lb-a-buf-t:#2C302D;
      --lb-buf-lived:#8E968F; --lb-buf-lived-bg:#2C302D;
      --lb-shadow-lift:4px 4px 0 rgba(0,0,0,.45); --lb-shadow-float:6px 6px 0 rgba(0,0,0,.45); --lb-shadow-float-l:-6px 6px 0 rgba(0,0,0,.45);
      color-scheme: dark;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .lb-root { --lb-d-snap:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-panel:0ms; --lb-d-flap:0ms; --lb-d-print:0ms; }
  }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-root { --lb-d-snap:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-panel:0ms; --lb-d-flap:0ms; --lb-d-print:0ms; }
  @media (max-width: 767px) {
    .lb-root { --lb-t-date:36px/0.92; --lb-t-fig-l:28px/1; --lb-t-fig-m:22px/1; --lb-t-voice:18px/1.28; --lb-t-meta:12px/1.25; --lb-t-row:13.5px/1.3; --lb-t-body:14px/1.35; font-size: 14px; }
  }

  /* Area layers: any element with .lb-a-<area> exposes --a (full), --at (tint), --ap (pressed). */
  .lb-root :global(.lb-a-work)  { --a: var(--lb-a-work);  --at: var(--lb-a-work-t);  --ap: var(--lb-a-work-p); }
  .lb-root :global(.lb-a-body)  { --a: var(--lb-a-body);  --at: var(--lb-a-body-t);  --ap: var(--lb-a-body-p); }
  .lb-root :global(.lb-a-money) { --a: var(--lb-a-money); --at: var(--lb-a-money-t); --ap: var(--lb-a-money-p); }
  .lb-root :global(.lb-a-home)  { --a: var(--lb-a-home);  --at: var(--lb-a-home-t);  --ap: var(--lb-a-home-p); }
  .lb-root :global(.lb-a-mind)  { --a: var(--lb-a-mind);  --at: var(--lb-a-mind-t);  --ap: var(--lb-a-mind-p); }
  .lb-root :global(.lb-a-buffer) { --a: var(--lb-a-buf); --at: var(--lb-a-buf-t);   --ap: var(--lb-a-buf-p); }

  /* ---------------------------------------------------------------- guarded reset (architecture §2.3)
     Every rule is guarded by :root[data-labs], which exists only while Meridian is mounted. Doubled attributes and
     .lb-root.lb-root lift these above the looks' own rules (Nebula/Glass `main h1` 0,2,2; Glass `kbd` 0,2,1; Aurora
     inputs 0,3,1; Glass focus ring 0,3,2; body::before/after 0,2,2) without !important.
     Values Meridian components need to change on these elements are exposed as --lb-h-* / --lb-u-* hooks. */
  :global(:root[data-labs][data-labs]) {
    background: #EFF0EA; color-scheme: light; scrollbar-color: #BCC2B7 transparent;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root[data-labs][data-labs]) { background: #121513; color-scheme: dark; scrollbar-color: #3A403C transparent; }
  }
  :global(:root[data-labs][data-labs] body::before), :global(:root[data-labs][data-labs] body::after) { display: none; content: none; }
  /* low specificity defaults (any scoped Meridian class beats these) */
  :global(:where(:root[data-labs]) .lb-root :is(h1, h2, h3, h4, h5, h6)) {
    font-family: inherit; font-size: inherit; line-height: inherit; margin: 0; text-wrap: wrap;
  }
  :global(:where(:root[data-labs]) .lb-root svg) { display: inline-block; }
  /* links take the surrounding ink (Life OS base.css colours every <a> with --accent-ink) */
  :global(:where(:root[data-labs]) .lb-root a) { color: inherit; }
  :global(:where(:root[data-labs]) .lb-root :is(button, [role], summary, a)) { --press-scale: 1; }
  /* high specificity: the properties the looks force on headings, links, kbd and inputs */
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(h1, h2, h3, h4, h5, h6)) {
    color: var(--lb-h-color, inherit); -webkit-text-fill-color: currentColor; background: none; -webkit-background-clip: border-box; background-clip: border-box;
    font-weight: var(--lb-h-weight, inherit); letter-spacing: var(--lb-h-track, inherit); text-shadow: none;
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root a) {
    text-decoration-thickness: var(--lb-u-thick, 1px); text-underline-offset: var(--lb-u-offset, 2px);
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root kbd) { all: unset; font: inherit; color: inherit; }
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(input, textarea, select)) {
    border: 0; border-radius: 0; background: transparent; padding: 0; margin: 0; box-shadow: none; outline: none;
    font: inherit; color: inherit; -webkit-text-fill-color: currentColor; appearance: none;
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(a[href], button, [tabindex]:not([tabindex='-1']), [role]):focus-visible) {
    outline: 2px solid var(--lb-focus, var(--lb-ink)); outline-offset: 2px; box-shadow: none; border-radius: 0;
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root),
  :global(:root[data-labs][data-labs] .lb-root.lb-root *) { scrollbar-color: var(--lb-rule) transparent; }
  :global(:root[data-labs][data-labs] .lb-root.lb-root ::selection) { background: var(--lb-page-3); color: var(--lb-ink); }

  /* ---------------------------------------------------------------- shell layout */
  .lb-page { min-height: calc(100dvh - 48px - 34px - var(--lb-banner-h, 0px)); }
  .lb-error { padding: 12px 24px; color: var(--lb-ink); border-bottom: 1px solid var(--lb-rule); }
  .lb-boundary-note {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; min-height: 34px; padding: 6px 24px; border-top: 1px solid var(--lb-rule);
    font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); letter-spacing: .01em;
  }
  .lb-cheat-btn { margin: 0 0 0 auto; padding: 0 4px; height: 24px; display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 0; background: none; box-shadow: none; color: var(--lb-ink-3); font: inherit; cursor: pointer; }
  .lb-cheat-btn:hover { color: var(--lb-ink); }
  .lb-cheat { display: flex; flex-direction: column; max-height: calc(100dvh - 96px); padding: 4px 12px; box-sizing: border-box; }
  .lb-cheat .lb-t { font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); }
  .lb-cheat ul { list-style: none; margin: 6px 0 0; padding: 0; min-height: 0; flex: 1 1 auto; overflow: auto; }
  .lb-cheat li { display: flex; justify-content: space-between; gap: 12px; min-height: 24px; align-items: center; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-cheat .lb-lg { margin-top: 8px; }
  #lb-layer { position: relative; z-index: 30; }
  @media (max-width: 1199px) { .lb-boundary-note { padding: 6px 16px; } }
  @media (max-width: 767px) {
    .lb-page { min-height: auto; }
    .lb-boundary-note { padding: 8px 16px calc(62px + 16px + env(safe-area-inset-bottom)); font-size: 12px; }
    .lb-root.lb-timer-on .lb-boundary-note { padding-bottom: calc(62px + 44px + 16px + env(safe-area-inset-bottom)); }
    .lb-cheat-btn { display: none; }
  }
  @media (max-width: 767px) { .lb-cheat .lb-t { font-size: 12px; } }
</style>
