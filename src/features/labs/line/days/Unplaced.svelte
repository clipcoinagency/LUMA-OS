<script lang="ts">
  // Day zoom, left rail (DESIGN §6.1): "Unplaced" — Shelf rows for the day in view, the ones that fit one of its free
  // gaps first. Drag a row onto the column, or click it to place it in the first gap it fits (Z Undo).
  import type { DateKey } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { draggable } from '../../dnd.svelte';
  import { fitsToday } from '../../logic/gaps';
  import { fmtDur, hm, weekdayShort } from '../../logic/time';
  import { payloadFor, placeShelfId, rowsNow } from '../../shelf/place.svelte';
  import { durOf } from '../../shelf/shelf';

  let { date }: { date: DateKey } = $props();
  const model = $derived(meridian.day(date));
  const rows = $derived(rowsNow());
  const fit = $derived(fitsToday(model.gaps, rows.map((r) => ({ id: r.id, durationMin: durOf(r), area: r.area }))));
  const list = $derived(rows.map((r) => ({ r, gap: fit.get(r.id) ?? null })).sort((a, b) => Number(!!b.gap) - Number(!!a.gap)).slice(0, 12));
  const fitCount = $derived([...fit.values()].filter(Boolean).length);
  const label = $derived(date === meridian.today ? 'Unplaced today' : `Unplaced · fits ${weekdayShort(date)}`);
</script>

<section class="lb-up" aria-label={label}>
  <div class="lb-up-h"><span>{label}</span><span class="lb-up-n">{fitCount} fit · {rows.length}</span></div>
  {#if !rows.length}
    <p class="lb-up-e">The Shelf is clear.</p>
  {:else}
    <ul>
      {#each list as { r, gap } (r.id)}
        <li>
          <button type="button" class="lb-up-r lb-a-{r.area}" use:draggable={{ payload: () => payloadFor(r) }}
            aria-label="{r.title}, {fmtDur(durOf(r))}. {gap ? `Place at ${hm(gap.start)}` : 'No gap that fits'}"
            aria-disabled={!gap || undefined}
            onclick={() => { if (gap) void placeShelfId(r.id, date, gap.start, gap.start + durOf(r)); }}>
            <i class="lb-up-sq" aria-hidden="true"></i>
            <span class="lb-up-t">{r.title}<span class="lb-up-s">{gap ? `fits ${hm(gap.start)} gap` : 'no gap'}</span></span>
            <span class="lb-up-d" class:lb-up-fit={!!gap}>{r.durationMin ? fmtDur(r.durationMin) : '—'}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  /* Unplaced: the Day rail's Shelf list, as rounded glass rows (hover fill, press scale); the area mark is a small
     tint square; a duration that fits a gap is ink 600. */
  .lb-up { padding: 14px 0 4px; }
  .lb-up-h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 0 6px 8px; font: 650 13px/1.3 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-up-n { font: 500 11px/1.25 var(--lb-f-ui); letter-spacing: 0; color: var(--lb-ink-3); white-space: nowrap; }
  .lb-up-e { margin: 0 2px; padding: 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .lb-up-r {
    display: grid; grid-template-columns: 12px 1fr auto; gap: 9px; align-items: start; width: 100%; margin: 0; padding: 7px 8px 7px 7px; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-md); background: transparent; box-shadow: none; text-align: left; cursor: grab; color: var(--lb-ink);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-up-r:hover { background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); transform: translateY(var(--lb-lift)); }
  .lb-up-r:active { transform: scale(var(--lb-press)); }
  .lb-up-r[aria-disabled='true'] { cursor: grab; }
  .lb-up-sq { width: 10px; height: 10px; margin: 3px 0 0 1px; box-sizing: border-box; border-radius: 50%; background: var(--a); box-shadow: 0 0 0 3px var(--at), 0 2px 6px var(--ag); }
  .lb-up-t { min-width: 0; font: 500 12.5px/1.3 var(--lb-f-ui); overflow: hidden; text-overflow: ellipsis; }
  .lb-up-s { display: block; margin-top: 1px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-up-d { font: 500 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-up-d.lb-up-fit { color: var(--lb-ink); font-weight: 650; }
</style>
