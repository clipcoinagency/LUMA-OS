<script lang="ts">
  // Plan my day: give tasks a length, and the planner fits them into the free time around your events — most
  // important first — then writes the times onto the tasks. You see exactly what fits and what does not.
  import { CalendarClock, Wand2 } from '@lucide/svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import TimeField from '../../lib/ui/TimeField.svelte';
  import ProgressBar from '../../lib/ui/ProgressBar.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { prefs } from '../../lib/ui/prefs.svelte';
  import { getRange } from '../../lib/db/idb';
  import { listTasks, splitToday, updateTask, updateTasks } from '../../lib/domain/tasks';
  import { autoSchedule, durationLabel, ESTIMATE_CHOICES, estimateOf, toHM, toMin, type Plan } from '../../lib/domain/dayplan';
  import { planDay } from './plan.svelte';
  import { timeLabel } from '../../lib/domain/home';
  import type { CalendarEvent, Task } from '../../lib/db/schema';
  import { addDays } from '../../lib/util/dates';

  let tasks = $state.raw<Task[]>([]);
  let events = $state.raw<CalendarEvent[]>([]);
  let working = $state(false);
  // Today, or — once the working day is nearly over — tomorrow (plan it tonight, start it ready)
  let target = $state<'today' | 'tomorrow'>('today');
  let decided = false;
  const realNow = $derived.by(() => { void clock.hour; const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  $effect(() => {
    if (!planDay.open) { decided = false; return; }
    if (!decided) { decided = true; target = realNow >= prefs.workEnd - 30 ? 'tomorrow' : 'today'; }
  });
  const dayKey = $derived(target === 'today' ? clock.today : addDays(clock.today, 1));

  $effect(() => {
    if (!planDay.open) return;
    void changes.version;
    const day = dayKey, tgt = target;
    void Promise.all([listTasks(), getRange('events', 'by_date', day, day)]).then(([all, ev]) => {
      const s = splitToday(all, clock.today);
      // tomorrow's plan also draws on what is due tomorrow
      const tomorrowOpen = tgt === 'tomorrow' ? all.filter((t) => !t.done && t.dueDate === day) : [];
      tasks = [...s.overdue, ...s.today, ...tomorrowOpen].filter((t, i, a) => !t.done && a.findIndex((x) => x.id === t.id) === i);
      events = ev;
    });
  });

  const nowMin = $derived(target === 'today' ? realNow : 0);
  const plan = $derived<Plan>(autoSchedule({ nowMin, workStart: prefs.workStart, workEnd: prefs.workEnd, events, tasks, day: dayKey }));
  const blockOf = $derived(new Map(plan.blocks.map((b) => [b.taskId, b])));
  const alreadyMin = $derived(plan.plannedMin - plan.blocks.reduce((n, b) => n + (b.end - b.start), 0));
  const available = $derived(plan.freeMin + alreadyMin);
  const over = $derived(plan.unscheduled.length > 0);
  const startHM = $derived(toHM(prefs.workStart)), endHM = $derived(toHM(prefs.workEnd));
  const t12 = (min: number) => timeLabel(toHM(min));
  const needsTime = $derived(tasks.filter((t) => !(t.dueTime && t.dueDate === dayKey)));
  // read top to bottom like the schedule it makes: by time, with what does not fit at the end
  const rows = $derived([...tasks].sort((a, b) => {
    const at = (t: Task) => blockOf.get(t.id)?.start ?? (t.dueTime && t.dueDate === dayKey ? toMin(t.dueTime) : 9999);
    return at(a) - at(b);
  }));
  const dayName = $derived(target === 'today' ? 'today' : 'tomorrow');

  const setEstimate = (t: Task, v: string) => void updateTask(t.id, { estimateMin: Number(v) || null });

  async function apply() {
    // work from a snapshot: every write below makes the plan recalculate, which would shrink a live list mid-loop
    const blocks = [...plan.blocks], snapshot = [...tasks], day = dayKey;
    if (!blocks.length) return;
    working = true;
    try {
      const before = blocks.map((b) => { const t = snapshot.find((x) => x.id === b.taskId)!; return { id: t.id, dueDate: t.dueDate, dueTime: t.dueTime, estimateMin: t.estimateMin ?? null }; });
      await updateTasks(blocks.map((b) => ({ id: b.taskId, patch: { dueDate: day, dueTime: toHM(b.start), estimateMin: estimateOf(snapshot.find((x) => x.id === b.taskId)!) } })));
      toast(`Planned ${blocks.length} ${blocks.length === 1 ? 'task' : 'tasks'} into your day`, { tone: 'success', action: { label: 'Undo', run: () => void updateTasks(before.map((p) => ({ id: p.id, patch: { dueDate: p.dueDate, dueTime: p.dueTime, estimateMin: p.estimateMin } }))) } });
      planDay.open = false;
    } finally { working = false; }
  }
  async function pushRest() {
    const ids = plan.unscheduled.map((t) => t.id);   // (snapshot: each write recalculates the plan)
    const key = addDays(dayKey, 1);
    const before = plan.unscheduled.map((t) => ({ id: t.id, dueDate: t.dueDate }));
    await updateTasks(ids.map((id) => ({ id, patch: { dueDate: key, dueTime: null } })));
    toast(`Moved ${ids.length} to ${target === 'today' ? 'tomorrow' : 'the day after'}`, { action: { label: 'Undo', run: () => void updateTasks(before.map((p) => ({ id: p.id, patch: { dueDate: p.dueDate } }))) } });
  }
</script>

<Modal bind:open={planDay.open} title={target === 'today' ? 'Plan my day' : 'Plan tomorrow'} size="lg" description="Give each task a length. The planner fits them around your events, most important first.">
  <div class="which"><Segmented label="Which day" size="sm" bind:value={target} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} /></div>
  <div class="cap" class:over aria-live="polite">
    <div class="capt">
      <span class="big num">{durationLabel(plan.plannedMin)}</span>
      <span class="of">planned of {durationLabel(available)} free {dayName}</span>
      {#if over}<span class="warn">{plan.unscheduled.length} {plan.unscheduled.length === 1 ? 'task does' : 'tasks do'} not fit</span>{/if}
    </div>
    <ProgressBar value={Math.min(plan.plannedMin, Math.max(available, 1))} max={Math.max(available, 1)} label="Day capacity used" color={over ? 'var(--warning)' : 'var(--accent)'} height={10} />
    <div class="hours">
      <TimeField label="Day starts" value={startHM} oninput={(v) => { if (v) prefs.setWorkHours(toMin(v), prefs.workEnd); }} />
      <TimeField label="Day ends" value={endHM} oninput={(v) => { if (v) prefs.setWorkHours(prefs.workStart, toMin(v)); }} />
    </div>
  </div>

  {#if needsTime.length === 0 && plan.plannedMin === 0}
    <p class="empty">Nothing to plan — you have no open tasks for {dayName}. Add a task and it will show up here.</p>
  {:else}
    <ul class="rows" aria-label="Tasks to plan">
      {#each rows as t (t.id)}
        {@const b = blockOf.get(t.id)}
        {@const fixed = !!(t.dueTime && t.dueDate === dayKey)}
        <li class:nofit={!b && !fixed}>
          <span class="dot {t.priority}" aria-hidden="true"></span>
          <span class="nm">{t.title}{#if t.dueDate && t.dueDate < clock.today}<em class="late">overdue</em>{/if}</span>
          <label class="est"><span class="sr-only">Length of {t.title}</span>
            <select value={String(t.estimateMin ?? '')} onchange={(e) => setEstimate(t, e.currentTarget.value)}>
              <option value="">30 min (default)</option>
              {#each ESTIMATE_CHOICES as m (m)}<option value={String(m)}>{durationLabel(m)}</option>{/each}
            </select>
          </label>
          <span class="when">
            {#if fixed}<span class="fx"><CalendarClock size={13} aria-hidden="true" />{timeLabel(t.dueTime!)} · fixed</span>
            {:else if b}<b>{t12(b.start)}</b> – {t12(b.end)}
            {:else}<span class="nf">Doesn’t fit {dayName}</span>{/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}

  {#snippet footer()}
    {#if over}<span class="left"><Button variant="ghost" onclick={pushRest}>Move {plan.unscheduled.length} to {target === 'today' ? 'tomorrow' : 'the day after'}</Button></span>{/if}
    <Button variant="ghost" onclick={() => (planDay.open = false)}>Close</Button>
    <Button variant="primary" loading={working} disabled={plan.blocks.length === 0} onclick={apply}>{#snippet icon()}<Wand2 />{/snippet}Plan {plan.blocks.length || ''} {plan.blocks.length === 1 ? 'task' : 'tasks'}</Button>
  {/snippet}
</Modal>

<style>
  .which { margin-bottom: var(--space-3); }
  .cap { display: grid; gap: var(--space-3); padding: var(--space-4); border-radius: var(--radius-lg); background: var(--surface-2); border: 1px solid var(--border); margin-bottom: var(--space-4); }
  .capt { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--space-2) var(--space-3); }
  .big { font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-2xl); }
  .of { color: var(--text-2); font-size: var(--text-sm); }
  .warn { margin-left: auto; font-size: var(--text-xs); font-weight: 750; color: var(--warning); background: color-mix(in srgb, var(--warning) 14%, transparent); padding: 3px 10px; border-radius: 99px; }
  .hours { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
  .hours > :global(*) { min-width: 0; }
  .empty { color: var(--text-2); padding: var(--space-4) 0; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; }
  .rows li { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto minmax(130px, auto); align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--border); }
  .rows li:first-child { border-top: 0; }
  .rows li.nofit { background: color-mix(in srgb, var(--warning) 7%, transparent); margin: 0 calc(-1 * var(--space-2)); padding-left: var(--space-2); padding-right: var(--space-2); border-radius: var(--radius-sm); }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--border-strong); }
  .dot.high { background: var(--danger); } .dot.medium { background: var(--warning); } .dot.low { background: var(--info); }
  .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .late { margin-left: 8px; font-style: normal; font-size: var(--text-xs); font-weight: 700; color: var(--danger); }
  .est select { min-height: 34px; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: 600 var(--text-sm) var(--font-body); padding: 0 var(--space-2); }
  .when { text-align: right; font-size: var(--text-sm); color: var(--text-2); font-variant-numeric: tabular-nums; }
  .when b { color: var(--text); }
  .fx { display: inline-flex; align-items: center; gap: 5px; color: var(--text-3); }
  .nf { color: var(--warning); font-weight: 650; }
  .left { margin-right: auto; }
  @media (max-width: 640px) {
    .rows li { grid-template-columns: 10px minmax(0, 1fr); grid-template-areas: 'd n' 'd e' 'd w'; row-gap: 4px; }
    .dot { grid-area: d; } .nm { grid-area: n; } .est { grid-area: e; } .when { grid-area: w; text-align: left; }
  }
</style>
