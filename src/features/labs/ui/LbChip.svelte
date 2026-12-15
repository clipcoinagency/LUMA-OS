<script lang="ts">
  // Chip (GLASS.md §9.2): a 26-high clear glass pill (gloss, bright rim; buttons lift and sheen on hover). muted = neutral translucent fill + ink-3. Clickable when onclick is given.
  import type { Snippet } from 'svelte';
  let { muted = false, onclick, title, haspopup, children }: { muted?: boolean; onclick?: (e: MouseEvent) => void; title?: string; haspopup?: boolean; children: Snippet } = $props();
</script>

{#if onclick}
  <button type="button" class="lb-chip lb-sheen" class:lb-muted={muted} {title} aria-haspopup={haspopup ? 'menu' : undefined} {onclick}>{@render children()}</button>
{:else}
  <span class="lb-chip" class:lb-muted={muted} {title}>{@render children()}</span>
{/if}

<style>
  .lb-chip {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 11px; margin: 0; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    position: relative; background: var(--lb-gloss), var(--lb-glass-2); color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); white-space: nowrap;
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  button.lb-chip { cursor: pointer; }
  button.lb-chip:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  button.lb-chip:active { transform: scale(var(--lb-press)); }
  .lb-muted { background: var(--lb-fill-1); color: var(--lb-ink-3); box-shadow: none; }
</style>
