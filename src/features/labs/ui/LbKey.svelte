<script lang="ts">
  // Key cap (GLASS.md §9.2). The box is drawn on the span; the inner <kbd> is neutralised by the Meridian reset so the
  // Glass/Paper kbd styles never reach it. Inside accent fills (primary buttons, the selected segment) use onInk.
  /** `sep`: drawn between the caps ("–" for a range: 1–5) */
  let { keys, onInk = false, sep }: { keys: string | string[]; onInk?: boolean; sep?: string } = $props();
  const list = $derived(Array.isArray(keys) ? keys : [keys]);
</script>

<span class="lb-keys">{#each list as k, i (k)}{#if sep && i > 0}<span class="lb-sep" aria-hidden="true">{sep}</span>{/if}<span class="lb-key" class:lb-on-ink={onInk}><kbd>{k}</kbd></span>{/each}</span>

<style>
  .lb-keys { display: inline-flex; align-items: center; gap: 3px; vertical-align: baseline; }
  .lb-sep { font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* a small glass key cap: clear white glass, bright rim, a 1px bottom lip */
  .lb-key {
    display: inline-block; min-width: 9px; padding: 3px 5px 2px; text-align: center; border-radius: var(--lb-r-xs);
    background: var(--lb-glass-2); color: var(--lb-ink-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-3), inset 0 -1px 0 var(--lb-edge-3);
    font: 500 var(--lb-t-key) var(--lb-f-key); white-space: nowrap;
  }
  .lb-key.lb-on-ink { background: var(--lb-spec-2); color: var(--lb-on-accent); box-shadow: inset 0 0 0 1px var(--lb-spec-2); }
  @media (max-width: 767px) { .lb-key, .lb-sep { font-size: 12px; } }
</style>
