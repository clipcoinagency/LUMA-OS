<script lang="ts">
  // The next five dates that matter — exams, deadlines and goal deadlines — counted down honestly in days.
  import { GraduationCap, Flag, Target, Hourglass } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { app } from '../../lib/app.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { formatDateKey } from '../../lib/util/dates';
  import { daysLabel, type Countdown } from '../../lib/domain/year';

  interface Props { items: Countdown[] }
  let { items }: Props = $props();
  const locale = $derived(app.settings?.locale ?? undefined);
  const on = (m: 'calendar' | 'goals') => app.workspace?.enabledModules.includes(m) ?? false;
  const KIND = { exam: { label: 'Exam', icon: GraduationCap, c: 'var(--mod-study)' }, deadline: { label: 'Deadline', icon: Flag, c: 'var(--danger)' }, goal: { label: 'Goal', icon: Target, c: 'var(--mod-goals)' } } as const;
</script>

<section class="cd gcard" aria-labelledby="cd-h">
  <h2 id="cd-h"><Hourglass size={18} aria-hidden="true" />Counting down</h2>
  {#if items.length}
    <ol class="list">
      {#each items as it, i (i)}
        {@const K = KIND[it.kind]}
        <li style="--k:{K.c}">
          <span class="big" aria-hidden="true">{#if it.days === 0}<b class="word">Today</b>{:else}<b>{it.days}</b><small>day{it.days === 1 ? '' : 's'}</small>{/if}</span>
          <span class="body">
            <span class="t">{it.title}</span>
            <span class="m"><K.icon size={13} aria-hidden="true" />{K.label} · {formatDateKey(it.date, { weekday: 'short', day: 'numeric', month: 'short', year: it.date.slice(0, 4) !== clock.today.slice(0, 4) ? 'numeric' : undefined }, locale)}</span>
          </span>
          <span class="sr-only">{daysLabel(it.days)}</span>
        </li>
      {/each}
    </ol>
  {:else}
    <div class="empty">
      <p>Nothing on the horizon. An exam, a deadline or a goal with a date will count down here.</p>
      {#if on('calendar')}<Button size="sm" variant="secondary" onclick={() => openQuick('event', { kind: 'deadline' })}>{#snippet icon()}<Flag />{/snippet}Add a deadline</Button>
      {:else if on('goals')}<Button size="sm" variant="secondary" onclick={() => openQuick('goal')}>{#snippet icon()}<Target />{/snippet}Add a goal</Button>{/if}
    </div>
  {/if}
</section>

<style>
  .cd { --c: var(--mod-study); padding: var(--space-5); min-width: 0; align-self: start; }
  h2 { margin: 0 0 var(--space-4); font-size: var(--text-xl); display: flex; align-items: center; gap: var(--space-2); }
  h2 :global(svg) { color: var(--mod-study); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; }
  .list li { display: grid; grid-template-columns: 76px minmax(0, 1fr); align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--border); }
  .list li:first-child { border-top: 0; padding-top: 0; }
  .big { display: grid; justify-items: start; line-height: 1; padding-left: var(--space-3); border-left: 3px solid var(--k); }
  .big b { white-space: nowrap; font: 500 var(--text-2xl) / 1 var(--font-display); letter-spacing: -0.04em; font-variant-numeric: tabular-nums lining-nums; color: var(--text); }
  .big b.word { font-size: var(--text-md); letter-spacing: 0; font-weight: 700; color: var(--k); }
  .big small { font: 600 10px var(--font-mono); text-transform: uppercase; letter-spacing: .08em; color: var(--text-2); margin-top: 3px; }
  .body { display: grid; gap: 2px; min-width: 0; }
  .t { font-weight: 650; overflow-wrap: anywhere; }
  .m { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-xs); color: var(--text-2); }
  .m :global(svg) { color: var(--k); flex: none; }
  /* the one empty-state look on this page: a dashed box, one line, at most one action */
  .empty { display: grid; justify-items: start; gap: var(--space-2); padding: var(--space-3); border: 1px dashed var(--border-strong); border-radius: var(--radius-md); font-size: 13px; line-height: 1.4; color: var(--text-2); }
  .empty p { margin: 0; }
  :global(:root[data-style='almanac']) :is(.cd, .empty) { border-radius: 0; }
  /* ---- Glass: a quiet list on paper — a thin big number, the kind's dot, the title and the date ------------------ */
  :global(:root[data-style='glass']) .cd { padding: 0; background: none; border: 0; border-radius: 0; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(:root[data-style='glass']) .cd::before, :global(:root[data-style='glass']) .cd::after { display: none; }
  :global(:root[data-style='glass']) .cd h2 { font: 600 13px var(--font-body); color: var(--text-3); margin-bottom: 6px; }
  :global(:root[data-style='glass']) h2 :global(svg) { display: none; }
  :global(:root[data-style='glass']) .list li { grid-template-columns: 82px minmax(0, 1fr); padding: 14px 0; border-top: 1px solid var(--border); }
  :global(:root[data-style='glass']) .list li:first-child { border-top: 1px solid var(--border); padding-top: 14px; }
  :global(:root[data-style='glass']) .big { border-left: 0; padding-left: 0; }
  :global(:root[data-style='glass']) .big b { font: 300 40px/1 var(--font-display); letter-spacing: -0.05em; }
  :global(:root[data-style='glass']) .big small { font: 500 12px var(--font-body); text-transform: none; letter-spacing: 0; color: var(--text-3); }
  :global(:root[data-style='glass']) .t { font-weight: 600; font-size: 15px; display: flex; align-items: center; gap: 8px; }
  :global(:root[data-style='glass']) .t::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--k); box-shadow: 0 0 0 3px color-mix(in srgb, var(--k) 18%, transparent); flex: none; }
  :global(:root[data-style='glass']) .m { color: var(--text-3); padding-left: 16px; }
  :global(:root[data-style='glass']) .m :global(svg) { display: none; }
</style>
