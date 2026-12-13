<script lang="ts">
  // Key cap (DESIGN §5.31). The box is drawn on the span; the inner <kbd> is neutralised by the Meridian reset so the
  // Glass/Paper kbd styles never reach it. Use inside ink fills with onInk.
  let { keys, onInk = false }: { keys: string | string[]; onInk?: boolean } = $props();
  const list = $derived(Array.isArray(keys) ? keys : [keys]);
</script>

<span class="lb-keys">{#each list as k (k)}<span class="lb-key" class:lb-on-ink={onInk}><kbd>{k}</kbd></span>{/each}</span>

<style>
  .lb-keys { display: inline-flex; gap: 3px; vertical-align: baseline; }
  .lb-key {
    display: inline-block; padding: 2px 4px; border: 1px solid var(--lb-rule); background: var(--lb-sheet); color: var(--lb-ink-2);
    font: 400 11px/1 var(--lb-f-key); white-space: nowrap;
  }
  .lb-key.lb-on-ink { background: transparent; color: var(--lb-on-ink); border-color: var(--lb-key-on-ink); }
</style>
