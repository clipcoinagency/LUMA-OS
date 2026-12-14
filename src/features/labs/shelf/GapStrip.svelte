<script lang="ts">
  // "Today's gaps" (DESIGN §5.15): a mini Day Strip, 40 high — a 16-high row of lived (printed) and ahead (drawn)
  // blocks over the waking window, and under it the free gaps as boxes. Clicking a gap that fits places the item at
  // the gap's start. Gaps too short for the item are drawn dotted and can't be pressed. The strip is an image; the
  // gap buttons carry the full text ("17:00 to 17:45, 45 minutes free").
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { fmtDur, hm } from '../logic/time';

  let { date, dur, onpick, label = "Today's gaps" }: {
    date: DateKey;
    /** minutes the item needs */
    dur: number;
    onpick: (start: number) => void;
    label?: string;
  } = $props();

  const day = $derived(meridian.day(date));
  const lo = $derived(Math.min(meridian.prefs.wakeMin, ...day.blocks.map((b) => b.start)));
  const hi = $derived(Math.max(meridian.prefs.sleepMin, ...day.blocks.map((b) => b.end)));
  const pct = (m: number) => `${((Math.max(lo, Math.min(hi, m)) - lo) / Math.max(1, hi - lo)) * 100}%`;
  const wid = (a: number, b: number) => `${((Math.min(hi, b) - Math.max(lo, a)) / Math.max(1, hi - lo)) * 100}%`;
  const ticks = $derived.by(() => {
    const out: number[] = [];
    for (let h = Math.ceil(lo / 180) * 3; h * 60 <= hi; h += 3) out.push(h * 60);
    return out;
  });
  // the strip's width in px: a gap shows its label only when the label fits inside its box (the button keeps the full
  // text as its accessible name and title either way)
  let w = $state(0);
  const labelFits = (g: { start: number; end: number }, text: string) => ((Math.min(hi, g.end) - Math.max(lo, g.start)) / Math.max(1, hi - lo)) * w >= text.length * 6 + 8;
  const showNow = $derived(date === meridian.today && meridian.nowMin > lo && meridian.nowMin < hi);
</script>

<div class="lb-gs" role="group" aria-label={label} bind:clientWidth={w}>
  <div class="lb-gs-track" aria-hidden="true">
    {#each day.blocks as b (b.item.id)}
      <i class="lb-gs-b lb-a-{b.item.area}" class:lb-gs-lived={b.state === 'lived' || b.state === 'running'} class:lb-gs-flex={b.state === 'ahead-flexible'}
        class:lb-gs-buf={b.state === 'buffer'} style="left:{pct(b.start)};width:{wid(b.start, b.end)}"></i>
    {/each}
    {#if showNow}<i class="lb-gs-now" style="left:{pct(meridian.nowMin)}"></i>{/if}
  </div>
  <div class="lb-gs-gaps">
    {#each day.gaps as g (g.start)}
      {@const fits = g.min >= dur}
      <button type="button" class="lb-gs-gap" class:lb-gs-short={!fits} style="left:{pct(g.start)};width:{wid(g.start, g.end)}"
        aria-disabled={!fits || undefined} title="{hm(g.start)}–{hm(g.end)} · {fmtDur(g.min)} free{fits ? '' : ' · too short'}"
        aria-label="{hm(g.start)} to {hm(g.end)}, {fmtDur(g.min)} free{fits ? `. Place here` : ', too short'}"
        onclick={() => { if (fits) onpick(g.start); }}>
        {#if labelFits(g, fmtDur(g.min))}<span>{fmtDur(g.min)}</span>{/if}
      </button>
    {:else}
      <p class="lb-gs-none">No free gap {date === meridian.today ? 'left today' : 'that day'}.</p>
    {/each}
  </div>
  <div class="lb-gs-axis" aria-hidden="true">
    {#each ticks as t (t)}<span style="left:{pct(t)}">{hm(t).slice(0, 2)}</span>{/each}
  </div>
</div>

<style>
  .lb-gs { position: relative; }
  .lb-gs-track { position: relative; height: 16px; border-bottom: 1px solid var(--lb-rule); background: var(--lb-sheet); }
  .lb-gs-b { position: absolute; top: 1px; bottom: 1px; display: block; box-sizing: border-box; background: var(--lb-sheet); border: 1px solid var(--a); }
  .lb-gs-flex { border-style: dashed; }
  .lb-gs-lived { background: var(--a); }
  .lb-gs-buf { border: 1px solid var(--lb-a-buf); background: repeating-linear-gradient(135deg, var(--lb-a-buf) 0 1px, transparent 1px 5px); }
  /* course: "now" (§2.3) */
  .lb-gs-now { position: absolute; top: -2px; bottom: -2px; width: 0; border-left: 1.5px solid var(--lb-course); }
  .lb-gs-gaps { position: relative; height: 24px; }
  .lb-gs-gap {
    position: absolute; top: 2px; bottom: 2px; min-width: 18px; margin: 0; padding: 0; display: grid; place-items: center; overflow: hidden;
    border: 1px dashed var(--lb-ink-4); border-radius: 0; box-shadow: none; background: var(--lb-sheet); color: var(--lb-ink-2);
    font: 400 11px/1 var(--lb-f-ui); cursor: pointer; transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-gs-gap:hover { background: var(--lb-page-2); border-color: var(--lb-ink); color: var(--lb-ink); }
  .lb-gs-gap span { white-space: nowrap; padding: 0 2px; }
  .lb-gs-short { border-style: dotted; color: var(--lb-ink-3); cursor: default; background: transparent; }
  .lb-gs-short:hover { background: transparent; border-color: var(--lb-ink-4); color: var(--lb-ink-3); }
  .lb-gs-none { padding: 4px 0; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-gs-axis { position: relative; height: 14px; }
  .lb-gs-axis span { position: absolute; top: 1px; transform: translateX(-50%); font: 400 11px/1.1 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) { .lb-gs-gaps { height: 44px; } .lb-gs-gap { font-size: 12px; } .lb-gs-axis span { font-size: 12px; } }
</style>
