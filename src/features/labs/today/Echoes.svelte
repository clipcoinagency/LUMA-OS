<script lang="ts">
  // Echoes (DESIGN §5.8): up to two things from this date in earlier years (then earlier months) — journal entries
  // quoted in the user's own words, notes, workouts, finished goals. Serif voice. Read-only.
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
  .lb-echo { min-width: 0; }
  .lb-echo :where(p) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; }
  .lb-fh b { font: 600 var(--lb-t-h) var(--lb-f-ui); color: var(--lb-ink); }
  .lb-fh span { font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); white-space: nowrap; }
  .lb-empty { font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  .lb-e { margin: 0; padding: 6px 0 8px; }
  .lb-e + .lb-e { border-top: 1px solid var(--lb-rule-2); padding-top: 8px; }
  figcaption { font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  blockquote { margin: 3px 0 0; font: 400 var(--lb-t-echo) var(--lb-f-voice); color: var(--lb-ink); display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .lb-ph { border-top: 1px solid var(--lb-ink); padding-top: 10px; }
  .lb-ph figcaption { font-size: 12px; }
</style>
