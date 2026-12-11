<script lang="ts">
  // Four 90-day quarters side by side: a focus line for each, and the goals whose deadline falls inside it with their
  // honest pace. The current quarter is lit and shows how much of it has gone; past quarters step back.
  import { Plus } from '@lucide/svelte';
  import Badge from '../../lib/ui/Badge.svelte';
  import ProgressBar from '../../lib/ui/ProgressBar.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { router } from '../../lib/router.svelte';
  import { goalFraction, goalPace, type Pace } from '../../lib/domain/goals';
  import { diffDays, formatDateKey } from '../../lib/util/dates';
  import { FOCUS_MAX, QUARTER_IDS, currentQuarter, quarterRange, type YearPlan } from '../../lib/domain/year';
  import type { Goal } from '../../lib/db/schema';

  interface Props { year: number; plan: YearPlan; goals: Goal[]; goalsOn: boolean; onsave: (patch: Partial<YearPlan>) => void }
  let { year, plan, goals, goalsOn, onsave }: Props = $props();

  const locale = $derived(app.settings?.locale ?? undefined);
  const now = $derived(currentQuarter(year, clock.today));
  const PACE: Record<Pace, { label: string; tone: 'success' | 'warning' | 'danger' | 'accent' } | null> = {
    done: { label: 'Done', tone: 'success' }, ahead: { label: 'Ahead', tone: 'success' }, 'on-track': { label: 'On track', tone: 'accent' },
    behind: { label: 'Behind', tone: 'warning' }, overdue: { label: 'Past deadline', tone: 'danger' }, 'no-deadline': null,
  };
  const live = $derived(goals.filter((g) => g.status !== 'archived'));
  const quarters = $derived(QUARTER_IDS.map((id, i) => {
    const q = (i + 1) as 1 | 2 | 3 | 4;
    const r = quarterRange(year, q);
    const m = (k: string) => formatDateKey(k, { month: 'short' }, locale);
    const elapsed = now === q ? Math.max(0, Math.min(1, (diffDays(r.from, clock.today) + 1) / (diffDays(r.from, r.to) + 1))) : null;
    return {
      id, q, r, label: `${m(r.from)} – ${m(r.to)}`, elapsed,
      past: r.to < clock.today, goals: live.filter((g) => g.deadline && g.deadline >= r.from && g.deadline <= r.to),
    };
  }));
  const undated = $derived(live.filter((g) => !g.deadline && g.status === 'active').length);
  const pct = (g: Goal) => Math.round(goalFraction(g) * 100);
</script>

