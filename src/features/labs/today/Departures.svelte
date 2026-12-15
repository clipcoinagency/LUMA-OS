<script lang="ts">
  // Departures (DESIGN §5.6): the Day Sheet's main list, borrowed from a station board and set in Survey type.
  // Scheduled | Actual | Line | Destination | Dur | Status | Done. The window is the last 2 departed rows, the row in
  // service and the next ones. Keys: ↑/↓ move between rows, Enter opens the row on the Line, Space starts or stops its
  // timer. The Done square ticks a Life OS task (the one allowed write) or marks a Meridian item lived.
  import type { DateKey, PlanSnapshotItem } from '../types';
  import type { DayBlock, DayModel } from '../logic/day';
  import { departuresWindow } from '../logic/day';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { AREA_LETTER } from '../logic/areas';
  import { fmtDur, hm } from '../logic/time';
  import { departureLabel, departureStatus, scheduledStart } from './sheet';

  let { date, dm, minute, risk, plan, onopen, ontimer, maxAhead = 8 }: {
    date: DateKey;
    dm: DayModel;
    minute: number;
    /** flexible items Reflow would push off an over-capacity day */
    risk: Set<string>;
    plan: PlanSnapshotItem[] | null;
    onopen: (id: string) => void;
    ontimer: (b: DayBlock) => void;
    maxAhead?: number;
  } = $props();

  const now = $derived(dm.isToday ? minute : dm.isPast ? Infinity : -Infinity);
  const planMap = $derived(new Map((plan ?? []).map((p) => [p.itemId, p])));
  const all = $derived(dm.blocks);
  const rows = $derived.by(() => {
    if (!dm.isToday) return all.slice(0, 2 + maxAhead + 1);
    const w = departuresWindow(all, minute, { past: 2, min: 6 });
    const head = w.filter((b) => b.end <= minute || b.state === 'running');
    return [...head, ...w.filter((b) => !head.includes(b)).slice(0, maxAhead)];
  });
  const more = $derived(all.length - rows.length);
  const nextId = $derived(dm.next?.item.id ?? null);
  const livedN = $derived(all.filter((b) => b.state === 'lived').length);
  const skipN = $derived(dm.skippedCount);
  const canTick = (b: DayBlock) => (b.item.sourceKind === 'task' || b.item.sourceKind === 'shelf' || b.item.sourceKind === 'sample') && b.state !== 'buffer';

  let table: HTMLTableElement | undefined = $state();
  let active = $state(0);
  const rowEls: HTMLTableRowElement[] = $state([]);
  const rowFocused = () => !!table && document.activeElement instanceof HTMLTableRowElement && table.contains(document.activeElement);
  const focusRow = (i: number) => { active = Math.max(0, Math.min(rows.length - 1, i)); rowEls[active]?.focus(); };
  $effect(() => labsKeys.register([
    { key: 'ArrowDown', when: rowFocused, run: () => focusRow(active + 1) },
    { key: 'ArrowUp', when: rowFocused, run: () => focusRow(active - 1) },
    { key: 'Enter', label: 'Open the row on the Line', when: rowFocused, run: () => { const b = rows[active]; if (b) onopen(b.item.id); } },
    { key: ' ', label: 'Start or stop the row’s timer', when: rowFocused, run: () => { const b = rows[active]; if (b) ontimer(b); } },
  ]));

  async function tick(b: DayBlock) {
    await meridian.toggleDone(b.item);
  }
  const timerOn = (b: DayBlock) => meridian.runningTimer?.itemId === b.item.id;
</script>

