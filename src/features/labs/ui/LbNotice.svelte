<script lang="ts">
  // The glass strips under the app bar (GLASS.md §9.5; DESIGN §5.30 sample banner, §5.35 stale-window notice).
  import type { Snippet } from 'svelte';
  let { kind, children, action }: { kind: 'sample' | 'stale'; children: Snippet; action?: Snippet } = $props();
</script>

<div class="lb-notice lb-{kind}" role={kind === 'stale' ? 'status' : 'note'}>
  <i class="lb-dot" class:lb-breathe={kind === 'sample'} aria-hidden="true"></i>
  <span class="lb-txt">{@render children()}</span>
  {#if action}<span class="lb-act">{@render action()}</span>{/if}
</div>

<style>
  /* a floating glass strip under the app bar (L2 glass, no blur: it sits on the sky). Sample = accent tint and dot. */
  .lb-notice {
    display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 4px 5px 4px 15px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2);
    animation: lb-notice-in var(--lb-d-panel) var(--lb-ease-out) both;
  }
  .lb-notice + :global(.lb-notice) { margin-top: 6px; }
  .lb-sample { background: var(--lb-gloss), var(--lb-accent-t); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1); }
  .lb-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--lb-accent); box-shadow: 0 0 0 4px var(--lb-accent-t), 0 0 12px var(--lb-accent-glow); }
  .lb-stale .lb-dot { background: var(--lb-ink-3); box-shadow: 0 0 0 4px var(--lb-fill-1); }
  .lb-txt { flex: 1; min-width: 0; }
  .lb-txt :global(b) { font-weight: 600; color: var(--lb-ink); }
  @keyframes lb-notice-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  /* phone: the strip grows with its text and the action takes its own row (never clipped under the top bar) */
  @media (max-width: 767px) {
    .lb-notice { flex-wrap: wrap; row-gap: 8px; padding: 10px 12px; font-size: 13px; border-radius: var(--lb-r-lg); }
    .lb-txt { flex: 1 1 calc(100% - 24px); }
    .lb-act { flex: 1 0 100%; padding-left: 18px; }
  }
</style>
