<script lang="ts">
  // The two 28-high strips under the app bar (DESIGN §5.30 sample banner, §5.35 stale-window notice).
  import type { Snippet } from 'svelte';
  let { kind, children, action }: { kind: 'sample' | 'stale'; children: Snippet; action?: Snippet } = $props();
</script>

<div class="lb-notice lb-{kind}" role={kind === 'stale' ? 'status' : 'note'}>
  {#if kind === 'sample'}<i class="lb-hatch" aria-hidden="true"></i>{/if}
  <span class="lb-txt">{@render children()}</span>
  {#if action}<span class="lb-act">{@render action()}</span>{/if}
</div>

<style>
  .lb-notice {
    display: flex; align-items: center; gap: 10px; min-height: 28px; padding: 2px 24px 2px 0; background: var(--lb-page-3);
    border-bottom: 1px solid var(--lb-rule); font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink);
  }
  .lb-stale { background: var(--lb-page); box-shadow: inset 3px 0 0 var(--lb-ink); padding-left: 21px; }
  .lb-hatch { align-self: stretch; width: 8px; flex: none; background: repeating-linear-gradient(135deg, var(--lb-ink-4) 0 1px, transparent 1px 5px); }
  .lb-sample .lb-txt { padding-left: 12px; }
  .lb-txt { flex: 1; min-width: 0; }
  .lb-txt :global(b) { font-weight: 600; }
  /* phone: the strip grows with its text and the action takes its own row (never clipped under the top bar) */
  @media (max-width: 767px) {
    .lb-notice { min-height: 28px; height: auto; flex-wrap: wrap; row-gap: 6px; padding: 6px 16px 8px 0; font-size: 13px; }
    .lb-stale { padding-left: 13px; }
    .lb-txt { flex: 1 1 calc(100% - 24px); }
    .lb-act { flex: 1 0 100%; padding-left: 0; }
    .lb-sample .lb-act { padding-left: 20px; }
  }
</style>
