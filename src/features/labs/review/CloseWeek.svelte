<script lang="ts">
  // Week review (DESIGN §5.26 "Week review"). Props are FINAL (CONTRACTS.md): { weekStart } (a Monday); `tools` is the
  // optional Day | Week | Rhythm switch the Review page passes into the masthead.
  //   Left:  plan-accuracy grid (7 days × waking hours, 5 course steps) → hours by life area (planned outline vs lived
  //          solid) → the week table (the grid's text version; each day opens its Close).
  //   Right: 7 mini dials → Life status this week (no streak language) → Proof habits "4 of 7 days" → Rhythm →
  //          Carry into next week (Tomorrow | Shelf | Drop, applied with one button).
  // Glass (GLASS.md §9.4–9.5): one L1 sheet; every section is an L2 card, in two columns (one, then two-up, on tablet).
  // The days card is the hero: the week's kept share as a liquid ring (LbLiquid) on a prismatic-rimmed card, above
  // the seven mini dials. Hours by life area are luminous liquid pills in each area's colour.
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
  import LbLiquid from '../ui/LbLiquid.svelte';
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
      <section class="lb-cw-sec lb-cw-card" aria-label="Plan accuracy">
        <div class="lb-cw-hd"><h2>Plan accuracy</h2><span>share of planned time kept, by hour · {kept.daysWithPlan} {kept.daysWithPlan === 1 ? 'day' : 'days'} with a plan</span></div>
        <AccuracyGrid days={grid} {h0} {h1} {today} onpick={(d) => meridian.go('review', reviewArg('day', d, today))} />
      </section>

      <section class="lb-cw-sec lb-cw-card lb-cw-rule" aria-label="Hours by life area">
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

      <section class="lb-cw-sec lb-cw-card lb-cw-rule" aria-label="The week, day by day">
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
      <section class="lb-cw-sec lb-cw-card lb-cw-hero lb-iris" aria-label="Days">
        <div class="lb-cw-kept">
          <LbLiquid kind="ring" value={(kept.keptPct ?? 0) / 100} size={vw < 768 ? 84 : 96} label="Kept this week">
            <span class="lb-cw-kf">{kept.keptPct ?? '—'}{#if kept.keptPct !== null}<small>%</small>{/if}</span>
          </LbLiquid>
          <p class="lb-cw-kt"><b>{kept.keptPct !== null ? 'Kept this week' : 'No plan kept yet'}</b>
            <span>{fmtDur(totals.lived)} lived of {fmtDur(totals.planned)} planned</span>
            <span>{closedDays} of 7 closed{#if kept.best}{' '}· best {weekdayShort(kept.best.date)} {kept.best.pct}%{/if}</span></p>
        </div>
        <ol class="lb-cw-dials">
          {#each days as x (x.date)}
            <li><a href={href(reviewArg('day', x.date, today))} class:lb-cw-dt={x.date === today} aria-label="{fmtDayShort(x.date)}{x.keptPct !== null ? `, ${x.keptPct}% kept` : ''}">
              <span>{weekdayShort(x.date).slice(0, 1)}</span><DayDial date={x.date} size={28} /><b>{dayNum(x.date)}</b>
            </a></li>
          {/each}
        </ol>
      </section>

      <section class="lb-cw-sec lb-cw-card" aria-label="Life status this week">
        <div class="lb-cw-hd"><h2>Life status</h2><span>a status, not a streak</span></div>
        <ol class="lb-cw-strow" aria-hidden="true">
          {#each days as x (x.date)}<li class:lb-cw-fut={x.date > today}><StatusGlyph status={x.status} size={9} /></li>{/each}
        </ol>
        <p class="lb-cw-line">{statuses.length ? statusLine(statusCounts(statuses)) : 'The week has not started.'}</p>
        {#if lowDays}<p class="lb-cw-soft">Capacity was lowered on {lowDays} {lowDays === 1 ? 'day' : 'days'}. Nothing counts against you; no streaks were broken.</p>{/if}
      </section>

      <section class="lb-cw-sec lb-cw-card" aria-label="Proof habits">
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

      <section class="lb-cw-sec lb-cw-card" aria-label="Rhythm this week">
        <div class="lb-cw-hd"><h2>Rhythm</h2><a class="lb-cw-link" href={href('rhythm')}>Log energy, mood, sleep ›</a></div>
        <dl class="lb-cw-rh">
          <div><dt>Energy</dt><dd>{rhythm.energy !== null ? `${rhythm.energy} of 5` : '—'} <span>{rhythm.taps} {rhythm.taps === 1 ? 'tap' : 'taps'}</span></dd></div>
          <div><dt>Mood</dt><dd>{rhythm.mood !== null ? MOOD_WORD[Math.round(rhythm.mood) as Mood] : '—'}{#if rhythm.mood !== null}{' '}<span>{rhythm.mood} of 5</span>{/if}</dd></div>
          <div><dt>Slept</dt><dd>{rhythm.slept !== null ? fmtDur(rhythm.slept) : '—'} <span>a night</span></dd></div>
        </dl>
      </section>

      <section class="lb-cw-sec lb-cw-card lb-cw-carry" aria-label="Carry into next week">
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
  /* two columns of L2 glass cards inside the L1 sheet (GLASS.md §3, §9.7 Review) */
  .lb-cw { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--lb-gap); align-items: start; }
  .lb-cw-left, .lb-cw-right { min-width: 0; display: flex; flex-direction: column; gap: var(--lb-gap); }
  .lb-cw-card {
    min-width: 0; padding: 16px 18px 18px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
  }
  .lb-cw-hd { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 10px; }
  .lb-cw-hd h2 { --lb-h-weight: 600; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); white-space: nowrap; }
  .lb-cw-hd > span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; }
  .lb-cw-link { font: 500 12.5px/1.25 var(--lb-f-ui); color: var(--lb-accent-ink); text-decoration: none; border-radius: var(--lb-r-xs); white-space: nowrap; }
  .lb-cw-link:hover { text-decoration: underline 1px; text-underline-offset: 3px; }
  .lb-cw-none { margin: 0; font: 400 12.5px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); }

  /* hours by life area: rounded pill bars — planned is the tinted outline, lived the luminous fill inside it */
  .lb-cw-areas { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .lb-cw-areas li { display: grid; grid-template-columns: 96px minmax(0, 1fr) 150px; gap: 14px; align-items: center; height: 30px; }
  .lb-cw-an { display: flex; align-items: center; gap: 8px; font: 500 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-sq { width: 10px; height: 10px; border-radius: var(--lb-r-pill); background: var(--a); box-shadow: 0 0 0 3px var(--at); }
  .lb-cw-bar {
    position: relative; height: 14px; border-radius: var(--lb-r-pill); background: var(--lb-liquid-track);
    box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-cw-pl { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); background: var(--at); box-shadow: inset 0 0 0 1px var(--ae); }
  /* lived: a luminous liquid in the area colour, a glossy top and a soft glow in its colour */
  .lb-cw-lv {
    position: absolute; left: 0; top: 2px; bottom: 2px; min-width: 0; border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--a);
    box-shadow: inset 0 1px 0 var(--lb-liquid-hi), 0 2px 10px -2px var(--ag);
    animation: lb-cw-fill var(--lb-d-tween) var(--lb-ease-spring) both; transform-origin: 0 50%;
  }
  @keyframes lb-cw-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  .lb-cw-av { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; white-space: nowrap; }
  .lb-cw-av b { font-weight: 600; color: var(--lb-ink); }

  /* the week table: glass rows with hairlines, today as an accent-tint row */
  .lb-cw-tb { width: 100%; border-collapse: separate; border-spacing: 0; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-tb caption { text-align: left; padding: 0 0 10px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-cw-tb th { height: 26px; padding: 0 12px 6px 8px; vertical-align: bottom; text-align: left; border-bottom: 1px solid var(--lb-rule-2); font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cw-tb td { height: 32px; padding: 0 12px 0 8px; border-bottom: 1px solid var(--lb-rule-2); white-space: nowrap; transition: background-color var(--lb-d-hover) var(--lb-ease); }
  .lb-cw-tb tr:last-child td { border-bottom: 0; }
  .lb-cw-tb tbody tr:hover td { background: var(--lb-fill-1); }
  .lb-cw-tb tbody tr td:first-child { border-radius: var(--lb-r-sm) 0 0 var(--lb-r-sm); }
  .lb-cw-tb tbody tr td:last-child { border-radius: 0 var(--lb-r-sm) var(--lb-r-sm) 0; }
  .lb-cw-tb td a { color: var(--lb-ink); font-weight: 500; text-decoration: none; border-radius: var(--lb-r-xs); }
  .lb-cw-tb td a:hover { color: var(--lb-accent-ink); text-decoration: underline 1px; text-underline-offset: 3px; }
  .lb-cw-tb .lb-cw-n { text-align: right; }
  .lb-cw-today td, .lb-cw-tb tbody tr.lb-cw-today:hover td { background: var(--lb-accent-t); color: var(--lb-ink); font-weight: 600; border-bottom-color: transparent; }
  .lb-cw-today td a { color: var(--lb-accent-ink); font-weight: 600; }
  .lb-cw-st { display: inline-flex; align-items: center; gap: 7px; color: var(--lb-ink-2); }

  /* seven mini dials as soft tiles; today in the accent tint */
  .lb-cw-dials { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
  .lb-cw-dials a {
    display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 0 9px; border-radius: var(--lb-r-md); color: var(--lb-ink-3); text-decoration: none;
    font: 500 12px/1 var(--lb-f-ui); transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cw-dials a b { font: 600 13px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-dials a:hover { background: var(--lb-fill-1); }
  .lb-cw-dials a:active { transform: scale(var(--lb-press)); }
  .lb-cw-dials a.lb-cw-dt, .lb-cw-dials a.lb-cw-dt:hover { background: var(--lb-gloss), var(--lb-accent-t); color: var(--lb-accent-ink); box-shadow: inset 0 0 0 1px var(--lb-accent-glow); }
  .lb-cw-dials a.lb-cw-dt b { color: var(--lb-accent-ink); }
  .lb-cw-hero { position: relative; --lb-iris-o: .55; padding: 16px 10px 10px; box-shadow: var(--lb-sh-glass-2), 0 12px 30px -16px var(--lb-iris-glow); }
  .lb-cw-kept { display: flex; align-items: center; gap: 16px; padding: 0 8px 12px; }
  .lb-cw-kf { font: 650 26px/1 var(--lb-f-ui); letter-spacing: var(--lb-track-display); color: var(--lb-ink); font-variant-numeric: tabular-nums; }
  .lb-cw-kf small { font-size: 13px; font-weight: 500; color: var(--lb-ink-3); margin-left: 1px; letter-spacing: 0; }
  .lb-cw-kt { margin: 0; display: flex; flex-direction: column; gap: 4px; min-width: 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cw-kt b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-cw-kt span:first-of-type { color: var(--lb-ink-2); }

  .lb-cw-strow {
    list-style: none; margin: 0; padding: 8px 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); justify-items: center;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); color: var(--lb-ink);
  }
  .lb-cw-strow li.lb-cw-fut { color: var(--lb-ink-4); }
  .lb-cw-line { margin: 10px 0 0; font: 500 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-soft { margin: 4px 0 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cw-proof { list-style: none; margin: 0; padding: 0; }
  .lb-cw-proof li { display: grid; grid-template-columns: 1fr auto 52px; gap: 10px; align-items: center; height: 28px; }
  .lb-cw-pl2 { font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cw-cells { display: inline-flex; gap: 3px; }
  .lb-cw-cells i { width: 14px; height: 14px; border-radius: var(--lb-r-xs); background: var(--lb-fill-2); box-sizing: border-box; }
  .lb-cw-cells i.lb-cw-on { background: var(--lb-gloss), var(--lb-good); box-shadow: var(--lb-hi-soft), 0 2px 8px -2px var(--lb-good-glow); }
  .lb-cw-cells i.lb-cw-fut { background: transparent; border: 1px dashed var(--lb-edge-3); }
  /* today not yet done: a course ring; done today: kept, with the course ring (§5.8 Proof habits) */
  .lb-cw-cells i.lb-cw-td:not(.lb-cw-on) { background: var(--lb-course-t); box-shadow: inset 0 0 0 1.5px var(--lb-course); }
  .lb-cw-cells i.lb-cw-td.lb-cw-on { box-shadow: 0 0 0 2px var(--lb-course-t); }
  .lb-cw-pc { font: 600 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); text-align: right; }

  .lb-cw-rh { margin: 0; display: grid; }
  .lb-cw-rh div { display: flex; justify-content: space-between; align-items: center; height: 30px; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-cw-rh div:last-child { border-bottom: 0; }
  .lb-cw-rh dt { font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-rh dd { margin: 0; font: 600 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cw-rh dd span { font-weight: 400; color: var(--lb-ink-3); font-size: 11.5px; }

  .lb-cw-after { margin: 0 0 10px; padding: 8px 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cw-after b { font-weight: 600; color: var(--lb-ink); }
  .lb-cw-after.lb-cw-over { background: var(--lb-course-t); }
  .lb-cw-after.lb-cw-over, .lb-cw-after.lb-cw-over b { color: var(--lb-course); }
  .lb-cw-go { margin: 14px 0 0; }
  .lb-cw-go :global(.lb-btn) { width: 100%; }

  @media (max-width: 1199px) {
    .lb-cw { grid-template-columns: minmax(0, 1fr); }
    .lb-cw-right { display: grid; grid-template-columns: 1fr 1fr; gap: var(--lb-gap); align-items: start; }
    .lb-cw-right .lb-cw-card[aria-label='Days'], .lb-cw-right .lb-cw-carry { grid-column: 1 / -1; }
  }
  @media (max-width: 767px) {
    .lb-cw-right { grid-template-columns: minmax(0, 1fr); }
    .lb-cw-card { padding: 14px; }
    .lb-cw-hd { flex-wrap: wrap; }
    .lb-cw-hd h2 { font-size: 15px; }
    .lb-cw-hd > span, .lb-cw-soft { font-size: 12px; text-align: left; }
    .lb-cw-areas li { grid-template-columns: 70px minmax(0, 1fr) 118px; height: 40px; gap: 8px; }
    .lb-cw-av, .lb-cw-an { font-size: 12px; }
    .lb-cw-tb { font-size: 13px; }
    .lb-cw-tb th:nth-child(2), .lb-cw-tb td:nth-child(2), .lb-cw-tb th:nth-child(6), .lb-cw-tb td:nth-child(6) { display: none; }
    .lb-cw-tb td { height: 44px; }
    .lb-cw-tb th { font-size: 12px; }
    .lb-cw-proof li { height: 36px; }
    .lb-cw-rh div { height: 44px; }
    .lb-cw-rh dd span { font-size: 12px; }
    .lb-cw-dials { gap: 2px; }
    .lb-cw-kept { gap: 12px; padding: 0 4px 10px; }
  }
</style>
