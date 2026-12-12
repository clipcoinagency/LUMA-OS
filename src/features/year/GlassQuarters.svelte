<script lang="ts">
  // Glass look: four quarters. Each one is a tinted glass slab (its colour, its months, and when it starts or how far in
  // we are) with the focus and the goals due in it written below on paper, each with a thin progress bar.
  import { Plus } from '@lucide/svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { router } from '../../lib/router.svelte';
  import { goalFraction, goalPace, type Pace } from '../../lib/domain/goals';
  import { diffDays, formatDateKey } from '../../lib/util/dates';
  import { FOCUS_MAX, QUARTER_IDS, currentQuarter, quarterRange, type YearPlan } from '../../lib/domain/year';
  import type { Goal } from '../../lib/db/schema';
  import { Q_COLORS } from './glassYear';

  interface Props { year: number; plan: YearPlan; goals: Goal[]; goalsOn: boolean; onsave: (patch: Partial<YearPlan>) => void }
  let { year, plan, goals, goalsOn, onsave }: Props = $props();

  const locale = $derived(app.settings?.locale ?? undefined);
  const now = $derived(currentQuarter(year, clock.today));
  const PACE: Record<Pace, string> = { done: 'Done', ahead: 'Ahead', 'on-track': 'On track', behind: 'Behind', overdue: 'Past its date', 'no-deadline': '' };
  const live = $derived(goals.filter((g) => g.status !== 'archived'));
  const quarters = $derived(QUARTER_IDS.map((id, i) => {
    const q = (i + 1) as 1 | 2 | 3 | 4;
    const r = quarterRange(year, q);
    const m = (k: string) => formatDateKey(k, { month: 'short' }, locale);
    const elapsed = now === q ? Math.max(0, Math.min(1, (diffDays(r.from, clock.today) + 1) / (diffDays(r.from, r.to) + 1))) : null;
    const startsIn = r.from > clock.today ? diffDays(clock.today, r.from) : null;
    return {
      id, q, r, c: Q_COLORS[i]!, label: `${m(r.from)}–${m(r.to)}`, elapsed, startsIn,
      past: r.to < clock.today, goals: live.filter((g) => g.deadline && g.deadline >= r.from && g.deadline <= r.to),
    };
  }));
  // only the next quarter to start carries a "Starts in" badge, so the row reads calmly
  const nextStart = $derived(quarters.find((x) => x.startsIn !== null)?.q ?? null);
  const undated = $derived(live.filter((g) => !g.deadline && g.status === 'active').length);
  const pct = (g: Goal) => Math.round(goalFraction(g) * 100);
</script>

