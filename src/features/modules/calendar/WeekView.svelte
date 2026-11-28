<script lang="ts">
  // The week at a glance: seven day columns on one hour grid. Events and timed tasks are blocks that share the
  // width when they overlap; all-day events sit in a strip on top; a line marks "now". Click an empty slot to add an
  // event at that time, click a block to open it.
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import IconButton from '../../../lib/ui/IconButton.svelte';
  import { changes } from '../../../lib/db/changes.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { getRange } from '../../../lib/db/idb';
  import { listTasks } from '../../../lib/domain/tasks';
  import { gridHours, minutesAt, placeDay, toGridItems, weekDays, type PlacedItem } from '../../../lib/domain/weekgrid';
  import { toHM } from '../../../lib/domain/dayplan';
  import { timeLabel } from '../../../lib/domain/home';
  import { openQuick } from '../../quick/quick.svelte';
  import { addDays, formatDateKey, type DateKey } from '../../../lib/util/dates';
  import type { CalendarEvent, Task } from '../../../lib/db/schema';

  let { selected = $bindable(clock.today) }: { selected?: DateKey } = $props();
  const ws = $derived((app.settings?.weekStartsOn ?? 1) as 0 | 1);
  const days = $derived(weekDays(selected, ws));
  let events = $state.raw<CalendarEvent[]>([]);
  let tasks = $state.raw<Task[]>([]);
  let nowMin = $state(new Date().getHours() * 60 + new Date().getMinutes());
  $effect(() => { const id = setInterval(() => { const d = new Date(); nowMin = d.getHours() * 60 + d.getMinutes(); }, 60_000); return () => clearInterval(id); });

  $effect(() => {
    void changes.version;
    const from = days[0]!, to = days[6]!;
    void Promise.all([getRange('events', 'by_date', from, to), listTasks()]).then(([ev, ts]) => { events = ev; tasks = ts.filter((t) => t.dueDate && t.dueDate >= from && t.dueDate <= to); });
  });

  const items = $derived(toGridItems(events, tasks));
  const hours = $derived(gridHours(items));
  const HOUR = 46;
  const rows = $derived(Array.from({ length: hours.end - hours.start }, (_, i) => hours.start + i));
  const colItems = $derived(new Map(days.map((d) => [d, placeDay(items.filter((i) => i.date === d))])));
  const allDay = $derived(new Map(days.map((d) => [d, events.filter((e) => e.date === d && (e.allDay || !e.startTime))])));
  const anyAllDay = $derived([...allDay.values()].some((l) => l.length));
  const top = (min: number) => ((min - hours.start * 60) / 60) * HOUR;
  const gridH = $derived((hours.end - hours.start) * HOUR);
  const hourLabel = (h: number) => timeLabel(`${String(h % 24).padStart(2, '0')}:00`).replace(':00', '');
  const rangeTitle = $derived(`${formatDateKey(days[0]!, { day: 'numeric', month: 'short' })} – ${formatDateKey(days[6]!, { day: 'numeric', month: 'short', year: 'numeric' })}`);

  function openItem(it: PlacedItem) {
    if (it.kind === 'event') { const e = events.find((x) => x.id === it.id); if (e) openQuick('event', { event: $state.snapshot(e) }); }
    else { const t = tasks.find((x) => x.id === it.id); if (t) openQuick('task', { task: $state.snapshot(t) }); }
  }
  function clickSlot(e: MouseEvent, d: DateKey) {
    if ((e.target as HTMLElement).closest('.blk')) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openQuick('event', { date: d, startTime: toHM(minutesAt((e.clientY - r.top) / r.height, hours.start, hours.end)) });
  }
</script>

