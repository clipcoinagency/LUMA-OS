<script lang="ts">
  // Line zoom 3, Month (DESIGN §5.19): weeks as rows, Mon–Sun, one ruled cell per day with the date, the capacity,
  // a stacked day bar (lived solid, planned outlined), the first fixed items and the kept % of closed days.
  // Money lens adds bill/payday markers with names and the runway line; Body/Focus make other areas recede.
  // Clicking a day (or Enter on the focused cell) opens the Days zoom on it. Keyboard: a grid with one tab stop.
  import type { DateKey } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { labsKeys } from '../../keys.svelte';
  import { fmtDur, fmtMoney, hm, isoWeek, monthLong, weekdayLong, dayNum, monthShort, WEEKDAYS_SHORT } from '../../logic/time';
  import { STATUS_LABEL } from '../../logic/status';
  import DayBar from './DayBar.svelte';
  import { dayBar, fixedLines, focusMin, keptOf, moneyMarks, runway, type RunwayPoint } from './month';
  import { inMonth, monthWeeks, periodRange, periodShift } from './period';
  import { gridMove } from './gridKeys';

  let { anchor, onpick }: { anchor: DateKey; onpick: (date: DateKey) => void } = $props();

  const weeks = $derived(monthWeeks(anchor));
  $effect(() => { const r = periodRange(3, anchor); void meridian.ensureRange(r.from, r.to); });

  const lens = $derived(meridian.prefs.lens);
  const show = $derived(meridian.prefs.show);
  const money = $derived(meridian.life?.money ?? null);
  const marks = $derived(moneyMarks(money));
  const cur = $derived(money?.currency ?? 'USD');

  type Cell = ReturnType<typeof cellOf>;
  function cellOf(date: DateKey) {
    const day = meridian.day(date);
    const bar = dayBar(day, show, meridian.nowMin);
    const fixed = fixedLines(day, 2);
    const kept = keptOf(day, meridian.rhythmOn(date)?.keptPct);
    const status = meridian.statusOn(date).status;
    return { date, day, bar, fixed, kept, status, mark: marks.get(date) ?? null, out: !inMonth(date, anchor) };
  }
  const rows = $derived(weeks.map((w) => w.map(cellOf)));
  const anyData = $derived(rows.some((r) => r.some((c) => !c.out && (c.bar.segs.length > 0 || c.day.untimed.length > 0))));

  // ---- Money lens: runway from today to the end of this month
  const run = $derived(lens === 'money' ? runway(meridian.today, money) : null);
  const runBy = $derived(new Map((run ?? []).map((p) => [p.date, p])));
  const runMax = $derived(Math.max(1, ...(run ?? []).map((p) => p.valueMinor)));
  const runY = (p: RunwayPoint) => 3 + (1 - Math.min(1, Math.max(0, p.valueMinor / runMax))) * 17;
  const firstBelow = $derived(run?.find((p) => p.below)?.date ?? null);

  // ---- focus (roving tab stop)
  let focusDate = $state<DateKey | null>(null);
  const active = $derived(focusDate && inMonth(focusDate, anchor) ? focusDate : inMonth(meridian.today, anchor) ? meridian.today : anchor);
  let grid: HTMLDivElement | undefined = $state();
  function moveTo(d: DateKey) {
    focusDate = d;
    if (!inMonth(d, anchor)) meridian.setAnchor(d);
    queueMicrotask(() => grid?.querySelector<HTMLElement>(`[data-date="${d}"]`)?.focus());
  }
  function cellKey(e: KeyboardEvent, date: DateKey) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onpick(date); return; }
    const to = gridMove(e.key, date, e.shiftKey);
    if (!to) return;
    e.preventDefault(); e.stopPropagation();
    moveTo(to);
  }
  // page keys: ←/→ step a month (J/K are LinePage's) when the grid doesn't have focus (the grid's own arrows move the day)
  const step = (dir: -1 | 1) => meridian.setAnchor(periodShift(3, anchor, dir));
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
    } else parts.push(day.isPast ? 'nothing recorded' : `${fmtDur(day.capacity.capacityMin)} open`);
    if (c.status !== 'active') parts.push(STATUS_LABEL[c.status]);
    if (c.kept !== null) parts.push(`closed, ${c.kept}% kept`);
    if (c.fixed.shown.length) parts.push(`fixed: ${c.fixed.shown.map((b) => `${hm(b.start)} ${b.item.title}`).join(', ')}${c.fixed.more ? `, and ${c.fixed.more} more` : ''}`);
    if (c.mark?.outMinor) parts.push(`bills ${fmtMoney(c.mark.outMinor, cur)}`);
    if (c.mark?.inMinor) parts.push(`income ${fmtMoney(c.mark.inMinor, cur)}`);
    return parts.join('. ');
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
</script>

