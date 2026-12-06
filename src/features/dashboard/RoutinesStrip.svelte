<script lang="ts">
  // On Home: routines due today that you have not run yet, each one tap from starting.
  import { ListOrdered, Play } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { router } from '../../lib/router.svelte';
  import { doneOn, isDueOn, listRoutines, summary } from '../../lib/domain/routines';
  import { openRunner } from '../routines/runner.svelte';
  import type { Routine } from '../../lib/db/schema';

  let due = $state.raw<Routine[]>([]);
  $effect(() => { void changes.version; const day = clock.today; void listRoutines().then((all) => { due = all.filter((r) => isDueOn(r, day) && !doneOn(r, day)).slice(0, 2); }); });
</script>

{#if due.length}
  <section class="rs" aria-label="Routines for today">
    <header><h2><ListOrdered size={15} aria-hidden="true" /> Routines today</h2><button type="button" class="all" onclick={() => router.go({ name: 'routines' })}>See all</button></header>
    <ul>
      {#each due as r (r.id)}
        <li><span class="n"><b>{r.name}</b><small>{summary(r)}</small></span><button type="button" class="go" onclick={() => openRunner(r.id)} aria-label={`Start ${r.name}`}><Play size={14} aria-hidden="true" /> Start</button></li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .rs { margin: var(--space-3) 0; padding: var(--space-3) var(--space-4); border-radius: var(--radius-lg); background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow-1); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); margin-bottom: var(--space-1); }
  h2 { display: flex; align-items: center; gap: 6px; margin: 0; font-size: var(--text-sm); }
  .all { border: 0; background: none; color: var(--accent-ink); font: 650 var(--text-xs) var(--font-body); text-decoration: underline; cursor: pointer; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: 8px 0; } li + li { border-top: 1px solid var(--border); }
  .n { min-width: 0; display: grid; } .n b { overflow-wrap: anywhere; font-size: var(--text-sm); } .n small { color: var(--text-2); font-size: var(--text-xs); }
  .go { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 14px; border-radius: 99px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 700; cursor: pointer; }
  :global(:root[data-style='almanac']) .rs { border-radius: 0; box-shadow: none; }
</style>
