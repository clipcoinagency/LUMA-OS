<script lang="ts">
  // Chip (DESIGN §5.31): 24 high, 1px ink-2 border, 12px. muted = rule border + ink-3. Clickable when onclick is given.
  import type { Snippet } from 'svelte';
  let { muted = false, onclick, title, haspopup, children }: { muted?: boolean; onclick?: (e: MouseEvent) => void; title?: string; haspopup?: boolean; children: Snippet } = $props();
</script>

{#if onclick}
  <button type="button" class="lb-chip" class:lb-muted={muted} {title} aria-haspopup={haspopup ? 'menu' : undefined} {onclick}>{@render children()}</button>
{:else}
  <span class="lb-chip" class:lb-muted={muted} {title}>{@render children()}</span>
{/if}

<style>
  .lb-chip {
    display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; margin: 0; border: 1px solid var(--lb-ink-2); border-radius: 0;
    background: var(--lb-sheet); color: var(--lb-ink); font: 400 12px/1 var(--lb-f-ui); white-space: nowrap; box-shadow: none;
  }
  button.lb-chip { cursor: pointer; }
  button.lb-chip:hover { background: var(--lb-page-2); }
  .lb-muted { border-color: var(--lb-rule); color: var(--lb-ink-3); }
</style>
