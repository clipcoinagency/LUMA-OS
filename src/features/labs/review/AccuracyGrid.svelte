<script lang="ts">
  // Week review: the plan-accuracy grid (DESIGN §5.26 "Week review"): 7 days × waking hours. Each cell is the kept
  // share of the planned minutes due in that hour, in 5 course steps (the plan's colour — the one data scale drawn in
  // magenta, §5.24); an empty cell had no plan. Days ahead are dotted. The week table under it is the text version.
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
    display: grid; grid-template-columns: 64px repeat(var(--lb-ag-n), minmax(0, 1fr)) 44px; gap: 2px; align-items: stretch;
  }
  .lb-ag-corner { min-height: 14px; }
  .lb-ag-kh { font: 400 11px/14px var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; }
  .lb-ag-h { font: 400 11px/14px var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: visible; border-left: 1px solid transparent; }
  .lb-ag-h3 { border-left-color: var(--lb-ink-4); padding-left: 2px; }
  .lb-ag-day {
    display: flex; align-items: baseline; justify-content: space-between; gap: 4px; height: 26px; margin: 0; padding: 0 8px 0 0; border: 0; border-radius: 0; background: none; box-shadow: none;
    font: 400 12px/26px var(--lb-f-ui); color: var(--lb-ink-2); cursor: pointer; text-align: left;
  }
  .lb-ag-day b { font-weight: 400; color: var(--lb-ink); }
  .lb-ag-day:hover b, .lb-ag-day:hover span { text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
  .lb-ag-today b, .lb-ag-today span { font-weight: 600; color: var(--lb-ink); }
  .lb-ag-sel { box-shadow: inset 3px 0 0 var(--lb-ink); padding-left: 6px; }
  .lb-ag-c { display: block; height: 26px; box-sizing: border-box; }
  .lb-ag-k { font: 600 12px/26px var(--lb-f-ui); color: var(--lb-ink); text-align: right; }
  /* the plan's colour as the accuracy scale (§5.24 "Plan accuracy": course-t → course in 5 steps) */
  .lb-ag-s1 { background: var(--lb-course-t); }
  .lb-ag-s2 { background: var(--lb-course); opacity: .3; }
  .lb-ag-s3 { background: var(--lb-course); opacity: .5; }
  .lb-ag-s4 { background: var(--lb-course); opacity: .74; }
  .lb-ag-s5 { background: var(--lb-course); }
  .lb-ag-none { border: 1px solid var(--lb-rule-2); background: var(--lb-sheet); }
  .lb-ag-ahead { border: 1px dotted var(--lb-ink-4); background: transparent; }
  .lb-ag-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 10px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-ag-sw { display: inline-block; width: 18px; height: 9px; box-sizing: border-box; }
  .lb-ag-sw.lb-ag-none, .lb-ag-sw.lb-ag-ahead { margin-left: 8px; }
  .lb-ag-sw.lb-ag-s1 { margin-left: 8px; }
  @media (max-width: 767px) {
    .lb-ag { grid-template-columns: 52px repeat(var(--lb-ag-n), minmax(0, 1fr)) 38px; gap: 1px; }
    .lb-ag-h, .lb-ag-kh { font-size: 12px; }
    .lb-ag-h:not(.lb-ag-h3) { border: 0; }
    .lb-ag-c, .lb-ag-day { height: 32px; line-height: 32px; }
    .lb-ag-k { line-height: 32px; font-size: 12px; }
    .lb-ag-day { font-size: 12px; padding-right: 4px; }
    .lb-ag-legend { font-size: 12px; }
  }
</style>
