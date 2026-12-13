<script lang="ts">
  // STUB — owned by the Line-days builder. The props below are FINAL (see CONTRACTS.md); the body is a placeholder.
  import type { DateKey } from '../../types';
  /** first date shown; days = 1 is the Day zoom (1), 3–14 the Days zoom (2) */
  const props: { anchor: DateKey; days: number } = $props();
</script>

<section class="lb-stub" aria-label="Days">
  <p class="lb-h">Days</p>
  <p class="lb-m">This view is not built yet.</p>
</section>

<style>
  .lb-stub { padding: 24px; border-top: 1px solid var(--lb-ink); }
  .lb-h { font: 600 15px/1.25 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-m { margin-top: 4px; font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }
</style>
