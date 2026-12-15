<script lang="ts">
  // Integration-boundary tag (GLASS.md §9.5; DESIGN §5.34): a dashed neutral pill — marks something that needs AI, servers or sync and is NOT in this preview.
  // It is a label, never a control. Use the `reason` for the tooltip / screen-reader text.
  let { text = 'Not in this preview', reason }: { text?: string; reason?: string } = $props();
</script>

<span class="lb-boundary" title={reason}>{text}{#if reason}<span class="lb-sr">{' '}({reason})</span>{/if}</span>

<style>
  .lb-boundary {
    display: inline-block; padding: 2px 8px; border-radius: var(--lb-r-pill); background: var(--lb-fill-1); border: 1px dashed var(--lb-edge-3);
    color: var(--lb-ink-3); font: 500 10.5px/1.3 var(--lb-f-ui); white-space: nowrap;
  }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 767px) { .lb-boundary { font-size: 12px; } }
</style>
