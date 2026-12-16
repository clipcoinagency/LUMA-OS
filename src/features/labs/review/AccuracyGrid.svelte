<script lang="ts">
  // Week review: the plan-accuracy grid (DESIGN §5.26 "Week review"): 7 days × waking hours. Each cell is the kept
  // share of the planned minutes due in that hour, in 5 course steps (the plan's colour — the one data scale drawn in
  // magenta, §5.24); an empty cell had no plan (a neutral well). Days ahead are dashed. The week table under it is the
  // text version. Glass: rounded-xs cells on a 3px gap, today as an accent-tint row head.
  import type { DateKey } from '../types';
  import { accuracyStep } from './close';
  import { dayNum, weekdayShort } from '../logic/time';

  let { days, h0, h1, today, selected = null, onpick }: {
    days: { date: DateKey; cells: (number | null)[]; keptPct: number | null; closed: boolean }[];
    h0: number; h1: number; today: DateKey; selected?: DateKey | null;
    onpick?: (d: DateKey) => void;
  } = $props();
  const hours = $derived(Array.from({ length: h1 - h0 }, (_, i) => h0 + i));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
</script>

<div class="lb-ag" style="--lb-ag-n:{h1 - h0}" aria-hidden="true">
  <span class="lb-ag-corner"></span>
  {#each hours as h (h)}<span class="lb-ag-h" class:lb-ag-h3={h % 3 === 0}>{h % 3 === 0 ? String(h).padStart(2, '0') : ''}</span>{/each}
  <span class="lb-ag-corner lb-ag-kh">kept</span>
  {#each days as d (d.date)}
    <button type="button" class="lb-ag-day" class:lb-ag-today={d.date === today} class:lb-ag-sel={d.date === selected} onclick={() => onpick?.(d.date)} tabindex="-1">
      <span>{weekdayShort(d.date)}</span><b>{dayNum(d.date)}</b>
    </button>
    {#each d.cells as v, i (i)}
      {#if d.date > today}
        <span class="lb-ag-c lb-ag-ahead" title="{weekdayShort(d.date)} {String(hours[i]).padStart(2, '0')}:00 · ahead"></span>
      {:else if v === null}
        <span class="lb-ag-c lb-ag-none"></span>
      {:else}
        <span class="lb-ag-c lb-ag-s{accuracyStep(v)}" title="{weekdayShort(d.date)} {String(hours[i]).padStart(2, '0')}:00 · {pct(v)} kept"></span>
      {/if}
    {/each}
    <span class="lb-ag-k">{d.keptPct !== null ? `${d.keptPct}%` : d.date > today ? '' : '—'}</span>
  {/each}
</div>
<div class="lb-ag-legend" aria-hidden="true">
  <span>Kept, by hour:</span>
  <span class="lb-ag-sw lb-ag-none"></span><span>no plan</span>
  <span class="lb-ag-sw lb-ag-s1"></span><span class="lb-ag-sw lb-ag-s2"></span><span class="lb-ag-sw lb-ag-s3"></span><span class="lb-ag-sw lb-ag-s4"></span><span class="lb-ag-sw lb-ag-s5"></span>
  <span>less → all of it</span>
  <span class="lb-ag-sw lb-ag-ahead"></span><span>ahead</span>
</div>

<style>
  .lb-ag {
    display: grid; grid-template-columns: 64px repeat(var(--lb-ag-n), minmax(0, 1fr)) 44px; gap: 3px; align-items: stretch;
  }
  .lb-ag-corner { min-height: 16px; }
  .lb-ag-kh { font: 500 var(--lb-t-meta) var(--lb-f-ui); line-height: 16px; color: var(--lb-ink-3); text-align: right; }
  .lb-ag-h { font: 400 var(--lb-t-meta) var(--lb-f-ui); line-height: 16px; color: var(--lb-ink-3); white-space: nowrap; overflow: visible; }
  .lb-ag-h3 { padding-left: 1px; }
  .lb-ag-day {
    display: flex; align-items: baseline; justify-content: space-between; gap: 4px; height: 26px; margin: 0; padding: 0 8px; border: 0; border-radius: var(--lb-r-sm);
    background: none; box-shadow: none; font: 500 12px/26px var(--lb-f-ui); color: var(--lb-ink-3); cursor: pointer; text-align: left;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-ag-day b { font-weight: 500; color: var(--lb-ink); }
  .lb-ag-day:hover { background: var(--lb-fill-1); color: var(--lb-ink); }
  .lb-ag-today, .lb-ag-today:hover { background: var(--lb-accent-t); color: var(--lb-sel-ink); }
  .lb-ag-today b { font-weight: 650; color: var(--lb-sel-ink); }
  .lb-ag-sel { box-shadow: inset 0 0 0 1px var(--lb-accent-glow); }
  .lb-ag-c { display: block; height: 26px; box-sizing: border-box; border-radius: var(--lb-r-xs); }
  .lb-ag-k { font: 600 12.5px/26px var(--lb-f-ui); color: var(--lb-ink); text-align: right; }
  /* the accuracy scale is the liquid ramp (what was kept), never the rose: rose means over capacity and drift, so it only
     tints the lowest step (mostly missed). No step is stronger than .55 */
  .lb-ag-s1 { background: var(--lb-course-t); }
  .lb-ag-s2 { background: var(--lb-liquid-2); opacity: .22; }
  .lb-ag-s3 { background: var(--lb-liquid-2); opacity: .34; }
  .lb-ag-s4 { background: var(--lb-liquid); opacity: .46; }
  .lb-ag-s5 { background: var(--lb-gloss), var(--lb-liquid); opacity: .55; box-shadow: var(--lb-hi-soft), 0 2px 8px -3px var(--lb-liquid-glow); }
  .lb-ag-none { background: var(--lb-fill-1); }
  .lb-ag-ahead { border: 1px dashed var(--lb-edge-2); background: transparent; }
  .lb-ag-sw.lb-ag-ahead { border-color: var(--lb-edge-3); }
  .lb-ag-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 12px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-ag-sw { display: inline-block; width: 16px; height: 10px; box-sizing: border-box; border-radius: var(--lb-r-xs); }
  .lb-ag-sw.lb-ag-none, .lb-ag-sw.lb-ag-ahead { margin-left: 8px; }
  .lb-ag-sw.lb-ag-s1 { margin-left: 8px; }
  @media (max-width: 767px) {
    .lb-ag { grid-template-columns: 52px repeat(var(--lb-ag-n), minmax(0, 1fr)) 38px; gap: 2px; }
    .lb-ag-h, .lb-ag-kh { font-size: 12px; }
    .lb-ag-c, .lb-ag-day { height: 32px; line-height: 32px; }
    .lb-ag-c { border-radius: var(--lb-r-xs); }
    .lb-ag-k { line-height: 32px; font-size: 12px; }
    .lb-ag-day { font-size: 12px; padding: 0 4px; }
    .lb-ag-legend { font-size: 12px; }
  }
</style>
