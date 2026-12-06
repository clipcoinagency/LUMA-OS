<script lang="ts">
  // Routines: guided step lists you run with a timer — "Morning reset", "Evening wind-down". Each shows its streak and the last week.
  import { Check, Flame, ListOrdered, Pencil, Play, Plus } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { addDays } from '../../lib/util/dates';
  import { daysLabel, doneOn, isDueOn, listRoutines, PRESETS, runsThisWeek, streak, summary } from '../../lib/domain/routines';
  import { openRunner } from './runner.svelte';
  import { app } from '../../lib/app.svelte';
  import type { Routine } from '../../lib/db/schema';

  let list = $state.raw<Routine[] | null>(null);
  $effect(() => { void changes.version; void listRoutines().then((r) => { list = r; }); });

  const locale = $derived(app.settings?.locale ?? undefined);
  const timeLabel = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)); };
  const week = $derived(Array.from({ length: 7 }, (_, i) => addDays(clock.today, i - 6)));
  const dow = (d: string) => 'SMTWTFS'[new Date(`${d}T12:00:00`).getDay()];
</script>

<header class="ph">
  <span class="ico" aria-hidden="true"><ListOrdered size={24} /></span>
  <div class="t">
    <h1>Routines</h1>
    <p class="muted">Step-by-step sequences with a timer — start the day, wind it down, reset the house.</p>
  </div>
  <div class="acts"><Button variant="primary" onclick={() => openQuick('routine')}>{#snippet icon()}<Plus />{/snippet}New routine</Button></div>
</header>

{#if list}
  {#if list.length === 0}
    <EmptyState title="Build your first routine" body="Pick a starting point — you can change every step — or make one from scratch.">
      {#snippet icon()}<ListOrdered />{/snippet}
    </EmptyState>
  {:else}
    <ul class="grid" aria-label="Your routines">
      {#each list as r (r.id)}
        {@const s = streak(r, clock.today)}
        {@const done = doneOn(r, clock.today)}
        <li class="card" class:done>
          <div class="top">
            <h2>{r.name}</h2>
            {#if s > 0}<span class="streak" title="Days in a row"><Flame size={14} aria-hidden="true" />{s}</span>{/if}
          </div>
          <p class="meta">{summary(r)} · {daysLabel(r.days)}{#if r.time} · {timeLabel(r.time)}{/if}</p>
          <ol class="steps">{#each r.steps.slice(0, 4) as st (st.id)}<li><span>{st.title}</span><b>{st.minutes}m</b></li>{/each}{#if r.steps.length > 4}<li class="more">+{r.steps.length - 4} more</li>{/if}</ol>
          <div class="week" role="img" aria-label={`${runsThisWeek(r, clock.today)} runs in the last 7 days`}>
            {#each week as d (d)}<span class="d" class:on={doneOn(r, d)} class:off={!isDueOn(r, d)} class:today={d === clock.today}><i>{dow(d)}</i></span>{/each}
          </div>
          <div class="btns">
            <Button variant={done ? 'secondary' : 'primary'} onclick={() => openRunner(r.id)}>{#snippet icon()}{#if done}<Check />{:else}<Play />{/if}{/snippet}{done ? 'Run again' : 'Start'}</Button>
            <Button variant="ghost" onclick={() => openQuick('routine', { routine: r })} aria-label={`Edit ${r.name}`}>{#snippet icon()}<Pencil />{/snippet}Edit</Button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  <section class="tpl" aria-labelledby="tpl-h">
    <h2 id="tpl-h">{list.length ? 'Start from a template' : 'Templates'}</h2>
    <div class="tplgrid">
      {#each PRESETS as p (p.name)}
        <button type="button" class="tp" onclick={() => openQuick('routine', { preset: p })}>
          <b>{p.name}</b><span>{p.steps.length} steps · {p.steps.reduce((a, x) => a + x[1], 0)} min</span>
        </button>
      {/each}
    </div>
  </section>
{/if}

<style>
  .ph { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-5); flex-wrap: wrap; }
  .ico { width: 52px; height: 52px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--mod-focus); background: color-mix(in srgb, var(--mod-focus) 14%, transparent); box-shadow: var(--glow); flex: none; }
  .t { flex: 1; min-width: 180px; } .acts { display: flex; gap: var(--space-2); }
  .grid { list-style: none; margin: 0 0 var(--space-6); padding: 0; display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); align-items: start; }
  .card { min-width: 0; display: grid; gap: var(--space-3); padding: var(--space-5); border-radius: var(--radius-xl); background: var(--surface); border: var(--card-border); box-shadow: var(--shadow-1); }
  .card.done { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); }
  h2 { margin: 0; font-size: var(--text-lg); overflow-wrap: anywhere; }
  .streak { flex: none; display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; font-weight: 800; font-size: var(--text-sm); color: var(--accent-ink); background: var(--accent-soft); }
  .meta { margin: 0; color: var(--text-2); font-size: var(--text-sm); }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: var(--text-sm); }
  .steps li { display: flex; justify-content: space-between; gap: var(--space-3); color: var(--text-2); } .steps li span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .steps b { font: 600 var(--text-xs) var(--font-mono); flex: none; } .steps .more { color: var(--text-3); }
  .week { display: flex; gap: 6px; }
  .d { flex: 1; height: 30px; border-radius: 9px; display: grid; place-items: center; font: 700 10px var(--font-mono); color: var(--text-3); background: var(--surface-2); border: 1px solid var(--border); }
  .d i { font-style: normal; } .d.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); } .d.off { opacity: .4; } .d.today { box-shadow: var(--focus); }
  .btns { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .tpl h2 { margin: 0 0 var(--space-3); font-size: var(--text-md); }
  .tplgrid { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); }
  .tp { display: grid; gap: 4px; text-align: left; padding: var(--space-4); border-radius: var(--radius-lg); border: 1px dashed var(--border-strong); background: transparent; color: var(--text); cursor: pointer; min-width: 0; }
  .tp:hover { background: var(--accent-soft); border-style: solid; } .tp span { color: var(--text-2); font-size: var(--text-sm); } .tp b { overflow-wrap: anywhere; }
  :global(:root[data-style='almanac']) .card { border-radius: 0; box-shadow: none; } :global(:root[data-style='almanac']) .d, :global(:root[data-style='almanac']) .tp { border-radius: 0; }
</style>
