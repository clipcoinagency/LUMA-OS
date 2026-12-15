<script lang="ts">
  // Close ledger (DESIGN §5.26 left column, item 2): Item | Planned | Lived | Δ | Verdict. Sorted by the size of Δ;
  // items kept as planned fold into one row ("9 kept as planned ›"). Δ is in course when it isn't zero. This table is
  // also the text alternative of the comparison strips.
  import type { DateKey } from '../types';
  import { DRIFT_MIN, verdictLabel, type DiffRow } from '../logic/diff';
  import { fmtDayShort, fmtDrift, fmtDur, fmtRange, weekdayShort } from '../logic/time';
  import { meridian } from '../data/store.svelte';

  let { rows, date }: { rows: DiffRow[]; date: DateKey } = $props();
  let showKept = $state(false);
  const changed = $derived(rows.filter((r) => r.verdict !== 'kept'));
  const kept = $derived(rows.filter((r) => r.verdict === 'kept'));
  const fmtDay = (d: DateKey) => weekdayShort(d);

  /** an added item whose time has not come yet (it has nothing lived to show) */
  const ahead = (r: DiffRow): boolean => r.verdict === 'added' && !r.lived && (date > meridian.today || (date === meridian.today && (r.now?.start ?? 0) >= meridian.nowMin));
  // Lived comes only from lived records (timers, ticks, workouts): a planned slot is never shown as lived
  const livedCell = (r: DiffRow): string => {
    if (r.lived) return fmtRange(r.lived.start, r.lived.end);
    if (r.verdict === 'moved' && r.now) {
      if (r.now.date !== date) return `${fmtDayShort(r.now.date)}${r.now.start !== null ? ` ${fmtRange(r.now.start, r.now.end ?? r.now.start)}` : ''}`;
      return r.now.start !== null && r.now.end !== null ? `→ ${fmtRange(r.now.start, r.now.end)}` : '—';
    }
    return '—';
  };
  /** "13m of 1h" when the lived length differs from the planned length */
  const durNote = (r: DiffRow): string | null => {
    if (!r.lived || !r.plan) return null;
    const l = r.lived.end - r.lived.start, p = r.plan.end - r.plan.start;
    return Math.abs(l - p) >= DRIFT_MIN ? `${fmtDur(l)} of ${fmtDur(p)}` : null;
  };
  /** Δ is the same figure the verdict names: the start shift (late, early, moved), or the end shift (overran, short) */
  const shift = (r: DiffRow): number => (r.verdict === 'overran' || r.verdict === 'short' ? r.endDelta : r.startDelta);
  const verdict = (r: DiffRow): string => (ahead(r) ? 'added · ahead' : verdictLabel(r, fmtDay));
  const delta = (r: DiffRow): string => {
    if (r.verdict === 'skipped' || r.verdict === 'pending' || r.verdict === 'added') return '—';
    if (r.verdict === 'moved' && r.startDelta === 0 && r.endDelta === 0) return '—';
    const v = shift(r);
    return v === 0 ? '0' : fmtDrift(v);
  };
  const attention = (r: DiffRow) => r.verdict !== 'kept' && r.verdict !== 'early' && r.verdict !== 'pending' && r.verdict !== 'added';
</script>

