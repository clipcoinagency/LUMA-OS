<script lang="ts">
  // STUB — owned by the Review builder. Props are FINAL (CONTRACTS.md).
  // The Life status chip + menu (DESIGN §5.27) for `date`; writes via meridian.setStatus().
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { STATUS_LABEL } from '../logic/status';
  let { date }: { date: DateKey } = $props();
  const s = $derived(meridian.statusOn(date).status);
</script>

<span class="lb-status-stub">{STATUS_LABEL[s]}</span>

<style>
  .lb-status-stub { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); }
</style>
