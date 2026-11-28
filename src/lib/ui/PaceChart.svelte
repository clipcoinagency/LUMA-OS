<script lang="ts">
  // Spending through the month against a "safe zone": the straight line you can spend along and still finish
  // the month in the green. Solid = what you have spent, dashed = where the current pace leads.
  interface Props {
    cumulative: number[];          // running total per day, day 1 … today
    safeLine: number[] | null;     // ceiling per day for the whole month
    projection: number | null;     // month-end total at the current pace
    days: number;                  // days in the month
    label: string;
    format: (v: number) => string;
  }
  let { cumulative, safeLine, projection, days, label, format }: Props = $props();

  const W = 600, H = 150, PX = 6, PT = 10, PB = 20;
  const maxV = $derived(Math.max(1, ...(safeLine ?? []), ...cumulative, projection ?? 0) * 1.08);
  const x = (d: number) => PX + ((d - 1) / Math.max(1, days - 1)) * (W - PX * 2);          // d is 1-based
  const y = (v: number) => PT + (1 - v / maxV) * (H - PT - PB);
  const today = $derived(cumulative.length);
  const spentPath = $derived(cumulative.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' '));
  const zonePath = $derived(safeLine ? `M${x(1)},${y(0)} ` + safeLine.map((v, i) => `L${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ') + ` L${x(days)},${y(0)} Z` : '');
  const zoneLine = $derived(safeLine ? safeLine.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ') : '');
  const over = $derived(projection !== null && safeLine !== null && projection > safeLine[safeLine.length - 1]! * 1.05);
  const last = $derived(cumulative[today - 1] ?? 0);
  const ticks = $derived([1, Math.round(days / 3), Math.round((days * 2) / 3), days].filter((d, i, a) => a.indexOf(d) === i));
</script>

<figure class="pace">
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={label} preserveAspectRatio="none">
    {#if safeLine}<path d={zonePath} class="zone" /><path d={zoneLine} class="zline" />{/if}
    {#if projection !== null && today < days}<path d="M{x(today).toFixed(1)},{y(last).toFixed(1)} L{x(days).toFixed(1)},{y(projection).toFixed(1)}" class="proj" class:over />{/if}
    {#if cumulative.length > 1}<path d={spentPath} class="spent" />{/if}
    <circle cx={x(today)} cy={y(last)} r="4.5" class="dot" />
    {#each ticks as d (d)}<text x={x(d)} y={H - 4} class="tick" text-anchor={d === 1 ? 'start' : d === days ? 'end' : 'middle'}>{d}</text>{/each}
  </svg>
  <figcaption class="legend" aria-hidden="true">
    <span><i class="k spent"></i>Spent {format(last)}</span>
    {#if safeLine}<span><i class="k zone"></i>Safe zone</span>{/if}
    {#if projection !== null}<span><i class="k proj" class:over></i>Pace → {format(projection)}</span>{/if}
  </figcaption>
</figure>

<style>
  .pace { margin: 0; }
  svg { width: 100%; height: 150px; display: block; overflow: visible; }
  .zone { fill: color-mix(in srgb, var(--success) 15%, transparent); }
  .zline { fill: none; stroke: var(--success); stroke-width: 1.5; stroke-dasharray: 4 4; opacity: .8; vector-effect: non-scaling-stroke; }
  .spent { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .proj { fill: none; stroke: var(--text-3); stroke-width: 2; stroke-dasharray: 2 5; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .proj.over { stroke: var(--warning); }
  .dot { fill: var(--surface); stroke: var(--accent); stroke-width: 2.5; vector-effect: non-scaling-stroke; }
  .tick { font: 500 10px var(--font-mono); fill: var(--text-3); }
  .legend { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); margin-top: var(--space-2); font-size: var(--text-xs); color: var(--text-2); font-weight: 600; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .k { width: 14px; height: 3px; border-radius: 2px; display: inline-block; }
  .k.spent { background: var(--accent); } .k.zone { height: 8px; background: color-mix(in srgb, var(--success) 35%, transparent); border: 1px dashed var(--success); }
  .k.proj { background: repeating-linear-gradient(90deg, var(--text-3) 0 3px, transparent 3px 7px); } .k.proj.over { background: repeating-linear-gradient(90deg, var(--warning) 0 3px, transparent 3px 7px); }
</style>
