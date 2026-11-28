<script lang="ts">
  // The board: open tasks in columns by when they are due. Drag a card to another column to reschedule it —
  // or use the "Move to" menu on the card (keyboard and touch friendly). Completing a card removes it, with Undo.
  import { BellRing, Clock3, GripVertical } from '@lucide/svelte';
  import Checkbox from '../../../lib/ui/Checkbox.svelte';
  import { toast } from '../../../lib/ui/toast.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { openQuick } from '../../quick/quick.svelte';
  import { setTaskDone, updateTask } from '../../../lib/domain/tasks';
  import { buildBoard, COLUMNS, columnOf, moveChange, type ColumnId } from '../../../lib/domain/board';
  import { durationLabel } from '../../../lib/domain/dayplan';
  import { diffDays } from '../../../lib/util/dates';
  import type { Task } from '../../../lib/db/schema';

  let { tasks }: { tasks: Task[] } = $props();
  const ws = $derived((app.settings?.weekStartsOn ?? 1) as 0 | 1);
  const board = $derived(buildBoard(tasks, clock.today, ws));
  let dragging = $state<string | null>(null);
  let over = $state<ColumnId | null>(null);

  const timeLabel = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  const late = (t: Task) => (t.dueDate && t.dueDate < clock.today ? diffDays(t.dueDate, clock.today) : 0);

  async function moveTo(id: string, col: ColumnId) {
    const t = tasks.find((x) => x.id === id);
    if (!t || columnOf(t, clock.today, ws) === col && !(col === 'today' && late(t))) return;
    const before = { dueDate: t.dueDate, dueTime: t.dueTime, reminder: t.reminder, remindedOn: t.remindedOn };
    await updateTask(id, moveChange(col, clock.today, ws));
    const title = COLUMNS.find((c) => c.id === col)!.title;
    toast(`Moved to ${title}`, { action: { label: 'Undo', run: () => void updateTask(id, before) } });
  }
  async function done(t: Task, v: boolean) {
    await setTaskDone(t.id, v, clock.today);
    if (v) toast(`Done: ${t.title}`, { action: { label: 'Undo', run: () => void setTaskDone(t.id, false) } });
  }
  function onDragStart(e: DragEvent, t: Task) { dragging = t.id; e.dataTransfer?.setData('text/plain', t.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }
  function onDrop(e: DragEvent, col: ColumnId) { e.preventDefault(); const id = e.dataTransfer?.getData('text/plain') || dragging; over = null; dragging = null; if (id) void moveTo(id, col); }
</script>

<div class="board" role="group" aria-label="Task board">
  {#each COLUMNS as c (c.id)}
    {@const list = board[c.id]}
    <section class="col" class:over={over === c.id} aria-labelledby="col-{c.id}"
      ondragover={(e) => { e.preventDefault(); over = c.id; }} ondragleave={() => { if (over === c.id) over = null; }} ondrop={(e) => onDrop(e, c.id)}>
      <header><h2 id="col-{c.id}">{c.title}</h2><span class="n num">{list.length}</span></header>
      <p class="hint">{c.hint}</p>
      <ul>
        {#each list as t (t.id)}
          {@const n = late(t)}
          <li class="card" class:drag={dragging === t.id} draggable="true" ondragstart={(e) => onDragStart(e, t)} ondragend={() => { dragging = null; over = null; }}>
            <span class="grip" aria-hidden="true"><GripVertical size={14} /></span>
            <div class="top">
              <Checkbox id="bd-{t.id}" label="Complete: {t.title}" checked={false} size={20} onchange={(v) => done(t, v)} />
              <button type="button" class="ttl" onclick={() => openQuick('task', { task: $state.snapshot(t) })}>{t.title}</button>
            </div>
            <div class="meta">
              {#if t.priority !== 'none'}<span class="pri {t.priority}">{t.priority}</span>{/if}
              {#if n}<span class="late">{n === 1 ? 'yesterday' : `${n}d late`}</span>{/if}
              {#if t.dueTime}<span class="chip">{#if t.reminder}<BellRing size={11} aria-hidden="true" />{:else}<Clock3 size={11} aria-hidden="true" />{/if}{timeLabel(t.dueTime)}</span>{/if}
              {#if t.estimateMin}<span class="chip">{durationLabel(t.estimateMin)}</span>{/if}
              {#each t.tags.slice(0, 2) as tag (tag)}<span class="tag">#{tag}</span>{/each}
            </div>
            <label class="mv"><span class="sr-only">Move {t.title} to</span>
              <select value={columnOf(t, clock.today, ws)} onchange={(e) => void moveTo(t.id, e.currentTarget.value as ColumnId)}>
                {#each COLUMNS as o (o.id)}<option value={o.id}>{o.id === columnOf(t, clock.today, ws) ? `In ${o.title}` : `Move to ${o.title}`}</option>{/each}
              </select>
            </label>
          </li>
        {/each}
        {#if list.length === 0}<li class="none">{over === c.id ? 'Drop here' : 'Nothing here'}</li>{/if}
      </ul>
    </section>
  {/each}
</div>

<style>
  .board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(196px, 1fr); gap: var(--space-4); overflow-x: auto; padding: 2px 2px var(--space-4); scroll-snap-type: x proximity; align-items: start; }
  .col { scroll-snap-align: start; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-xl); padding: var(--space-3); min-height: 220px; transition: background-color var(--dur) var(--ease-out), outline-color var(--dur) var(--ease-out); outline: 2px dashed transparent; outline-offset: 2px; }
  .col.over { outline-color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface-2)); }
  header { display: flex; align-items: center; justify-content: space-between; padding: 0 var(--space-1); }
  h2 { font-family: var(--font-body); font-size: var(--text-sm); font-weight: 750; margin: 0; letter-spacing: .01em; }
  .n { font-size: var(--text-xs); font-weight: 700; padding: 1px 8px; border-radius: 99px; background: var(--surface-3); color: var(--text-2); }
  .hint { margin: 2px var(--space-1) var(--space-3); font-size: var(--text-xs); color: var(--text-3); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .card { position: relative; background: var(--surface); border: var(--card-border); border-radius: var(--radius-md); box-shadow: var(--shadow-1); padding: var(--space-3); display: grid; gap: var(--space-2); cursor: grab; transition: transform var(--dur-fast) var(--ease-out), box-shadow var(--dur) var(--ease-out), opacity var(--dur) var(--ease-out); }
  .card:hover { transform: translateY(-1px); box-shadow: var(--shadow-2); }
  .card.drag { opacity: .45; cursor: grabbing; }
  .grip { position: absolute; top: 8px; right: 6px; color: var(--text-3); opacity: 0; transition: opacity var(--dur); }
  .card:hover .grip { opacity: .8; }
  .top { display: flex; align-items: flex-start; gap: var(--space-2); }
  .ttl { flex: 1; min-width: 0; text-align: left; background: none; border: 0; padding: 0; color: var(--text); font: 600 var(--text-sm) var(--font-body); line-height: 1.3; cursor: pointer; overflow-wrap: anywhere; }
  .ttl:hover { color: var(--accent-ink); }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; padding-left: 28px; min-height: 22px; padding-right: 8px; }
  .meta:empty { display: none; }
  .pri, .late, .chip, .tag { font-size: 11px; font-weight: 700; border-radius: 99px; padding: 1px 8px; display: inline-flex; align-items: center; gap: 3px; }
  .pri { text-transform: capitalize; background: var(--surface-3); color: var(--text-2); }
  .pri.high { background: var(--danger-soft); color: var(--danger); } .pri.medium { background: var(--warning-soft); color: var(--warning); } .pri.low { background: var(--info-soft); color: var(--info); }
  .late { background: var(--danger-soft); color: var(--danger); }
  .chip { background: var(--surface-3); color: var(--text-2); }
  .tag { color: var(--accent-ink); padding: 1px 2px; }
  /* the Move-to menu floats in the corner, so a card is only as tall as its content */
  .mv { position: absolute; right: 6px; bottom: 6px; }
  .mv select { width: auto; max-width: 130px; min-height: 24px; font: 650 11px var(--font-body); color: var(--text-2); background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-xs); padding: 0 4px; opacity: 0; transition: opacity var(--dur); }
  .card:hover .mv select, .card:focus-within .mv select { opacity: 1; }
  @media (hover: none) { .mv select { opacity: 1; } .card { cursor: default; } .grip { display: none; } }
  .none { text-align: center; color: var(--text-3); font-size: var(--text-sm); padding: var(--space-5) 0; border: 1px dashed var(--border); border-radius: var(--radius-md); }
  :global(:root[data-style='almanac']) .col { border-radius: 0; border-color: var(--text); background: transparent; }
  :global(:root[data-style='almanac']) .card { border-radius: 0; box-shadow: none; }
</style>
