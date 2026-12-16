<script lang="ts">
  // Line zoom 4, Quarter (DESIGN §5.19): 13–14 week rows × Mon–Sun, cells 28 high with the date numeral and the stacked
  // day bar (6 high). Month names sit in a 48px left margin at each month's first week; the quarter's middle month
  // is shaded one glass step deeper, so the months read as three soft bands. A week column on the right sums the week; a totals line closes the quarter.
  // Clicking a day (or Enter on the focused cell) opens the Days zoom on it. Keyboard: a grid with one tab stop.
  import type { DateKey } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { labsKeys } from '../../keys.svelte';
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

  function cellOf(date: DateKey) {
    const day = meridian.day(date);
    const bar = dayBar(day, show, meridian.nowMin);
    const kept = keptOf(day, meridian.rhythmOn(date)?.keptPct);
    const status = meridian.statusOn(date).status;
    return {
      date, day, bar, kept, status, mark: marks.get(date) ?? null, out: !inQ(date),
      // month band: the quarter's middle month is shaded, so the three months read apart
      alt: (Number(date.slice(5, 7)) - 1) % 3 === 1,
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
            class:lb-out={c.out} class:lb-today={d.isToday} class:lb-iris={d.isToday} class:lb-over={d.capacity.over && !c.out}
            class:lb-alt={c.alt && !c.out}
            aria-current={d.isToday ? 'date' : undefined} data-lb-zoom-anchor={d.isToday ? '' : undefined}
            aria-label={describe(c)} title={describe(c)} onclick={() => onpick(c.date)} onkeydown={(e) => cellKey(e, c.date)} onfocus={() => (focusDate = c.date)}>
            <span class="lb-num" aria-hidden="true">{dayNum(c.date)}</span>
            {#if d.isToday}<span class="lb-fix lb-breathe" aria-hidden="true"></span>{/if}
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
            {#if ws.overDays}<span class="lb-crs">&nbsp;· {ws.overDays} over</span>{/if}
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
  /* GLASS.md §9.4–9.5: the quarter is one L1 glass panel (gloss over glass-1); days are small L2 glass tiles (no blur)
     that lift on hover, the middle month a shade deeper; today is white glass with an iris rim and an accent glow.
     The week sums are quiet glass capsules on the right; the quarter totals are a row of glass capsules below. */
  .lb-quarter {
    display: flex; flex-direction: column; gap: 10px; margin: 4px 12px 12px; padding: 14px 16px 16px; box-sizing: border-box;
    min-height: calc(100dvh - 48px - 47px - 42px - 16px - var(--lb-banner-h, 0px));
    border-radius: var(--lb-r-xl); background: var(--lb-gloss), var(--lb-glass-1);
    -webkit-backdrop-filter: var(--lb-blur-1); backdrop-filter: var(--lb-blur-1);
    box-shadow: var(--lb-sh-glass-1);
  }
  .lb-quarter > .lb-grid { flex: 1; display: flex; flex-direction: column; gap: 3px; }
  .lb-grid > .lb-row:not(.lb-head) { flex: 1 0 28px; }
  .lb-row { display: grid; grid-template-columns: 48px repeat(7, minmax(0, 1fr)) 212px; column-gap: 3px; }
  .lb-head { height: 22px; align-items: center; }
  .lb-cap { padding-left: 8px; font: 600 var(--lb-t-meta) var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-gut { position: relative; display: flex; align-items: center; }
  .lb-mname { font: 650 13px/1 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }

  .lb-cell {
    position: relative; min-height: 28px; box-sizing: border-box; display: flex; align-items: center; gap: 6px; padding: 0 8px;
    border-radius: var(--lb-r-sm); cursor: pointer; background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-step) var(--lb-ease-spring);
  }
  /* the quarter's middle month: one glass step deeper (a faint accent wash under the glass) */
  .lb-alt { background: var(--lb-gloss), linear-gradient(var(--lb-accent-t), var(--lb-accent-t)), var(--lb-glass-2); }
  .lb-cell:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); z-index: 1; }
  .lb-cell:active { transform: scale(var(--lb-press)); transition-duration: var(--lb-d-flap); }
  /* today: white glass with a prismatic iris rim (lb-iris) and an accent glow */
  .lb-today, .lb-today:hover { --lb-iris-w: 1.5px; background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), 0 6px 18px -6px var(--lb-accent-glow), 0 1px 10px -2px var(--lb-iris-glow); z-index: 1; }
  .lb-out, .lb-out:hover { cursor: default; background: transparent; box-shadow: inset 0 0 0 1px var(--lb-rule-2); transform: none; }
  .lb-out .lb-num { color: var(--lb-ink-4); }
  /* over capacity: a glowing course pill hanging from the top edge (course: over capacity) */
  .lb-over::after {
    content: ''; position: absolute; left: 6px; right: 6px; top: 0; height: 2.5px;
    border-radius: 0 0 var(--lb-r-pill) var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 2px 6px var(--lb-course-glow);
  }
  .lb-num { flex: none; width: 16px; font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; }
  /* today's date: a small accent pill */
  .lb-today .lb-num {
    width: auto; min-width: 20px; height: 18px; padding: 0 5px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
    border-radius: var(--lb-r-pill); background: var(--lb-accent-fill); color: var(--lb-on-accent); font-weight: 650; margin-left: -4px;
    box-shadow: inset 0 1px 0 var(--lb-spec), 0 3px 8px -3px var(--lb-accent-glow);
  }
  /* now (course) */
  .lb-fix { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 0 2px var(--lb-course-t), 0 0 6px var(--lb-course-glow); margin-left: -2px; }
  .lb-barw { flex: 1; min-width: 0; display: flex; }
  .lb-tri { flex: none; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tri.lb-strong { color: var(--lb-a-money); font-weight: 600; }

  /* the week sum: a quiet glass well */
  .lb-sum {
    display: flex; align-items: center; gap: 0; margin-left: 5px; padding: 0 12px; border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-rule-2);
    font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden;
  }
  .lb-wn { width: 34px; flex: none; color: var(--lb-ink-3); font-weight: 500; }
  .lb-sv { color: var(--lb-ink); font-weight: 600; }
  .lb-sl { color: var(--lb-ink-3); }
  .lb-wk { margin-left: 5px; padding-left: 10px; height: 100%; display: flex; align-items: center; }
  .lb-crs { color: var(--lb-course); font-weight: 600; }

  /* quarter totals: a row of floating glass capsules (one per figure) */
  .lb-totals {
    margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
    font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-totals > span {
    display: inline-flex; align-items: baseline; gap: 5px; min-height: 30px; box-sizing: border-box; padding: 6px 14px; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
  }
  .lb-totals > span.lb-crs { background: var(--lb-gloss), var(--lb-course-t); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-course-p), 0 4px 12px -6px var(--lb-course-glow); }
  .lb-totals b { font-weight: 650; color: var(--lb-ink); }
  .lb-totals .lb-crs b { color: var(--lb-course); }
  .lb-totals > .lb-tl { font-weight: 650; color: var(--lb-on-accent); letter-spacing: var(--lb-track-title); background: var(--lb-accent-fill); box-shadow: inset 0 1px 0 var(--lb-spec), 0 6px 14px -6px var(--lb-accent-glow); }
  .lb-k {
    display: inline-block; padding: 2px 6px; border-radius: var(--lb-r-xs); background: var(--lb-fill-2);
    box-shadow: inset 0 0 0 1px var(--lb-edge-2), inset 0 -1px 0 var(--lb-edge-3); font: 500 11px/1 var(--lb-f-key); color: var(--lb-ink-2);
  }
  @media (max-width: 767px) { .lb-k { font-size: 12px; } }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1199px) {
    .lb-quarter { margin: 4px 8px 8px; padding: 12px; min-height: calc(100dvh - 48px - 47px - 42px - 12px - var(--lb-banner-h, 0px)); }
    .lb-row { grid-template-columns: 40px repeat(7, minmax(0, 1fr)) 150px; }
    .lb-wn { width: 30px; }
    .lb-sl { display: none; }
  }
  @media (max-width: 767px) {
    .lb-quarter { margin: 0 8px 8px; padding: 10px 8px; gap: 8px; min-height: 0; border-radius: var(--lb-r-lg); }
    .lb-row { grid-template-columns: 32px repeat(7, minmax(0, 1fr)); }
    .lb-sum, .lb-wk { display: none; }
    .lb-cap { padding-left: 4px; font-size: 12px; }
    .lb-mname { font-size: 12px; }
    .lb-cell { height: 40px; flex-direction: column; align-items: stretch; justify-content: center; gap: 5px; padding: 0 4px; }
    .lb-num { width: auto; text-align: left; font-size: 12px; }
    .lb-today .lb-num { align-self: flex-start; margin-left: -2px; height: 17px; font-size: 12px; }
    .lb-fix { position: absolute; right: 4px; top: 6px; margin: 0; }
    .lb-barw { flex: none; }
    .lb-tri { position: absolute; right: 3px; bottom: 2px; font-size: 12px; }
    .lb-totals { font-size: 13.5px; gap: 6px; }
    .lb-totals > span { padding: 6px 12px; }
  }
</style>