<section class="qs" aria-labelledby="qs-h">
  <div class="sh">
    <h2 id="qs-h">Four quarters</h2>
    <p class="muted">Ninety days is long enough to matter and short enough to see the end. One focus each.</p>
  </div>
  <ol class="grid gcard">
    {#each quarters as x (x.id)}
      <li class="q" class:now={now === x.q} class:past={x.past} aria-labelledby={`q-${x.id}-h`}>
        <div class="qh">
          <h3 id={`q-${x.id}-h`}><span class="qn">Q{x.q}</span><span class="sr-only"> {year}</span></h3>
          <span class="range">{x.label}</span>
          {#if now === x.q}<span class="pill">Now</span>{:else if x.past}<span class="pill done">Ended</span>{/if}
        </div>
        {#if x.elapsed !== null}
          <div class="time" role="img" aria-label={`${Math.round(x.elapsed * 100)}% of this quarter has passed`}><i style="width:{x.elapsed * 100}%"></i></div>
        {/if}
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
                {@const pace = g.status === 'paused' ? null : PACE[goalPace(g, clock.today)]}
                <li>
                  <button type="button" class="goal" onclick={() => openQuick('goal', { goal: g })} aria-label={`Edit goal ${g.title}, ${pct(g)}% done, due ${formatDateKey(g.deadline!, { day: 'numeric', month: 'long' }, locale)}`}>
                    <span class="gt">{g.title}</span>
                    <span class="gm"><span class="due">{formatDateKey(g.deadline!, { day: 'numeric', month: 'short' }, locale)}</span>{#if g.status === 'paused'}<Badge>Paused</Badge>{:else if pace}<Badge tone={pace.tone}>{pace.label}</Badge>{/if}</span>
                    <ProgressBar value={pct(g)} label={`${g.title} progress`} color="var(--mod-goals)" height={5} />
                  </button>
                </li>
              {/each}
            </ul>
            {#if !x.past}
              <button type="button" class="add" onclick={() => openQuick('goal', { deadline: x.r.to })}><Plus size={15} aria-hidden="true" />Add a goal for Q{x.q}</button>
            {/if}
          {:else if x.past}
            <p class="empty">No goals were due.</p>
          {:else}
            <div class="empty">
              <p>No goals due yet.</p>
              <button type="button" class="add" onclick={() => openQuick('goal', { deadline: x.r.to })}><Plus size={15} aria-hidden="true" />Add a goal for Q{x.q}</button>
            </div>
          {/if}
        {/if}
      </li>
    {/each}
  </ol>
  {#if goalsOn && undated > 0}
    <p class="note">{undated} active goal{undated === 1 ? ' has' : 's have'} no deadline, so {undated === 1 ? 'it isn’t' : 'they aren’t'} placed in a quarter. <button type="button" class="link" onclick={() => router.go({ name: 'module', module: 'goals' })}>Give {undated === 1 ? 'it' : 'them'} a date</button></p>
  {/if}
</section>

<style>
  .qs { margin-bottom: var(--space-8); }
  .sh { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2) var(--space-5); flex-wrap: wrap; margin-bottom: var(--space-4); }
  .sh h2 { margin: 0; font-size: var(--text-xl); }
  .sh p { margin: 0; font-size: var(--text-sm); max-width: 52ch; }
  .grid { --c: var(--mod-goals); list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); overflow: hidden; }
  .q { position: relative; display: grid; align-content: start; gap: var(--space-3); padding: var(--space-5); min-width: 0; box-shadow: -1px -1px 0 0 var(--border); }
  .q.now { background: linear-gradient(180deg, color-mix(in srgb, var(--mod-goals) 12%, transparent), transparent 70%); }
  .q.now::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: var(--mod-goals); }
  .q.past :is(.qn, .range, textarea, .goals) { opacity: .62; }
  .qh { display: flex; align-items: baseline; gap: var(--space-2); flex-wrap: wrap; }
  h3 { margin: 0; line-height: 1; }
  .qn { font: 500 var(--text-3xl) / 1 var(--font-display); letter-spacing: -0.04em; color: var(--text); font-variant-numeric: tabular-nums lining-nums; }
  .now .qn { color: var(--mod-goals); }
  .range { color: var(--text-2); font-size: var(--text-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
  .pill { margin-left: auto; padding: 2px 9px; border-radius: 999px; font: 700 10px/1.6 var(--font-body); letter-spacing: .1em; text-transform: uppercase; color: var(--on-accent); background: var(--mod-goals); }
  .pill.done { color: var(--text-2); background: var(--surface-3); }
  .time { height: 3px; border-radius: 3px; background: color-mix(in srgb, var(--text) 10%, transparent); overflow: hidden; }
  .time i { display: block; height: 100%; background: var(--mod-goals); border-radius: inherit; }
  .focus { display: block; }
  textarea {
    width: 100%; resize: none; border: 1px dashed var(--border-strong); border-radius: var(--radius-md); background: transparent; color: var(--text);
    padding: var(--space-2) var(--space-3); font: 500 var(--text-base) / 1.4 var(--font-display); min-height: 64px;
    transition: border-color var(--dur) var(--ease-out), background-color var(--dur) var(--ease-out);
  }
  textarea:hover { border-color: var(--mod-goals); }
  textarea:focus { outline: none; border-style: solid; border-color: var(--mod-goals); background: var(--surface); box-shadow: var(--focus); }
  textarea::placeholder { color: var(--text-3); font-style: italic; font-weight: 400; }
  .goals { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .goal {
    width: 100%; display: grid; gap: 6px; text-align: left; padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); cursor: pointer;
    border: 1px solid var(--border); background: color-mix(in srgb, var(--surface) 70%, transparent); color: var(--text); min-width: 0;
    transition: border-color var(--dur) var(--ease-out), transform var(--dur-fast) var(--ease-out);
  }
  .goal:hover { border-color: var(--mod-goals); }
  .goal:active { transform: scale(.985); }
  .gt { font-weight: 650; font-size: var(--text-sm); overflow-wrap: anywhere; }
  .gm { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; }
  .due { font: 500 var(--text-xs) var(--font-mono); color: var(--text-2); font-variant-numeric: tabular-nums; }
  /* the one empty-state look on this page: a dashed box, one line, at most one action */
  .empty { margin: 0; display: grid; justify-items: start; gap: var(--space-1); padding: var(--space-3); border: 1px dashed var(--border-strong); border-radius: var(--radius-md); font-size: 13px; line-height: 1.4; color: var(--text-2); }
  .empty p { margin: 0; }
  .empty .add { margin-left: calc(-1 * var(--space-2)); padding: 0 var(--space-2); min-height: 32px; }
  .add {
    justify-self: start; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 var(--space-3); margin-left: calc(-1 * var(--space-3));
    border: 0; border-radius: 999px; background: none; color: color-mix(in srgb, var(--mod-goals) 62%, var(--text)); font-weight: 650; font-size: var(--text-sm); cursor: pointer;
  }
  .add:hover { background: color-mix(in srgb, var(--mod-goals) 12%, transparent); }
  .note { margin: var(--space-3) 0 0; font-size: var(--text-sm); color: var(--text-2); }
  .link { border: 0; background: none; padding: 0; color: var(--accent-ink); font: inherit; font-weight: 650; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

  :global(:root[data-style='almanac']) :is(textarea, .goal, .pill, .time, .empty) { border-radius: 0; }
  :global(:root[data-style='almanac']) .grid { border-radius: 0; }
</style>
