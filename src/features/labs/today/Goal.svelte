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
  .lb-goal { min-width: 0; }
  .lb-goal :where(p) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; }
  .lb-fh b { font: 600 var(--lb-t-h) var(--lb-f-ui); color: var(--lb-ink); }
  .lb-fh span { font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); white-space: nowrap; }
  .lb-t { font: 600 14px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-m { margin-top: 2px; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-bar { position: relative; height: 8px; margin-top: 12px; border: 1px solid var(--a); box-sizing: content-box; background: var(--lb-sheet); }
  .lb-fill { position: absolute; left: 0; top: 0; bottom: 0; background: var(--a); }
  .lb-ticks { position: absolute; inset: 0; display: flex; justify-content: space-evenly; pointer-events: none; }
  .lb-ticks i { width: 1px; background: var(--lb-rule-2); mix-blend-mode: normal; opacity: .9; }
  .lb-next { display: flex; justify-content: space-between; gap: 10px; margin-top: 12px; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-next > span:first-child { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-next b { color: var(--lb-ink); font-weight: 600; }
  .lb-on { flex: none; font-size: 11px; color: var(--lb-ink-3); }
  .lb-empty { font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  .lb-empty a { color: var(--lb-ink); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
</style>