<section class="wk" aria-label="Week">
  <header class="bar">
    <div class="nav">
      <IconButton label="Previous week" onclick={() => (selected = addDays(selected, -7))}><ChevronLeft /></IconButton>
      <h2>{rangeTitle}</h2>
      <IconButton label="Next week" onclick={() => (selected = addDays(selected, 7))}><ChevronRight /></IconButton>
    </div>
    <Button size="sm" onclick={() => (selected = clock.today)}>This week</Button>
  </header>

  <div class="scroll">
    <div class="board" style="--cols:7">
      <div class="heads" role="row">
        <span class="corner"></span>
        {#each days as d (d)}
          <div class="head" class:today={d === clock.today} role="columnheader" aria-label={formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
            <span class="dn">{formatDateKey(d, { weekday: 'short' })}</span><span class="dd num">{Number(d.slice(8))}</span>
          </div>
        {/each}
      </div>
      {#if anyAllDay}
        <div class="alld">
          <span class="corner lbl">all day</span>
          {#each days as d (d)}
            <div class="ac">{#each allDay.get(d) ?? [] as e (e.id)}<button type="button" class="pill" style="--c:{e.color || 'var(--mod-calendar)'}" onclick={() => openQuick('event', { event: $state.snapshot(e) })}>{e.title}</button>{/each}</div>
          {/each}
        </div>
      {/if}
      <div class="grid" style="height:{gridH}px">
        <div class="gutter" aria-hidden="true">{#each rows as h (h)}<span style="top:{(h - hours.start) * HOUR}px">{hourLabel(h)}</span>{/each}</div>
        {#each days as d (d)}
          <div class="col" class:today={d === clock.today} role="gridcell" tabindex="-1" onclick={(e) => clickSlot(e, d)} onkeydown={() => {}} aria-label="{formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' })}: click to add an event">
            {#each rows as h (h)}<i class="hr" style="top:{(h - hours.start) * HOUR}px"></i>{/each}
            {#each colItems.get(d) ?? [] as it (it.kind + it.id)}
              <button type="button" class="blk {it.kind}" class:done={it.done}
                style="top:{top(it.startMin)}px;height:{Math.max(22, top(it.endMin) - top(it.startMin) - 2)}px;left:calc({(it.lane / it.lanes) * 100}% + 2px);width:calc({100 / it.lanes}% - 4px);--c:{it.color || 'var(--mod-calendar)'}"
                onclick={() => openItem(it)} title="{it.title} · {timeLabel(toHM(it.startMin))}">
                <b>{it.title}</b><span>{timeLabel(toHM(it.startMin))}</span>
              </button>
            {/each}
            {#if d === clock.today && nowMin >= hours.start * 60 && nowMin <= hours.end * 60}<div class="now" style="top:{top(nowMin)}px"></div>{/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>

<style>
  .wk { background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); padding: var(--space-4); }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-3); flex-wrap: wrap; }
  .nav { display: flex; align-items: center; gap: var(--space-1); }
  h2 { font-size: var(--text-md); margin: 0 var(--space-2); min-width: 190px; text-align: center; }
  .scroll { overflow-x: auto; }
  .board { min-width: 760px; }
  .heads, .alld, .grid { display: grid; grid-template-columns: 46px repeat(7, minmax(0, 1fr)); }
  .heads { border-bottom: 1.5px solid var(--border-strong); }
  .head { display: grid; justify-items: center; gap: 0; padding: 6px 0; color: var(--text-2); }
  .dn { font: 600 11px var(--font-mono); text-transform: uppercase; letter-spacing: .08em; }
  .dd { font-size: var(--text-lg); font-weight: 700; color: var(--text); width: 34px; height: 34px; display: grid; place-items: center; border-radius: 50%; }
  .head.today .dd { background: var(--accent); color: var(--on-accent); }
  .head.today .dn { color: var(--accent-ink); }
  .alld { border-bottom: 1px solid var(--border); padding: 4px 0; }
  .alld .lbl { font: 600 10px var(--font-mono); color: var(--text-3); align-self: center; text-align: right; padding-right: 6px; text-transform: uppercase; }
  .ac { display: grid; gap: 2px; padding: 0 2px; min-width: 0; }
  .pill { text-align: left; border: 0; cursor: pointer; font: 650 11px var(--font-body); color: var(--text); padding: 2px 6px; border-radius: 5px; background: color-mix(in srgb, var(--c) 22%, var(--surface)); border-left: 3px solid var(--c); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .grid { position: relative; }
  .gutter { position: relative; }
  .gutter span { position: absolute; right: 6px; transform: translateY(-50%); font: 500 10px var(--font-mono); color: var(--text-3); }
  .col { position: relative; border-left: 1px solid var(--border); cursor: cell; min-width: 0; }
  .col.today { background: color-mix(in srgb, var(--accent) 5%, transparent); }
  .hr { position: absolute; left: 0; right: 0; height: 0; border-top: 1px solid var(--border); pointer-events: none; }
  .blk { position: absolute; z-index: 1; display: grid; align-content: start; gap: 0; text-align: left; padding: 3px 6px; border: 0; border-radius: 6px; cursor: pointer; overflow: hidden; color: var(--text);
    background: color-mix(in srgb, var(--c) 20%, var(--surface)); border-left: 3px solid var(--c); font-size: 11px; line-height: 1.25; transition: transform var(--dur-fast) var(--ease-out), box-shadow var(--dur) var(--ease-out); }
  .blk:hover { transform: translateY(-1px); box-shadow: var(--shadow-1); z-index: 2; }
  .blk b { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .blk span { color: var(--text-2); font-size: 10px; }
  .blk.task { --c: var(--mod-tasks); border-left-style: dashed; }
  .blk.done { opacity: .55; } .blk.done b { text-decoration: line-through; }
  .now { position: absolute; left: 0; right: 0; height: 0; border-top: 2px solid var(--danger); z-index: 3; pointer-events: none; }
  .now::before { content: ''; position: absolute; left: -4px; top: -5px; width: 8px; height: 8px; border-radius: 50%; background: var(--danger); }
  :global(:root[data-style='almanac']) .wk { border-radius: 0; box-shadow: none; }
  :global(:root[data-style='almanac']) .blk { border-radius: 0; }
</style>
