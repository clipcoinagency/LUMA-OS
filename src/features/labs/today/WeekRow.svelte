<script lang="ts">
  // Phone "This week" (DESIGN §6.3): 7 mini Day Dials (28px) in 48-wide cells, weekday letter above, date below;
  // the sheet's own day is an ink cell with an inverted dial. Tap opens that day on the Line.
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
          <DayDial date={d} size={28} inverted={d === date} />
          <span class="lb-dn" aria-hidden="true">{dayNum(d)}</span>
        </button>
      </li>
    {/each}
  </ol>
</section>

<style>
  .lb-wk :where(p, ol) { margin: 0; }
  .lb-h { padding: 14px 0 8px; font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-3); }
  ol { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(7, 1fr); }
  .lb-c { width: 100%; min-height: 76px; margin: 0; padding: 6px 0; display: grid; justify-items: center; gap: 4px; border: 0; border-radius: 0; background: none; box-shadow: none; color: var(--lb-ink); cursor: pointer; }
  .lb-wd { font: 400 12px/1.2 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-dn { font: 400 13px/1.2 var(--lb-f-ui); }
  .lb-now .lb-dn { font-weight: 600; }
  .lb-sel { background: var(--lb-ink); color: var(--lb-on-ink); --lb-focus: var(--lb-on-ink); }
  .lb-sel .lb-wd { color: var(--lb-on-ink); }
</style>
