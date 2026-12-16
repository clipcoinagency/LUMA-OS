<script lang="ts">
  // "Today's gaps" (DESIGN §5.15): a mini Day Strip — an 18-high pill track of lived and ahead blocks
  // over the waking window, and under it the free gaps as accent-tint pills. Clicking a gap that fits places the item at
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
        {#if labelFits(g, fmtDur(g.min))}<span>{fmtDur(g.min)}</span>{:else if fits}<i class="lb-gs-plus" aria-hidden="true"></i>{/if}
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
  /* glass v2 (GLASS.md §6 in miniature): a clear glass tube holding floating glass capsules (lived ones glow softly in
     their area colour), the course "now" needle with its dot, and under it the free gaps as accent glass pills you can
     press. Gaps too short for the item are dotted outlines. */
  .lb-gs { position: relative; }
  .lb-gs-track {
    position: relative; height: 20px; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-fill-1); box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-gs-b {
    position: absolute; top: 3px; bottom: 3px; display: block; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--ae), var(--lb-hi-soft);
  }
  .lb-gs-flex { background: var(--at); border: 1px dashed var(--ae); box-shadow: none; }
  .lb-gs-lived { background: var(--lb-gloss), var(--ap); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--ae), 0 3px 10px -4px var(--ag); }
  .lb-gs-buf { background: var(--lb-fill-2); border: 1px dotted var(--lb-edge-3); box-shadow: none; }
  /* course: "now" (§6) — a 2px needle with a ringed dot on top */
  .lb-gs-now { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-gs-now::before {
    content: ''; position: absolute; top: -3px; left: 50%; width: 7px; height: 7px; margin-left: -3.5px; border-radius: 50%;
    background: var(--lb-course); box-shadow: 0 0 0 3px var(--lb-course-t), 0 0 8px var(--lb-course-glow);
  }
  .lb-gs-gaps { position: relative; height: 30px; }
  .lb-gs-gap {
    position: absolute; top: 4px; bottom: 2px; min-width: 18px; margin: 0; padding: 0; display: grid; place-items: center; overflow: hidden; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-accent-t); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-accent-p);
    color: var(--lb-accent-ink); font: 600 11px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-gs-gap:hover { background: var(--lb-gloss), var(--lb-accent-p); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-accent-glow), 0 4px 12px -4px var(--lb-accent-glow); transform: translateY(var(--lb-lift)); }
  .lb-gs-gap:active { transform: scale(var(--lb-press)); box-shadow: inset 0 0 0 1px var(--lb-accent-glow); }
  .lb-gs-gap span { white-space: nowrap; padding: 0 3px; }
  /* a gap too narrow for its label still says "place here": a small accent plus */
  .lb-gs-plus { position: relative; display: block; width: 8px; height: 8px; opacity: .8; }
  .lb-gs-plus::before, .lb-gs-plus::after { content: ''; position: absolute; border-radius: var(--lb-r-pill); background: currentColor; }
  .lb-gs-plus::before { left: 0; right: 0; top: 3px; height: 2px; }
  .lb-gs-plus::after { top: 0; bottom: 0; left: 3px; width: 2px; }
  .lb-gs-short, .lb-gs-short:hover, .lb-gs-short:active {
    border: 1px dotted var(--lb-ink-4); background: transparent; box-shadow: none; transform: none; color: var(--lb-ink-3); font-weight: 500; cursor: default;
  }
  .lb-gs-none { padding: 6px 0; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-gs-axis { position: relative; height: 14px; }
  .lb-gs-axis span { position: absolute; top: 1px; transform: translateX(-50%); font: 500 10.5px/1.1 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) { .lb-gs-gaps { height: 48px; } .lb-gs-gap { font-size: 12px; } .lb-gs-axis span { font-size: 12px; } }
</style>