<section class="gq" aria-labelledby="qs-h">
  <div class="sh">
    <h2 id="qs-h">Four quarters</h2>
    <p>Ninety days is long enough to matter and short enough to see the end.</p>
  </div>
  <ol class="cols">
    {#each quarters as x (x.id)}
      <li class="q" class:past={x.past} class:now={now === x.q} style="--c:{x.c}" aria-labelledby={`q-${x.id}-h`}>
        <div class="qslab">
          <h3 id={`q-${x.id}-h`}><span class="qn">Q{x.q}</span><span class="sr-only"> {year}</span></h3>
          <span class="range">{x.label}</span>
          {#if x.elapsed !== null}<em class="badge">Now · {Math.round(x.elapsed * 100)}%</em>
          {:else if x.q === nextStart && x.startsIn !== null}<em class="badge">Starts in {x.startsIn} day{x.startsIn === 1 ? '' : 's'}</em>
          {:else if x.past}<em class="badge quiet">Ended</em>{/if}
          {#if x.elapsed !== null}<i class="lived" style="width:{x.elapsed * 100}%" aria-hidden="true"></i>{/if}
        </div>
        <div class="body">
          <p class="fl" aria-hidden="true"><span class="qdot"></span>Q{x.q} focus</p>
          <label class="focus">
            <span class="sr-only">Focus for Q{x.q} {year}</span>
            <textarea rows="2" maxlength={FOCUS_MAX} placeholder={x.past ? 'What was this quarter about?' : 'This quarter’s one focus…'} value={plan.quarters[x.id]}
              onchange={(e) => { const v = e.currentTarget.value.replace(/\s+/g, ' ').trim(); if (v !== plan.quarters[x.id]) onsave({ quarters: { ...plan.quarters, [x.id]: v } }); }}
              onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); } }}></textarea>
          </label>
          {#if goalsOn}
            {#if x.goals.length}
              <ul class="goals" aria-label={`Goals due in Q${x.q}`}>
                {#each x.goals as g (g.id)}
                  {@const pace = g.status === 'paused' ? 'Paused' : PACE[goalPace(g, clock.today)]}
                  <li>
                    <button type="button" class="goal" onclick={() => openQuick('goal', { goal: g })}
                      aria-label={`Edit goal ${g.title}, ${pct(g)}% done, due ${formatDateKey(g.deadline!, { day: 'numeric', month: 'long' }, locale)}${pace ? `, ${pace}` : ''}`}>
                      <span class="gt">{g.title}</span>
                      <span class="due">{formatDateKey(g.deadline!, { day: 'numeric', month: 'short' }, locale)}</span>
                      <span class="bar" aria-hidden="true"><i style="width:{Math.max(3, pct(g))}%"></i></span>
                    </button>
                  </li>
                {/each}
              </ul>
            {:else if x.past}
              <p class="none">No goals were due.</p>
            {/if}
            {#if !x.past}
              <button type="button" class="add" onclick={() => openQuick('goal', { deadline: x.r.to })}><Plus size={16} aria-hidden="true" />Add a goal<span class="sr-only"> for Q{x.q}</span></button>
            {/if}
          {/if}
        </div>
      </li>
    {/each}
  </ol>
  {#if goalsOn && undated > 0}
    <p class="note">{undated} active goal{undated === 1 ? ' has' : 's have'} no deadline, so {undated === 1 ? 'it isn’t' : 'they aren’t'} placed in a quarter. <button type="button" class="link" onclick={() => router.go({ name: 'module', module: 'goals' })}>Give {undated === 1 ? 'it' : 'them'} a date</button></p>
  {/if}
</section>

<style>
  .gq { margin: var(--space-8) 0 0; container-type: inline-size; }
  .sh { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-2) var(--space-5); flex-wrap: wrap; margin-bottom: 20px; }
  .sh h2 { margin: 0; font: 700 30px/1.1 var(--font-display); letter-spacing: -0.035em; }
  .sh p { margin: 0; font-size: 15px; color: var(--text-3); }
  .cols { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .q { min-width: 0; display: grid; align-content: start; }
  /* the tinted slab: the label sits on a darkened zone of the colour, so white type clears 4.5:1 on every module colour */
  .qslab {
    --cd: color-mix(in oklab, var(--c) 74%, #000);
    position: relative; overflow: hidden; height: 64px; border-radius: 32px; display: flex; align-items: center; gap: 10px; padding: 0 12px 0 22px; color: #fff;
    background: linear-gradient(180deg, rgba(255, 255, 255, .26), rgba(255, 255, 255, 0) 50%),
      linear-gradient(180deg, color-mix(in oklab, var(--c) 92%, #fff), var(--c) 40%, var(--cd));
    box-shadow: inset 0 1.2px 0 rgba(255, 255, 255, .7), inset 0 -2px 0 color-mix(in oklab, var(--c) 62%, #000), 0 18px 28px -16px color-mix(in srgb, var(--c) 85%, transparent);
    text-shadow: 0 1px 2px rgba(0, 0, 0, .28);
  }
  .past .qslab { filter: saturate(.55); opacity: .82; }
  h3 { margin: 0; line-height: 1; }
  .qn { font: 700 22px/1 var(--font-display); letter-spacing: -0.02em; white-space: nowrap; }
  .range { font: 600 12.5px var(--font-mono); white-space: nowrap; }
  .badge {
    margin-left: auto; white-space: nowrap; font: 650 12.5px var(--font-body); font-style: normal; height: 26px; padding: 0 10px; border-radius: 13px; display: inline-flex; align-items: center;
    background: rgba(0, 0, 0, .2); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .45), inset 0 0 0 .5px rgba(255, 255, 255, .25);
  }
  .badge.quiet { background: rgba(0, 0, 0, .18); }
  /* the lived part of the current quarter: a bright groove along the bottom of the slab */
  .lived { position: absolute; left: 22px; bottom: 7px; height: 3px; max-width: calc(100% - 44px); border-radius: 2px; background: rgba(255, 255, 255, .85); }
  .body { padding: 18px 24px 4px; display: grid; align-content: start; gap: 2px; min-width: 0; }
  .q + .q .body { box-shadow: -1px 0 0 0 var(--border); }
  .fl { margin: 0; display: flex; align-items: center; gap: 8px; font: 600 13px var(--font-body); color: var(--text-3); }
  .qdot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 18%, transparent); flex: none; }
  .focus { display: block; margin: 4px 0 8px; }
  textarea {
    width: 100%; resize: none; border: 0; border-radius: 10px; background: transparent; color: var(--text); padding: 4px 6px; margin-left: -6px;
    font: 650 21px/1.2 var(--font-display); letter-spacing: -0.025em; min-height: 58px; field-sizing: content;
    transition: background-color var(--t-fast, 160ms) var(--ease-out), box-shadow var(--t-fast, 160ms) var(--ease-out);
  }
  textarea:hover { background: rgba(14, 21, 48, .035); }
  textarea:focus { outline: none; background: #fff; box-shadow: inset 0 0 0 .5px var(--border-strong), var(--focus); }
  textarea::placeholder { color: var(--text-3); font-weight: 500; }
  .goals { list-style: none; margin: 0; padding: 0; display: grid; }
  .goal {
    width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 2px 10px; text-align: left; cursor: pointer;
    padding: 12px 0 10px; border: 0; border-top: 1px solid var(--border); background: none; color: var(--text); border-radius: 0;
  }
  .goal:hover .gt { text-decoration: underline; text-decoration-color: var(--border-strong); text-underline-offset: 3px; }
  .goal:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
  .gt { font: 500 15px var(--font-body); overflow-wrap: anywhere; }
  .due { font: 500 12px var(--font-mono); color: var(--text-3); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .bar { grid-column: 1 / -1; display: block; height: 6px; border-radius: 3px; margin-top: 6px; background: rgba(14, 21, 48, .08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; background: var(--c); }
  .none { margin: 6px 0 0; font-size: 14px; color: var(--text-3); }
  .add {
    justify-self: start; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 10px; margin: 4px 0 0 -10px; border: 0; border-radius: 999px;
    background: none; color: var(--text-2); font: 600 14px var(--font-body); cursor: pointer;
  }
  .add:hover { background: rgba(14, 21, 48, .05); color: var(--text); }
  .add:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .note { margin: var(--space-4) 0 0; font-size: var(--text-sm); color: var(--text-2); }
  .link { border: 0; background: none; padding: 0; color: var(--accent-ink); font: inherit; font-weight: 650; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  @container (max-width: 900px) {
    .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px 10px; }
    .q:nth-child(odd) .body { box-shadow: none; }
  }
  @container (max-width: 520px) {
    .cols { grid-template-columns: minmax(0, 1fr); gap: 18px; }
    .q .body { box-shadow: none !important; padding: 14px 8px 0; }
    .qslab { height: 56px; }
  }
</style>
