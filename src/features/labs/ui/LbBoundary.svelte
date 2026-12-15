<script lang="ts">
  // Integration-boundary tag (DESIGN §5.34): marks something that needs AI, servers or sync and is NOT in this preview.
  // It is a label, never a control. Use the `reason` for the tooltip / screen-reader text.
  let { text = 'Not in this preview', reason }: { text?: string; reason?: string } = $props();
</script>

<span class="lb-boundary" title={reason}>{text}{#if reason}<span class="lb-sr">{' '}({reason})</span>{/if}</span>

<style>
  .lb-boundary { display: inline-block; padding: 1px 5px; border: 1px dotted var(--lb-ink-4); color: var(--lb-ink-3); font: 400 11px/1.25 var(--lb-f-ui); white-space: nowrap; }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 767px) { .lb-boundary { font-size: 12px; } }
</style>
