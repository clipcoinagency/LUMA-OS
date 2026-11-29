<script lang="ts">
  // On Home: the next few reminders, and — until notifications are allowed — a one-tap way to turn them on.
  import { BellRing, Plus } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { router } from '../../lib/router.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { upcomingReminders, whenLabel } from '../../lib/domain/reminders';
  import { notifyChannel, notifyPermission, requestNotifyPermission, type NotifyPermission } from '../../lib/notify';
  import { enableDefaultNotifications } from '../../lib/notifications.svelte';
  import { formatDateKey, type DateKey } from '../../lib/util/dates';
  import type { Reminder } from '../../lib/db/schema';

  let items = $state.raw<Reminder[]>([]);
  let perm = $state<NotifyPermission>('unsupported');
  let channel = $state('none');
  let dismissed = $state(typeof localStorage !== 'undefined' && localStorage.getItem('lifeos.notifyAsk') === '1');

  $effect(() => { void changes.version; void upcomingReminders(Date.now(), 2).then((r) => { items = r.slice(0, 3); }); });
  $effect(() => { void (async () => { channel = await notifyChannel(); perm = await notifyPermission(); })(); });

  const locale = $derived(app.settings?.locale ?? undefined);
  const timeLabel = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)); };
  const dateLabel = (d: DateKey) => formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' });
  const ask = $derived(channel !== 'none' && perm === 'default' && !dismissed);

  async function allow() {
    perm = await requestNotifyPermission();
    if (perm === 'granted') {
      await enableDefaultNotifications(true);
      toast('Notifications are on — reminders, a morning briefing and an evening check-in.', { tone: 'success' });
    }
  }
  function later() { dismissed = true; try { localStorage.setItem('lifeos.notifyAsk', '1'); } catch { /* private mode */ } }
</script>

{#if ask}
  <section class="ask" aria-label="Turn on notifications">
    <span class="ic" aria-hidden="true"><BellRing size={20} /></span>
    <div class="tx"><strong>Get reminded, even when Life OS is closed</strong><span>Reminders, a morning briefing, and a check-in before the day ends if nothing is planned or habits are open.</span></div>
    <span class="bt"><button type="button" class="go" onclick={allow}>Turn on</button><button type="button" class="no" onclick={later}>Not now</button></span>
  </section>
{/if}

{#if items.length}
  <section class="rs" aria-label="Upcoming reminders">
    <header>
      <h2><BellRing size={15} aria-hidden="true" /> Reminders</h2>
      <span class="hd"><button type="button" class="ic2" aria-label="New reminder" onclick={() => openQuick('reminder')}><Plus size={16} /></button><button type="button" class="all" onclick={() => router.go({ name: 'reminders' })}>See all</button></span>
    </header>
    <ul>
      {#each items as r (r.id)}
        <li><button type="button" onclick={() => router.go({ name: 'reminders' })}><span class="t">{r.title}</span><span class="w">{whenLabel(r, clock.today, timeLabel, dateLabel)}</span></button></li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .ask { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; margin: var(--space-3) 0; padding: var(--space-3) var(--space-4); border-radius: var(--radius-lg); background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); }
  .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); flex: none; }
  .tx { flex: 1; min-width: 200px; display: grid; gap: 2px; font-size: var(--text-sm); }
  .tx span { color: var(--text-2); }
  .bt { display: flex; gap: var(--space-2); }
  .go { min-height: 38px; padding: 0 16px; border-radius: 99px; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 700; cursor: pointer; }
  .no { min-height: 38px; padding: 0 12px; border-radius: 99px; border: 0; background: transparent; color: var(--text-2); font-weight: 650; cursor: pointer; }
  .rs { margin: var(--space-3) 0; padding: var(--space-3) var(--space-4); border-radius: var(--radius-lg); background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow-1); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); margin-bottom: var(--space-1); }
  h2 { display: flex; align-items: center; gap: 6px; margin: 0; font-size: var(--text-sm); }
  .hd { display: flex; align-items: center; gap: var(--space-2); }
  .ic2 { width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--border-strong); background: transparent; color: var(--text); display: grid; place-items: center; cursor: pointer; }
  .all { border: 0; background: none; color: var(--accent-ink); font: 650 var(--text-xs) var(--font-body); text-decoration: underline; cursor: pointer; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); }
  li + li { border-top: 1px solid var(--border); }
  li button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); min-height: 40px; padding: 4px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; font-size: var(--text-sm); }
  .w { flex: none; font-size: var(--text-xs); color: var(--text-2); }
  :global(:root[data-style='almanac']) .rs, :global(:root[data-style='almanac']) .ask { border-radius: 0; box-shadow: none; }
</style>
