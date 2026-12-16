<script lang="ts">
  // Phone day ticker (DESIGN §6.3 Line, GLASS.md §9.7): the 7 days of the week, Monday first. Each cell: weekday 12
  // ink-3, the date 18 with an 18px mini Day Dial beside it, a rounded capacity pill (accent; course when over) and a
  // money mark (▼ bill, ▲ payday). The selected day is a white glass tile; today's date is accent. Swipe left/right to
  // change day; ←/→ on a cell too.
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
        <span class="lb-tk-dial" aria-hidden="true"><DayDial date={d} size={18} label="" /></span>
      </span>
      <i class="lb-tk-bar" class:lb-tk-over={c.over} aria-hidden="true"><b style="width:{c.over ? 100 : c.fill * 100}%"></b></i>
    </button>
  {/each}
</div>

<style>
  .lb-tk {
    display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; padding: 6px 6px 7px; border-bottom: 1px solid var(--lb-rule-2);
    touch-action: pan-y; outline: none;
  }
  .lb-tk-c {
    position: relative; display: grid; grid-template-rows: 14px 1fr 5px; row-gap: 3px; height: 66px; margin: 0; padding: 7px 4px 7px 5px; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-md); background: transparent; box-shadow: none; color: var(--lb-ink); text-align: left; cursor: pointer; min-width: 0;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-tk-c:active { transform: scale(var(--lb-press)); }
  .lb-tk-wd { font: 500 12px/14px var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tk-today .lb-tk-wd { color: var(--lb-accent-ink); font-weight: 650; }
  .lb-tk-row { display: flex; align-items: center; justify-content: space-between; gap: 1px; min-width: 0; }
  .lb-tk-n { font: 500 18px/1 var(--lb-f-ui); letter-spacing: -.03em; }
  .lb-tk-today .lb-tk-n { font-weight: 700; color: var(--lb-accent-ink); }
  .lb-tk-dial { display: inline-flex; width: 18px; height: 18px; flex: none; }
  .lb-tk-bar { position: relative; display: block; height: 5px; overflow: hidden; border-radius: var(--lb-r-pill); background: var(--lb-liquid-track); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  /* capacity: a tiny liquid tube (GLASS.md §10.3; CSS, seven of them) */
  .lb-tk-bar b { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); background: var(--lb-liquid); box-shadow: inset 0 1px 0 var(--lb-liquid-hi), 0 0 6px var(--lb-liquid-glow); }
  /* course: over capacity (§2.3) */
  .lb-tk-bar.lb-tk-over { background: var(--lb-course-t); }
  .lb-tk-bar.lb-tk-over b { background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-tk-m { position: absolute; top: 10px; right: 5px; width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 6px solid var(--lb-a-money); }
  .lb-tk-m.lb-tk-up { border-top: 0; border-bottom: 6px solid var(--lb-a-money); }
  /* the selected day: a white glass tile */
  .lb-tk-sel { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1), 0 4px 14px -6px var(--lb-iris-glow); }
  .lb-tk-sel .lb-tk-wd { color: var(--lb-ink); }
  .lb-tk-sel.lb-tk-today .lb-tk-wd { color: var(--lb-accent-ink); }
</style>