<section class="lb-dep" aria-label="Departures">
  <div class="lb-dep-top">
    <span>{all.length} {dm.isToday ? 'today' : 'on this day'} · {livedN} lived{#if skipN} · {skipN} skipped{/if}</span>
    <a href="#/labs/line/{date}" class="lb-more">All on the Line ›</a>
  </div>
  {#if all.length === 0}
    <div class="lb-empty">
      <p class="lb-empty-t">No departures {dm.isToday ? 'today' : 'on this day'}.</p>
      <p class="lb-empty-s">{fmtDur(dm.capacity.freeMin)} of open time.</p>
      <button type="button" class="lb-link" onclick={() => meridian.openCommand('add')}>Add something · N</button>
    </div>
  {:else}
    <table class="lb-tbl" bind:this={table}>
      <thead>
        <tr>
          <th class="lb-c-time" scope="col">Time</th>
          <th class="lb-c-act" scope="col">Actual</th>
          <th class="lb-c-line" scope="col"><span class="lb-sr">Area</span></th>
          <th scope="col">Destination</th>
          <th class="lb-c-dur" scope="col">Dur</th>
          <th class="lb-c-st" scope="col">Status</th>
          <th class="lb-c-done" scope="col">Done</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as b, i (b.item.id)}
          {@const st = departureStatus(b, { now, nextId, risk })}
          {@const sched = scheduledStart(b, planMap)}
          {@const actual = b.lived && Math.abs(b.lived.start - sched) >= 5 ? b.lived.start : null}
          <tr
            bind:this={rowEls[i]}
            class="lb-a-{b.item.area} lb-k-{st.kind}"
            class:lb-svc={st.kind === 'service'}
            tabindex={i === active ? 0 : -1}
            aria-label={departureLabel(b, st)}
            onfocus={() => (active = i)}
            ondblclick={() => onopen(b.item.id)}
          >
            <td class="lb-c-time">{hm(sched)}</td>
            <td class="lb-c-act">{actual !== null ? hm(actual) : ''}</td>
            <td class="lb-c-line"><span class="lb-sq" class:lb-sq-buf={b.item.area === 'buffer'} aria-hidden="true">{AREA_LETTER[b.item.area]}</span></td>
            <td class="lb-c-dest"><span class="lb-t">{b.item.title}</span>{#if b.item.context}<span class="lb-ctx">{' '}· {b.item.context}</span>{/if}{#if b.added && b.state !== 'buffer'}<span class="lb-ctx">{' '}· added</span>{/if}</td>
            <td class="lb-c-dur">{fmtDur((b.item.end ?? b.end) - (b.item.start ?? b.start))}</td>
            <td class="lb-c-st">
              {#if st.kind === 'next'}<span class="lb-boards">{st.text}</span>
              {:else if st.fig}{st.text.slice(0, st.text.lastIndexOf(st.fig))}<b class="lb-fig">{st.fig}</b>
              {:else}{st.text}{/if}
              {#if timerOn(b)}<span class="lb-tm">{' '}· timing</span>{/if}
              {#if st.kind === 'service'}<i class="lb-pr" style="width:{Math.round(b.progress * 100)}%" aria-hidden="true"></i>{/if}
            </td>
            <td class="lb-c-done">
              {#if b.lived && b.item.sourceKind !== 'task' && !b.item.done}
                <span class="lb-tickb lb-on lb-static" role="img" aria-label="Lived: {b.item.title} (timed)" title="Lived (from a timer)"></span>
              {:else if canTick(b)}
                <button type="button" class="lb-tickb" class:lb-on={!!b.item.done} aria-pressed={!!b.item.done} aria-label="{b.item.done ? 'Mark not done' : 'Mark done'}: {b.item.title}{b.item.sourceKind === 'task' ? ' (writes to Life OS Tasks)' : ''}" title={b.item.sourceKind === 'task' ? 'Ticks the task in Life OS' : 'Marks it lived in Meridian'} onclick={() => tick(b)}></button>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if more > 0}<p class="lb-foot"><a href="#/labs/line/{date}">{more} more on the Line ›</a></p>{/if}
  {/if}
</section>

<style>
  .lb-dep { min-width: 0; }
  .lb-dep-top { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; height: 20px; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-more, .lb-foot a { color: var(--lb-ink); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; font-size: 12px; }
  .lb-more:hover, .lb-foot a:hover { text-decoration-color: var(--lb-ink); }
  .lb-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-tbl th {
    height: 28px; padding: 0 6px 0 0; text-align: left; vertical-align: bottom; padding-bottom: 6px; border-bottom: 1px solid var(--lb-ink);
    font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-3); white-space: nowrap;
  }
  .lb-tbl td { height: 26px; padding: 0 6px 0 0; border-bottom: 1px solid var(--lb-rule-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-tbl tbody tr { cursor: default; outline-offset: -2px; transition: background-color var(--lb-d-step) var(--lb-ease); }
  .lb-tbl tbody tr:hover { background: var(--lb-page-2); }
  .lb-c-time { width: 52px; font-weight: 600; }
  .lb-c-act { width: 46px; color: var(--lb-ink-2); }
  .lb-c-line { width: 24px; }
  .lb-c-dur { width: 52px; color: var(--lb-ink-2); display: none; }
  .lb-c-st { width: 150px; position: relative; }
  .lb-c-done { width: 38px; text-align: right; }
  th.lb-c-done { text-align: right; }
  .lb-sq { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; background: var(--a); color: var(--lb-on-ink); font: 600 11px/1 var(--lb-f-ui); vertical-align: middle; }
  .lb-sq-buf { background: repeating-linear-gradient(135deg, var(--lb-a-buf) 0 1px, transparent 1px 4px); border: 1px solid var(--lb-a-buf); box-sizing: border-box; }
  .lb-ctx { font-size: 11px; color: var(--lb-ink-3); }
  .lb-fig { font-weight: 600; color: var(--lb-course); }
  .lb-tm { color: var(--lb-ink-3); font-size: 11px; }

  .lb-k-arrived .lb-c-st, .lb-k-drift .lb-c-st, .lb-k-ran .lb-c-st, .lb-k-moved .lb-c-st, .lb-k-ontime .lb-c-st, .lb-k-passed .lb-c-st { color: var(--lb-ink-2); }
  .lb-k-flex .lb-c-st, .lb-k-missed .lb-c-st { color: var(--lb-ink-3); }
  .lb-k-due .lb-c-st { color: var(--lb-ink); font-weight: 600; }
  .lb-k-skipped td { color: var(--lb-ink-3); }
  .lb-k-skipped .lb-t { text-decoration: line-through 1px; }
  .lb-k-skipped .lb-sq { opacity: .45; }
  /* course: at risk (over capacity) and the row in service (§5.6) */
  .lb-k-risk .lb-c-st { color: var(--lb-course); font-weight: 600; }
  .lb-svc .lb-c-st { font-weight: 600; color: var(--lb-ink); }
  .lb-svc td:first-child { box-shadow: inset 3px 0 0 var(--lb-course); padding-left: 7px; }
  .lb-pr { position: absolute; left: 0; bottom: 3px; height: 2px; background: var(--a); }
  .lb-boards { display: inline-block; padding: 1px 6px; background: var(--lb-ink); color: var(--lb-on-ink); font-weight: 400; }

  .lb-tickb { width: 16px; height: 16px; margin: 0; padding: 0; border: 1px solid var(--lb-ink-2); border-radius: 0; background: var(--lb-sheet); box-shadow: none; cursor: pointer; vertical-align: middle; position: relative; }
  .lb-tickb::after { content: ''; position: absolute; inset: -5px; }
  .lb-tickb:hover { background: var(--lb-page-2); }
  .lb-static { display: inline-block; box-sizing: border-box; cursor: default; opacity: .55; }
  .lb-static:hover { background: var(--lb-ink); }
  .lb-tickb.lb-on { background: var(--lb-ink); border-color: var(--lb-ink); box-shadow: inset 0 0 0 3px var(--lb-sheet); }

  .lb-foot { margin: 6px 0 0; font: 400 12px/1.3 var(--lb-f-ui); }
  .lb-empty { padding: 18px 0 8px; border-top: 1px solid var(--lb-ink); }
  .lb-empty p { margin: 0; }
  .lb-empty-t { font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-empty-s { margin-top: 2px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-link { margin: 10px 0 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; color: var(--lb-ink); font: 400 12.5px/1.3 var(--lb-f-ui); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; cursor: pointer; }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1359px) { .lb-c-act { display: none; } }
  @media (min-width: 1600px), (min-width: 768px) and (max-width: 1199px) { .lb-c-dur { display: table-cell; } }
</style>
