<script lang="ts">
  // Goal (DESIGN §5.8): the active Life OS goal with the nearest deadline — progress in 30 tick divisions, the next
  // milestone, and where it sits on today's Line (if a block has the same name). Read-only.
  import type { DateKey } from '../types';
  import type { DayModel } from '../logic/day';
  import { meridian } from '../data/store.svelte';
  import { hm } from '../logic/time';
  import { goalView } from './sheet';

  let { date, dm }: { date: DateKey; dm: DayModel } = $props();
  // the sample week brings a sample goal (labelled "sample" in its line) when Life OS has no active goal
  const g = $derived(goalView(meridian.life?.goals ?? [], date) ?? meridian.sampleGoal());
  const onLine = $derived.by(() => {
    if (!g) return null;
    const keys = [g.next, g.title].filter((x): x is string => !!x).map((x) => x.toLowerCase());
    return dm.blocks.find((b) => keys.some((k) => b.item.title.toLowerCase().includes(k) || k.includes(b.item.title.toLowerCase()))) ?? null;
  });
</script>

<section class="lb-goal lb-a-mind" aria-labelledby="lb-goal-h">
  <p class="lb-fh"><b id="lb-goal-h">Goal</b>{#if g?.due}<span>{g.due}</span>{/if}</p>
  {#if g}
    <p class="lb-t">{g.title}</p>
    <p class="lb-m">{g.meta}</p>
    <div class="lb-bar" role="progressbar" aria-label="{g.title} progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(g.pct * 100)}>
      <i class="lb-fill" style="width:{g.pct * 100}%"></i>
      <span class="lb-ticks" aria-hidden="true">{#each { length: 29 } as _, i (i)}<i></i>{/each}</span>
    </div>
    {#if g.next}
      <p class="lb-next"><span>Next step: <b>{g.next}</b></span>{#if onLine}<span class="lb-on">on the Line {hm(onLine.start)}</span>{/if}</p>
    {/if}
  {:else}
    <p class="lb-empty">No active goal yet · <a href="#/goals">Open Goals ›</a></p>
  {/if}
</section>

<style>
  /* Goal (GLASS.md §9.7): sits in an L2 card. A rounded pill progress bar in the mind colour with a soft glow; the 30
     divisions are faint specular seams across it. */
  .lb-goal { min-width: 0; }
  .lb-goal :where(p) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; }
  .lb-fh b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-fh span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-t { font: 600 14px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-m { margin-top: 3px; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-bar { position: relative; height: 8px; margin-top: 14px; overflow: hidden; border-radius: var(--lb-r-pill); background: var(--lb-fill-2); box-shadow: inset 0 1px 1px var(--lb-edge-2); }
  .lb-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); background: var(--a); box-shadow: inset 0 1px 0 var(--lb-spec-2), 0 0 10px var(--ag); }
  .lb-ticks { position: absolute; inset: 0; display: flex; justify-content: space-evenly; pointer-events: none; }
  .lb-ticks i { width: 1px; background: var(--lb-spec-2); }
  .lb-next { display: flex; justify-content: space-between; gap: 10px; margin-top: 14px; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-next > span:first-child { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-next b { color: var(--lb-ink); font-weight: 600; }
  .lb-on { flex: none; height: 20px; padding: 0 8px; display: inline-flex; align-items: center; border-radius: var(--lb-r-pill); background: var(--at); color: var(--a); font-size: 11px; font-weight: 600; margin-top: -2px; }
  .lb-empty { font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  .lb-empty a { color: var(--lb-accent-ink); font-weight: 500; text-decoration: underline 1px transparent; text-underline-offset: 3px; transition: text-decoration-color var(--lb-d-hover) var(--lb-ease); }
  .lb-empty a:hover { text-decoration-color: currentColor; }
</style>
