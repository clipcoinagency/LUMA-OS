<script lang="ts">
  // Departures (DESIGN §5.6): the Day Sheet's main list, borrowed from a station board, drawn as rounded glass rows.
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
    // the board reads by scheduled time: a running row (started early) sits where its schedule puts it, highlighted
    return [...head, ...w.filter((b) => !head.includes(b)).slice(0, maxAhead)]
      .map((b, i) => ({ b, i, t: scheduledStart(b, planMap) })).sort((a, c) => a.t - c.t || a.i - c.i).map((x) => x.b);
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
    <span>{all.length} {dm.isToday ? 'today' : 'on this day'} · {livedN} lived{#if skipN}{' '}· {skipN} skipped{/if}</span>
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
  /* Departures (GLASS.md §9.7): sits in an L2 card. A quiet sentence-case header, then rounded rows that take a fill
     on hover; the row in service is white glass with a course "now" bar. The area glyph is a 20px tint square, Done
     is a round glass checkbox (accent gradient when checked), "Boards in" is an accent pill. */
  .lb-dep { min-width: 0; }
  .lb-dep-top { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; margin-bottom: 4px; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-more, .lb-foot a {
    color: var(--lb-accent-ink); font-weight: 500; font-size: 12px; text-decoration: underline 1px transparent; text-underline-offset: 3px;
    transition: text-decoration-color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-more:hover, .lb-foot a:hover { text-decoration-color: currentColor; }
  .lb-tbl { width: 100%; border-collapse: separate; border-spacing: 0 2px; table-layout: fixed; margin: 0 -6px; width: calc(100% + 12px); font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); font-variant-numeric: tabular-nums; }
  .lb-tbl th {
    height: 26px; padding: 0 6px; text-align: left; vertical-align: middle; border-bottom: 1px solid var(--lb-rule-2);
    font: 600 11px/1.2 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap;
  }
  .lb-tbl td { height: 28px; padding: 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: background-color var(--lb-d-hover) var(--lb-ease); }
  .lb-tbl td:first-child { border-radius: var(--lb-r-sm) 0 0 var(--lb-r-sm); }
  .lb-tbl td:last-child { border-radius: 0 var(--lb-r-sm) var(--lb-r-sm) 0; }
  .lb-tbl tbody tr { cursor: default; outline-offset: -1px; }
  .lb-tbl tbody tr:hover td { background: var(--lb-fill-1); }
  .lb-c-time { width: 52px; font-weight: 600; }
  th.lb-c-time { font-weight: 600; }
  .lb-c-act { width: 54px; color: var(--lb-ink-2); }
  .lb-c-line { width: 26px; }
  .lb-c-dur { width: 52px; color: var(--lb-ink-2); display: none; }
  .lb-c-st { width: 140px; position: relative; color: var(--lb-ink-2); }
  .lb-c-done { width: 38px; text-align: right; }
  th.lb-c-done { text-align: right; }
  .lb-t { font-weight: 500; }
  .lb-sq {
    display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; box-sizing: border-box; border-radius: var(--lb-r-sm);
    background: var(--lb-gloss), var(--ap); box-shadow: inset 0 0 0 1px var(--ae), 0 3px 8px -4px var(--ag); color: var(--a); font: 650 10.5px/1 var(--lb-f-ui); vertical-align: middle;
  }
  .lb-sq-buf { background: var(--lb-fill-1); box-shadow: none; border: 1px dotted var(--lb-edge-3); color: var(--lb-ink-3); }
  .lb-ctx { font-size: 11.5px; color: var(--lb-ink-3); }
  .lb-fig { font-weight: 600; color: var(--lb-course); }
  .lb-tm { color: var(--lb-ink-3); font-size: 11.5px; }

  .lb-k-flex .lb-c-st, .lb-k-missed .lb-c-st { color: var(--lb-ink-3); }
  .lb-k-due .lb-c-st { color: var(--lb-ink); font-weight: 600; }
  .lb-k-skipped td { color: var(--lb-ink-3); }
  .lb-k-skipped .lb-t { text-decoration: line-through 1px; }
  .lb-k-skipped .lb-sq { opacity: .5; }
  /* course: at risk (over capacity) and the row in service (§5.6) */
  .lb-k-risk .lb-c-st { color: var(--lb-course); font-weight: 600; }
  .lb-svc td, .lb-tbl tbody tr.lb-svc:hover td { background: linear-gradient(var(--at), var(--at)), var(--lb-glass-thumb); box-shadow: inset 0 1px 0 var(--lb-spec-2), inset 0 -1px 0 var(--lb-edge-2); }
  .lb-svc .lb-c-st { font-weight: 600; color: var(--lb-ink); }
  .lb-svc td:first-child { box-shadow: inset 3px 0 0 var(--lb-course), inset 0 1px 0 var(--lb-spec-2), inset 0 -1px 0 var(--lb-edge-2); }
  .lb-pr { position: absolute; left: 6px; bottom: 3px; max-width: calc(100% - 12px); height: 3px; border-radius: var(--lb-r-pill); background: var(--a); box-shadow: 0 0 6px var(--ag); }
  .lb-boards {
    display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: var(--lb-r-pill);
    background: var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p); color: var(--lb-accent-ink); font-weight: 600; font-size: 11.5px;
  }

  /* Done: a round glass checkbox; checked = the accent gradient with a white tick */
  .lb-tickb {
    position: relative; width: 18px; height: 18px; margin: 0; padding: 0; box-sizing: border-box; border: 0; border-radius: 50%; vertical-align: middle; cursor: pointer;
    background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1.5px var(--lb-edge-3), var(--lb-sh-1);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease-spring);
  }
  .lb-tickb::after { content: ''; position: absolute; inset: -5px; }
  .lb-tickb::before {
    content: ''; position: absolute; left: 6px; top: 3.5px; width: 4px; height: 8px; box-sizing: border-box;
    border: solid var(--lb-on-accent); border-width: 0 1.8px 1.8px 0; transform: rotate(45deg) scale(0); transition: transform var(--lb-d-step) var(--lb-ease-spring);
  }
  .lb-tickb:hover { box-shadow: inset 0 0 0 1.5px var(--lb-accent-glow), var(--lb-sh-1); }
  .lb-tickb:active { transform: scale(.9); }
  .lb-tickb.lb-on { background: var(--lb-accent-fill); box-shadow: inset 0 1px 0 var(--lb-spec), 0 3px 8px -3px var(--lb-accent-glow); }
  .lb-tickb.lb-on::before { transform: rotate(45deg) scale(1); }
  .lb-static { display: inline-block; cursor: default; opacity: .6; }
  .lb-static:hover { box-shadow: inset 0 1px 0 var(--lb-spec), 0 3px 8px -3px var(--lb-accent-glow); }

  .lb-foot { margin: 6px 0 0; font: 400 12px/1.3 var(--lb-f-ui); }
  .lb-empty { margin-top: 6px; padding: 18px 16px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); }
  .lb-empty p { margin: 0; }
  .lb-empty-t { font: 600 13px/1.35 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-empty-s { margin-top: 2px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-link {
    margin: 12px 0 0; height: 28px; padding: 0 12px; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p);
    color: var(--lb-accent-ink); font: 600 12px/1 var(--lb-f-ui); cursor: pointer; transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-link:hover { background: var(--lb-accent-p); }
  .lb-link:active { transform: scale(var(--lb-press)); }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1359px) { .lb-c-act { display: none; } }
  @media (min-width: 1600px), (min-width: 768px) and (max-width: 1199px) { .lb-c-dur { display: table-cell; } }
</style>
