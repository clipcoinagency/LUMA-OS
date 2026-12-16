<script lang="ts">
  // The learned energy curve (DESIGN §1 rule 5, §5.5) as a soft glowing wave (GLASS.md §10.4): LbWave draws the warm
  // gradient body and its glowing crest; each hourly level keeps a short plateau so the curve rests on every level and
  // rolls smoothly between them (the same recipe as the Today Day Strip). On top, in one SVG: the hour axis, "peak" and
  // "dip" named on small white glass pills, the day's taps as ink beads sitting on the crest, and "now" as a course
  // line with a ringed, glowing dot.
  import type { EnergySample } from '../types';
  import type { Curve } from '../logic/energy';
  import { energySteps, peakAndDip } from '../logic/energy';
  import { hm } from '../logic/time';
  import LbWave from '../ui/LbWave.svelte';

  let { curve, wake, sleep, taps = [], nowMin = null, height = 96 }: {
    curve: Curve; wake: number; sleep: number; taps?: EnergySample[]; nowMin?: number | null; height?: number;
  } = $props();
  let w = $state(600);
  const from = $derived(Math.floor(wake / 60) * 60), to = $derived(Math.min(1440, Math.ceil(sleep / 60) * 60));
  const AX = 18;                                   // axis band at the bottom
  const TOP = 28;                                  // headroom above the plot: the peak pill stands 14px above the crest, never on a tap dot
  const plotH = $derived(height - AX);
  const span = $derived(Math.max(1, to - from));
  const x = (m: number) => ((m - from) / span) * w;
  /** where the crest sits (px) for a level: LbWave pads 6 of its 100 units top and bottom */
  const y = (lv: number) => ((6 + (1 - lv / 5) * 88) / 100) * plotH;
  const steps = $derived(energySteps(curve, from, to));
  const pd = $derived(peakAndDip(curve, from, to));
  /** plateau points at 22% and 78% of a wide step (its middle on a narrow one); the ends pin to the edges */
  const pts = $derived.by(() => {
    const out: [number, number][] = [];
    const n = (m: number) => Math.max(0, Math.min(1, (m - from) / span));
    steps.forEach((st, i) => {
      const lv = Math.max(0, Math.min(1, st.level / 5));
      if (i === 0) out.push([n(st.start), lv]);
      if (x(st.end) - x(st.start) > 54) out.push([n(st.start + (st.end - st.start) * 0.22), lv], [n(st.start + (st.end - st.start) * 0.78), lv]);
      else out.push([n((st.start + st.end) / 2), lv]);
      if (i === steps.length - 1) out.push([n(st.end), lv]);
    });
    return out.filter((p, i) => i === 0 || p[0] > out[i - 1]![0] + 1e-4);
  });
  const hours = $derived(Array.from({ length: Math.floor((to - from) / 60) + 1 }, (_, i) => from + i * 60));
  const visTaps = $derived(taps.filter((t) => t.at >= from && t.at <= to));
  const nowX = $derived(nowMin !== null && nowMin >= from && nowMin <= to ? x(nowMin) : null);
  /** a pill centred on its span, kept inside the plot and at least 6px clear of the now needle */
  const chip = (s: { start: number; end: number }, text: string) => {
    const cx = (x(s.start) + x(s.end)) / 2, tw = text.length * (w < 560 ? 6.8 : 5.8) + 14;
    let px = Math.min(w - tw, Math.max(0, cx - tw / 2));
    if (nowX !== null && px < nowX + 6 && px + tw > nowX - 6) px = nowX + 6 + tw <= w ? nowX + 6 : Math.max(0, nowX - 6 - tw);
    return { x: px, w: tw, text };
  };
  const pk = $derived(chip(pd.peak, 'peak'));
</script>

