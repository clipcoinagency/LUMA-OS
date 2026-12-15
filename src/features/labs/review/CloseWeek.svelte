<script lang="ts">
  // Week review (DESIGN §5.26 "Week review"). Props are FINAL (CONTRACTS.md): { weekStart } (a Monday); `tools` is the
  // optional Day | Week | Rhythm switch the Review page passes into the masthead.
  //   Left:  plan-accuracy grid (7 days × waking hours, 5 course steps) → hours by life area (planned outline vs lived
  //          solid) → the week table (the grid's text version; each day opens its Close).
  //   Right: 7 mini dials → Life status this week (no streak language) → Proof habits "4 of 7 days" → Rhythm →
  //          Carry into next week (Tomorrow | Shelf | Drop, applied with one button).
  import type { Snippet } from 'svelte';
  import type { DateKey, LifeStatus } from '../types';
  import { addDays, diffDays, eachDay } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { STATUS_LABEL } from '../logic/status';
  import { AREA_LABEL } from '../logic/areas';
  import type { ProofRow } from '../logic/proof';
  import { dayNum, fmtDayShort, fmtDur, isoWeek, monthLong, monthShort, weekdayShort } from '../logic/time';
  import { lbToast } from '../ui/toast.svelte';
  import LbSheet from '../ui/LbSheet.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbChip from '../ui/LbChip.svelte';
  import DayDial from '../dial/DayDial.svelte';
  import StatusMenu from '../rhythm/StatusMenu.svelte';
  import StatusGlyph from '../rhythm/StatusGlyph.svelte';
  import { meanLevel, meanOf, sleptMin, MOOD_WORD, type Mood } from '../rhythm/rhythm';
  import ReviewMast from './ReviewMast.svelte';
  import AccuracyGrid from './AccuracyGrid.svelte';
  import CarryList from './CarryList.svelte';
  import { areaHours, carryCandidates, carrySummary, defaultChoices, hourAccuracy, tomorrowAfter, weekKept, type CarryChoice } from './close';
  import { applyCarry } from './carry';
  import { carryTarget, proofSlice, reviewArg, statusCounts, weekCarry, weekHeadline } from './week';

  let { weekStart, tools }: { weekStart: DateKey; tools?: Snippet } = $props();

  let vw = $state(1440);
  const today = $derived(meridian.today);
  const weekEnd = $derived(addDays(weekStart, 6));
  const dates = $derived(eachDay(weekStart, weekEnd));
  const target = $derived(carryTarget(weekEnd, today));
  $effect(() => { void meridian.ensureRange(addDays(weekStart, -1), addDays(target.date, 1)); });

  const days = $derived(dates.map((date) => {
    const d = meridian.day(date);
    const rh = meridian.rhythmOn(date);
    const closed = !!rh?.closedAt;
    return { date, d, rh, closed, status: meridian.statusOn(date).status, keptPct: date > today ? null : closed ? (rh?.keptPct ?? d.diff.keptPct) : d.diff.keptPct };
  }));
  const past = $derived(days.filter((x) => x.date <= today));
  const h0 = $derived(Math.floor(meridian.prefs.wakeMin / 60));
  const h1 = $derived(Math.min(24, Math.ceil(meridian.prefs.sleepMin / 60)));
  const grid = $derived(days.map((x) => ({ date: x.date, cells: x.date > today ? Array.from({ length: h1 - h0 }, () => null) : hourAccuracy(x.d.diff.rows, h0, h1), keptPct: x.keptPct, closed: x.closed })));
  const kept = $derived(weekKept(past.map((x) => ({ date: x.date, rows: x.d.diff.rows }))));
  const areas = $derived(areaHours(days.map((x) => ({ day: x.d, snapshot: meridian.snapshotOn(x.date) })), meridian.nowMin).filter((a) => a.plannedMin > 0 || a.livedMin > 0));
  const areaMax = $derived(Math.max(60, ...areas.map((a) => Math.max(a.plannedMin, a.livedMin))));
  const totals = $derived({ planned: days.reduce((n, x) => n + x.d.capacity.plannedMin, 0), lived: past.reduce((n, x) => n + x.d.capacity.livedMin, 0) });
  const closedDays = $derived(days.filter((x) => x.closed).length);
  const statuses = $derived(past.map((x) => x.status));
  const lowDays = $derived(statuses.filter((s) => s !== 'active').length);
  const head = $derived(weekHeadline({ keptPct: kept.keptPct, best: kept.best, closedDays, lowDays, plannedMin: totals.planned, livedMin: totals.lived }, fmtDur));

  // ---------------------------------------------------------------- proof habits for these 7 days
  let proof = $state<ProofRow[] | null>(null);
  $effect(() => {
    const back = Math.max(7, Math.min(120, diffDays(weekStart, today) + 1));
    let live = true;
    void meridian.proof(back).then((r) => { if (live) proof = r; }).catch(() => { if (live) proof = []; });
    return () => { live = false; };
  });

  // ---------------------------------------------------------------- rhythm means
  const rhythm = $derived({
    energy: meanLevel(past.flatMap((x) => x.rh?.energy ?? [])),
    taps: past.reduce((n, x) => n + (x.rh?.energy.length ?? 0), 0),
    mood: meanOf(past.map((x) => x.rh?.mood ?? null)),
    slept: meanOf(past.map((x) => sleptMin(x.rh?.sleepStart ?? null, x.rh?.sleepEnd ?? null))),
  });

  // ---------------------------------------------------------------- carry into next week
  const carryRows = $derived(weekCarry(days.filter((x) => !x.closed).map((x) => ({ date: x.date, rows: carryCandidates(x.d) })), today));
  const tday = $derived(meridian.day(target.date));
  const defaults = $derived(defaultChoices(carryRows, tday.capacity.freeMin));
  let picked = $state<Record<string, CarryChoice>>({});
  const choices = $derived(Object.fromEntries(carryRows.map((r) => [r.item.id, picked[r.item.id] ?? defaults.get(r.item.id) ?? 'shelf'])) as Record<string, CarryChoice>);
  const after = $derived(tomorrowAfter(tday.capacity.plannedMin, tday.capacity.capacityMin, carryRows, new Map(Object.entries(choices))));
  let busy = $state(false);
  async function carry() {
    if (busy || !carryRows.length) return;
    busy = true;
    try {
      const picks = new Map(Object.entries(choices));
      const { result: n, undo } = await meridian.tracked(() => applyCarry(carryRows, picks, target.date));
      picked = {};
      lbToast.show(`Carried: ${carrySummary(n, target.label)}.`, { label: 'Undo', run: () => meridian.revert(undo) });
    } finally { busy = false; }
  }

  const range = $derived(weekStart.slice(5, 7) === weekEnd.slice(5, 7)
    ? `${dayNum(weekStart)} – ${dayNum(weekEnd)} ${monthLong(weekEnd)} ${weekEnd.slice(0, 4)}`
    : `${dayNum(weekStart)} ${monthShort(weekStart)} – ${dayNum(weekEnd)} ${monthShort(weekEnd)} ${weekEnd.slice(0, 4)}`);
  const href = (arg: string) => `#/labs/review/${arg}`;
  const statusLine = (c: { status: LifeStatus; days: number }[]) => c.map((x) => `${STATUS_LABEL[x.status]} ${x.days} ${x.days === 1 ? 'day' : 'days'}`).join(' · ');
  const sample = $derived(meridian.sampleLoaded);
