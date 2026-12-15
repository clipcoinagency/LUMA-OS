<script lang="ts">
  // Legend (DESIGN §5.29): the drawing grammar, in the Day Sheet collar and the ? cheat sheet.
  let { planAt = null, relief = true }: { /** "07:58" when the plan was set */ planAt?: string | null; relief?: boolean } = $props();
</script>

<span class="lb-legend" role="list" aria-label="Legend">
  <span role="listitem"><i class="lb-sw lb-lived"></i>Lived</span>
  <span role="listitem"><i class="lb-sw lb-fixed"></i>Ahead fixed</span>
  <span role="listitem"><i class="lb-sw lb-flex"></i>Ahead flexible</span>
  <span role="listitem"><i class="lb-sw lb-buf"></i>Buffer</span>
  <span role="listitem"><i class="lb-sw lb-plan"></i>{planAt ? `Plan set ${planAt}` : 'Plan'}</span>
  <span role="listitem"><i class="lb-sw lb-skip"></i>Skipped</span>
  {#if relief}<span role="listitem"><i class="lb-sw lb-relief"><b></b><b></b><b></b><b></b><b></b></i>Energy 1–5</span>{/if}
</span>

<style>
  .lb-legend { display: inline-flex; flex-wrap: wrap; gap: 4px 14px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-legend > span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
  .lb-sw { display: inline-block; width: 18px; height: 9px; box-sizing: border-box; }
  .lb-lived { background: var(--lb-a-work); }
  .lb-fixed { background: var(--lb-sheet); border: 1px solid var(--lb-a-work); box-shadow: inset 2px 0 0 var(--lb-a-work); }
  .lb-flex { background: var(--lb-sheet); border: 1px dashed var(--lb-a-work); }
  .lb-buf { background: repeating-linear-gradient(135deg, var(--lb-a-buf) 0 1px, transparent 1px 5px); }
  .lb-plan { height: 6px; border-top: 2px solid var(--lb-course); border-left: 1px solid var(--lb-course); }
  .lb-skip { border: 1px dotted var(--lb-ink-4); background: linear-gradient(var(--lb-ink-4), var(--lb-ink-4)) center / 100% 1px no-repeat; }
  .lb-relief { display: inline-flex; width: 30px; }
  .lb-relief b { flex: 1; }
  .lb-relief b:nth-child(1) { background: var(--lb-relief-1); } .lb-relief b:nth-child(2) { background: var(--lb-relief-2); }
  .lb-relief b:nth-child(3) { background: var(--lb-relief-3); } .lb-relief b:nth-child(4) { background: var(--lb-relief-4); }
  .lb-relief b:nth-child(5) { background: var(--lb-relief-5); }
  @media (max-width: 767px) { .lb-legend { font-size: 12px; } }
</style>
