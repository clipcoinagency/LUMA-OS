<script lang="ts">
  // The Line page (DESIGN §5.17, §5.33, §6.1–6.3, §7, §8.2). The zoom → view mounting is the contract: 1 Day,
  // 2 Days (DaysView), 3 Month, 4 Quarter, 5 Year. Props are FINAL (CONTRACTS.md).
  //  - toolbar (LineBar) on top; at Day / Days zoom the page is a fixed-height frame: grid (scrolls inside itself) +
  //    side panel 304 (Shelf or Inspector) + status bar 26. Tablet: the panel is a 304 drawer ("Shelf N" or \).
  //    Phone: one day, the Shelf as a bottom sheet peeking at 196, the Inspector as a half-height sheet.
  //  - Month / Quarter / Year flow with the page below the toolbar.
  //  - Line keys: T today, J/K and ←/→ page, −/= days, L lens, \ panel, S / I panel tabs, R Reflow, Ctrl+Z undo.
  import { onMount, untrack } from 'svelte';
  import type { DateKey, Zoom } from '../types';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import LbBottomSheet from '../ui/LbBottomSheet.svelte';
  import LbReflow from '../ui/LbReflow.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import ShelfPanel from '../shelf/ShelfPanel.svelte';
  import DaysView from './days/DaysView.svelte';
  import Inspector from './days/Inspector.svelte';
  import LineBar from './days/LineBar.svelte';
  import StatusBar from './days/StatusBar.svelte';
  import { cycleLens, daysShown, focusDate, goToday, lineLive, page, setDaysShown } from './days/actions.svelte';
  import { viewport, type Form } from './days/viewport.svelte';
  import { firstForDays, inView, phoneDate } from './days/geometry';
  import MonthZoom from './zoom/MonthZoom.svelte';
  import QuarterZoom from './zoom/QuarterZoom.svelte';
  import YearRibbon from './zoom/YearRibbon.svelte';
  import ZoomStage from './zoom/ZoomStage.svelte';
  import { anchorForZoom, inMonth, quarterOf } from './zoom/period';

  let { zoom, anchor }: { zoom: Zoom; anchor: DateKey } = $props();
  const pick = (d: DateKey) => { meridian.setAnchor(anchorForZoom(meridian.zoom, 2, d, d)); meridian.setZoom(2); };

  $effect(() => viewport.attach());
  const form = $derived(viewport.form);
  const grid = $derived(zoom <= 2);
  // phone shows one day at Days zoom; tablet 5 (landscape) / 3 (portrait) unless the user dialled it
  // read daysShown() on every run (not behind the zoom test) so the derived always tracks the form and the prefs
  const shown = $derived(daysShown());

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
  // Day zoom docks the Inspector (§6.1). Zoom 1 ↔ 2 keeps the day in focus (§8.2): the toolbar scale goes through
  // zoomTo, which moves the anchor itself; keys 1–5 and Ctrl+wheel (ZoomStage) only change the level, so when the
  // anchor did not move with the level, apply the same rule here.
  let lastZoom = untrack(() => zoom);
  let lastAnchor = untrack(() => anchor);
  let lastCols = untrack(() => (zoom === 1 ? 1 : daysShown()));
  $effect(() => {
    const z = zoom, a = anchor, n = z === 1 ? 1 : daysShown();
    const pz = lastZoom, pa = lastAnchor, pn = lastCols;
    lastZoom = z; lastAnchor = a; lastCols = n;
    if (z === pz) return;
    if (z === 1 && form === 'desktop' && untrack(() => meridian.sidePanel) !== null) meridian.sidePanel = 'inspector';
    if (a !== pa || form === 'phone') return;
    untrack(() => {
      const sel = meridian.selection ? meridian.item(meridian.selection) : undefined;
      if (pz === 2 && z === 1) {
        const d = sel && inView(sel.date, pa, pn) ? sel.date : inView(meridian.today, pa, pn) ? meridian.today : pa;
        if (d !== a) meridian.setAnchor(d);
      } else if (pz >= 3 && z === 1) {
        // Month / Quarter / Year → Day by key or wheel: the day in focus is today when the period holds it (the anchor
        // kept from Days is the Monday the range started on, not a day the user chose)
        const same = (d: DateKey) => pz === 3 ? inMonth(d, pa) : pz === 4 ? quarterOf(d).from === quarterOf(pa).from : d.slice(0, 4) === pa.slice(0, 4);
        const d = sel && same(sel.date) ? sel.date : same(meridian.today) ? meridian.today : pa;
        if (d !== a) meridian.setAnchor(d);
      } else if (pz === 1 && z === 2) {
        const f = firstForDays(sel?.date ?? a, n);
        if (f !== a) meridian.setAnchor(f);
      }
    });
  });

  // a week or more starts on Monday when the Line opens without a date in the address (§5.17 "14 – 20 December")
  onMount(() => {
    if (meridian.zoom === 2 && viewport.form !== 'phone' && meridian.anchor === meridian.today && !/^\d{4}-\d{2}-\d{2}$/.test(meridian.arg ?? '')) {
      const f = firstForDays(meridian.today, daysShown());
      if (f !== meridian.anchor) meridian.setAnchor(f);
    }
  });
  // phone shows one day: at Days zoom that is today when it is in the range; leaving the phone, a week starts Monday
  let lastForm: Form | null = null;
  $effect(() => {
    const f = form, pf = lastForm;
    lastForm = f;
    if (f === pf) return;
    untrack(() => {
      if (meridian.zoom !== 2) return;
      if (f === 'phone') {
        const d = phoneDate(2, meridian.anchor, meridian.today, meridian.prefs.daysCount);
        if (d !== meridian.anchor) meridian.setAnchor(d);
      } else if (pf === 'phone') meridian.setAnchor(firstForDays(meridian.anchor, daysShown()));
    });
  });

  // the Day / Days frame fills the window below the bars (the sample notice comes and goes): the grid scrolls inside
  // it, never the page, so keys and zoom anchoring never move the toolbar off screen
  let frameEl: HTMLDivElement | undefined = $state();
  let frameH = $state<number | null>(null);
  $effect(() => {
    const el = frameEl;
    if (!el || form === 'phone') { frameH = null; return; }
    const root = el.closest<HTMLElement>('.lb-root');
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const foot = root?.querySelector<HTMLElement>(':scope > .lb-boundary-note')?.offsetHeight ?? 0;
      frameH = Math.max(480, Math.floor(window.innerHeight - top - foot));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const c of root ? [...root.children] : []) if (c !== el.parentElement) ro.observe(c);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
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
    // anchor to that day's header (or today's), never to a column or the status bar: the preview opens under the header
    const el = document.querySelector<HTMLElement>(`.lb-root .lb-dh[data-dh="${d}"]`) ?? document.querySelector<HTMLElement>('.lb-root .lb-dh-today')
      ?? document.querySelector<HTMLElement>('.lb-root .lb-dv-cap') ?? barEl ?? null;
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

<div class="lb-line lb-line-{form}" class:lb-line-grid={grid} bind:this={frameEl} style:height={grid && frameH ? frameH + 'px' : null}>
  <div bind:this={barEl}><LineBar /></div>
  {#if grid}
    <div class="lb-ln-body">
      <div class="lb-ln-grid" data-cols={zoom === 1 ? 1 : daysShown()} data-shown={shown}>
        <ZoomStage>
          {#key zoom}<DaysView {anchor} days={zoom === 1 ? 1 : daysShown()} />{/key}
        </ZoomStage>
      </div>
      {#if form === 'desktop' && meridian.sidePanel === 'shelf'}
        <ShelfPanel onclose={() => (meridian.sidePanel = null)} />
      {:else if form === 'desktop' && meridian.sidePanel === 'inspector'}
        <aside class="lb-ln-side" aria-label="Inspector panel">
          <div class="lb-ln-tabs" role="tablist" aria-label="Side panel">
            <button type="button" role="tab" aria-selected="false" class="lb-ln-tab" onclick={() => showPanel('shelf')}>Shelf <LbKey keys="S" /></button>
            <button type="button" role="tab" aria-selected="true" class="lb-ln-tab lb-ln-on">Inspector <LbKey keys="I" /></button>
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
        <button type="button" class="lb-ln-tab" onclick={() => showPanel('shelf')}>Shelf <LbKey keys="S" /></button>
        <button type="button" class="lb-ln-tab lb-ln-on" aria-current="true">Inspector <LbKey keys="I" /></button>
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
  .lb-line-grid { display: flex; flex-direction: column; height: max(480px, calc(100dvh - 48px - var(--lb-banner-h, 0px))); }
  .lb-line-phone.lb-line-grid { height: max(420px, calc(100dvh - 44px - env(safe-area-inset-top) - 62px - env(safe-area-inset-bottom) - var(--lb-banner-h, 0px))); }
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
  .lb-ln-on { color: var(--lb-ink); font-weight: 600; }
  .lb-ln-on::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--lb-ink); }
</style>
