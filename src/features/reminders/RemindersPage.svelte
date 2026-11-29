<script lang="ts">
  // The Reminders tab: things to be reminded of at an exact minute (once or repeating), separate from Tasks.
  // They ring as system notifications — on Android even when the app is closed.
  import { BellRing, BellOff, Plus, Repeat } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Checkbox from '../../lib/ui/Checkbox.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { completed, groupReminders, listReminders, REPEAT_LABEL, saveReminder, snoozed, snoozedToTomorrow, whenLabel } from '../../lib/domain/reminders';
  import { notifyChannel, notifyPermission, requestNotifyPermission, showNotification, type NotifyPermission } from '../../lib/notify';
  import { idFor } from '../../lib/domain/notifyPlan';
  import { enableDefaultNotifications, replanSoon } from '../../lib/notifications.svelte';
  import { formatDateKey, type DateKey } from '../../lib/util/dates';
  import type { Reminder } from '../../lib/db/schema';

  let list = $state.raw<Reminder[] | null>(null);
  let minute = $state(Date.now());
  let perm = $state<NotifyPermission>('default');
  let canNotify = $state(true);
  let showDone = $state(false);

  $effect(() => { void changes.version; void listReminders().then((r) => { list = r; }); });
  $effect(() => { const id = setInterval(() => { minute = Date.now(); }, 20_000); return () => clearInterval(id); });
  async function refreshPerm() { canNotify = (await notifyChannel()) !== 'none'; perm = await notifyPermission(); }
  $effect(() => { void refreshPerm(); });

  const locale = $derived(app.settings?.locale ?? undefined);
  const timeLabel = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)); };
  const dateLabel = (d: DateKey) => formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' });
  const groups = $derived(list ? groupReminders(list, clock.today, minute) : null);
  const total = $derived(groups ? groups.overdue.length + groups.today.length + groups.upcoming.length : 0);

  async function turnOn() {
    perm = await requestNotifyPermission();
    if (perm === 'granted') { await enableDefaultNotifications(true); toast('Notifications are on.', { tone: 'success' }); replanSoon(300); }
    else if (perm === 'denied') toast('Notifications are blocked — allow them for Life OS in your device settings.', { tone: 'danger' });
  }
  async function test() {
    const ok = await showNotification({ key: 'test-reminder', title: 'Reminder', body: 'This is what a reminder looks like.', route: '#/reminders' }, idFor('test-reminder'));
    if (!ok) toast('Couldn’t show a notification — allow notifications for Life OS first.', { tone: 'danger' });
  }

  async function complete(r: Reminder) {
    const before = r;
    await saveReminder(completed(r, clock.today));
    replanSoon(300);
    toast(r.repeat === 'none' ? 'Done.' : 'Done — next one is set.', { tone: 'success', action: { label: 'Undo', run: () => { void saveReminder(before); replanSoon(300); } } });
  }
  async function snooze(r: Reminder, how: 10 | 60 | 'tomorrow') {
    const before = r;
    await saveReminder(how === 'tomorrow' ? snoozedToTomorrow(r, clock.today) : snoozed(r, how));
    replanSoon(300);
    toast(how === 'tomorrow' ? 'Moved to tomorrow morning.' : `Snoozed ${how === 10 ? '10 minutes' : '1 hour'}.`, { action: { label: 'Undo', run: () => { void saveReminder(before); replanSoon(300); } } });
  }
  async function reopen(r: Reminder) { await saveReminder({ ...r, done: false, doneOn: null }); replanSoon(300); }
</script>

