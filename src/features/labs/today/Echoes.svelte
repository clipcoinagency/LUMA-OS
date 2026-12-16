<script lang="ts">
  // Echoes (DESIGN §5.8): up to two things from this date in earlier years (then earlier months) — journal entries
  // quoted in the user's own words, notes, workouts, finished goals. Set in the voice. Read-only.
  import type { Echo } from '../logic/echoes';
  import { fmtDateMedium } from '../logic/time';

  let { items, loading = false, variant = 'column' }: { items: Echo[]; loading?: boolean; variant?: 'column' | 'phone' } = $props();
</script>

{#if variant === 'column'}
  <section class="lb-echo" aria-labelledby="lb-echo-h">
    <p class="lb-fh"><b id="lb-echo-h">Echoes</b><span>on this day</span></p>
    {#if items.length === 0}
      <p class="lb-empty">{loading ? 'Looking back…' : 'Nothing from this date in earlier months or years yet. Notes, journal entries and workouts echo here.'}</p>
    {:else}
      {#each items as e, i (i)}
        <figure class="lb-e">
          <figcaption>{fmtDateMedium(e.date)} · {e.source}{e.sample ? ' · sample' : ''}</figcaption>
          <blockquote>{e.quoted ? `"${e.text}"` : e.text}</blockquote>
        </figure>
      {/each}
    {/if}
  </section>
{:else if items[0]}
  <figure class="lb-e lb-ph">
    <figcaption>Echo · {fmtDateMedium(items[0].date)} · {items[0].source}{items[0].sample ? ' · sample' : ''}</figcaption>
    <blockquote>{items[0].quoted ? `"${items[0].text}"` : items[0].text}</blockquote>
  </figure>
{/if}

<style>
  /* Echoes (GLASS.md §9.7): sits in an L2 card (or a phone panel). Each echo is a quote set in the voice at 14/1.45
     500, hung on a soft accent bar. */
  .lb-echo { min-width: 0; }
  .lb-echo :where(p) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 6px; }
  .lb-fh b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-fh span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-empty { font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  /* each echo hangs on a soft prismatic thread */
  .lb-e { position: relative; margin: 0; padding: 6px 0 6px 13px; }
  .lb-e::before { content: ''; position: absolute; left: 0; top: 6px; bottom: 6px; width: 2.5px; border-radius: var(--lb-r-pill); background: var(--lb-iris); opacity: .85; }
  .lb-e + .lb-e { margin-top: 8px; }
  figcaption { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  blockquote {
    margin: 3px 0 0; font: 500 var(--lb-t-echo) var(--lb-f-voice); letter-spacing: -.005em; color: var(--lb-ink);
    display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
  }
  .lb-ph { padding: 2px 0 2px 12px; }
  .lb-ph figcaption { font-size: 12px; }
</style>
