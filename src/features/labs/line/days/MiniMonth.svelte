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
  /* The mini month: an L2 glass card at the top of the Day rail. The selected day is an accent pill, today accent ink
     with a soft ring; each date carries a rounded capacity pill (course when over). */
  .lb-mm {
    padding: 10px 8px 10px; border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2);
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
  }
  .lb-mm-head { display: flex; align-items: center; justify-content: space-between; height: 26px; margin: 0 0 6px; padding: 0 2px 0 6px; }
  .lb-mm-t { font: 650 13px/1.3 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-mm-head .lb-mm-t { order: -1; margin-right: auto; }
  .lb-mm-pg {
    width: 26px; height: 26px; margin: 0; padding: 0; border: 0; border-radius: 50%; background: transparent; box-shadow: none;
    color: var(--lb-ink-2); font: 500 15px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-mm-pg:hover { background: var(--lb-fill-2); color: var(--lb-ink); }
  .lb-mm-pg:active { transform: scale(var(--lb-press)); }
  .lb-mm-pg + .lb-mm-t + .lb-mm-pg { margin-left: 2px; }
  .lb-mm-grid { display: grid; gap: 2px; outline: none; }
  .lb-mm-row { display: grid; grid-template-columns: repeat(7, 1fr); gap: 1px; }
  .lb-mm-wd { height: 18px; text-align: center; font: 600 10.5px/18px var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-mm-d {
    display: grid; grid-template-rows: 1fr 3px; width: 100%; height: 30px; margin: 0; padding: 3px 4px 4px; box-sizing: border-box; border: 0; border-radius: var(--lb-r-sm);
    background: transparent; box-shadow: none; color: var(--lb-ink); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-mm-d:hover { background: var(--lb-fill-2); }
  .lb-mm-d:active { transform: scale(var(--lb-press)); }
  .lb-mm-n { font: 500 12px/1 var(--lb-f-ui); align-self: center; text-align: center; }
  .lb-mm-out { color: var(--lb-ink-3); }
  .lb-mm-out .lb-mm-n { font-weight: 400; }
  .lb-mm-today { box-shadow: inset 0 0 0 1px var(--lb-accent-p); }
  .lb-mm-today .lb-mm-n { font-weight: 700; color: var(--lb-accent-ink); }
  .lb-mm-sel, .lb-mm-sel:hover {
    background: var(--lb-accent-fill); color: var(--lb-on-accent);
    box-shadow: inset 0 1px 0 var(--lb-spec), 0 6px 16px -6px var(--lb-accent-glow);
  }
  .lb-mm-sel .lb-mm-n, .lb-mm-sel.lb-mm-today .lb-mm-n { color: var(--lb-on-accent); font-weight: 700; }
  .lb-mm-bar { position: relative; display: block; height: 3px; margin: 0 2px; overflow: hidden; border-radius: var(--lb-r-pill); background: var(--lb-fill-2); }
  /* each date's capacity: a tiny tube of the liquid gradient (GLASS.md §10.3; a CSS fill, not LbLiquid: 42 of them) */
  .lb-mm-bar b { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); background: var(--lb-liquid); box-shadow: 0 0 4px var(--lb-liquid-glow); }
  .lb-mm-sel .lb-mm-bar { background: var(--lb-spec-2); }
  .lb-mm-sel .lb-mm-bar b { background: var(--lb-on-accent); box-shadow: none; }
  /* course: over capacity (§2.3) */
  .lb-mm-bar.lb-mm-over { background: var(--lb-course-t); }
  .lb-mm-bar.lb-mm-over b { background: var(--lb-course); box-shadow: 0 0 4px var(--lb-course-glow); }
</style>
