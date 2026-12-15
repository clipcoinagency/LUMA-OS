<script lang="ts">
  // Phone "This week" (DESIGN §6.3): 7 mini Day Dials (28px) in 48-wide cells, weekday letter above, date below;
  // the sheet's own day is a white glass tile with an accent date. Tap opens that day on the Line.
  import type { DateKey } from '../types';
  import { addDays, weekday } from '../../../lib/util/dates';
  import { app } from '../../../lib/app.svelte';
  import { meridian } from '../data/store.svelte';
  import { dayNum, fmtDayShort, weekdayShort } from '../logic/time';
  import DayDial from '../dial/DayDial.svelte';

  let { date }: { date: DateKey } = $props();
  const start = $derived.by(() => {
    const ws = app.settings?.weekStartsOn ?? 1;
    return addDays(date, -((weekday(date) - ws + 7) % 7));
  });
  const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  function open(d: DateKey) {
    meridian.setZoom(1);
    meridian.go('line', d);
  }
</script>

<section class="lb-wk" aria-labelledby="lb-wk-h">
  <p class="lb-h" id="lb-wk-h">This week</p>
  <ol>
    {#each days as d (d)}
      <li>
        <button type="button" class="lb-c" class:lb-sel={d === date} class:lb-now={d === meridian.today} onclick={() => open(d)} aria-label="Open {fmtDayShort(d)} on the Line" aria-current={d === date ? 'date' : undefined}>
          <span class="lb-wd" aria-hidden="true">{weekdayShort(d).slice(0, 1)}</span>
          <DayDial date={d} size={28} />
          <span class="lb-dn" aria-hidden="true">{dayNum(d)}</span>
        </button>
      </li>
    {/each}
  </ol>
</section>

<style>
  /* Phone "This week" (GLASS.md §9.7): seven rounded tiles; the sheet's day is a white glass tile (thumb + sh-1) with
     an accent date, today's date is bold. */
  .lb-wk :where(p, ol) { margin: 0; }
  .lb-h { padding: 0 2px 8px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  ol { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
  .lb-c {
    width: 100%; min-height: 76px; margin: 0; padding: 6px 0; display: grid; justify-items: center; gap: 4px; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-md); background: none; box-shadow: none; color: var(--lb-ink); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-c:active { transform: scale(var(--lb-press)); }
  .lb-wd { font: 500 12px/1.2 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-dn { font: 500 13px/1.2 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-now .lb-dn { font-weight: 700; color: var(--lb-ink); }
  .lb-sel { background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1); }
  .lb-sel .lb-dn { color: var(--lb-accent-ink); font-weight: 700; }
</style>
