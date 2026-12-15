<script lang="ts">
  // The stacked day bar (DESIGN §5.19): one segment per area, proportional to hours, inside a rounded glass track for
  // the day's capacity. Lived = solid area colour (pressed on closed days); still planned = area tint in an area edge. When the day
  // is over capacity, the capacity point is marked with a glowing course tick (the over state is also stated in text nearby).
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
  /* a rounded glass track (the day's capacity) holding one pill segment per area; no blur (per item) */
  .lb-bar {
    position: relative; display: flex; width: 100%; overflow: hidden; border-radius: var(--lb-r-pill);
    background: var(--lb-fill-2); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-seg { flex: none; height: 100%; transition: background-color var(--lb-d-hover) var(--lb-ease), opacity var(--lb-d-hover) var(--lb-ease); }
  .lb-seg + .lb-seg { border-left: 1px solid var(--lb-glass-thumb); }
  /* lived: the area colour with a soft top specular */
  .lb-lived { background: var(--a); box-shadow: inset 0 1px 0 var(--lb-spec-2); }
  /* closed days: lived reads pressed (lived tint with an area underline) */
  .lb-lived.lb-pressed { background: var(--ap); box-shadow: inset 0 -2px 0 var(--a); }
  /* still planned: the light area tint inside an area edge */
  .lb-plan { background: var(--at); box-shadow: inset 0 0 0 1px var(--ae); }
  .lb-lived.lb-recede { background: var(--lb-fill-3); box-shadow: none; }
  .lb-plan.lb-recede { background: transparent; box-shadow: inset 0 0 0 1px var(--lb-edge-3); }
  /* the capacity point on an over day (course: over capacity) */
  .lb-cap {
    position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; border-radius: var(--lb-r-pill);
    background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow);
  }
</style>