<table class="lb-lg">
  <caption class="lb-lg-cap">Ledger · plan against lived</caption>
  <thead>
    <tr><th scope="col">Item</th><th scope="col">Planned</th><th scope="col">Lived</th><th scope="col" class="lb-lg-num">Δ</th><th scope="col">Verdict</th></tr>
  </thead>
  <tbody>
    {#each changed as r (r.itemId)}
      <tr class:lb-lg-skip={r.verdict === 'skipped'}>
        <td class="lb-lg-item"><span class="lb-lg-sq lb-a-{r.area}" aria-hidden="true"></span><span class="lb-lg-title">{r.title}</span></td>
        <td>{r.plan ? fmtRange(r.plan.start, r.plan.end) : '—'}</td>
        <td>{livedCell(r)}{#if durNote(r)}<span class="lb-lg-dur">{' '}· {durNote(r)}</span>{/if}</td>
        <td class="lb-lg-num" class:lb-lg-c={delta(r) !== '—' && delta(r) !== '0'}>{delta(r)}</td>
        <td class:lb-lg-c={attention(r)}><span class="lb-lg-v">{verdict(r)}</span></td>
      </tr>
    {/each}
    {#if kept.length}
      <tr class="lb-lg-fold">
        <td colspan="5">
          <button type="button" class="lb-lg-foldbtn" aria-expanded={showKept} onclick={() => (showKept = !showKept)}>
            {kept.length} kept as planned <svg class="lb-lg-chev" class:lb-lg-open={showKept} width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M2.5 1 5.5 4 2.5 7" /></svg>
          </button>
        </td>
      </tr>
      {#if showKept}
        {#each kept as r (r.itemId)}
          <tr class="lb-lg-kept">
            <td class="lb-lg-item"><span class="lb-lg-sq lb-a-{r.area}" aria-hidden="true"></span><span class="lb-lg-title">{r.title}</span></td>
            <td>{r.plan ? fmtRange(r.plan.start, r.plan.end) : '—'}</td>
            <td>{livedCell(r)}</td>
            <td class="lb-lg-num">0</td>
            <td>kept</td>
          </tr>
        {/each}
      {/if}
    {/if}
    {#if !rows.length}
      <tr><td colspan="5" class="lb-lg-empty">Nothing to compare: no plan was set, or nothing was planned.</td></tr>
    {/if}
  </tbody>
</table>

<style>
  /* L2 rows on the card: hairline separators, a soft hover, verdicts that need attention as course-tint pills */
  .lb-lg { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); }
  .lb-lg-cap { text-align: left; caption-side: top; padding: 0 0 10px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-lg th {
    height: 26px; padding: 0 8px 6px; text-align: left; vertical-align: bottom; border-bottom: 1px solid var(--lb-rule-2);
    font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap;
  }
  .lb-lg th:nth-child(1) { width: auto; }
  .lb-lg th:nth-child(2) { width: 100px; }
  .lb-lg th:nth-child(3) { width: 172px; }
  .lb-lg-dur { color: var(--lb-ink-3); }
  .lb-lg th:nth-child(4) { width: 52px; }
  .lb-lg th:nth-child(5) { width: 124px; }
  .lb-lg td {
    height: 32px; padding: 0 8px; border-bottom: 1px solid var(--lb-rule-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--lb-ink-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-lg tbody tr:hover td { background: var(--lb-fill-1); }
  .lb-lg tbody tr td:first-child { border-radius: var(--lb-r-sm) 0 0 var(--lb-r-sm); }
  .lb-lg tbody tr td:last-child { border-radius: 0 var(--lb-r-sm) var(--lb-r-sm) 0; }
  .lb-lg td.lb-lg-item { color: var(--lb-ink); font-weight: 500; }
  .lb-lg-item { display: table-cell; }
  .lb-lg-sq { display: inline-block; width: 8px; height: 8px; margin-right: 9px; vertical-align: 0; border-radius: var(--lb-r-pill); background: var(--a); box-shadow: 0 0 0 3px var(--at); }
  .lb-lg-title { vertical-align: baseline; }
  .lb-lg-num { text-align: right; padding-right: 14px !important; }
  /* drift and attention verdicts are the course colour (§2.3): Δ in course, the verdict a course-tint pill */
  .lb-lg td.lb-lg-c { color: var(--lb-course); font-weight: 600; }
  .lb-lg-v { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
  .lb-lg td.lb-lg-c .lb-lg-v { padding: 3px 9px; margin-left: -9px; border-radius: var(--lb-r-pill); background: var(--lb-course-t); font-size: 12px; line-height: 1.2; }
  .lb-lg-skip td { color: var(--lb-ink-3); }
  .lb-lg-skip td.lb-lg-item { color: var(--lb-ink-3); font-weight: 400; }
  .lb-lg-skip .lb-lg-title { text-decoration: line-through; text-decoration-color: var(--lb-ink-4); }
  .lb-lg-kept td { color: var(--lb-ink-3); }
  .lb-lg-fold td, .lb-lg tbody tr.lb-lg-fold:hover td { border-bottom: 0; background: none; padding-top: 8px; }
  .lb-lg-foldbtn {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; margin: 0; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); cursor: pointer; font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-lg-foldbtn:hover { background: var(--lb-glass-thumb); color: var(--lb-ink); }
  .lb-lg-foldbtn:active { transform: scale(var(--lb-press)); }
  .lb-lg-chev { fill: none; stroke: currentColor; stroke-width: 1.5px; stroke-linecap: round; stroke-linejoin: round; transition: transform var(--lb-d-step) var(--lb-ease); }
  .lb-lg-chev.lb-lg-open { transform: rotate(90deg); }
  .lb-lg-empty { color: var(--lb-ink-3) !important; }
  @media (max-width: 767px) {
    .lb-lg { font-size: 13.5px; table-layout: auto; }
    .lb-lg td.lb-lg-item { white-space: normal; padding-top: 6px; padding-bottom: 6px; }
    .lb-lg th:nth-child(1) { width: 100%; }
    /* phone: Item | Lived | Verdict (the verdict carries the minutes) */
    .lb-lg :is(th, td):nth-child(2), .lb-lg :is(th, td):nth-child(4) { display: none; }
    .lb-lg th:nth-child(3) { width: 104px; }
    /* the lived range stays on one line; its duration note wraps under it */
    .lb-lg td:nth-child(3) { white-space: nowrap; padding-top: 6px; padding-bottom: 6px; }
    .lb-lg-dur { display: block; font-size: 12px; white-space: normal; line-height: 1.3; }
    .lb-lg th:nth-child(5) { width: 108px; }
    .lb-lg td.lb-lg-c .lb-lg-v { margin-left: -4px; padding: 3px 7px; }
    .lb-lg td { height: 44px; padding: 0 6px; }
    .lb-lg th { font-size: 12px; padding: 0 6px 6px; }
    .lb-lg-foldbtn { height: 36px; font-size: 13px; }
  }
</style>
