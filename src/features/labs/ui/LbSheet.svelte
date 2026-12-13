<script lang="ts">
  // Sheet frame + collar (DESIGN §5.2): ink frame with a 3px neatline, content inset 16, a 30-high collar at the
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
  .lb-sheet { position: relative; background: var(--lb-sheet); border: 1px solid var(--lb-ink); outline: 1px solid var(--lb-rule); outline-offset: -4px; }
  .lb-body { padding: 16px; }
  .lb-collar {
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; min-height: 30px; margin: 0 16px; padding: 4px 0;
    border-top: 1px solid var(--lb-ink); font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); letter-spacing: .01em;
  }
  .lb-l { display: flex; gap: 10px; align-items: baseline; min-width: 0; }
  .lb-caps { font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); }
  .lb-r { justify-self: end; display: flex; gap: 8px; align-items: center; }
  @media (max-width: 767px) { .lb-collar { grid-template-columns: 1fr; } .lb-c { display: none; } .lb-r { justify-self: start; } .lb-collar { font-size: 12px; } }
</style>
