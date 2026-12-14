<script lang="ts">
  // Day zoom, left rail (DESIGN §6.1): a mini month calendar — 28px date cells, a capacity bar under each date
  // (planned / capacity; course on course-t when over). Click or Enter opens that day. ←/→/↑/↓ move between days.
  import type { DateKey } from '../../types';
  import { addDays, addMonths } from '../../../../lib/util/dates';
  import { meridian } from '../../data/store.svelte';
  import { fmtDayShort, fmtDur, MONTHS_LONG } from '../../logic/time';
  const monthLong = (d: DateKey) => MONTHS_LONG[Number(d.slice(5, 7)) - 1];
  import { monthGrid } from './geometry';

  let { date, onpick }: { date: DateKey; onpick: (d: DateKey) => void } = $props();
  const weeks = $derived(monthGrid(date));
  const inMonth = (d: DateKey) => d.slice(0, 7) === date.slice(0, 7);
  const cap = (d: DateKey) => {
    const c = meridian.day(d).capacity;
    return { fill: c.capacityMin > 0 ? Math.min(1, c.plannedMin / c.capacityMin) : 0, over: c.over, planned: c.plannedMin, of: c.capacityMin };
  };
  let host: HTMLDivElement | undefined = $state();
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : e.key === 'ArrowDown' ? 7 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const n = addDays(date, step);
    onpick(n);
    queueMicrotask(() => host?.querySelector<HTMLElement>(`[data-d="${n}"]`)?.focus());
  }
</script>

<div class="lb-mm" bind:this={host}>
  <div class="lb-mm-head">
    <button type="button" class="lb-mm-pg" aria-label="Previous month" onclick={() => onpick(addMonths(date, -1))}>‹</button>
    <span class="lb-mm-t">{monthLong(date)} {date.slice(0, 4)}</span>
    <button type="button" class="lb-mm-pg" aria-label="Next month" onclick={() => onpick(addMonths(date, 1))}>›</button>
  </div>
  <div class="lb-mm-grid" role="grid" aria-label="{monthLong(date)} {date.slice(0, 4)}" tabindex="-1" onkeydown={key}>
    <div class="lb-mm-row" role="row">
      {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as w, i (i)}<span class="lb-mm-wd" role="columnheader">{w}</span>{/each}
    </div>
    {#each weeks as wk (wk[0])}
      <div class="lb-mm-row" role="row">
        {#each wk as d (d)}
          {@const c = cap(d)}
          <span role="gridcell" aria-selected={d === date}>
            <button type="button" class="lb-mm-d" class:lb-mm-out={!inMonth(d)} class:lb-mm-sel={d === date} class:lb-mm-today={d === meridian.today}
              data-d={d} tabindex={d === date ? 0 : -1} aria-current={d === meridian.today ? 'date' : undefined}
              aria-label="{fmtDayShort(d)}: {fmtDur(c.planned)} planned of {fmtDur(c.of)}{c.over ? ', over' : ''}" onclick={() => onpick(d)}>
              <span class="lb-mm-n">{Number(d.slice(8, 10))}</span>
              <i class="lb-mm-bar" class:lb-mm-over={c.over} aria-hidden="true"><b style="width:{c.over ? 100 : c.fill * 100}%"></b></i>
            </button>
          </span>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .lb-mm { padding: 12px 16px 12px; border-bottom: 1px solid var(--lb-ink); }
  .lb-mm-head { display: flex; align-items: center; justify-content: space-between; height: 24px; margin-bottom: 6px; }
  .lb-mm-t { font: 600 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-mm-pg {
    width: 24px; height: 24px; margin: 0; padding: 0; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); box-shadow: none;
    color: var(--lb-ink-2); font: 400 14px/1 var(--lb-f-ui); cursor: pointer;
  }
  .lb-mm-pg:hover { background: var(--lb-page-2); color: var(--lb-ink); }
  .lb-mm-grid { display: grid; gap: 0; outline: none; }
  .lb-mm-row { display: grid; grid-template-columns: repeat(7, 1fr); }
  .lb-mm-wd { height: 18px; text-align: center; font: 400 11px/18px var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-mm-d {
    display: grid; grid-template-rows: 1fr 3px; width: 100%; height: 28px; margin: 0; padding: 2px 3px 3px; border: 0; border-radius: 0; background: none; box-shadow: none;
    color: var(--lb-ink); cursor: pointer; transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-mm-d:hover { background: var(--lb-page-2); }
  .lb-mm-n { font: 400 12px/1 var(--lb-f-ui); align-self: center; text-align: center; }
  .lb-mm-out { color: var(--lb-ink-3); }
  .lb-mm-today .lb-mm-n { font-weight: 600; }
  .lb-mm-sel { background: var(--lb-ink); color: var(--lb-on-ink); --lb-focus: var(--lb-on-ink); }
  .lb-mm-sel:hover { background: var(--lb-ink-hover); }
  .lb-mm-bar { position: relative; display: block; height: 3px; background: var(--lb-rule-2); }
  .lb-mm-bar b { position: absolute; left: 0; top: 0; bottom: 0; background: var(--lb-ink-2); }
  .lb-mm-sel .lb-mm-bar { background: var(--lb-key-on-ink); }
  .lb-mm-sel .lb-mm-bar b { background: var(--lb-on-ink); }
  /* course: over capacity (§2.3) */
  .lb-mm-bar.lb-mm-over { background: var(--lb-course-t); }
  .lb-mm-bar.lb-mm-over b { background: var(--lb-course); }
</style>
