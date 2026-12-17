<script lang="ts">
  // Soft (the pink look) only: every finished focus session grows a tree in your forest. Real sessions only —
  // the last seven days, newest on the right. Longer sessions grow bigger trees.
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { sessionsInRange, sumMinutes } from '../../lib/domain/focus';
  import { addDays } from '../../lib/util/dates';
  import type { FocusSession } from '../../lib/db/schema';

  let sessions = $state<FocusSession[] | null>(null);
  $effect(() => {
    void changes.version;
    const to = clock.today;
    void sessionsInRange(addDays(to, -6), to).then((s) => { sessions = s.sort((a, b) => a.startedAt.localeCompare(b.startedAt)); });
  });

  const trees = $derived((sessions ?? []).slice(-16));
  const todayMin = $derived(Math.round(sumMinutes((sessions ?? []).filter((s) => s.date === clock.today))));
  const BLOOM = ['#ff9ec7', '#c9b3ff', '#ffb98a', '#8fe0bd'];
  const size = (s: FocusSession) => (s.seconds >= 25 * 60 ? 'big' : s.seconds >= 10 * 60 ? 'mid' : 'small');
  const sum = $derived(trees.length === 0 ? 'Finish a session to plant your first tree.' : `${trees.length} tree${trees.length === 1 ? '' : 's'} this week${todayMin ? ` · ${todayMin} min today` : ''}`);
</script>

<section class="forest" aria-label="Your forest">
  <h3>Your forest</h3>
  <p class="sum">{sessions === null ? ' ' : sum}</p>
  <div class="row" aria-hidden="true">
    {#each trees as s, i (s.id)}
      <svg class="t {size(s)}" viewBox="0 0 40 52" style="--i:{i}">
        <rect x="18" y="26" width="5" height="22" rx="2" fill="#b9805f" />
        {#if size(s) === 'small'}
          <path d="M20 30 q-9 -2 -10 -12 q10 0 10 12 z" fill="#5ed6a2" /><path d="M20 28 q9 -2 10 -13 q-10 1 -10 13 z" fill="#7be2b3" />
        {:else}
          <circle cx="13" cy="22" r="9" fill={BLOOM[i % BLOOM.length]} /><circle cx="27" cy="22" r="9" fill={BLOOM[i % BLOOM.length]} /><circle cx="20" cy="14" r="11" fill={BLOOM[i % BLOOM.length]} />
          <circle cx="16" cy="11" r="3" fill="#fff" opacity=".45" />
        {/if}
      </svg>
    {/each}
    <span class="ground"></span>
  </div>
</section>

<style>
  .forest { display: grid; gap: 2px; padding: var(--space-3) var(--space-4) 0; border-radius: 20px; background: rgba(255, 255, 255, .6); border: 2px solid #fff; overflow: hidden; }
  h3 { margin: 0; font-family: var(--font-hand); font-size: 1.35rem; line-height: 1.1; color: var(--accent-ink); }
  .sum { margin: 0; font-size: var(--text-xs); color: var(--text-2); font-weight: 650; min-height: 1.2em; }
  .row { position: relative; display: flex; align-items: flex-end; gap: 4px; min-height: 58px; padding-top: 6px; overflow: hidden; }
  .t { flex: none; transform-origin: 50% 100%; animation: plant .6s var(--ease-emphasis) both; animation-delay: calc(var(--i) * 50ms); position: relative; z-index: 1; }
  .t.big { width: 36px; } .t.mid { width: 30px; } .t.small { width: 22px; }
  .ground { position: absolute; left: -10px; right: -10px; bottom: -8px; height: 16px; border-radius: 50%; background: #ffc7de; }
  @keyframes plant { from { transform: scale(0); } }
  @media (prefers-reduced-motion: reduce) { .t { animation: none; } }
  :global(:root[data-reduce-motion='true']) .t { animation: none; }
</style>
