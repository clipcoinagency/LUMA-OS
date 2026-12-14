<script lang="ts">
  // Phone day ticker (DESIGN §6.3 Line): the 7 days of the week, Monday first. Each cell: weekday 12 ink-3, the date
  // 19/300 with a 22px mini Day Dial beside it, a 3px capacity bar (ink-2; course on course-t when over) and a 6px money
  // triangle (▼ bill, ▲ payday). The selected day is an ink cell. Swipe left/right to change day; ←/→ on a cell too.
  import type { DateKey } from '../../types';
  import { addDays } from '../../../../lib/util/dates';
  import { meridian } from '../../data/store.svelte';
  import { fmtDayShort, fmtDur, weekdayShort } from '../../logic/time';
  import DayDial from '../../dial/DayDial.svelte';
  import { swipeDir, tickerWeek } from './geometry';

  let { date, onpick }: { date: DateKey; onpick: (d: DateKey) => void } = $props();
  const week = $derived(tickerWeek(date));
  const money = $derived(meridian.life?.money ?? null);
  const info = (d: DateKey) => {
    const c = meridian.day(d).capacity;
    const bill = money?.billsDue.some((b) => b.date === d) ?? false;
    const pay = money?.income.some((x) => x.date === d) ?? false;
    return { fill: c.capacityMin > 0 ? Math.min(1, c.plannedMin / c.capacityMin) : 0, over: c.over, planned: c.plannedMin, of: c.capacityMin, bill, pay };
  };
  let host: HTMLDivElement | undefined = $state();
  let sw: { x: number; y: number } | null = null;
  function key(e: KeyboardEvent) {
    const s = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    const n = addDays(date, s);
    onpick(n);
    queueMicrotask(() => host?.querySelector<HTMLElement>(`[data-d="${n}"]`)?.focus());
  }
</script>

<div class="lb-tk" bind:this={host} role="tablist" aria-label="Days of the week" tabindex="-1" onkeydown={key}
  onpointerdown={(e) => { if (e.pointerType === 'touch') sw = { x: e.clientX, y: e.clientY }; }}
  onpointerup={(e) => { if (!sw) return; const d = swipeDir(e.clientX - sw.x, e.clientY - sw.y); sw = null; if (d) onpick(addDays(date, d)); }}
  onpointercancel={() => (sw = null)}>
  {#each week as d (d)}
    {@const c = info(d)}
    {@const sel = d === date}
    <button type="button" class="lb-tk-c" class:lb-tk-sel={sel} class:lb-tk-today={d === meridian.today} role="tab" aria-selected={sel} tabindex={sel ? 0 : -1} data-d={d}
      aria-current={d === meridian.today ? 'date' : undefined}
      aria-label="{fmtDayShort(d)}{d === meridian.today ? ', today' : ''}: {fmtDur(c.planned)} of {fmtDur(c.of)}{c.over ? ', over capacity' : ''}{c.bill ? ', a bill is due' : ''}{c.pay ? ', payday' : ''}"
      onclick={() => onpick(d)}>
      <span class="lb-tk-wd">{weekdayShort(d)}</span>
      {#if c.bill || c.pay}<i class="lb-tk-m" class:lb-tk-up={c.pay && !c.bill} aria-hidden="true"></i>{/if}
      <span class="lb-tk-row">
        <span class="lb-tk-n">{Number(d.slice(8, 10))}</span>
        <span class="lb-tk-dial" aria-hidden="true"><DayDial date={d} size={22} inverted={sel} label="" /></span>
      </span>
      <i class="lb-tk-bar" class:lb-tk-over={c.over} aria-hidden="true"><b style="width:{c.over ? 100 : c.fill * 100}%"></b></i>
    </button>
  {/each}
</div>

<style>
  .lb-tk { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-bottom: 1px solid var(--lb-ink); background: var(--lb-page); touch-action: pan-y; outline: none; }
  .lb-tk-c {
    position: relative; display: grid; grid-template-rows: 14px 1fr 3px; row-gap: 3px; height: 68px; margin: 0; padding: 7px 5px 6px; box-sizing: border-box;
    border: 0; border-radius: 0; background: none; box-shadow: none; color: var(--lb-ink); text-align: left; cursor: pointer; min-width: 0;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-tk-c + .lb-tk-c { border-left: 1px solid var(--lb-rule-2); }
  .lb-tk-wd { font: 400 12px/14px var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tk-today .lb-tk-wd { color: var(--lb-ink); font-weight: 600; }
  .lb-tk-row { display: flex; align-items: center; justify-content: space-between; gap: 2px; min-width: 0; }
  .lb-tk-n { font: 300 19px/1 var(--lb-f-ui); }
  .lb-tk-today .lb-tk-n { font-weight: 600; }
  .lb-tk-dial { display: inline-flex; width: 22px; height: 22px; flex: none; }
  .lb-tk-bar { position: relative; display: block; height: 3px; background: var(--lb-rule-2); }
  .lb-tk-bar b { position: absolute; left: 0; top: 0; bottom: 0; background: var(--lb-ink-2); }
  /* course: over capacity (§2.3) */
  .lb-tk-bar.lb-tk-over { background: var(--lb-course-t); }
  .lb-tk-bar.lb-tk-over b { background: var(--lb-course); }
  .lb-tk-m { position: absolute; top: 8px; right: 5px; width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 6px solid var(--lb-a-money); }
  .lb-tk-m.lb-tk-up { border-top: 0; border-bottom: 6px solid var(--lb-a-money); }
  .lb-tk-sel { background: var(--lb-ink); color: var(--lb-on-ink); --lb-focus: var(--lb-on-ink); }
  .lb-tk-sel .lb-tk-wd { color: var(--lb-on-ink); }
  .lb-tk-sel .lb-tk-bar { background: var(--lb-key-on-ink); }
  .lb-tk-sel .lb-tk-bar b { background: var(--lb-sheet); }
  .lb-tk-sel .lb-tk-m { border-top-color: var(--lb-on-ink); }
  .lb-tk-sel .lb-tk-m.lb-tk-up { border-bottom-color: var(--lb-on-ink); }
</style>
