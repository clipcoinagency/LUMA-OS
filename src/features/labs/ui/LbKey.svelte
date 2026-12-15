<script lang="ts">
  // Key cap (DESIGN §5.31). The box is drawn on the span; the inner <kbd> is neutralised by the Meridian reset so the
  // Glass/Paper kbd styles never reach it. Use inside ink fills with onInk.
  /** `sep`: drawn between the caps ("–" for a range: 1–5) */
  let { keys, onInk = false, sep }: { keys: string | string[]; onInk?: boolean; sep?: string } = $props();
  const list = $derived(Array.isArray(keys) ? keys : [keys]);
</script>

<span class="lb-keys">{#each list as k, i (k)}{#if sep && i > 0}<span class="lb-sep" aria-hidden="true">{sep}</span>{/if}<span class="lb-key" class:lb-on-ink={onInk}><kbd>{k}</kbd></span>{/each}</span>

<style>
  .lb-keys { display: inline-flex; align-items: center; gap: 3px; vertical-align: baseline; }
  .lb-sep { font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-key {
    display: inline-block; padding: 2px 4px; border: 1px solid var(--lb-rule); background: var(--lb-sheet); color: var(--lb-ink-2);
    font: 400 11px/1 var(--lb-f-key); white-space: nowrap;
  }
  .lb-key.lb-on-ink { background: transparent; color: var(--lb-on-ink); border-color: var(--lb-key-on-ink); }
  @media (max-width: 767px) { .lb-key, .lb-sep { font-size: 12px; } }
</style>
