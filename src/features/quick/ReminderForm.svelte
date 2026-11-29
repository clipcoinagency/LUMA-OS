<script lang="ts">
  // Add or edit a stand-alone reminder: what, when (any minute), and whether it repeats.
  import Modal from '../../lib/ui/Modal.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import TimeField from '../../lib/ui/TimeField.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import ConfirmDialog from '../../lib/ui/ConfirmDialog.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { addReminder, deleteReminder, REPEAT_LABEL, REPEATS, restoreReminder, updateReminder, validate } from '../../lib/domain/reminders';
  import { notifyPermission, requestNotifyPermission } from '../../lib/notify';
  import { addDays, today, toDateKey, type DateKey } from '../../lib/util/dates';
  import { enableDefaultNotifications, replanSoon } from '../../lib/notifications.svelte';
  import type { Reminder, ReminderRepeat } from '../../lib/db/schema';

  interface Draft { title?: string; date?: DateKey; time?: string }
  let { open = $bindable(false), reminder = null, draft = null }: { open?: boolean; reminder?: Reminder | null; draft?: Draft | null } = $props();

  let title = $state('');
  let date = $state<string>(today());
  let time = $state('');
  let repeat = $state<string>('none');
  let error = $state('');
  let saving = $state(false);
  let confirmDelete = $state(false);

  const pad = (n: number) => String(n).padStart(2, '0');
  const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  $effect(() => {
    if (!open) return;
    error = '';
    if (reminder) { title = reminder.title; date = reminder.date; time = reminder.time; repeat = reminder.repeat; return; }
    title = draft?.title ?? '';
    const soon = new Date(Date.now() + 60 * 60_000);          // an hour from now, to the minute — date and time from the same instant, so after 23:00 it is tomorrow
    date = draft?.date ?? toDateKey(soon);
    time = draft?.time ?? hm(soon);
    repeat = 'none';
  });

  function inMinutes(n: number) { const d = new Date(Date.now() + n * 60_000); date = toDateKey(d); time = hm(d); }
  function at(day: DateKey, t: string) { date = day; time = t; }
  const chips = $derived([
    { k: 'In 10 min', run: () => inMinutes(10) }, { k: 'In 1 hour', run: () => inMinutes(60) },
    { k: 'This evening', run: () => at(today(), '18:00') }, { k: 'Tomorrow 9:00', run: () => at(addDays(today(), 1), '09:00') },
  ]);

  async function save(e?: Event) {
    e?.preventDefault();
    const input = { title, date: date as DateKey, time, repeat: repeat as ReminderRepeat };
    const bad = validate(input);
    if (bad) { error = bad; return; }
    saving = true;
    try {
      // the first reminder is where the device needs to be told it may ring — ask here, from a deliberate tap
      if ((await notifyPermission()) === 'default') await requestNotifyPermission();
      if ((await notifyPermission()) === 'granted') await enableDefaultNotifications();
      if (reminder) { await updateReminder(reminder.id, input); toast('Reminder updated', { tone: 'success' }); }
      else { await addReminder(input); toast('Reminder set', { tone: 'success' }); }
      replanSoon(300);
      open = false;
      if ((await notifyPermission()) === 'denied') toast('Notifications are blocked for Life OS, so this will only show inside the app.', { tone: 'danger' });
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not save.';
    } finally { saving = false; }
  }

  async function del() {
    confirmDelete = false;
    if (!reminder) return;
    const gone = await deleteReminder(reminder.id);
    open = false;
    replanSoon(300);
    toast('Reminder deleted', { action: gone ? { label: 'Undo', run: () => { void restoreReminder(gone); replanSoon(300); } } : undefined });
  }
</script>

<Modal bind:open title={reminder ? 'Edit reminder' : 'New reminder'} size="sm">
  <form class="form" onsubmit={save}>
    <TextField label="Remind me to…" bind:value={title} maxlength={200} placeholder="e.g. Call the bank, take vitamins" error={error && !title.trim() ? error : ''} oninput={() => (error = '')} />
    <div class="chips" role="group" aria-label="Quick times">
      {#each chips as c (c.k)}<button type="button" class="chip" onclick={c.run}>{c.k}</button>{/each}
    </div>
    <div class="row">
      <DateField label="Day" bind:value={date} />
      <TimeField label="Time" bind:value={time} />
    </div>
    <Select label="Repeat" bind:value={repeat} options={REPEATS.map((r) => ({ value: r, label: REPEAT_LABEL[r] }))} />
    {#if error && title.trim()}<p class="err" role="alert">{error}</p>{/if}
    <button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
  </form>
  {#snippet footer()}
    {#if reminder}<span class="left"><Button variant="ghost" onclick={() => (confirmDelete = true)}>Delete</Button></span>{/if}
    <Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
    <Button variant="primary" loading={saving} onclick={() => save()}>{reminder ? 'Save' : 'Set reminder'}</Button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={confirmDelete} title="Delete this reminder?" message={`"${reminder?.title ?? ''}" will be removed.`} confirmLabel="Delete" onconfirm={del} />

<style>
  .form { display: grid; gap: var(--space-4); }
  .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: var(--space-3); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: 650 var(--text-xs) var(--font-body); cursor: pointer; }
  .chip:hover { background: var(--accent-soft); }
  .err { margin: 0; color: var(--danger); font-size: var(--text-sm); font-weight: 600; }
  .left { margin-right: auto; }
</style>
