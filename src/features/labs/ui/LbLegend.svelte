<script lang="ts">
  // Legend (GLASS.md §6; DESIGN §5.29): the block grammar, in the Day Sheet collar and the ? cheat sheet.
  import LbWave from './LbWave.svelte';
  let { planAt = null, relief = true }: { /** "07:58" when the plan was set */ planAt?: string | null; relief?: boolean } = $props();
  // the energy swatch is a tiny LbWave (GLASS.md §10.4): calm → peak → dip → second wind
  const wave: [number, number][] = [[0, .2], [.3, .95], [.55, .35], [.8, .75], [1, .4]];
</script>

<span class="lb-legend" role="list" aria-label="Legend">
  <span role="listitem"><i class="lb-sw lb-lived"></i>Lived</span>
  <span role="listitem"><i class="lb-sw lb-fixed"></i>Ahead fixed</span>
  <span role="listitem"><i class="lb-sw lb-flex"></i>Ahead flexible</span>
  <span role="listitem"><i class="lb-sw lb-buf"></i>Buffer</span>
  <span role="listitem"><i class="lb-sw lb-plan"></i>{planAt ? `Plan set ${planAt}` : 'Plan'}</span>
  <span role="listitem"><i class="lb-sw lb-skip"></i>Skipped</span>
  {#if relief}<span role="listitem"><i class="lb-sw lb-relief"><LbWave points={wave} /></i>Energy 1–5</span>{/if}
</span>

<style>
  .lb-legend { display: inline-flex; flex-wrap: wrap; gap: 6px 14px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-legend > span { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  /* the block grammar in miniature (GLASS.md §6), drawn in the work colour */
  .lb-sw { display: inline-block; width: 18px; height: 10px; box-sizing: border-box; border-radius: var(--lb-r-xs); }
  .lb-lived { background: var(--lb-a-work-p); box-shadow: inset 2px 0 0 var(--lb-a-work), 0 3px 8px -3px var(--lb-a-work-g); }
  .lb-fixed { background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-a-work-e), inset 2px 0 0 var(--lb-a-work); }
  .lb-flex { background: var(--lb-a-work-t); border: 1px dashed var(--lb-a-work-e); }
  .lb-buf { background: var(--lb-fill-2); border: 1px dotted var(--lb-ink-4); }
  .lb-plan { height: 3px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-skip { border: 1px dotted var(--lb-ink-4); background: linear-gradient(var(--lb-ink-4), var(--lb-ink-4)) center / 100% 1px no-repeat; }
  .lb-relief { width: 30px; height: 12px; border-radius: 0; }
  @media (max-width: 767px) { .lb-legend { font-size: 12px; } }
</style>
