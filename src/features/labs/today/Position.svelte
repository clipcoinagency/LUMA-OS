<script lang="ts">
  // "You are here" (DESIGN §5.3 col 3): the time now, how the day is going, what is running and what's next.
  // On another day's sheet it reads "Surveyed" (past) or "Ahead" (future) instead.
  import type { DateKey } from '../types';
  import type { DayModel } from '../logic/day';
  import { meridian } from '../data/store.svelte';
  import { AREA_LABEL } from '../logic/areas';
  import { fmtDur, hm, minuteOfIsoOn } from '../logic/time';
  import LbLiquid from '../ui/LbLiquid.svelte';
  import LbGlow from '../ui/LbGlow.svelte';
  import { dueNow, serviceQualifier } from './sheet';

  let { date, dm, minute, onstart }: { date: DateKey; dm: DayModel; minute: number; onstart: () => void } = $props();

  const run = $derived(dm.running);
  const timer = $derived(meridian.runningTimer);
  /** a free Meridian timer (no item on the Line) */
  const freeTimer = $derived(!run && timer && dm.isToday ? timer : null);
  /** a planned slot that covers now but hasn't started */
  const due = $derived(!run && dm.isToday ? dueNow(dm.blocks, minute) : null);
  const qualifier = $derived.by(() => {
    if (run) return serviceQualifier(run.drift);
    if (dm.capacity.over) return `over by ${fmtDur(dm.capacity.overMin)}`;
    if (due) return `not started, due since ${hm(due.start)}`;
    return dm.next ? `next stop ${hm(dm.next.start)}` : 'nothing else planned';
  });
  const end = $derived(run ? (run.item.end ?? run.end) : 0);
  const left = $derived(run ? Math.max(0, end - minute) : 0);
  const prog = $derived(run ? Math.min(100, Math.max(0, ((minute - run.start) / Math.max(1, end - run.start)) * 100)) : 0);
  const next = $derived(dm.next && (!run || dm.next.item.id !== run.item.id) ? dm.next : null);
  const firstFixed = $derived(dm.blocks.find((b) => b.state === 'ahead-fixed') ?? dm.blocks[0] ?? null);
</script>

