<script lang="ts">
  // Recent activity: a timeline of what you actually did lately (domain/activity.ts). Each line opens the area it came from.
  import { BookHeart, CheckCheck, Focus, Repeat, Wallet, HandCoins } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { app } from '../../lib/app.svelte';
  import { router } from '../../lib/router.svelte';
  import { ago, loadActivity, type ActivityItem, type ActivityKind } from '../../lib/domain/activity';
  import type { Component } from 'svelte';

  let items = $state.raw<ActivityItem[] | null>(null);
  let now = $state(new Date());
  $effect(() => { const id = setInterval(() => { now = new Date(); }, 60_000); return () => clearInterval(id); });
  $effect(() => {
    void changes.version;
    void loadActivity(app.workspace?.enabledModules ?? [], 10).then((r) => { items = r; });
  });
  const ICON: Record<ActivityKind, { icon: Component; color: string }> = {
    task: { icon: CheckCheck, color: 'var(--mod-tasks)' }, money: { icon: Wallet, color: 'var(--mod-finance)' }, focus: { icon: Focus, color: 'var(--mod-focus)' },
    habit: { icon: Repeat, color: 'var(--mod-habits)' }, note: { icon: BookHeart, color: 'var(--mod-notes)' }, debt: { icon: HandCoins, color: 'var(--mod-finance)' },
  };
</script>

{#if items && items.length}
  <section class="feed" aria-labelledby="feed-h">
    <h2 id="feed-h">Recent activity</h2>
    <ol>
      {#each items as it (it.id)}
        {@const m = ICON[it.kind]}
        <li style="--c:{m.color}">
          <span class="ico" aria-hidden="true"><m.icon size={15} /></span>
          <button type="button" class="row" onclick={() => router.go(it.route)}>
            <span class="t">{it.title}{#if it.detail}<span class="d"> · {it.detail}</span>{/if}</span>
            <time datetime={it.at}>{ago(it.at, now)}</time>
          </button>
        </li>
      {/each}
    </ol>
  </section>
{/if}

<style>
  .feed { margin-top: var(--space-6); padding: var(--space-5) var(--space-6); background: var(--surface); border: var(--card-border); border-radius: var(--radius-xl); box-shadow: var(--shadow-1); }
  h2 { font-size: var(--text-md); margin: 0 0 var(--space-3); }
  ol { list-style: none; margin: 0; padding: 0; position: relative; display: grid; }
  /* the rail the dots sit on */
  ol::before { content: ''; position: absolute; left: 14px; top: 14px; bottom: 14px; width: 2px; background: var(--border); }
  li { position: relative; display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: var(--space-3); align-items: center; }
  .ico { position: relative; z-index: 1; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 15%, var(--surface)); border: 2px solid var(--surface); box-shadow: 0 0 0 1px color-mix(in srgb, var(--c) 40%, var(--border)); }
  .row { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); width: 100%; min-height: 40px; padding: 6px var(--space-2); background: none; border: 0; border-radius: var(--radius-sm); color: var(--text); text-align: left; cursor: pointer; }
  .row:hover { background: var(--surface-2); }
  .t { font-size: var(--text-sm); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .d { font-weight: 500; color: var(--text-3); }
  time { flex: none; font-size: var(--text-xs); color: var(--text-3); font-variant-numeric: tabular-nums; }
  :global(:root[data-style='almanac']) .feed { border-radius: 0; box-shadow: none; }
  :global(:root[data-style='almanac']) .ico { border-radius: 0; }
</style>
