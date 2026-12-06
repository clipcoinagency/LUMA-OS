<script lang="ts">
  // Create or edit a routine: a name, its steps (each with minutes), an optional time, and the days it is for.
  import { ArrowDown, ArrowUp, Minus, Plus, Trash2 } from '@lucide/svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import TimeField from '../../lib/ui/TimeField.svelte';
  import ConfirmDialog from '../../lib/ui/ConfirmDialog.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { addRoutine, DAY_NAMES, deleteRoutine, MAX_STEPS, MAX_STEP_MIN, restoreRoutine, updateRoutine, validate, totalMinutes } from '../../lib/domain/routines';
  import { enableDefaultNotifications, replanSoon } from '../../lib/notifications.svelte';
  import { notifyPermission, requestNotifyPermission } from '../../lib/notify';
  import type { Routine } from '../../lib/db/schema';

  let { open = $bindable(false), routine = null, preset = null }: { open?: boolean; routine?: Routine | null; preset?: { name: string; time: string | null; days: number[]; steps: [string, number][] } | null } = $props();

  interface Row { key: number; title: string; minutes: number }
  let key = 0;
  let name = $state('');
  let rows = $state<Row[]>([]);
  let time = $state('');
  let days = $state<number[]>([]);
  let error = $state('');
  let saving = $state(false);
  let confirmDelete = $state(false);

  const blank = (): Row => ({ key: ++key, title: '', minutes: 5 });
  $effect(() => {
    if (!open) return;
    error = '';
    if (routine) { name = routine.name; rows = routine.steps.map((s) => ({ key: ++key, title: s.title, minutes: s.minutes })); time = routine.time ?? ''; days = [...routine.days]; }
    else if (preset) { name = preset.name; rows = preset.steps.map(([title, minutes]) => ({ key: ++key, title, minutes })); time = preset.time ?? ''; days = [...preset.days]; }
    else { name = ''; rows = [blank(), blank(), blank()]; time = ''; days = []; }
  });

  const total = $derived(totalMinutes({ steps: rows.filter((r) => r.title.trim()).map((r) => ({ id: '', title: r.title, minutes: r.minutes })) }));
  const toggleDay = (d: number) => { days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d]; };
  const bump = (r: Row, by: number) => { r.minutes = Math.max(1, Math.min(MAX_STEP_MIN, r.minutes + by)); };
  function move(i: number, by: number) { const j = i + by; if (j < 0 || j >= rows.length) return; const next = [...rows]; [next[i], next[j]] = [next[j]!, next[i]!]; rows = next; }
  const remove = (i: number) => { rows = rows.filter((_, x) => x !== i); if (!rows.length) rows = [blank()]; };
  const addRow = () => { if (rows.length < MAX_STEPS) rows = [...rows, blank()]; };

  async function save(e?: Event) {
    e?.preventDefault();
    const input = { name, steps: rows.map((r) => ({ title: r.title, minutes: r.minutes })), time: time || null, days };
    const bad = validate(input);
    if (bad) { error = bad; return; }
    saving = true;
    try {
      if (routine) { await updateRoutine(routine.id, input); toast('Routine updated', { tone: 'success' }); }
      else { await addRoutine(input); toast(`${name.trim()} added`, { tone: 'success' }); }
      if (time) {
        // a routine with a time is a promise to nudge: ask once, from this deliberate tap
        if ((await notifyPermission()) === 'default') await requestNotifyPermission();
        if ((await notifyPermission()) === 'granted') await enableDefaultNotifications();
      }
      replanSoon(300);
      open = false;
    } catch (err) { error = err instanceof Error ? err.message : 'Could not save.'; } finally { saving = false; }
  }
  async function del() {
    confirmDelete = false;
    if (!routine) return;
    const gone = await deleteRoutine(routine.id);
    open = false; replanSoon(300);
    toast('Routine deleted', { action: gone ? { label: 'Undo', run: () => { void restoreRoutine(gone); replanSoon(300); } } : undefined });
  }
</script>

