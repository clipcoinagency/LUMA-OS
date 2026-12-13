<script lang="ts">
  // STUB — owned by the Line-zoom builder. The props below are FINAL (see CONTRACTS.md); the body is a placeholder.
  import type { DateKey, YearLens } from '../../types';
  /** the year drawn (canvas, logic/ribbon.ts); lens = what the stripes show; onpick opens a day */
  const props: { year: number; lens: YearLens; onlens: (l: YearLens) => void; onpick: (date: DateKey) => void } = $props();
</script>

<section class="lb-stub" aria-label="Year">
  <p class="lb-h">Year</p>
  <p class="lb-m">This view is not built yet.</p>
</section>

<style>
  .lb-stub { padding: 24px; border-top: 1px solid var(--lb-ink); }
  .lb-h { font: 600 15px/1.25 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-m { margin-top: 4px; font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }
</style>
