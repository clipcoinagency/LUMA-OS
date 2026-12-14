<script lang="ts">
  // The Line page (DESIGN §5.17, §5.33, §6.1–6.3, §7, §8.2). The zoom → view mounting is the contract: 1 Day,
  // 2 Days (DaysView), 3 Month, 4 Quarter, 5 Year. Props are FINAL (CONTRACTS.md).
  //  - toolbar (LineBar) on top; at Day / Days zoom the page is a fixed-height frame: grid (scrolls inside itself) +
  //    side panel 304 (Shelf or Inspector) + status bar 26. Tablet: the panel is a 304 drawer ("Shelf N" or \).
  //    Phone: one day, the Shelf as a bottom sheet peeking at 196, the Inspector as a half-height sheet.
  //  - Month / Quarter / Year flow with the page below the toolbar.
  //  - Line keys: T today, J/K and ←/→ page, −/= days, L lens, \ panel, S / I panel tabs, R Reflow, Ctrl+Z undo.
  import type { DateKey, Zoom } from '../types';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import LbBottomSheet from '../ui/LbBottomSheet.svelte';
  import LbReflow from '../ui/LbReflow.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import ShelfPanel from '../shelf/ShelfPanel.svelte';
  import DaysView from './days/DaysView.svelte';
  import Inspector from './days/Inspector.svelte';
  import LineBar from './days/LineBar.svelte';
  import StatusBar from './days/StatusBar.svelte';
  import { cycleLens, daysShown, focusDate, goToday, lineLive, page, setDaysShown } from './days/actions.svelte';
  import { viewport } from './days/viewport.svelte';
  import MonthZoom from './zoom/MonthZoom.svelte';
  import QuarterZoom from './zoom/QuarterZoom.svelte';
  import YearRibbon from './zoom/YearRibbon.svelte';
  import ZoomStage from './zoom/ZoomStage.svelte';
  import { anchorForZoom } from './zoom/period';

  let { zoom, anchor }: { zoom: Zoom; anchor: DateKey } = $props();
  const pick = (d: DateKey) => { meridian.setAnchor(anchorForZoom(meridian.zoom, 2, d, d)); meridian.setZoom(2); };

  $effect(() => viewport.attach());
  const form = $derived(viewport.form);
  const grid = $derived(zoom <= 2);
  // phone shows one day at Days zoom; tablet 5 (landscape) / 3 (portrait) unless the user dialled it
  const cols = $derived(zoom === 1 ? 1 : daysShown());

  // ---------------------------------------------------------------- side panel: Shelf / Inspector
  let lastSel: string | null = null;
  $effect(() => {
    const s = meridian.selection;
    if (s === lastSel) return;
    lastSel = s;
    if (form !== 'desktop') return;
    if (s && meridian.sidePanel === 'shelf') meridian.sidePanel = 'inspector';
    else if (!s && meridian.sidePanel === 'inspector' && meridian.zoom === 2) meridian.sidePanel = 'shelf';
  });
  // Day zoom docks the Inspector (§6.1)
  let lastZoom = zoom;
  $effect(() => {
    const z = zoom;
    if (z === lastZoom) return;
    lastZoom = z;
    if (z === 1 && form === 'desktop' && meridian.sidePanel !== null) meridian.sidePanel = 'inspector';
  });
  const togglePanel = () => {
    if (form === 'tablet') lineLive.drawerOpen = !lineLive.drawerOpen;
    else meridian.sidePanel = meridian.sidePanel ? null : meridian.selection || zoom === 1 ? 'inspector' : 'shelf';
  };
  const showPanel = (p: 'shelf' | 'inspector') => {
    meridian.sidePanel = p;
    if (form === 'tablet') lineLive.drawerOpen = true;
    if (form === 'phone' && p === 'inspector') lineLive.inspectorOpen = !!meridian.selection;
  };

  // ---------------------------------------------------------------- Reflow (R): the focus day's preview
  let barEl: HTMLDivElement | undefined = $state();
  function reflow() {
    const d = focusDate();
    const el = document.querySelector<HTMLElement>(`.lb-root [data-date="${d}"]`) ?? barEl ?? null;
    lineLive.reflow = { date: d, el };
  }

  const nav = (dir: 1 | -1) => (e: KeyboardEvent) => { if (e.defaultPrevented) return false; page(dir); };
  $effect(() => labsKeys.register([
    { key: 't', label: 'Today', run: () => goToday() },
    { key: 'j', label: 'Previous page', run: nav(-1) },
    { key: 'k', label: 'Next page', run: nav(1) },
    { key: 'ArrowLeft', when: () => meridian.zoom <= 2, run: nav(-1) },
    { key: 'ArrowRight', when: () => meridian.zoom <= 2, run: nav(1) },
    { key: '-', label: 'Fewer days', when: () => meridian.zoom === 2 && viewport.form !== 'phone', run: () => setDaysShown(daysShown() - 1) },
    { key: '=', label: 'More days', when: () => meridian.zoom === 2 && viewport.form !== 'phone', run: () => setDaysShown(daysShown() + 1) },
    { key: '+', when: () => meridian.zoom === 2 && viewport.form !== 'phone', run: () => setDaysShown(daysShown() + 1) },
    { key: 'l', label: 'Next lens', run: () => cycleLens() },
    { key: '\\', label: 'Show or hide the side panel', when: () => meridian.zoom <= 2, run: togglePanel },
    { key: 's', label: 'Side panel: Shelf', when: () => meridian.zoom <= 2, run: () => showPanel('shelf') },
    { key: 'i', label: 'Side panel: Inspector', when: () => meridian.zoom <= 2, run: () => showPanel('inspector') },
    { key: 'r', label: 'Reflow the day', when: () => meridian.zoom <= 2 && !lineLive.reflow, run: reflow },
    { key: 'z', mod: true, label: 'Undo the last change', when: () => !!lbToast.current?.action, run: () => { void lbToast.act(); } },
  ]));
  $effect(() => () => { lineLive.reflow = null; lineLive.inspectorOpen = false; });