<div class="lb-pos">
  {#if dm.isToday}
    <p class="lb-lab"><svg class="lb-fix" width="13" height="13" viewBox="0 0 13 13" aria-hidden="true"><circle class="lb-halo lb-breathe" cx="6.5" cy="6.5" r="6.5" /><circle cx="6.5" cy="6.5" r="5" /><circle class="lb-dot" cx="6.5" cy="6.5" r="2" /></svg>You are here</p>
    <p class="lb-now"><LbGlow tone="accent" spread={.85}><span class="lb-fig">{hm(minute)}</span></LbGlow><span class="lb-q" class:lb-c={!run && dm.capacity.over}>{qualifier}</span></p>
    {#if run}
      <p class="lb-run lb-a-{run.item.area}"><b>{run.item.title}</b>{#if run.item.context}<span>{' '}· {run.item.context}</span>{:else}<span>{' '}· {AREA_LABEL[run.item.area]}</span>{/if}</p>
      <div class="lb-prog lb-a-{run.item.area}">
        <span>{fmtDur(left)} left</span>
        <span class="lb-pbar" role="progressbar" aria-label="{run.item.title} progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(prog)}><LbLiquid value={prog / 100} thick={8} /></span>
        <span>till {hm(end)}</span>
      </div>
    {:else if freeTimer}
      <p class="lb-run lb-a-{freeTimer.area}"><b>{freeTimer.title}</b><span>{' '}· timer since {hm(minuteOfIsoOn(freeTimer.startedAt, date))}</span></p>
    {:else if due}
      <p class="lb-run lb-a-{due.item.area}"><b>{due.item.title}</b><span>{' '}· planned {hm(due.start)}–{hm(due.end)}</span></p>
      <button type="button" class="lb-start lb-sheen" onclick={onstart}>Start {due.item.title} <span class="lb-k">· Space</span></button>
    {:else}
      <p class="lb-free">{#if next}Free until {hm(next.start)} · {fmtDur(Math.max(0, next.start - minute))}{:else}Free for the rest of the day{/if}</p>
      <button type="button" class="lb-start lb-sheen" onclick={onstart}>Start something <span class="lb-k">· Space</span></button>
    {/if}
    {#if next}<p class="lb-next">Next <b>{next.item.title}</b> at {hm(next.start)}</p>{/if}
  {:else if dm.isPast}
    <p class="lb-lab">Surveyed</p>
    {#if dm.diff.keptPct !== null}
      <p class="lb-now"><span class="lb-fig">{dm.diff.keptPct}%</span><span class="lb-q">of the plan kept</span></p>
    {:else}
      <p class="lb-now"><span class="lb-fig">{fmtDur(dm.capacity.livedMin)}</span><span class="lb-q">lived</span></p>
    {/if}
    <p class="lb-next">{dm.closed ? 'Closed' : 'Not closed'} · {dm.blocks.length} on the sheet · {dm.skippedCount} skipped</p>
    <p class="lb-next"><a href="#/labs/review/{date}">Open the Review ›</a></p>
  {:else}
    <p class="lb-lab">Ahead</p>
    {#if firstFixed}
      <p class="lb-now"><span class="lb-fig">{hm(firstFixed.start)}</span><span class="lb-q">first departure</span></p>
      <p class="lb-next"><b>{firstFixed.item.title}</b></p>
    {:else}
      <p class="lb-now"><span class="lb-fig">{fmtDur(dm.capacity.freeMin)}</span><span class="lb-q">open</span></p>
    {/if}
    <p class="lb-next">{dm.blocks.length} planned · {fmtDur(dm.capacity.plannedMin)} of {fmtDur(dm.capacity.capacityMin)}</p>
    <p class="lb-next"><a href="#/labs/today">Back to today ›</a></p>
  {/if}
</div>

<style>
  /* "You are here" card (GLASS.md §9.5): sits in the hero card the page draws. A breathing course fix, the time as a
     big tabular figure on a soft accent halo, what's running with a liquid progress tube in its area colour, and an
     accent-tint Start capsule that sheens on hover. */
  .lb-pos { min-width: 0; }
  .lb-pos :where(p) { margin: 0; }
  .lb-lab { display: flex; align-items: center; gap: 7px; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  /* course: the position-fix mark is "now" (§2.3) */
  .lb-fix { overflow: visible; }
  .lb-fix circle { fill: var(--lb-course-t); stroke: var(--lb-course); stroke-width: 1.5; }
  .lb-fix .lb-dot { fill: var(--lb-course); stroke: none; }
  .lb-fix .lb-halo { fill: var(--lb-course-glow); stroke: none; }
  .lb-now { display: flex; align-items: baseline; gap: 10px; margin-top: 8px; min-width: 0; }
  .lb-fig { flex: none; font: 650 var(--lb-t-fig-l) var(--lb-f-ui); letter-spacing: var(--lb-track-display); color: var(--lb-ink); font-variant-numeric: tabular-nums; }
  .lb-q { min-width: 0; font: 500 13px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-c { color: var(--lb-course); font-weight: 600; }
  .lb-run { margin-top: 12px; font: 400 13px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-run b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-prog { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; margin-top: 8px; font: 500 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  /* the liquid takes the running item's area colour */
  .lb-pbar { display: block; min-width: 0; --lb-liquid: linear-gradient(90deg, var(--ap), var(--a)); --lb-liquid-glow: var(--ag); --lb-liquid-track: var(--at); }
  .lb-free { margin-top: 12px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-start {
    position: relative; display: inline-flex; align-items: center; gap: 6px; height: 32px; max-width: 100%; margin: 12px 0 0; padding: 0 14px; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-accent-t); box-shadow: inset 0 1px 0 var(--lb-spec-2), inset 0 0 0 1px var(--lb-accent-p), 0 6px 16px -10px var(--lb-accent-glow); color: var(--lb-accent-ink); font: 600 12.5px/1 var(--lb-f-ui);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-hover) var(--lb-ease-spring);
  }
  .lb-start::before { content: ''; flex: none; width: 0; height: 0; border-style: solid; border-width: 4.5px 0 4.5px 7px; border-color: transparent transparent transparent currentColor; }
  .lb-start:hover { background: var(--lb-gloss), var(--lb-accent-p); transform: translateY(var(--lb-lift)); box-shadow: inset 0 1px 0 var(--lb-spec-2), inset 0 0 0 1px var(--lb-accent-p), 0 10px 22px -10px var(--lb-accent-glow); }
  .lb-start:active { transform: scale(var(--lb-press)); }
  .lb-k { font-weight: 500; color: var(--lb-accent-ink); opacity: .75; }
  .lb-next { margin-top: 10px; font: 400 13px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-next b { color: var(--lb-ink); font-weight: 600; }
  .lb-next a { color: var(--lb-accent-ink); font-weight: 500; text-decoration: underline 1px transparent; text-underline-offset: 3px; transition: text-decoration-color var(--lb-d-hover) var(--lb-ease); }
  .lb-next a:hover { text-decoration-color: currentColor; }
</style>
