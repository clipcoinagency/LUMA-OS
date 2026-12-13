<script lang="ts">
  // The stacked day bar (DESIGN §5.19): one segment per area, proportional to hours, inside a 1px track that stands for
  // the day's capacity. Lived = solid area colour (pressed on closed days); still planned = area outline. When the day
  // is over capacity, the capacity point is marked with a course tick (the over state is also stated in text nearby).
  import type { Lens } from '../../types';
  import { AREA_LABEL } from '../../logic/areas';
  import { fmtDur } from '../../logic/time';
  import { lensKeeps, type DayBar } from './month';

  let { bar, capacityMin, closed = false, lens = 'time', height = 10 }: {
    bar: DayBar; capacityMin: number; closed?: boolean; lens?: Lens; height?: number;
  } = $props();

  const pct = (m: number) => `${Math.max(0, Math.min(100, (m / bar.scaleMin) * 100))}%`;
  const over = $derived(capacityMin > 0 && bar.livedMin + bar.planMin > capacityMin);
</script>

<span class="lb-bar" style:height="{height}px" aria-hidden="true">
  {#each bar.segs as s, i (i)}
    <span class="lb-seg lb-a-{s.area}" class:lb-lived={s.kind === 'lived'} class:lb-plan={s.kind === 'plan'} class:lb-pressed={closed}
      class:lb-recede={!lensKeeps(lens, s.area)} style:width={pct(s.min)}
      title="{AREA_LABEL[s.area]} · {fmtDur(s.min)} {s.kind === 'lived' ? 'lived' : 'planned'}"></span>
  {/each}
  {#if over}<span class="lb-cap" style:left={pct(capacityMin)}></span>{/if}
</span>

<style>
  .lb-bar { position: relative; display: flex; width: 100%; box-shadow: inset 0 0 0 1px var(--lb-rule); overflow: hidden; }
  .lb-seg { flex: none; height: 100%; }
  .lb-seg + .lb-seg { border-left: 1px solid var(--lb-sheet); }
  .lb-lived { background: var(--a); }
  .lb-lived.lb-pressed { background: var(--ap); box-shadow: inset 0 -2px 0 var(--a); }
  .lb-plan { box-shadow: inset 0 0 0 1px var(--a); }
  .lb-lived.lb-recede { background: var(--lb-rule); box-shadow: none; }
  .lb-plan.lb-recede { box-shadow: inset 0 0 0 1px var(--lb-ink-4); }
  /* the capacity point on an over day (magenta: over capacity) */
  .lb-cap { position: absolute; top: -1px; bottom: -1px; width: 2px; margin-left: -1px; background: var(--lb-course); }
</style>