{#snippet row(r: Reminder, late = false)}
  <li class:late>
    <Checkbox label={`Mark done: ${r.title}`} checked={false} size={24} onchange={() => complete(r)} />
    <button type="button" class="body" onclick={() => openQuick('reminder', { reminder: r })} aria-label={`Edit reminder: ${r.title}`}>
      <span class="t">{r.title}</span>
      <span class="w">{whenLabel(r, clock.today, timeLabel, dateLabel)}{#if r.repeat !== 'none'} <span class="rep"><Repeat size={12} aria-hidden="true" />{REPEAT_LABEL[r.repeat]}</span>{/if}</span>
    </button>
    <span class="sn" role="group" aria-label={`Snooze ${r.title}`}>
      <button type="button" onclick={() => snooze(r, 10)}>+10m</button>
      <button type="button" onclick={() => snooze(r, 60)}>+1h</button>
      <button type="button" onclick={() => snooze(r, 'tomorrow')}>Tmrw</button>
    </span>
  </li>
{/snippet}

<header class="ph">
  <span class="ico" aria-hidden="true"><BellRing size={24} /></span>
  <div class="t">
    <h1>Reminders</h1>
    <p class="muted">Get nudged at the exact minute — once or on repeat. Separate from your tasks.</p>
  </div>
  <div class="acts"><Button variant="primary" onclick={() => openQuick('reminder')}>{#snippet icon()}<Plus />{/snippet}New reminder</Button></div>
</header>

{#if canNotify && perm !== 'granted'}
  <div class="warn" role="status">
    <span class="wi" aria-hidden="true"><BellOff size={18} /></span>
    <p>{perm === 'denied' ? 'Notifications are blocked for Life OS, so reminders only show inside the app. Allow them in your device settings to be reminded when it is closed.' : 'Allow notifications so reminders can ring at their time — on Android even when Life OS is closed.'}</p>
    {#if perm !== 'denied'}<Button size="sm" variant="primary" onclick={turnOn}>Allow notifications</Button>{/if}
  </div>
{:else if canNotify}
  <p class="ok"><BellRing size={14} aria-hidden="true" /> Notifications are on. <button type="button" class="link" onclick={test}>Send a test</button></p>
{/if}

{#if groups}
  {#if total === 0 && groups.done.length === 0}
    <EmptyState title="No reminders yet" body="Add one for anything with a time — a call, a pill, a bill, “leave for the airport”. Pick any minute.">
      {#snippet icon()}<BellRing />{/snippet}
      {#snippet action()}<Button variant="primary" onclick={() => openQuick('reminder')}>New reminder</Button>{/snippet}
    </EmptyState>
  {:else}
    {#if groups.overdue.length}
      <section class="grp" aria-labelledby="g-over"><h2 id="g-over" class="over">Needs you now <span class="n">{groups.overdue.length}</span></h2>
        <ul class="list">{#each groups.overdue as r (r.id)}{@render row(r, true)}{/each}</ul></section>
    {/if}
    {#if groups.today.length}
      <section class="grp" aria-labelledby="g-today"><h2 id="g-today">Today <span class="n">{groups.today.length}</span></h2>
        <ul class="list">{#each groups.today as r (r.id)}{@render row(r)}{/each}</ul></section>
    {/if}
    {#if groups.upcoming.length}
      <section class="grp" aria-labelledby="g-up"><h2 id="g-up">Coming up <span class="n">{groups.upcoming.length}</span></h2>
        <ul class="list">{#each groups.upcoming as r (r.id)}{@render row(r)}{/each}</ul></section>
    {/if}
    {#if total === 0}<p class="muted clear">Nothing waiting — you’re all caught up.</p>{/if}
    {#if groups.done.length}
      <section class="grp" aria-labelledby="g-done">
        <h2 id="g-done"><button type="button" class="tog" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>Done <span class="n">{groups.done.length}</span> <span class="hint">{showDone ? 'Hide' : 'Show'}</span></button></h2>
        {#if showDone}
          <ul class="list dn">
            {#each groups.done.slice(0, 30) as r (r.id)}
              <li><span class="t strike">{r.title}</span><span class="w">{r.doneOn ? formatDateKey(r.doneOn, { day: 'numeric', month: 'short' }) : ''}</span><button type="button" class="link" onclick={() => reopen(r)}>Reopen</button></li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  {/if}
{/if}

<style>
  .ph { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-5); flex-wrap: wrap; }
  .ico { width: 52px; height: 52px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--mod-reset); background: color-mix(in srgb, var(--mod-reset) 14%, transparent); box-shadow: var(--glow); flex: none; }
  .t { flex: 1; min-width: 180px; }
  .acts { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .warn { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; padding: var(--space-3) var(--space-4); margin-bottom: var(--space-5); border-radius: var(--radius-md); background: var(--warning-soft); color: var(--text); border: 1px solid color-mix(in srgb, var(--warning) 35%, transparent); }
  .warn p { margin: 0; flex: 1; min-width: 200px; font-size: var(--text-sm); }
  .wi { color: var(--warning); display: grid; }
  .ok { display: flex; align-items: center; gap: 6px; margin: 0 0 var(--space-4); color: var(--text-2); font-size: var(--text-sm); flex-wrap: wrap; }
  .link { border: 0; background: none; padding: 0; color: var(--accent-ink); font: inherit; font-weight: 650; text-decoration: underline; cursor: pointer; }
  .grp { margin-bottom: var(--space-6); }
  h2 { display: flex; align-items: center; gap: var(--space-2); margin: 0 0 var(--space-2); font-size: var(--text-md); }
  h2.over { color: var(--danger); }
  .n { font: 700 var(--text-xs) var(--font-body); padding: 1px 8px; border-radius: 99px; background: var(--surface-2); color: var(--text-2); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-2); }
  li { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3); min-height: 56px; border-radius: var(--radius-md); background: var(--surface); border: 1px solid var(--border); box-shadow: var(--shadow-1); }
  li.late { border-color: color-mix(in srgb, var(--danger) 45%, var(--border)); background: color-mix(in srgb, var(--danger) 6%, var(--surface)); }
  .body { flex: 1; min-width: 0; display: grid; gap: 1px; text-align: left; border: 0; background: none; padding: 4px 0; color: inherit; font: inherit; cursor: pointer; }
  .body .t { flex: none; min-width: 0; font-weight: 650; overflow-wrap: anywhere; }
  .w { font-size: var(--text-xs); color: var(--text-2); }
  .rep { display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; padding: 0 7px; border-radius: 99px; background: var(--accent-soft); color: var(--accent-ink); font-weight: 700; }
  .sn { display: flex; gap: 4px; flex: none; }
  .sn button { height: 30px; padding: 0 9px; border-radius: 99px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-2); font: 650 var(--text-xs) var(--font-body); cursor: pointer; }
  .sn button:hover { background: var(--accent-soft); color: var(--text); }
  .clear { margin: 0 0 var(--space-5); }
  .tog { display: inline-flex; align-items: center; gap: var(--space-2); border: 0; background: none; padding: 0; color: inherit; font: inherit; cursor: pointer; }
  .hint { font-size: var(--text-xs); font-weight: 600; color: var(--text-2); text-decoration: underline; }
  .dn li { min-height: 44px; box-shadow: none; opacity: .8; }
  .strike { flex: 1; min-width: 0; text-decoration: line-through; color: var(--text-2); overflow-wrap: anywhere; }
  @media (max-width: 560px) {
    .list:not(.dn) li { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; column-gap: var(--space-3); row-gap: 2px; }
    .list:not(.dn) li :global(.cb) { margin-top: 4px; }
    .sn { grid-column: 2; padding-bottom: 4px; }
  }
  :global(:root[data-style='almanac']) li { border-radius: 0; box-shadow: none; }
</style>