</script>

<div class="lb-line lb-line-{form}" class:lb-line-grid={grid}>
  <div bind:this={barEl}><LineBar /></div>
  {#if grid}
    <div class="lb-ln-body">
      <div class="lb-ln-grid">
        <ZoomStage>
          {#key zoom}<DaysView {anchor} days={cols} />{/key}
        </ZoomStage>
      </div>
      {#if form === 'desktop' && meridian.sidePanel === 'shelf'}
        <ShelfPanel onclose={() => (meridian.sidePanel = null)} />
      {:else if form === 'desktop' && meridian.sidePanel === 'inspector'}
        <aside class="lb-ln-side" aria-label="Inspector panel">
          <div class="lb-ln-tabs" role="tablist" aria-label="Side panel">
            <button type="button" role="tab" aria-selected="false" class="lb-ln-tab" onclick={() => showPanel('shelf')}>Shelf <kbd>S</kbd></button>
            <button type="button" role="tab" aria-selected="true" class="lb-ln-tab lb-ln-on">Inspector <kbd>I</kbd></button>
            <LbButton size="sm" variant="quiet" label="Hide the panel (\)" title="Hide the panel (\)" onclick={() => (meridian.sidePanel = null)}>×</LbButton>
          </div>
          <div class="lb-ln-scroll"><Inspector /></div>
        </aside>
      {/if}
    </div>
    {#if form !== 'phone'}<StatusBar />{/if}
  {:else}
    <ZoomStage>
      {#if zoom === 3}<MonthZoom {anchor} onpick={pick} />
      {:else if zoom === 4}<QuarterZoom {anchor} onpick={pick} />
      {:else}<YearRibbon year={Number(anchor.slice(0, 4))} lens={meridian.prefs.yearLens} onlens={(l) => meridian.setPrefs({ yearLens: l })} onpick={pick} />
      {/if}
    </ZoomStage>
  {/if}
</div>

{#if grid && form === 'tablet' && lineLive.drawerOpen}
  {#if meridian.sidePanel === 'inspector' && meridian.selection}
    <LbBottomSheet open side="right" label="Inspector" modal={false} onclose={() => (lineLive.drawerOpen = false)}>
      <div class="lb-ln-tabs">
        <button type="button" class="lb-ln-tab" onclick={() => showPanel('shelf')}>Shelf <kbd>S</kbd></button>
        <button type="button" class="lb-ln-tab lb-ln-on" aria-current="true">Inspector <kbd>I</kbd></button>
      </div>
      <Inspector />
    </LbBottomSheet>
  {:else}
    <ShelfPanel onclose={() => (lineLive.drawerOpen = false)} />
  {/if}
{/if}

{#if grid && form === 'phone'}
  <ShelfPanel onclose={() => {}} />
  <LbBottomSheet open={lineLive.inspectorOpen && !!meridian.selection} side="bottom" label="Inspector" detent="half" detents={['half', 'full']}
    onclose={() => { lineLive.inspectorOpen = false; }}>
    <Inspector compact />
  </LbBottomSheet>
{/if}

<LbReflow open={!!lineLive.reflow} date={lineLive.reflow?.date ?? meridian.today} anchor={lineLive.reflow?.el ?? undefined} onclose={() => (lineLive.reflow = null)} />

<style>
  .lb-line { min-height: 0; }
  /* Day / Days: a fixed frame under the 48px app bar; the grid scrolls inside it */
  .lb-line-grid { display: flex; flex-direction: column; height: max(480px, calc(100dvh - 48px)); }
  .lb-line-phone.lb-line-grid { height: max(420px, calc(100dvh - 44px - env(safe-area-inset-top) - 62px - env(safe-area-inset-bottom))); }
  .lb-ln-body { display: flex; flex: 1; min-height: 0; }
  .lb-ln-grid { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .lb-ln-grid > :global(*) { flex: 1; min-height: 0; }
  .lb-ln-side { display: flex; flex-direction: column; flex: none; width: 304px; min-height: 0; background: var(--lb-page); border-left: 1px solid var(--lb-ink); }
  .lb-ln-scroll { flex: 1; min-height: 0; overflow: auto; }
  .lb-ln-tabs { display: flex; align-items: stretch; gap: 0; height: 36px; padding: 0 8px 0 16px; border-bottom: 1px solid var(--lb-rule); flex: none; }
  .lb-ln-tabs > :global(:last-child:not(.lb-ln-tab)) { margin-left: auto; align-self: center; }
  .lb-ln-tab {
    position: relative; display: inline-flex; align-items: center; gap: 6px; margin: 0 16px 0 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none;
    color: var(--lb-ink-2); font: 400 13px/1 var(--lb-f-ui); cursor: pointer;
  }
  .lb-ln-tab:hover { color: var(--lb-ink); }
  .lb-ln-tab kbd { font: 400 10px/1 var(--lb-f-ui); color: var(--lb-ink-3); padding: 1px 3px; border: 1px solid var(--lb-rule); background: var(--lb-sheet); }
  .lb-ln-on { color: var(--lb-ink); font-weight: 600; }
  .lb-ln-on::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--lb-ink); }
</style>
