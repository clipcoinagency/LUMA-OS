<script lang="ts">
  // The Review switch "Day | Week | Rhythm" (DESIGN §5.26: the "Day | Week" toggle on the masthead; Rhythm §5.27) and
  // the pager ‹ Today › (§5.17 pager style). J / K and ‹ › page by a day or a week.
  import type { ReviewView } from './week';
  import LbSegmented from '../ui/LbSegmented.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import { labsKeys } from '../keys.svelte';

  let { view, onview, pager = null }: {
    view: ReviewView;
    onview: (v: ReviewView) => void;
    /** null hides the pager (Rhythm) */
    pager?: { label: string; prev: () => void; next: () => void; nextDisabled?: boolean; home: () => void; atHome: boolean; homeLabel: string; unit: string } | null;
  } = $props();

  $effect(() => {
    const p = pager;
    if (!p) return;
    return labsKeys.register([
      { key: 'j', label: `Previous ${p.unit}`, run: () => p.prev() },
      { key: 'k', label: `Next ${p.unit}`, run: () => { if (!p.nextDisabled) p.next(); } },
    ]);
  });
</script>

<div class="lb-rt">
  <LbSegmented label="Review" size="lg" value={view} onchange={onview}
    options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'rhythm', label: 'Rhythm' }]} />
  {#if pager}
    <div class="lb-rt-pg" role="group" aria-label="Pager">
      <button type="button" class="lb-rt-b lb-rt-arr" onclick={pager.prev} aria-label="Previous {pager.unit}" title="Previous {pager.unit} · J"><svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true"><path d="M6 1.5 1.75 6 6 10.5" /></svg></button>
      <button type="button" class="lb-rt-b lb-rt-home" class:lb-rt-off={!pager.atHome} onclick={pager.home} aria-current={pager.atHome ? 'date' : undefined}>{pager.atHome ? pager.homeLabel : pager.label}</button>
      <button type="button" class="lb-rt-b lb-rt-arr" onclick={() => { if (!pager?.nextDisabled) pager?.next(); }} aria-disabled={pager.nextDisabled || undefined} aria-label="Next {pager.unit}" title="Next {pager.unit} · K"><svg width="8" height="12" viewBox="0 0 8 12" aria-hidden="true"><path d="M2 1.5 6.25 6 2 10.5" /></svg></button>
    </div>
    <p class="lb-rt-k"><LbKey keys="J" /> <LbKey keys="K" /> {pager.unit}s</p>
  {/if}
</div>

<style>
  .lb-rt { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  /* the pager: a pill well holding round arrows and the date (GLASS.md §9.2) */
  .lb-rt-pg {
    display: inline-flex; align-items: center; gap: 2px; height: 30px; padding: 2px; box-sizing: border-box;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-rt-b {
    display: inline-flex; align-items: center; justify-content: center; height: 26px; min-width: 26px; padding: 0 10px; margin: 0; border: 0;
    border-radius: var(--lb-r-pill); background: transparent; box-shadow: none; color: var(--lb-ink); font: 500 12.5px/1 var(--lb-f-ui);
    cursor: pointer; white-space: nowrap;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-rt-arr { width: 26px; padding: 0; color: var(--lb-ink-2); }
  .lb-rt-arr svg { fill: none; stroke: currentColor; stroke-width: 1.6px; stroke-linecap: round; stroke-linejoin: round; }
  .lb-rt-b:hover { background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink); box-shadow: var(--lb-hi-soft), var(--lb-sh-1); }
  .lb-rt-b:active { transform: scale(var(--lb-press)); }
  .lb-rt-b[aria-disabled='true'] { color: var(--lb-ink-4); cursor: default; background: transparent; box-shadow: none; transform: none; }
  .lb-rt-home { min-width: 96px; }
  /* on the current day the label is the white thumb; away from it, it is the way back, in the accent (§5.17) */
  .lb-rt-home:not(.lb-rt-off) { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), var(--lb-sh-1); font-weight: 600; }
  .lb-rt-off, .lb-rt-off:hover { color: var(--lb-accent-ink); font-weight: 600; }
  .lb-rt-k { margin: 0; display: flex; gap: 4px; align-items: center; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) {
    .lb-rt { flex-direction: row; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .lb-rt :global(.lb-seg) { height: 40px; padding: 3px; }
    .lb-rt :global(.lb-seg button) { padding: 0 14px; font-size: 14px; }
    .lb-rt-pg { height: 40px; padding: 3px; }
    .lb-rt-b { height: 34px; min-width: 40px; font-size: 14px; }
    .lb-rt-arr { width: 40px; }
    .lb-rt-k { display: none; }
  }
</style>
