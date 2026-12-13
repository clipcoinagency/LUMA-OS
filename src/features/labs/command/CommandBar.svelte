<script lang="ts">
  // STUB — owned by the Shelf/Command/Timer builder. Props are FINAL (CONTRACTS.md).
  // Rendered by LabsApp inside .lb-root; open/mode come from meridian.commandOpen / meridian.commandMode.
  import { labsKeys } from '../keys.svelte';
  const props: { open: boolean; mode: 'any' | 'add' | 'search' | 'go'; onclose: () => void } = $props();
  $effect(() => {
    if (!props.open) return;
    return labsKeys.register([{ key: 'Escape', allowInInput: true, run: () => props.onclose() }]);
  });
</script>

{#if props.open}
  <div class="lb-cmd-stub" role="dialog" aria-modal="true" aria-label="Command bar">
    <p>The command bar is not built yet.</p>
    <button type="button" onclick={() => props.onclose()}>Close</button>
  </div>
{/if}

<style>
  .lb-cmd-stub { position: fixed; z-index: 51; top: 84px; left: 50%; transform: translateX(-50%); width: min(680px, calc(100vw - 32px)); padding: 16px;
    display: flex; justify-content: space-between; align-items: center; background: var(--lb-sheet); border: 1px solid var(--lb-ink); box-shadow: var(--lb-shadow-float); font: 400 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  button { height: 28px; padding: 0 12px; border: 1px solid var(--lb-ink); background: var(--lb-sheet); color: var(--lb-ink); border-radius: 0; font: inherit; cursor: pointer; }
</style>
