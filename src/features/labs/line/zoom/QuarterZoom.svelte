<script lang="ts">
  // Line zoom 4, Quarter (DESIGN §5.19): 13–14 week rows × Mon–Sun, cells 28 high with the date numeral and the stacked
  // day bar (6 high). Month names sit in a 48px left margin at each month's first week; month boundaries are drawn as
  // strong ink rules (a stepped line). A week column on the right sums the week; a totals line closes the quarter.
  // Clicking a day (or Enter on the focused cell) opens the Days zoom on it. Keyboard: a grid with one tab stop.
  import type { DateKey } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { labsKeys } from '../../keys.svelte';
  import { addDays } from '../../../../lib/util/dates';
  import { fmtDur, fmtMoney, isoWeek, monthLong, weekdayLong, dayNum, WEEKDAYS_SHORT, MONTHS_LONG } from '../../logic/time';
  import { STATUS_LABEL } from '../../logic/status';
  import DayBar from './DayBar.svelte';
  import { dayBar, focusMin, keptOf, moneyMarks } from './month';
  import { periodRange, periodShift, quarterOf, quarterWeeks } from './period';
  import { gridMove } from './gridKeys';
  import { quarterTotals, weekTotals } from './quarter';

  let { anchor, onpick }: { anchor: DateKey; onpick: (date: DateKey) => void } = $props();

  const q = $derived(quarterOf(anchor));
  const weeks = $derived(quarterWeeks(anchor));
  $effect(() => { const r = periodRange(4, anchor); void meridian.ensureRange(r.from, r.to); });

  const lens = $derived(meridian.prefs.lens);
  const show = $derived(meridian.prefs.show);
  const money = $derived(meridian.life?.money ?? null);
  const marks = $derived(moneyMarks(money));
  const cur = $derived(money?.currency ?? 'USD');
  const inQ = (d: DateKey) => d >= q.from && d <= q.to;
  const mon = (d: DateKey) => d.slice(0, 7);

  function cellOf(date: DateKey) {
    const day = meridian.day(date);
    const bar = dayBar(day, show, meridian.nowMin);
    const kept = keptOf(day, meridian.rhythmOn(date)?.keptPct);
    const status = meridian.statusOn(date).status;
    return {
      date, day, bar, kept, status, mark: marks.get(date) ?? null, out: !inQ(date),
      // month boundary: a strong rule above when the day a week earlier is in another month, left when yesterday is
      mtop: mon(addDays(date, -7)) !== mon(date), mleft: mon(addDays(date, -1)) !== mon(date),
    };
  }
  type Cell = ReturnType<typeof cellOf>;
  const rows = $derived(weeks.map((w) => w.map(cellOf)));
  const weekSums = $derived(rows.map((r) => weekTotals(r.filter((c) => !c.out).map((c) => ({ planMin: c.day.capacity.plannedMin, livedMin: c.bar.livedMin, focusMin: focusMin(c.bar), over: c.day.capacity.over })))));
  const totals = $derived(quarterTotals(rows.flat().filter((c) => !c.out).map((c) => ({ planMin: c.day.capacity.plannedMin, livedMin: c.bar.livedMin, over: c.day.capacity.over, closed: c.day.closed }))));
  /** the month whose name goes in the margin of row `i` (the row holding that month's 1st) */
  const monthStart = (row: Cell[]) => row.find((c) => !c.out && dayNum(c.date) === 1)?.date ?? (row === rows[0] ? q.from : null);

  // ---- focus (roving tab stop)
  let focusDate = $state<DateKey | null>(null);
  const active = $derived(focusDate && inQ(focusDate) ? focusDate : inQ(meridian.today) ? meridian.today : q.from);
  let grid: HTMLDivElement | undefined = $state();
  function moveTo(d: DateKey) {
    focusDate = d;
    if (!inQ(d)) meridian.setAnchor(d);
    queueMicrotask(() => grid?.querySelector<HTMLElement>(`[data-date="${d}"]`)?.focus());
  }
  function cellKey(e: KeyboardEvent, date: DateKey) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onpick(date); return; }
    // PageUp/PageDown move a month; Shift a quarter
    const to = e.key === 'PageUp' || e.key === 'PageDown' ? periodShift(e.shiftKey ? 4 : 3, date, e.key === 'PageUp' ? -1 : 1) : gridMove(e.key, date, e.shiftKey);
    if (!to) return;
    e.preventDefault(); e.stopPropagation();
    moveTo(to);
  }
  const step = (dir: -1 | 1) => meridian.setAnchor(periodShift(4, anchor, dir));
  $effect(() => labsKeys.register([
    { key: 'ArrowLeft', run: () => step(-1) },
    { key: 'ArrowRight', run: () => step(1) },
  ]));

  function describe(c: Cell): string {
    const { day, bar } = c;
    const parts = [`${weekdayLong(c.date)} ${dayNum(c.date)} ${monthLong(c.date)}${day.isToday ? ', today' : ''}`];
    if (bar.livedMin + bar.planMin > 0) {
      parts.push(`${fmtDur(day.capacity.plannedMin)} planned of ${fmtDur(day.capacity.capacityMin)}`);
      if (day.capacity.over) parts.push(`over by ${fmtDur(day.capacity.overMin)}`);
      if (bar.livedMin) parts.push(`${fmtDur(bar.livedMin)} lived`);
      if (lens === 'focus') parts.push(`focus ${fmtDur(focusMin(bar))}`);
    } else parts.push(day.isPast ? 'nothing recorded' : `${fmtDur(day.capacity.capacityMin)} open`);
    if (c.status !== 'active') parts.push(STATUS_LABEL[c.status]);
    if (c.kept !== null) parts.push(`closed, ${c.kept}% kept`);
    if (c.mark?.outMinor) parts.push(`bills ${c.mark.out.map((b) => b.name).join(', ')} ${fmtMoney(c.mark.outMinor, cur)}`);
    if (c.mark?.inMinor) parts.push(`income ${fmtMoney(c.mark.inMinor, cur)}`);
    return parts.join('. ');
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
</script>

<section class="lb-quarter" aria-label="Quarter, Q{q.q} {q.year}">
  <div class="lb-grid" role="grid" aria-label="Q{q.q} {q.year}, {MONTHS_LONG[q.months[0]!]} to {MONTHS_LONG[q.months[2]!]}, by week" aria-readonly="true" bind:this={grid}>
    <div class="lb-row lb-head" role="row">
      <span class="lb-gut" role="columnheader"><span class="lb-sr">Month</span></span>
      {#each order as w (w)}<span class="lb-cap" role="columnheader">{WEEKDAYS_SHORT[w]}</span>{/each}
      <span class="lb-cap lb-wk" role="columnheader">Week</span>
    </div>
    {#each rows as week, i (week[0]!.date)}
      {@const ms = monthStart(week)}
      {@const ws = weekSums[i]!}
      <div class="lb-row" role="row">
        <span class="lb-gut" role="rowheader">{#if ms}<span class="lb-mname">{monthLong(ms).slice(0, 3)}</span>{/if}<span class="lb-sr">Week {isoWeek(week[0]!.date)}</span></span>
        {#each week as c (c.date)}
          {@const d = c.day}
          <div class="lb-cell" role="gridcell" tabindex={c.date === active ? 0 : -1} data-date={c.date}
            class:lb-out={c.out} class:lb-today={d.isToday} class:lb-over={d.capacity.over && !c.out}
            class:lb-mtop={c.mtop && i > 0} class:lb-mleft={c.mleft && week[0]!.date !== c.date}
            aria-current={d.isToday ? 'date' : undefined} data-lb-zoom-anchor={d.isToday ? '' : undefined}
            aria-label={describe(c)} title={describe(c)} onclick={() => onpick(c.date)} onkeydown={(e) => cellKey(e, c.date)} onfocus={() => (focusDate = c.date)}>
            <span class="lb-num" aria-hidden="true">{dayNum(c.date)}</span>
            {#if d.isToday}<span class="lb-fix" aria-hidden="true"></span>{/if}
            <span class="lb-barw" aria-hidden="true">
              {#if !c.out}<DayBar bar={c.bar} capacityMin={d.capacity.capacityMin} closed={d.closed} {lens} height={6} />{/if}
            </span>
            {#if c.mark && !c.out}
              <span class="lb-tri" class:lb-strong={lens === 'money'} aria-hidden="true">{c.mark.outMinor ? '▼' : ''}{c.mark.inMinor ? '▲' : ''}</span>
            {/if}
          </div>
        {/each}
        <span class="lb-sum" role="gridcell">
          <span class="lb-wn">W{isoWeek(week[0]!.date)}</span>
          {#if ws.planMin + ws.livedMin > 0}
            {#if lens === 'focus'}<span class="lb-sl">Focus&nbsp;</span><span class="lb-sv">{fmtDur(ws.focusMin)}</span>
            {:else}<span class="lb-sv">{fmtDur(ws.planMin)}</span><span class="lb-sl">&nbsp;planned</span>{/if}
            {#if ws.overDays}<span class="lb-crs">{' '}· {ws.overDays} over</span>{/if}
          {:else}<span class="lb-sl">—</span>{/if}
        </span>
      </div>
    {/each}
  </div>
  <p class="lb-totals">
    <span class="lb-tl">Q{q.q} {q.year}</span>
    {#if totals.planMin + totals.livedMin > 0}
      <span><b>{fmtDur(totals.planMin)}</b> planned</span>
      <span><b>{fmtDur(totals.livedMin)}</b> lived</span>
      <span class:lb-crs={totals.overDays > 0}><b>{totals.overDays}</b> {totals.overDays === 1 ? 'day' : 'days'} over capacity</span>
      <span><b>{totals.closed}</b> of {totals.days} days closed</span>
    {:else}
      <span>Nothing planned or lived this quarter yet. Press <span class="lb-k">N</span> to add something with a date.</span>
    {/if}
  </p>
</section>

<style>
  .lb-quarter { display: flex; flex-direction: column; padding: 0 24px 24px; box-sizing: border-box; min-height: calc(100dvh - 48px - 47px - 42px - var(--lb-banner-h, 0px)); }
  .lb-quarter > .lb-grid { flex: 1; display: flex; flex-direction: column; }
  .lb-grid > .lb-row:not(.lb-head) { flex: 1 0 28px; }
  .lb-grid { border-bottom: 1px solid var(--lb-ink); }
  .lb-row { display: grid; grid-template-columns: 48px repeat(7, minmax(0, 1fr)) 176px; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-head { border-bottom: 1px solid var(--lb-ink); height: 28px; align-items: center; }
  .lb-cap { padding-left: 8px; font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-3); }
  .lb-gut { position: relative; display: flex; align-items: center; }
  .lb-mname { font: 600 13px/1 var(--lb-f-ui); color: var(--lb-ink); }

  .lb-cell {
    position: relative; min-height: 28px; box-sizing: border-box; display: flex; align-items: center; gap: 6px; padding: 0 8px;
    border-left: 1px solid var(--lb-rule-2); background: var(--lb-page); cursor: pointer; outline-offset: -2px;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-cell:hover { background: var(--lb-page-2); }
  .lb-today, .lb-today:hover { background: var(--lb-sheet); }
  /* month boundaries: strong rules, a stepped line between months */
  .lb-mtop { box-shadow: inset 0 1px 0 var(--lb-ink); }
  .lb-mleft { border-left-color: var(--lb-ink); }
  .lb-mtop.lb-mleft { box-shadow: inset 0 1px 0 var(--lb-ink); }
  .lb-out { cursor: default; background: var(--lb-page); }
  .lb-out .lb-num { color: var(--lb-ink-4); }
  /* over capacity: 3px course rule along the top (magenta: over capacity) */
  .lb-over::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: var(--lb-course); }
  .lb-num { flex: none; width: 16px; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; }
  .lb-today .lb-num { color: var(--lb-ink); font-weight: 600; }
  /* the position-fix mark: now (magenta) */
  .lb-fix { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--lb-course); margin-left: -3px; }
  .lb-barw { flex: 1; min-width: 0; display: flex; }
  .lb-tri { flex: none; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tri.lb-strong { color: var(--lb-a-money); font-weight: 600; }

  .lb-sum { display: flex; align-items: baseline; gap: 0; padding-left: 12px; border-left: 1px solid var(--lb-rule); font: 400 11px/28px var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; }
  .lb-wn { width: 34px; flex: none; color: var(--lb-ink-3); }
  .lb-sv { color: var(--lb-ink); font-weight: 600; }
  .lb-sl { color: var(--lb-ink-3); }
  .lb-wk { padding-left: 12px; border-left: 1px solid var(--lb-rule); height: 100%; display: flex; align-items: center; }
  .lb-crs { color: var(--lb-course); }

  .lb-totals { margin: 0; padding: 10px 0; display: flex; flex-wrap: wrap; gap: 6px 22px; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); border-bottom: 1px solid var(--lb-rule); }
  .lb-totals b { font-weight: 600; color: var(--lb-ink); }
  .lb-totals .lb-crs b { color: var(--lb-course); }
  .lb-tl { font-weight: 600; color: var(--lb-ink); }
  .lb-k { display: inline-block; padding: 1px 4px; border: 1px solid var(--lb-rule); background: var(--lb-sheet); font: 400 11px/1 var(--lb-f-key); color: var(--lb-ink-2); }
  @media (max-width: 767px) { .lb-k { font-size: 12px; } }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1199px) {
    .lb-quarter { padding: 0 16px 16px; }
    .lb-row { grid-template-columns: 40px repeat(7, minmax(0, 1fr)) 120px; }
    .lb-wn { width: 30px; }
    .lb-sl { display: none; }
  }
  @media (max-width: 767px) {
    .lb-row { grid-template-columns: 34px repeat(7, minmax(0, 1fr)); }
    .lb-quarter { min-height: 0; }
    .lb-sum, .lb-wk { display: none; }
    .lb-cap { padding-left: 4px; font-size: 12px; letter-spacing: .04em; }
    .lb-mname { font-size: 12px; }
    .lb-cell { height: 40px; flex-direction: column; align-items: stretch; justify-content: center; gap: 5px; padding: 0 4px; }
    .lb-num { width: auto; text-align: left; font-size: 12px; }
    .lb-fix { position: absolute; right: 4px; top: 6px; margin: 0; }
    .lb-barw { flex: none; }
    .lb-tri { position: absolute; right: 3px; bottom: 2px; font-size: 12px; }
    .lb-totals { font-size: 13.5px; }
  }
</style>