<div class="lb-er" bind:clientWidth={w} style="height:{height + TOP}px">
  <div class="lb-er-wave" style="top:{TOP}px;height:{plotH}px" aria-hidden="true">{#key pts.map((p) => p.join(',')).join(' ')}<LbWave points={pts} />{/key}</div>
  <svg width={w} height={height + TOP} viewBox="0 0 {w} {height + TOP}" aria-hidden="true" focusable="false">
    <g transform="translate(0 {TOP})">
    <line class="lb-er-base" x1="0" y1={plotH} x2={w} y2={plotH} />
    {#each hours as h (h)}
      <line class="lb-er-tick" x1={x(h)} y1={plotH + 2} x2={x(h)} y2={plotH + (h % 180 === 0 ? 6 : 4)} />
      {#if h % 180 === 0 && h < to}<text class="lb-er-hr" x={x(h) + 2} y={height - 1}>{String(h / 60).padStart(2, '0')}</text>{/if}
    {/each}
    {#if nowX !== null}
      <line class="lb-er-now" x1={nowX} y1="4" x2={nowX} y2={plotH} />
      <circle class="lb-er-nowdot" cx={nowX} cy="4" r="3.5" />
    {/if}
    <g class="lb-er-pill">
      <rect class="lb-er-chip" x={pk.x} y={Math.max(2 - TOP, y(pd.peak.level) - 30)} width={pk.w} height="16" rx="8" />
      <text class="lb-er-lab" x={pk.x + 7} y={Math.max(2 - TOP, y(pd.peak.level) - 30) + 11.5}>{pk.text}</text>
    </g>
    {#if pd.dip}
      {@const dp = chip(pd.dip, 'dip · keep it light')}
      {@const dy = plotH - y(pd.dip.level) >= 34 ? y(pd.dip.level) + 14 : Math.max(2 - TOP, y(pd.dip.level) - 30)}
      <g class="lb-er-pill">
        <rect class="lb-er-chip" x={dp.x} y={dy} width={dp.w} height="16" rx="8" />
        <text class="lb-er-lab" x={dp.x + 7} y={dy + 11.5}>{dp.text}</text>
      </g>
    {/if}
    {#each visTaps as t, i (i)}
      <circle class="lb-er-tap" cx={x(t.at)} cy={y(t.level)} r="4.5"><title>Tap {t.level} at {hm(t.at)}</title></circle>
    {/each}
    </g>
  </svg>
</div>

<style>
  .lb-er { position: relative; width: 100%; }
  .lb-er-wave { position: absolute; left: 0; right: 0; top: 0; }
  .lb-er svg { position: relative; display: block; overflow: visible; }
  .lb-er-base { stroke: var(--lb-edge-3); stroke-width: 1px; }
  .lb-er-tick { stroke: var(--lb-edge-3); stroke-width: 1px; stroke-linecap: round; }
  .lb-er-hr { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  /* peak / dip: small solid glass pills with a warm rim (solid so the label stays AA over the wave) */
  .lb-er-pill { filter: drop-shadow(0 2px 6px var(--lb-wave-glow)); }
  .lb-er-chip { fill: var(--lb-glass-solid); stroke: var(--lb-relief-edge); stroke-width: .75px; }
  .lb-er-lab { fill: var(--lb-relief-ink); font: 600 10.5px var(--lb-f-ui); }
  /* now: the one signal colour (§2.3), a course line with a ringed, glowing dot (§6 "now needle") */
  .lb-er-now { stroke: var(--lb-course); stroke-width: 2px; stroke-linecap: round; filter: drop-shadow(0 0 4px var(--lb-course-glow)); }
  .lb-er-nowdot { fill: var(--lb-course); stroke: var(--lb-course-t); stroke-width: 4px; paint-order: stroke; }
  /* taps: ink beads on the crest, ringed in white glass */
  .lb-er-tap { fill: var(--lb-ink); stroke: var(--lb-glass-thumb); stroke-width: 2px; paint-order: stroke; filter: drop-shadow(0 1px 3px var(--lb-wave-glow)); }
  @media (max-width: 767px) { .lb-er-hr { font-size: 12px; } .lb-er-lab { font-size: 12px; } }
</style>
