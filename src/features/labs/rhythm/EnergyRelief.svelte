<script lang="ts">
  // The learned energy curve as relief (DESIGN §1 rule 5, §5.5): stepped warm bands like contour shading, never a line
  // chart. Each step's height = level × unit, filled with that level's relief colour, a 1px relief-edge along the top.
  // The day's taps sit on it as small ink dots. "peak" and "dip" labels on white glass pills (GLASS.md §9.7).
  import type { EnergySample } from '../types';
  import type { Curve } from '../logic/energy';
  import { energySteps, peakAndDip } from '../logic/energy';
  import { hm } from '../logic/time';

  let { curve, wake, sleep, taps = [], nowMin = null, height = 96 }: {
    curve: Curve; wake: number; sleep: number; taps?: EnergySample[]; nowMin?: number | null; height?: number;
  } = $props();
  let w = $state(600);
  const from = $derived(Math.floor(wake / 60) * 60), to = $derived(Math.min(1440, Math.ceil(sleep / 60) * 60));
  const AX = 18;                                   // axis band at the bottom
  const plotH = $derived(height - AX);
  const unit = $derived((plotH - 14) / 5);
  const x = (m: number) => ((m - from) / Math.max(1, to - from)) * w;
  const y = (lv: number) => plotH - lv * unit;
  const steps = $derived(energySteps(curve, from, to));
  const pd = $derived(peakAndDip(curve, from, to));
  const edge = $derived(steps.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(s.start)} ${y(s.level)}H${x(s.end)}`).join(''));
  const hours = $derived(Array.from({ length: Math.floor((to - from) / 60) + 1 }, (_, i) => from + i * 60));
  const visTaps = $derived(taps.filter((t) => t.at >= from && t.at <= to));
  const chip = (s: { start: number; end: number }, text: string) => {
    const cx = (x(s.start) + x(s.end)) / 2, tw = text.length * 5.8 + 12;
    return { x: Math.min(w - tw, Math.max(0, cx - tw / 2)), w: tw, text };
  };
  const pk = $derived(chip(pd.peak, 'peak'));
</script>

<div class="lb-er" bind:clientWidth={w}>
  <svg width={w} height={height} viewBox="0 0 {w} {height}" aria-hidden="true" focusable="false">
    {#each steps as s, i (i)}
      <rect class="lb-er-band lb-er-l{s.level}" x={x(s.start)} y={y(s.level)} width={Math.max(0, x(s.end) - x(s.start))} height={plotH - y(s.level)} />
    {/each}
    <path class="lb-er-edge" d={edge} />
    <line class="lb-er-base" x1="0" y1={plotH} x2={w} y2={plotH} />
    {#each hours as h (h)}
      <line class="lb-er-tick" x1={x(h)} y1={plotH} x2={x(h)} y2={plotH + (h % 180 === 0 ? 6 : 3)} />
      {#if h % 180 === 0 && h < to}<text class="lb-er-hr" x={x(h) + 2} y={height - 1}>{String(h / 60).padStart(2, '0')}</text>{/if}
    {/each}
    <rect class="lb-er-chip" x={pk.x} y={y(pd.peak.level) - 16} width={pk.w} height="14" rx="7" />
    <text class="lb-er-lab" x={pk.x + 6} y={y(pd.peak.level) - 5}>{pk.text}</text>
    {#if pd.dip}
      {@const dp = chip(pd.dip, 'dip · keep it light')}
      <rect class="lb-er-chip" x={dp.x} y={y(pd.dip.level) - 16} width={dp.w} height="14" rx="7" />
      <text class="lb-er-lab" x={dp.x + 6} y={y(pd.dip.level) - 5}>{dp.text}</text>
    {/if}
    {#if nowMin !== null && nowMin >= from && nowMin <= to}
      <line class="lb-er-now" x1={x(nowMin)} y1="0" x2={x(nowMin)} y2={plotH} />
    {/if}
    {#each visTaps as t, i (i)}
      <rect class="lb-er-tap" x={x(t.at) - 4} y={y(t.level) - 4} width="8" height="8" rx="4"><title>Tap {t.level} at {hm(t.at)}</title></rect>
    {/each}
  </svg>
</div>

<style>
  .lb-er { width: 100%; }
  .lb-er svg { display: block; overflow: visible; }
  .lb-er-band { stroke: none; }
  .lb-er-l1 { fill: var(--lb-relief-1); }
  .lb-er-l2 { fill: var(--lb-relief-2); }
  .lb-er-l3 { fill: var(--lb-relief-3); }
  .lb-er-l4 { fill: var(--lb-relief-4); }
  .lb-er-l5 { fill: var(--lb-relief-5); }
  .lb-er-edge { fill: none; stroke: var(--lb-relief-edge); stroke-width: 1.5px; stroke-linejoin: round; stroke-linecap: round; }
  .lb-er-base { stroke: var(--lb-edge-3); stroke-width: 1px; }
  .lb-er-tick { stroke: var(--lb-edge-3); stroke-width: 1px; stroke-linecap: round; }
  .lb-er-hr { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  .lb-er-chip { fill: var(--lb-glass-thumb); stroke: var(--lb-relief-edge); stroke-width: .75px; }
  .lb-er-lab { fill: var(--lb-relief-ink); font: 600 10.5px var(--lb-f-ui); }
  /* now: the one signal colour (§2.3) */
  .lb-er-now { stroke: var(--lb-course); stroke-width: 2px; stroke-linecap: round; }
  .lb-er-tap { fill: var(--lb-ink); stroke: var(--lb-glass-thumb); stroke-width: 1.5px; }
</style>
