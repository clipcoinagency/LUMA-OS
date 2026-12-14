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
      <button type="button" class="lb-rt-b" onclick={pager.prev} aria-label="Previous {pager.unit}" title="Previous {pager.unit} · J">‹</button>
      <button type="button" class="lb-rt-b lb-rt-home" class:lb-rt-off={!pager.atHome} onclick={pager.home} aria-current={pager.atHome ? 'date' : undefined}>{pager.atHome ? pager.homeLabel : pager.label}</button>
      <button type="button" class="lb-rt-b" onclick={() => { if (!pager?.nextDisabled) pager?.next(); }} aria-disabled={pager.nextDisabled || undefined} aria-label="Next {pager.unit}" title="Next {pager.unit} · K">›</button>
    </div>
    <p class="lb-rt-k"><LbKey keys="J" /> <LbKey keys="K" /> {pager.unit}s</p>
  {/if}
</div>

<style>
  .lb-rt { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  .lb-rt-pg { display: inline-flex; }
  .lb-rt-b {
    height: 26px; min-width: 26px; padding: 0 8px; margin: 0; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); box-shadow: none;
    color: var(--lb-ink); font: 400 12.5px/1 var(--lb-f-ui); cursor: pointer; white-space: nowrap; transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-rt-b + .lb-rt-b { margin-left: -1px; }
  .lb-rt-b:hover { background: var(--lb-page-2); }
  .lb-rt-b[aria-disabled='true'] { color: var(--lb-ink-4); cursor: default; background: var(--lb-sheet); }
  .lb-rt-home { min-width: 96px; }
  /* not on today: the Today button gets an ink border (§5.17) */
  .lb-rt-off { border-color: var(--lb-ink); position: relative; z-index: 1; }
  .lb-rt-k { margin: 0; display: flex; gap: 4px; align-items: center; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) {
    .lb-rt { flex-direction: row; flex-wrap: wrap; justify-content: space-between; align-items: center; }
    .lb-rt :global(.lb-seg button) { height: 40px; padding: 0 14px; font-size: 14px; }
    .lb-rt-b { height: 40px; min-width: 44px; font-size: 14px; }
    .lb-rt-k { display: none; }
  }
</style>
