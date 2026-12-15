<script lang="ts">
  // Sheet panel + collar (GLASS.md §9.4): an L1 glass panel, content inset 20/22, a quiet collar at the
  // bottom: caps title + meta (left), legend or anything (centre), status + key (right).
  import type { Snippet } from 'svelte';
  let { title = 'MERIDIAN', meta, centre, right, label, children }: {
    /** collar caps title ("MERIDIAN", "MERIDIAN · SAMPLE SHEET") */
    title?: string;
    /** "Sheet 349 · Tue 15 Dec 2026" */
    meta?: string;
    centre?: Snippet;
    right?: Snippet;
    /** accessible name of the sheet region */
    label?: string;
    children: Snippet;
  } = $props();
</script>

<section class="lb-sheet" aria-label={label}>
  <div class="lb-body">{@render children()}</div>
  <footer class="lb-collar">
    <span class="lb-l"><span class="lb-caps">{title}</span>{#if meta}<span class="lb-meta">{meta}</span>{/if}</span>
    <span class="lb-c">{#if centre}{@render centre()}{/if}</span>
    <span class="lb-r">{#if right}{@render right()}{/if}</span>
  </footer>
</section>

<style>
  /* the Day Sheet panel: L1 glass (glass-1 + blur-1, light rim, sh-2) with a quiet footer collar */
  .lb-sheet {
    position: relative; border-radius: var(--lb-r-xl);
    background: var(--lb-glass-1); -webkit-backdrop-filter: var(--lb-blur-1); backdrop-filter: var(--lb-blur-1);
    box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2);
  }
  .lb-body { padding: 20px 22px 18px; }
  .lb-collar {
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; min-height: 38px; margin: 0 22px; padding: 6px 0 8px;
    border-top: 1px solid var(--lb-rule-2); font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-l { display: flex; gap: 10px; align-items: baseline; min-width: 0; }
  .lb-caps { font-weight: 650; text-transform: uppercase; letter-spacing: var(--lb-track-caps); font-size: 10.5px; color: var(--lb-ink-2); }
  .lb-r { justify-self: end; display: flex; gap: 8px; align-items: center; }
  @media (max-width: 767px) {
    .lb-sheet { border-radius: var(--lb-r-lg); }
    .lb-body { padding: 14px; }
    .lb-collar { grid-template-columns: 1fr; margin: 0 14px; font-size: 12px; } .lb-c { display: none; } .lb-r { justify-self: start; }
  }
</style>