<Modal bind:open title={routine ? 'Edit routine' : 'New routine'} size="md">
  <form class="form" onsubmit={save}>
    <TextField label="Name" bind:value={name} maxlength={80} placeholder="e.g. Morning reset" error={error && !name.trim() ? error : ''} oninput={() => (error = '')} />

    <div class="field"><span class="lbl">Steps <span class="meta">· {total} min in all</span></span>
      <ol class="rows">
        {#each rows as r, i (r.key)}
          <li>
            <span class="num">{i + 1}</span>
            <input class="ti" bind:value={r.title} placeholder="What to do" maxlength="120" aria-label={`Step ${i + 1}`} oninput={() => (error = '')} />
            <span class="mins" role="group" aria-label={`Minutes for step ${i + 1}`}>
              <button type="button" aria-label="Fewer minutes" onclick={() => bump(r, -1)}><Minus size={14} /></button>
              <b>{r.minutes}<small>min</small></b>
              <button type="button" aria-label="More minutes" onclick={() => bump(r, r.minutes >= 10 ? 5 : 1)}><Plus size={14} /></button>
            </span>
            <span class="ctl">
              <button type="button" aria-label="Move up" disabled={i === 0} onclick={() => move(i, -1)}><ArrowUp size={14} /></button>
              <button type="button" aria-label="Move down" disabled={i === rows.length - 1} onclick={() => move(i, 1)}><ArrowDown size={14} /></button>
              <button type="button" aria-label="Remove step" onclick={() => remove(i)}><Trash2 size={14} /></button>
            </span>
          </li>
        {/each}
      </ol>
      <Button size="sm" variant="ghost" onclick={addRow} disabled={rows.length >= MAX_STEPS}>{#snippet icon()}<Plus />{/snippet}Add a step</Button>
    </div>

    <div class="field"><span class="lbl">Days</span>
      <div class="chips" role="group" aria-label="Days">
        {#each [1, 2, 3, 4, 5, 6, 0] as d (d)}<button type="button" class="chip" class:on={days.includes(d)} aria-pressed={days.includes(d)} onclick={() => toggleDay(d)}>{DAY_NAMES[d]}</button>{/each}
      </div>
      <p class="hint">{days.length === 0 ? 'Every day' : 'Only on the days you pick'} — leave them all off for every day.</p>
    </div>

    <TimeField label="Remind me at (optional)" optional bind:value={time} hint="A nudge at this time on its days, until you have run it." />
    {#if error && name.trim()}<p class="err" role="alert">{error}</p>{/if}
    <button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
  </form>
  {#snippet footer()}
    {#if routine}<span class="left"><Button variant="ghost" onclick={() => (confirmDelete = true)}>Delete</Button></span>{/if}
    <Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
    <Button variant="primary" loading={saving} onclick={() => save()}>{routine ? 'Save' : 'Create routine'}</Button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={confirmDelete} title="Delete this routine?" message={routine ? `"${routine.name}" and its run history will be removed. You can undo right after.` : ''} confirmLabel="Delete" onconfirm={del} />

<style>
  .form { display: grid; gap: var(--space-4); }
  .field { display: grid; gap: 8px; }
  .lbl { font-size: var(--text-sm); font-weight: 600; color: var(--text-2); } .meta { font-weight: 500; color: var(--text-3); }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .rows li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 8px; align-items: center; padding: 8px; border-radius: var(--radius-md); background: var(--surface-2); border: 1px solid var(--border); }
  .num { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font: 700 11px var(--font-mono); background: var(--accent-soft); color: var(--accent-ink); }
  .ti { min-width: 0; min-height: 40px; padding: 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: inherit; }
  .ti:focus-visible { outline: none; border-color: var(--accent); box-shadow: var(--focus); }
  .mins, .ctl { display: flex; align-items: center; gap: 4px; grid-column: 2; }
  .mins b { min-width: 52px; text-align: center; font-size: var(--text-sm); } .mins small { font-weight: 500; color: var(--text-2); margin-left: 2px; }
  .mins button, .ctl button { width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); display: grid; place-items: center; cursor: pointer; }
  .ctl { margin-left: auto; justify-content: flex-end; }
  .ctl button:disabled { opacity: .35; cursor: default; }
  .rows li { grid-template-areas: 'n t' '. m' '. c'; }
  @media (min-width: 560px) { .rows li { grid-template-columns: auto minmax(0, 1fr) auto auto; grid-template-areas: none; } .mins, .ctl { grid-column: auto; } .ctl { margin-left: 0; } }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text-2); font: 650 var(--text-sm) var(--font-body); cursor: pointer; }
  .chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .hint { margin: 0; font-size: var(--text-xs); color: var(--text-3); }
  .err { margin: 0; color: var(--danger); font-size: var(--text-sm); font-weight: 600; }
  .left { margin-right: auto; }
</style>
