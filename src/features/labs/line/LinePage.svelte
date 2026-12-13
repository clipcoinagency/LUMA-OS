<script lang="ts">
  // Owned by the Line-days builder (toolbar, scale, side panel, status bar go here). The zoom → view mounting below is
  // the contract: 1 Day, 2 Days (DaysView), 3 Month, 4 Quarter, 5 Year. Props are FINAL (CONTRACTS.md).
  import type { DateKey, Zoom } from '../types';
  import { meridian } from '../data/store.svelte';
  import DaysView from './days/DaysView.svelte';
  import MonthZoom from './zoom/MonthZoom.svelte';
  import QuarterZoom from './zoom/QuarterZoom.svelte';
  import YearRibbon from './zoom/YearRibbon.svelte';
  let { zoom, anchor }: { zoom: Zoom; anchor: DateKey } = $props();
  const pick = (d: DateKey) => { meridian.setAnchor(d); meridian.setZoom(2); };
</script>

<div class="lb-line">
  {#if zoom === 1}<DaysView {anchor} days={1} />
  {:else if zoom === 2}<DaysView {anchor} days={meridian.prefs.daysCount} />
  {:else if zoom === 3}<MonthZoom {anchor} onpick={pick} />
  {:else if zoom === 4}<QuarterZoom {anchor} onpick={pick} />
  {:else}<YearRibbon year={Number(anchor.slice(0, 4))} lens={meridian.prefs.yearLens} onlens={(l) => meridian.setPrefs({ yearLens: l })} onpick={pick} />
  {/if}
</div>

<style>
  .lb-line { min-height: 0; }
</style>
