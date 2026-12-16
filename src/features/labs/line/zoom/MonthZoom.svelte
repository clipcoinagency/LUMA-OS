<script lang="ts">
  // Line zoom 3, Month (DESIGN §5.19): weeks as rows, Mon–Sun, one glass tile per day with the date, the capacity,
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
            class:lb-out={c.out} class:lb-today={d.isToday} class:lb-iris={d.isToday} class:lb-over={d.capacity.over} class:lb-past={d.isPast} class:lb-closed={c.kept !== null}
            aria-current={d.isToday ? 'date' : undefined} data-lb-zoom-anchor={d.isToday ? '' : undefined}
            aria-label={describe(c)} onclick={() => onpick(c.date)} onkeydown={(e) => cellKey(e, c.date)} onfocus={() => (focusDate = c.date)}>
            <div class="lb-in" aria-hidden="true">
              <div class="lb-top">
                <span class="lb-num">{dayNum(c.date)}</span>
                {#if d.isToday}<span class="lb-fix lb-breathe" title="Now"></span>{/if}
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
                <span class="lb-run lb-a-money" style:top="calc(100% - 24px + {runY(rp)}px)"></span>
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
  /* GLASS.md §9.4–9.5: the month is one L1 glass panel (gloss over glass-1) floating under the toolbar; each day is an
     L2 glass tile (gloss over glass-2, no blur) that lifts on hover; today is white glass with a prismatic iris rim and
     an accent glow. It fills the window (no empty band below the grid): rows share the height, 104 at least. */
  .lb-month {
    display: flex; flex-direction: column; gap: 10px; margin: 4px 12px 12px; padding: 14px 16px 16px; box-sizing: border-box;
    min-height: calc(100dvh - 48px - 47px - 42px - 16px - var(--lb-banner-h, 0px));
    border-radius: var(--lb-r-xl); background: var(--lb-gloss), var(--lb-glass-1);
    -webkit-backdrop-filter: var(--lb-blur-1); backdrop-filter: var(--lb-blur-1);
    box-shadow: var(--lb-sh-glass-1);
  }
  .lb-month > .lb-grid { flex: 1; display: flex; flex-direction: column; gap: 6px; }
  .lb-grid > .lb-row:not(.lb-head) { flex: 1 0 104px; }
  .lb-note { margin: 0; padding: 7px 14px; align-self: flex-start; border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .lb-key-run { display: inline-block; width: 22px; height: 2px; border-radius: var(--lb-r-pill); background: var(--lb-a-money); box-shadow: 0 0 6px var(--lb-a-money-g); }
  .lb-row { display: grid; grid-template-columns: 40px repeat(7, minmax(0, 1fr)); column-gap: 6px; }
  .lb-head { height: 24px; align-items: center; }
  .lb-cap { padding-left: 12px; font: 600 var(--lb-t-meta) var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-gut { padding: 12px 4px 0 0; text-align: right; font: 500 11px/1.25 var(--lb-f-ui); font-variant-numeric: tabular-nums; color: var(--lb-ink-3); }
  .lb-head .lb-gut { padding: 0; }

  .lb-cell {
    position: relative; min-height: 104px; border-radius: var(--lb-r-md); cursor: pointer;
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-step) var(--lb-ease-spring);
  }
  .lb-cell:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-cell:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-sh-glass-2); transition-duration: var(--lb-d-flap); }
  /* today: white glass with a prismatic iris rim (lb-iris) and a soft accent glow under it */
  .lb-today, .lb-today:hover { --lb-iris-w: 2px; background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), 0 10px 26px -10px var(--lb-accent-glow), 0 2px 12px -2px var(--lb-iris-glow); }
  /* out-of-month days: one muted look for every one of them — the plain fill well at .55, no rim, no course cue */
  .lb-out, .lb-out:hover { background: var(--lb-fill-1); box-shadow: none; opacity: .55; }
  .lb-out:hover { opacity: .8; }
  .lb-out.lb-over::after { display: none; }
  .lb-out .lb-num { color: var(--lb-ink-3); }
  .lb-out .lb-in { opacity: .62; }
  /* over capacity: a glowing course pill hanging from the top edge (course: over capacity) */
  .lb-over::after {
    content: ''; position: absolute; left: 14px; right: 14px; top: 0; height: 3px; z-index: 1;
    border-radius: 0 0 var(--lb-r-pill) var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 2px 8px var(--lb-course-glow);
  }
  .lb-in { position: relative; display: flex; flex-direction: column; gap: 6px; height: 100%; padding: 9px 10px 11px; box-sizing: border-box; }
  .lb-money .lb-in { padding-bottom: 30px; }
  /* a closed day's "kept" pill sits in the bottom-right corner: give it a line of its own */
  .lb-closed .lb-in { padding-bottom: 32px; }
  .lb-money .lb-closed .lb-in { padding-bottom: 56px; }
  .lb-top { display: flex; align-items: center; gap: 6px; min-height: 24px; }
  .lb-num { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; margin-left: -4px; font: 600 15px/1 var(--lb-f-ui); letter-spacing: -.01em; color: var(--lb-ink); }
  /* today's date: an accent pill */
  .lb-today .lb-num { padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill); background: var(--lb-accent-fill); color: var(--lb-on-accent); box-shadow: inset 0 1px 0 var(--lb-spec), 0 4px 10px -4px var(--lb-accent-glow); }
  /* now (course): a dot ringed with a soft course halo */
  .lb-fix { width: 8px; height: 8px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 0 3px var(--lb-course-t), 0 0 8px var(--lb-course-glow); flex: none; }
  .lb-stat { padding: 2px 8px; border-radius: var(--lb-r-pill); background: var(--lb-accent-t); box-shadow: var(--lb-hi-soft); font: 500 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-sp { flex: 1; }
  .lb-mark { display: flex; flex-direction: column; align-items: flex-end; font: 600 11px/1.25 var(--lb-f-ui); color: var(--lb-a-money); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 70%; }
  .lb-mark span { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .lb-capline { min-height: 14px; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-dim { color: var(--lb-ink-3); font-weight: 400; }
  .lb-crs { color: var(--lb-course); }
  .lb-b { font-weight: 600; }
  .lb-fixed { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .lb-fixed li { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-fixed .lb-t { color: var(--lb-ink); font-weight: 600; }
  .lb-fixed .lb-recede { color: var(--lb-ink-3); }
  .lb-fixed .lb-recede .lb-t { color: var(--lb-ink-3); }
  .lb-more { color: var(--lb-ink-3) !important; }
  /* closed days: a small "kept" pill */
  .lb-kept { position: absolute; right: 8px; bottom: 8px; padding: 1px 8px; border-radius: var(--lb-r-pill); background: var(--lb-good-t); box-shadow: var(--lb-hi-soft), 0 2px 8px -3px var(--lb-good-glow); font: 600 10.5px/1.4 var(--lb-f-ui); color: var(--lb-good); }
  .lb-money .lb-kept { bottom: 30px; }
  /* runway: a 2px money line along the bottom 24px of the week row, stepping on bill days (it bridges the tile gap) */
  .lb-run { position: absolute; left: -7px; right: 0; height: 2px; border-radius: var(--lb-r-pill); background: var(--lb-a-money); box-shadow: 0 0 6px var(--lb-a-money-g); }
  .lb-tri { position: absolute; left: 3px; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-a-money); }
  /* where the runway dips below zero (course: at risk) */
  .lb-dot { position: absolute; left: -4px; width: 8px; height: 8px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 0 3px var(--lb-course-t); }
  .lb-empty { margin: 0; padding: 8px 16px; align-self: flex-start; border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); color: var(--lb-ink-2); font: 400 var(--lb-t-body) var(--lb-f-ui); }
  .lb-k {
    display: inline-block; padding: 2px 6px; border-radius: var(--lb-r-xs); background: var(--lb-fill-2);
    box-shadow: inset 0 0 0 1px var(--lb-edge-2), inset 0 -1px 0 var(--lb-edge-3); font: 500 11px/1 var(--lb-f-key); color: var(--lb-ink-2);
  }
  @media (max-width: 767px) { .lb-k { font-size: 12px; } }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @media (max-width: 1199px) {
    .lb-month { margin: 4px 8px 8px; padding: 12px; min-height: calc(100dvh - 48px - 47px - 42px - 12px - var(--lb-banner-h, 0px)); }
    .lb-row { grid-template-columns: 32px repeat(7, minmax(0, 1fr)); column-gap: 5px; }
    .lb-month > .lb-grid { gap: 5px; }
    .lb-run { left: -6px; }
    .lb-cell { min-height: 96px; }
    .lb-fixed li:nth-child(2) { display: none; }
    .lb-mark { font-weight: 500; }
  }
  @media (max-width: 767px) {
    .lb-month { margin: 0 8px 8px; padding: 10px 8px; gap: 8px; min-height: 0; border-radius: var(--lb-r-lg); }
    .lb-row { grid-template-columns: repeat(7, minmax(0, 1fr)); column-gap: 4px; }
    .lb-month > .lb-grid { gap: 4px; }
    .lb-run { left: -5px; }
    .lb-tri { font-size: 12px; }
    .lb-gut { display: none; }
    .lb-cap { padding-left: 0; text-align: center; font-size: 12px; }
    .lb-cell { min-height: 58px; border-radius: var(--lb-r-sm); }
    .lb-in { padding: 6px 4px; gap: 6px; align-items: stretch; }
    .lb-top { justify-content: center; min-height: 22px; }
    .lb-num { margin-left: 0; height: 22px; min-width: 22px; font-size: 14px; }
    .lb-sp { display: none; }
    .lb-fix { position: absolute; left: 5px; top: 5px; width: 6px; height: 6px; }
    .lb-money .lb-in { padding-bottom: 28px; }
    .lb-closed .lb-in { padding-bottom: 6px; }
    .lb-money .lb-closed .lb-in { padding-bottom: 28px; }
    .lb-capline, .lb-fixed, .lb-kept, .lb-stat { display: none; }
    .lb-mark { position: absolute; right: 3px; top: 5px; font-size: 12px; }
    .lb-mark span { font-size: 0; }
    .lb-mark span::first-letter { font-size: 12px; }
  }
</style>