<section class="lb-month" class:lb-money={lens === 'money'} aria-label="Month, {monthLong(anchor)} {anchor.slice(0, 4)}">
  {#if lens === 'money'}
    <p class="lb-note">
      {#if run}
        <span class="lb-key-run" aria-hidden="true"></span> Left to spend after the bills still due this month, at each day's end.
        {#if firstBelow}<span class="lb-crs">Dips below zero on {weekdayLong(firstBelow)} {dayNum(firstBelow)} {monthShort(firstBelow)}.</span>{/if}
      {:else if money?.financeActive}
        No runway: Life OS Money has no income recorded this month, so there is nothing honest to project.
      {:else}
        No runway: there are no bills or income in Life OS Money yet.
      {/if}
    </p>
  {/if}

  <div class="lb-grid" role="grid" aria-label="{monthLong(anchor)} {anchor.slice(0, 4)}, by week" aria-readonly="true" bind:this={grid}>
    <div class="lb-row lb-head" role="row">
      <span class="lb-gut" role="columnheader"><span class="lb-sr">Week</span></span>
      {#each order as w (w)}<span class="lb-cap" role="columnheader">{WEEKDAYS_SHORT[w]}</span>{/each}
    </div>
    {#each rows as week (week[0]!.date)}
      <div class="lb-row" role="row">
        <span class="lb-gut" role="rowheader">W{isoWeek(week[0]!.date)}</span>
        {#each week as c (c.date)}
          {@const d = c.day}
          {@const rp = runBy.get(c.date)}
          <div class="lb-cell" role="gridcell" tabindex={c.date === active ? 0 : -1} data-date={c.date}
            class:lb-out={c.out} class:lb-today={d.isToday} class:lb-over={d.capacity.over} class:lb-past={d.isPast}
            aria-current={d.isToday ? 'date' : undefined} data-lb-zoom-anchor={d.isToday ? '' : undefined}
            aria-label={describe(c)} onclick={() => onpick(c.date)} onkeydown={(e) => cellKey(e, c.date)} onfocus={() => (focusDate = c.date)}>
            <div class="lb-in" aria-hidden="true">
              <div class="lb-top">
                <span class="lb-num">{dayNum(c.date)}</span>
                {#if d.isToday}<span class="lb-fix" title="Now"></span>{/if}
                {#if c.status !== 'active' && !c.out}<span class="lb-stat">{STATUS_LABEL[c.status]}</span>{/if}
                <span class="lb-sp"></span>
                {#if c.mark}
                  <span class="lb-mark" title={[...c.mark.out.map((b) => `${b.name} ${fmtMoney(b.amountMinor, cur, 'out')}`), ...c.mark.in.map((b) => `${b.name} ${fmtMoney(b.amountMinor, cur, 'in')}`)].join(' · ')}>
                    {#if c.mark.outMinor}<span>▼ {#if lens === 'money'}{c.mark.out[0]!.name}{c.mark.out.length > 1 ? ` +${c.mark.out.length - 1}` : ''} {/if}{fmtMoney(c.mark.outMinor, cur)}</span>{/if}
                    {#if c.mark.inMinor}<span>▲ {#if lens === 'money'}{c.mark.in[0]!.name} {/if}{fmtMoney(c.mark.inMinor, cur, 'in')}</span>{/if}
                  </span>
                {/if}
              </div>
              <div class="lb-capline">
                {#if lens === 'focus'}
                  {#if c.bar.livedMin + c.bar.planMin > 0}Focus {fmtDur(focusMin(c.bar))}{/if}
                {:else if lens === 'money' && d.isToday && money?.safeDailyMinor != null}
                  {fmtMoney(money.safeDailyMinor, cur)} safe today
                {:else if c.bar.livedMin + c.bar.planMin > 0}
                  <span class:lb-crs={d.capacity.over}>{fmtDur(d.capacity.plannedMin)} / {fmtDur(d.capacity.capacityMin)}</span>{#if d.capacity.over}<span class="lb-crs lb-b">{' '}· over {fmtDur(d.capacity.overMin)}</span>{/if}
                {:else if !d.isPast}
                  <span class="lb-dim">{fmtDur(d.capacity.capacityMin)} open</span>
                {/if}
              </div>
              <DayBar bar={c.bar} capacityMin={d.capacity.capacityMin} closed={d.closed} {lens} height={10} />
              <ul class="lb-fixed">
                {#each c.fixed.shown as b (b.item.id)}<li class:lb-recede={lens !== 'time' && lens !== 'focus' && b.item.area !== lens}><span class="lb-t">{hm(b.start)}</span> {b.item.title}</li>{/each}
                {#if c.fixed.more}<li class="lb-more">+{c.fixed.more} more</li>{/if}
              </ul>
              {#if c.kept !== null}<span class="lb-kept">{c.kept}% kept</span>{/if}
              {#if rp}
                <span class="lb-run" style:top="calc(100% - 24px + {runY(rp)}px)"></span>
                {#if rp.billMinor}<span class="lb-tri" style:top="calc(100% - 24px + {runY(rp) - 7}px)">▼</span>{/if}
                {#if rp.date === firstBelow}<span class="lb-dot" style:top="calc(100% - 24px + {runY(rp) - 3}px)"></span>{/if}
              {/if}
            </div>
          </div>
        {/each}
      </div>
    {/each}
  </div>
  {#if !anyData}
    <p class="lb-empty">Nothing planned or lived in {monthLong(anchor)} yet. Press <span class="lb-k">N</span> to add something with a date.</p>
  {/if}
</section>

<style>
  /* the month fills the window under the toolbar (no empty band below the grid): rows share the height, 108 at least */
  .lb-month { display: flex; flex-direction: column; padding: 0 24px 24px; box-sizing: border-box; min-height: calc(100dvh - 48px - 47px - 42px - var(--lb-banner-h, 0px)); }
  .lb-month > .lb-grid { flex: 1; display: flex; flex-direction: column; }
  .lb-grid > .lb-row:not(.lb-head) { flex: 1 0 108px; }
  .lb-note { margin: 0; padding: 8px 0; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .lb-key-run { display: inline-block; width: 22px; border-top: 2px solid var(--lb-a-money); }
  .lb-grid { border-bottom: 1px solid var(--lb-ink); }
  .lb-row { display: grid; grid-template-columns: 48px repeat(7, minmax(0, 1fr)); border-bottom: 1px solid var(--lb-rule); }
  .lb-row:last-child { border-bottom: 0; }
  .lb-head { border-bottom: 1px solid var(--lb-ink); height: 28px; align-items: center; }
  .lb-cap { padding-left: 10px; font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-3); }
  .lb-gut { padding: 8px 0 0; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-head .lb-gut { padding: 0; }

  .lb-cell { position: relative; min-height: 108px; border-left: 1px solid var(--lb-rule); background: var(--lb-page); cursor: pointer; outline-offset: -2px; transition: background-color var(--lb-d-step) var(--lb-ease); }
  .lb-cell:hover { background: var(--lb-page-2); }
  .lb-today, .lb-today:hover { background: var(--lb-sheet); }
  .lb-out .lb-num { color: var(--lb-ink-3); }
  .lb-out { background: var(--lb-page); }
  .lb-out .lb-in { opacity: .72; }
  /* over capacity: 3px course rule along the top (magenta: over capacity) */
  .lb-over::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: var(--lb-course); z-index: 1; }
  .lb-in { position: relative; display: flex; flex-direction: column; gap: 5px; height: 100%; padding: 8px 10px 10px; box-sizing: border-box; }
  .lb-money .lb-in { padding-bottom: 30px; }
  .lb-top { display: flex; align-items: center; gap: 6px; min-height: 22px; }
  .lb-num { font: 300 20px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-today .lb-num { font-weight: 600; }
  /* the position-fix mark: now (magenta) */
  .lb-fix { width: 9px; height: 9px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--lb-course); background: var(--lb-sheet); flex: none; position: relative; }
  .lb-fix::after { content: ''; position: absolute; inset: 3px; border-radius: 50%; background: var(--lb-course); }
  .lb-stat { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); border: 1px solid var(--lb-rule); padding: 0 4px; }
  .lb-sp { flex: 1; }
  .lb-mark { display: flex; flex-direction: column; align-items: flex-end; font: 600 11px/1.25 var(--lb-f-ui); color: var(--lb-a-money); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 70%; }
  .lb-mark span { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .lb-capline { min-height: 14px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-dim { color: var(--lb-ink-3); }
  .lb-crs { color: var(--lb-course); }
  .lb-b { font-weight: 600; }
  .lb-fixed { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
  .lb-fixed li { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-fixed .lb-t { color: var(--lb-ink); font-weight: 600; }
  .lb-fixed .lb-recede { color: var(--lb-ink-3); }
  .lb-fixed .lb-recede .lb-t { color: var(--lb-ink-3); }
  .lb-more { color: var(--lb-ink-3) !important; }
  .lb-kept { position: absolute; right: 10px; bottom: 8px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-money .lb-kept { bottom: 30px; }
  /* runway: a 2px money line along the bottom 24px of the week row, stepping on bill days */
  .lb-run { position: absolute; left: -1px; right: 0; height: 0; border-top: 2px solid var(--lb-a-money); }
  .lb-tri { position: absolute; left: 3px; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-a-money); }
  /* where the runway dips below zero (magenta: at risk) */
  .lb-dot { position: absolute; left: -4px; width: 8px; height: 8px; border-radius: 50%; background: var(--lb-course); }
  .lb-empty { margin: 0; padding: 14px 0; border-bottom: 1px solid var(--lb-rule); color: var(--lb-ink-2); font: 400 13px/1.35 var(--lb-f-ui); }
  .lb-k { display: inline-block; padding: 1px 4px; border: 1px solid var(--lb-rule); background: var(--lb-sheet); font: 400 11px/1 var(--lb-f-key); color: var(--lb-ink-2); }
  @media (max-width: 767px) { .lb-k { font-size: 12px; } }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1199px) {
    .lb-month { padding: 0 16px 16px; }
    .lb-row { grid-template-columns: 36px repeat(7, minmax(0, 1fr)); }
    .lb-cell { min-height: 96px; }
    .lb-fixed li:nth-child(2) { display: none; }
    .lb-mark { font-weight: 400; }
  }
  @media (max-width: 767px) {
    .lb-row { grid-template-columns: repeat(7, minmax(0, 1fr)); }
    .lb-month { min-height: 0; }
    .lb-tri { font-size: 12px; }
    .lb-gut { display: none; }
    .lb-cap { padding-left: 6px; font-size: 12px; }
    .lb-cell { min-height: 60px; }
    .lb-in { padding: 6px 5px 6px; gap: 4px; }
    .lb-money .lb-in { padding-bottom: 28px; }
    .lb-num { font-size: 17px; }
    .lb-capline, .lb-fixed, .lb-kept, .lb-stat { display: none; }
    .lb-mark { position: absolute; right: 3px; top: 5px; font-size: 12px; }
    .lb-mark span { font-size: 0; }
    .lb-mark span::first-letter { font-size: 12px; }
  }
</style>
