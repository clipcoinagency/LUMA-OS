<script lang="ts">
  // The last 30 stripes of the Year Ribbon (DESIGN §5.26 "After closing"): one vertical stripe per day, midnight at
  // the top, 00–06 at ¼ scale. When `print` is set the closed day's stripe prints into it from top to bottom
  // (--lb-d-print, steps(12); appears printed under reduced motion).
  import type { DateKey } from '../types';
  import { addDays, eachDay } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { CELL, compressedPos, ribbonCells, type RibbonSpan } from '../logic/ribbon';
  import { dayNum, fmtDayShort, monthShort } from '../logic/time';
  import { dialData } from '../dial/data';
  import { stripeRuns } from './close';

  let { end, mark, print = false, height = 120 }: { end: DateKey; mark: DateKey; print?: boolean; height?: number } = $props();
  let w = $state(328);
  const DAYS = 30;
  const from = $derived(addDays(end, -(DAYS - 1)));
  const AX = 24;

  const spans = $derived.by<RibbonSpan[]>(() => {
    const out: RibbonSpan[] = [];
    for (const d of eachDay(from, end)) {
      const day = meridian.day(d);
      if (day.isFuture) continue;
      const rh = meridian.rhythmOn(d);
      const data = dialData(day, meridian.snapshotOn(d), { wake: rh?.sleepEnd ?? null, bed: meridian.rhythmOn(addDays(d, 1))?.sleepStart ?? null }, meridian.nowMin);
      for (const s of data.lived) out.push({ date: d, start: s.start, end: s.end, area: s.area });
      for (const s of data.sleep) out.push({ date: d, start: s.start, end: s.end, area: 'sleep' });
    }
    return out;
  });
  const grid = $derived(ribbonCells(from, end, spans));
  const uid = $props.id();
  /** day indexes (0 = from) with any lived span; the rest show the unsurveyed dots (§3.6) */
  const lived = $derived(new Set(spans.filter((s) => s.area !== 'sleep').map((s) => Math.round((new Date(s.date).getTime() - new Date(from).getTime()) / 86_400_000))));
  const sw = $derived(Math.max(4, (w - AX) / DAYS));
  const y = (q: number) => compressedPos(q * 15) * height;
  const markIdx = $derived(Math.round((new Date(mark).getTime() - new Date(from).getTime()) / 86_400_000));
  const CODE_CLASS: Record<number, string> = { [CELL.work]: 'lb-a-work', [CELL.body]: 'lb-a-body', [CELL.money]: 'lb-a-money', [CELL.home]: 'lb-a-home', [CELL.mind]: 'lb-a-mind', [CELL.buffer]: 'lb-a-buffer', [CELL.sleep]: 'lb-mr-sleep' };
  const cls = (code: number): string => CODE_CLASS[code] ?? '';
</script>

<figure class="lb-mr" bind:clientWidth={w}>
  <svg width={w} height={height + 18} viewBox="0 0 {w} {height + 18}" role="img" aria-label="The last 30 days as ribbon stripes, ending {fmtDayShort(end)}. {lived.size} of {DAYS} days have lived time.">
    <defs><pattern id="{uid}-u" patternUnits="userSpaceOnUse" width="6" height="6"><circle class="lb-mr-dot" cx="3" cy="3" r=".7" /></pattern></defs>
    <rect class="lb-mr-bg" x={AX} y="0" width={Math.max(0, w - AX)} height={height} />
    <!-- 00–06 is drawn at ¼ scale, so its label would collide with 06: label 06 / 12 / 18 / 24 only -->
    {#each [6, 12, 18, 24] as h (h)}
      <text class="lb-mr-ax" x={AX - 4} y={compressedPos(h * 60) * height} text-anchor="end" dominant-baseline={h === 24 ? 'auto' : 'central'}>{String(h).padStart(2, '0')}</text>
    {/each}
    <line class="lb-mr-noon" x1={AX} y1={compressedPos(720) * height} x2={w} y2={compressedPos(720) * height} />
    {#each Array.from({ length: grid.days }, (_, i) => i) as i (i)}
      <g class:lb-mr-mark={i === markIdx}>
        {#if !lived.has(i)}<rect class="lb-mr-none" x={AX + i * sw} y="0" width={sw} height={height} style="fill:url(#{uid}-u)" />{/if}
        {#each stripeRuns(grid.cells, i) as r (r.q0)}
          <rect class="lb-mr-cell {cls(r.code)}" x={AX + i * sw} y={y(r.q0)} width={sw + 0.2} height={Math.max(0.5, y(r.q1) - y(r.q0))} />
        {/each}
        {#if i === markIdx && print}
          <rect class="lb-mr-cover" x={AX + i * sw - 0.5} y="0" width={sw + 1} height={height} />
        {/if}
      </g>
    {/each}
    {#if markIdx >= 0 && markIdx < DAYS}
      <rect class="lb-mr-frame" x={AX + markIdx * sw - 0.5} y="-0.5" width={sw + 1} height={height + 1} />
    {/if}
    <text class="lb-mr-ax" x={AX} y={height + 14}>{dayNum(from)} {monthShort(from)}</text>
    <text class="lb-mr-ax" x={w} y={height + 14} text-anchor="end">{dayNum(end)} {monthShort(end)}</text>
  </svg>
</figure>

<style>
  .lb-mr { margin: 0; width: 100%; }
  .lb-mr svg { display: block; overflow: visible; }
  .lb-mr-bg { fill: var(--lb-sheet); stroke: var(--lb-rule); stroke-width: 1px; }
  .lb-mr-ax { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  .lb-mr-dot { fill: var(--lb-ink-4); }
  @media (max-width: 767px) { .lb-mr-ax { font-size: 12px; } }
  .lb-mr-noon { stroke: var(--lb-ink-4); stroke-width: 1px; stroke-dasharray: 1 2; }
  .lb-mr-cell { fill: var(--a); stroke: none; }
  .lb-mr-cell.lb-mr-sleep { fill: var(--lb-sleep); }
  .lb-mr-frame { fill: none; stroke: var(--lb-ink); stroke-width: 1px; }
  /* the stripe prints from top to bottom: a sheet-coloured cover shrinks downward in 12 steps */
  .lb-mr-cover {
    fill: var(--lb-sheet); transform-box: fill-box; transform-origin: 50% 100%; transform: scaleY(0);
    animation: lb-mr-print var(--lb-d-print) steps(12, end) both;
  }
  @keyframes lb-mr-print { from { transform: scaleY(1); } to { transform: scaleY(0); } }
</style>