</script>

<svelte:window bind:innerWidth={vw} />

<LbSheet title={sample ? 'MERIDIAN · SAMPLE SHEET' : 'MERIDIAN · WEEK'} meta="Week {isoWeek(weekStart)} · {range}" label="Week review, {range}">
  <ReviewMast kicker="Week" strong={String(isoWeek(weekStart))} sub="{range} ·" subDim="{closedDays} of 7 closed" lead={head.lead} sentence={head.rest} voiceLabel="The week in one line" {tools}>
    {#snippet chips()}
      <StatusMenu date={today < weekEnd ? (today > weekStart ? today : weekStart) : weekEnd} />
      {#if kept.best}<LbChip muted>Best kept {weekdayShort(kept.best.date)} {kept.best.pct}%</LbChip>{/if}
    {/snippet}
  </ReviewMast>

  <div class="lb-cw">
    <div class="lb-cw-left">
      <section class="lb-cw-sec" aria-label="Plan accuracy">
        <div class="lb-cw-hd"><h2>Plan accuracy</h2><span>share of planned time kept, by hour · {kept.daysWithPlan} {kept.daysWithPlan === 1 ? 'day' : 'days'} with a plan</span></div>
        <AccuracyGrid days={grid} {h0} {h1} {today} onpick={(d) => meridian.go('review', reviewArg('day', d, today))} />
      </section>

      <section class="lb-cw-sec lb-cw-rule" aria-label="Hours by life area">
        <div class="lb-cw-hd"><h2>Hours by life area</h2><span>outline planned · solid lived</span></div>
        {#if areas.length}
          <ul class="lb-cw-areas">
            {#each areas as a (a.area)}
              <li class="lb-a-{a.area}">
                <span class="lb-cw-an"><i class="lb-cw-sq" aria-hidden="true"></i>{AREA_LABEL[a.area]}</span>
                <span class="lb-cw-bar" aria-hidden="true">
                  <i class="lb-cw-pl" style="width:{(a.plannedMin / areaMax) * 100}%"></i>
                  <i class="lb-cw-lv" style="width:{(a.livedMin / areaMax) * 100}%"></i>
                </span>
                <span class="lb-cw-av"><b>{fmtDur(a.livedMin)}</b> lived of {fmtDur(a.plannedMin)}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="lb-cw-none">Nothing was planned or lived this week yet.</p>
        {/if}
      </section>

      <section class="lb-cw-sec lb-cw-rule" aria-label="The week, day by day">
        <table class="lb-cw-tb">
          <caption>The week, day by day</caption>
          <thead><tr><th scope="col">Day</th><th scope="col" class="lb-cw-n">Planned</th><th scope="col" class="lb-cw-n">Lived</th><th scope="col" class="lb-cw-n">Kept</th><th scope="col">Status</th><th scope="col">Close</th></tr></thead>
          <tbody>
            {#each days as x (x.date)}
              <tr class:lb-cw-today={x.date === today}>
                <td><a href={href(reviewArg('day', x.date, today))}>{fmtDayShort(x.date)}</a></td>
                <td class="lb-cw-n">{fmtDur(x.d.capacity.plannedMin)}</td>
                <td class="lb-cw-n">{x.date > today ? '—' : fmtDur(x.d.capacity.livedMin)}</td>
                <td class="lb-cw-n">{x.keptPct !== null ? `${x.keptPct}%` : '—'}</td>
                <td><span class="lb-cw-st"><StatusGlyph status={x.status} />{STATUS_LABEL[x.status]}</span></td>
                <td>{x.closed ? 'Closed' : x.date > today ? 'Ahead' : x.date === today ? 'Open' : 'Not closed'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    </div>

    <div class="lb-cw-right">
      <section class="lb-cw-sec" aria-label="Days">
        <ol class="lb-cw-dials">
          {#each days as x (x.date)}
            <li><a href={href(reviewArg('day', x.date, today))} class:lb-cw-dt={x.date === today} aria-label="{fmtDayShort(x.date)}{x.keptPct !== null ? `, ${x.keptPct}% kept` : ''}">
              <span>{weekdayShort(x.date).slice(0, 1)}</span><DayDial date={x.date} size={28} inverted={x.date === today} /><b>{dayNum(x.date)}</b>
            </a></li>
          {/each}
        </ol>
      </section>

      <section class="lb-cw-sec" aria-label="Life status this week">
        <div class="lb-cw-hd"><h2>Life status</h2><span>a status, not a streak</span></div>
        <ol class="lb-cw-strow" aria-hidden="true">
          {#each days as x (x.date)}<li class:lb-cw-fut={x.date > today}><StatusGlyph status={x.status} size={9} /></li>{/each}
        </ol>
        <p class="lb-cw-line">{statuses.length ? statusLine(statusCounts(statuses)) : 'The week has not started.'}</p>
        {#if lowDays}<p class="lb-cw-soft">Capacity was lowered on {lowDays} {lowDays === 1 ? 'day' : 'days'}. Nothing counts against you; no streaks were broken.</p>{/if}
      </section>

      <section class="lb-cw-sec" aria-label="Proof habits">
        <div class="lb-cw-hd"><h2>Proof habits</h2><span>ticked from your data</span></div>
        {#if proof === null}
          <p class="lb-cw-none">Reading Life OS…</p>
        {:else if !proof.length}
          <p class="lb-cw-none">No workouts, focus sessions, spending or journal entries yet. These tick themselves once Life OS has them.</p>
        {:else}
          <ul class="lb-cw-proof">
            {#each proof as p (p.id)}
              {@const s = proofSlice(p.days, today, dates)}
              <li>
                <span class="lb-cw-pl2">{p.label}</span>
                <span class="lb-cw-cells" aria-hidden="true">{#each s as v, i (i)}<i class:lb-cw-on={v === true} class:lb-cw-fut={v === null} class:lb-cw-td={dates[i] === today}></i>{/each}</span>
                <span class="lb-cw-pc">{s.filter((v) => v === true).length} of {s.filter((v) => v !== null).length}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="lb-cw-sec" aria-label="Rhythm this week">
        <div class="lb-cw-hd"><h2>Rhythm</h2><a class="lb-cw-link" href={href('rhythm')}>Log energy, mood, sleep ›</a></div>
        <dl class="lb-cw-rh">
          <div><dt>Energy</dt><dd>{rhythm.energy !== null ? `${rhythm.energy} of 5` : '—'} <span>{rhythm.taps} {rhythm.taps === 1 ? 'tap' : 'taps'}</span></dd></div>
          <div><dt>Mood</dt><dd>{rhythm.mood !== null ? MOOD_WORD[Math.round(rhythm.mood) as Mood] : '—'}{#if rhythm.mood !== null}{' '}<span>{rhythm.mood} of 5</span>{/if}</dd></div>
          <div><dt>Slept</dt><dd>{rhythm.slept !== null ? fmtDur(rhythm.slept) : '—'} <span>a night</span></dd></div>
        </dl>
      </section>

      <section class="lb-cw-sec lb-cw-carry" aria-label="Carry into next week">
        <div class="lb-cw-hd"><h2>Carry into next week</h2><span>{carryRows.length ? `${carryRows.length} unfinished · T S D` : ''}</span></div>
        {#if carryRows.length}
          <p class="lb-cw-after" class:lb-cw-over={after.overMin > 0}>{fmtDayShort(target.date)} after carrying: <b>{fmtDur(after.plannedMin)} / {fmtDur(after.capacityMin)}</b>{#if after.overMin > 0}{' '}· over by {fmtDur(after.overMin)}{/if}</p>
          <CarryList rows={carryRows} {choices} {defaults} target={target.label} touch={vw < 1200} onchoose={(id, c) => (picked = { ...picked, [id]: c })} />
          <p class="lb-cw-go"><LbButton variant="primary" size={vw < 768 ? 'touch' : 'lg'} disabled={busy} onclick={carry}>{busy ? 'Carrying…' : `Carry ${carryRows.length} ${carryRows.length === 1 ? 'decision' : 'decisions'}`}</LbButton></p>
        {:else}
          <p class="lb-cw-none">Nothing unfinished. Days you closed already carried their items.</p>
        {/if}
      </section>
    </div>
  </div>

  {#snippet right()}<span>Meridian data is not in Life OS backups</span>{/snippet}
</LbSheet>

<style>
  .lb-cw { display: grid; grid-template-columns: minmax(0, 1fr) 360px; }
  .lb-cw-left { min-width: 0; padding: 0 24px 16px 0; }
  .lb-cw-right { min-width: 0; padding: 0 0 16px 24px; border-left: 1px solid var(--lb-rule); }
  .lb-cw-sec { padding-top: 16px; }
  .lb-cw-rule { margin-top: 16px; border-top: 1px solid var(--lb-rule); }
  .lb-cw-right .lb-cw-sec + .lb-cw-sec { margin-top: 12px; border-top: 1px solid var(--lb-rule); }
  .lb-cw-hd { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 8px; }
  .lb-cw-hd h2 { --lb-h-weight: 600; font: 600 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; }
  .lb-cw-hd > span { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; }
  .lb-cw-link { font: 400 12px/1.25 var(--lb-f-ui); color: var(--lb-ink); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
  .lb-cw-link:hover { text-decoration-color: var(--lb-ink); }
  .lb-cw-none { margin: 0; font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cw-areas { list-style: none; margin: 0; padding: 0; }
  .lb-cw-areas li { display: grid; grid-template-columns: 88px minmax(0, 1fr) 150px; gap: 12px; align-items: center; height: 26px; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-cw-an { display: flex; align-items: center; gap: 8px; font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-sq { width: 9px; height: 9px; box-sizing: border-box; border: 1px solid var(--a); background: var(--at); }
  .lb-cw-bar { position: relative; height: 11px; }
  .lb-cw-pl { position: absolute; left: 0; top: 0; bottom: 0; box-sizing: border-box; border: 1px solid var(--a); background: var(--lb-sheet); }
  .lb-cw-lv { position: absolute; left: 0; top: 2px; bottom: 2px; background: var(--a); }
  .lb-cw-av { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); text-align: right; white-space: nowrap; }
  .lb-cw-av b { font-weight: 600; color: var(--lb-ink); }

  .lb-cw-tb { width: 100%; border-collapse: collapse; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-tb caption { text-align: left; padding: 0 0 8px; font: 600 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-tb th { height: 28px; padding: 0 12px 6px 0; vertical-align: bottom; text-align: left; border-bottom: 1px solid var(--lb-ink); font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-3); }
  .lb-cw-tb td { height: 26px; padding: 0 12px 0 0; border-bottom: 1px solid var(--lb-rule-2); white-space: nowrap; }
  .lb-cw-tb td a { color: var(--lb-ink); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
  .lb-cw-tb .lb-cw-n { text-align: right; }
  .lb-cw-today td { color: var(--lb-ink); font-weight: 600; }
  .lb-cw-st { display: inline-flex; align-items: center; gap: 6px; color: var(--lb-ink-2); }

  .lb-cw-dials { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--lb-rule-2); }
  .lb-cw-dials a { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 0; color: var(--lb-ink-3); text-decoration: none; font: 400 12px/1 var(--lb-f-ui); }
  .lb-cw-dials li + li a { border-left: 1px solid var(--lb-rule-2); }
  .lb-cw-dials a b { font: 400 13px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-dials a:hover { background: var(--lb-page-2); }
  .lb-cw-dials a.lb-cw-dt { background: var(--lb-ink); color: var(--lb-on-ink); --lb-focus: var(--lb-on-ink); }
  .lb-cw-dials a.lb-cw-dt b { color: var(--lb-on-ink); font-weight: 600; }

  .lb-cw-strow { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); justify-items: center; color: var(--lb-ink); }
  .lb-cw-strow li.lb-cw-fut { color: var(--lb-ink-4); }
  .lb-cw-line { margin: 8px 0 0; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-soft { margin: 4px 0 0; font: 400 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cw-proof { list-style: none; margin: 0; padding: 0; }
  .lb-cw-proof li { display: grid; grid-template-columns: 1fr auto 52px; gap: 10px; align-items: center; height: 24px; }
  .lb-cw-pl2 { font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cw-cells { display: inline-flex; gap: 2px; }
  .lb-cw-cells i { width: 14px; height: 11px; background: var(--lb-rule-2); box-sizing: border-box; }
  .lb-cw-cells i.lb-cw-on { background: var(--lb-ink-2); }
  .lb-cw-cells i.lb-cw-fut { background: transparent; border: 1px dotted var(--lb-ink-4); }
  /* today not yet done: a course outline; done today: course fill (§5.8 Proof habits) */
  .lb-cw-cells i.lb-cw-td:not(.lb-cw-on) { background: var(--lb-sheet); border: 1px solid var(--lb-course); }
  .lb-cw-cells i.lb-cw-td.lb-cw-on { background: var(--lb-course); }
  .lb-cw-pc { font: 600 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); text-align: right; }

  .lb-cw-rh { margin: 0; display: grid; }
  .lb-cw-rh div { display: flex; justify-content: space-between; align-items: center; height: 24px; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-cw-rh dt { font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-rh dd { margin: 0; font: 600 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-rh dd span { font-weight: 400; color: var(--lb-ink-3); font-size: 11px; }

  .lb-cw-after { margin: 0 0 8px; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-after b { font-weight: 600; color: var(--lb-ink); }
  .lb-cw-after.lb-cw-over, .lb-cw-after.lb-cw-over b { color: var(--lb-course); }
  .lb-cw-go { margin: 12px 0 0; }
  .lb-cw-go :global(.lb-btn) { width: 100%; }

  @media (max-width: 1199px) {
    .lb-cw { grid-template-columns: minmax(0, 1fr); }
    .lb-cw-left { padding-right: 0; }
    .lb-cw-right { padding-left: 0; border-left: 0; margin-top: 16px; border-top: 1px solid var(--lb-ink); display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; }
    .lb-cw-right .lb-cw-sec + .lb-cw-sec { margin-top: 0; border-top: 0; }
    .lb-cw-right .lb-cw-sec.lb-cw-carry { grid-column: 1 / -1; border-top: 1px solid var(--lb-rule); margin-top: 12px; }
  }
  @media (max-width: 767px) {
    .lb-cw-right { grid-template-columns: minmax(0, 1fr); }
    .lb-cw-right .lb-cw-sec + .lb-cw-sec { border-top: 1px solid var(--lb-rule); margin-top: 12px; }
    .lb-cw-hd { flex-wrap: wrap; }
    .lb-cw-hd h2 { font-size: 14px; }
    .lb-cw-hd > span, .lb-cw-soft { font-size: 12px; }
    .lb-cw-areas li { grid-template-columns: 70px minmax(0, 1fr) 118px; height: 40px; gap: 8px; }
    .lb-cw-av, .lb-cw-an { font-size: 12px; }
    .lb-cw-tb { font-size: 13px; }
    .lb-cw-tb th:nth-child(2), .lb-cw-tb td:nth-child(2), .lb-cw-tb th:nth-child(6), .lb-cw-tb td:nth-child(6) { display: none; }
    .lb-cw-tb td { height: 44px; }
    .lb-cw-tb th { font-size: 12px; }
    .lb-cw-proof li { height: 32px; }
    .lb-cw-rh div { height: 40px; }
    .lb-cw-rh dd span { font-size: 12px; }
  }
</style>
