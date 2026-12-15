<script lang="ts">
  // Fact cards (DESIGN §5.7): Time, Money and Body as glass cards on the sheet (desktop/tablet), or as the phone's
  // fact rows (§6.3: label | two-line middle | big figure). Values are ink; only drift and "over" use the course colour.
  // Money and Body read Life OS through the store (read-only); the energy tap writes Meridian rhythm only.
  import type { DateKey } from '../types';
  import type { DayModel } from '../logic/day';
  import { meridian } from '../data/store.svelte';
  import { app } from '../../../lib/app.svelte';
  import { STATUS_LABEL } from '../logic/status';
  import { fmtDrift, fmtDur, fmtRange, hm } from '../logic/time';
  import EnergyTap from '../rhythm/EnergyTap.svelte';
  import { bedTarget, largestGap, lastEnergy, moneyView, sleepFor, totalDrift } from './sheet';

  let { date, dm, variant = 'columns' }: { date: DateKey; dm: DayModel; variant?: 'columns' | 'rows' } = $props();

  const cap = $derived(dm.capacity);
  const gap = $derived(largestGap(dm.gaps));
  const drift = $derived(totalDrift(dm.blocks));
  const time = $derived.by(() => {
    if (dm.isPast) return { fig: fmtDur(cap.livedMin), qual: 'lived', sub: `${fmtDur(cap.plannedMin)} planned` };
    if (gap) return { fig: fmtDur(gap.min), qual: `longest gap, ${fmtRange(gap.start, gap.end, true)}`, sub: `${fmtDur(cap.freeMin)} open in all` };
    if (cap.over) return { fig: fmtDur(cap.overMin), qual: 'over capacity', sub: 'no free gap left', over: true };
    return { fig: '0m', qual: 'free', sub: 'no free gap left' };
  });

  const money = $derived(moneyView(meridian.life?.money, date));
  const rh = $derived(meridian.rhythmOn(date));
  const wellness = $derived(meridian.life?.wellness.find((w) => w.date === date));
  const sleep = $derived(sleepFor(rh, wellness));
  const workouts = $derived(meridian.life?.workouts.filter((w) => w.date === date) ?? []);
  const energy = $derived(lastEnergy(rh));
  const bed = $derived(bedTarget(meridian.prefs.sleepMin, meridian.prefs.wakeMin));
  const waterUnit = $derived(app.settings?.units?.water ?? 'glasses');
  const water = $derived(wellness?.water != null ? `${wellness.water} ${waterUnit === 'glasses' ? (wellness.water === 1 ? 'glass' : 'glasses') : waterUnit}` : null);
  const workoutText = $derived(workouts.length ? `${workouts[0]!.type} · ${workouts[0]!.durationMin} min${workouts.length > 1 ? ` +${workouts.length - 1}` : ''}` : null);
</script>

{#if variant === 'columns'}
  <section class="lb-fact" aria-labelledby="lb-f-time">
    <p class="lb-fh"><b id="lb-f-time">Time</b><span>waking day {fmtRange(meridian.prefs.wakeMin, meridian.prefs.sleepMin, true)}</span></p>
    <p class="lb-big"><span class="lb-fig" class:lb-c={time.over}>{time.fig}</span><span class="lb-q">{time.qual}</span></p>
    <dl class="lb-rows">
      <div><dt>Open time</dt><dd>{fmtDur(cap.capacityMin)}{#if cap.reason}<span class="lb-why">{' '}· {STATUS_LABEL[cap.reason]}</span>{/if}</dd></div>
      <div><dt>Planned</dt><dd class:lb-c={cap.over}>{fmtDur(cap.plannedMin)}{#if cap.over}<span class="lb-why lb-c">{' '}· over {fmtDur(cap.overMin)}</span>{/if}</dd></div>
      <div><dt>{dm.isToday ? 'Lived so far' : 'Lived'}</dt><dd>{fmtDur(cap.livedMin)}</dd></div>
      <!-- course: drift figures (§2.3) -->
      <div><dt>Drift from plan</dt><dd class:lb-c={drift !== 0}>{#if !meridian.snapshotOn(date)}<span class="lb-none">No plan set</span>{:else if drift === 0}0m{:else}{fmtDrift(drift)}m{/if}</dd></div>
    </dl>
  </section>

  <section class="lb-fact" aria-labelledby="lb-f-money">
    <p class="lb-fh"><b id="lb-f-money">Money</b><span>{meridian.life?.money.sample ? 'sample · not your Finance' : 'from Finance'}</span></p>
    {#if money.big}
      <p class="lb-big"><span class="lb-fig">{money.big.fig}</span><span class="lb-q">{money.big.qual}</span></p>
    {:else}
      <p class="lb-empty">No Finance data yet · <a href="#/finance">Open Finance ›</a></p>
    {/if}
    {#if money.rows.length}
      <dl class="lb-rows">
        {#each money.rows as r (r.label)}<div><dt>{r.label}</dt><dd class:lb-c={r.course}>{r.value}</dd></div>{/each}
      </dl>
    {/if}
  </section>

  <section class="lb-fact" aria-labelledby="lb-f-body">
    <p class="lb-fh"><b id="lb-f-body">Body</b><span>Rhythm</span></p>
    {#if sleep}
      <p class="lb-big"><span class="lb-fig">{fmtDur(sleep.min)}</span><span class="lb-q">slept{#if sleep.start !== null && sleep.end !== null}, {fmtRange(sleep.start, sleep.end, true)}{/if}</span></p>
    {:else}
      <p class="lb-empty">No sleep logged · type “slept 23:40 6:30” in <button type="button" class="lb-lnk" onclick={() => meridian.openCommand('add')}>Ctrl K</button></p>
    {/if}
    <dl class="lb-rows">
      <div class="lb-en-row">
        <dt>Energy{#if energy}, {hm(energy.at)}{/if}</dt>
        <dd>{#if dm.isToday}<EnergyTap compact />{:else if energy}{energy.level} of 5{:else}<span class="lb-none">—</span>{/if}</dd>
      </div>
      <div><dt>{workoutText ?? 'Workout'}</dt><dd>{#if workoutText}Logged{:else}<span class="lb-none">None logged</span>{/if}</dd></div>
      <div><dt>Water</dt><dd>{#if water}{water}{:else}<span class="lb-none">—</span>{/if}</dd></div>
      <div><dt>Bed by {bed.at} for {fmtDur(bed.min)}</dt><dd>{rh?.sleepStart != null ? hm(rh.sleepStart) : 'Target'}</dd></div>
    </dl>
  </section>
{:else}
  <div class="lb-prow">
    <span class="lb-pl">Time</span>
    <span class="lb-pm">
      <b>{dm.isPast ? `${fmtDur(cap.livedMin)} lived` : gap ? `${fmtDur(gap.min)} longest gap at ${hm(gap.start)}` : cap.over ? `Over by ${fmtDur(cap.overMin)}` : 'No free gap left'}</b>
      <span>{fmtDur(cap.livedMin)} lived of {fmtDur(cap.plannedMin)}{#if drift !== 0}{' '}· <em class="lb-c">{fmtDrift(drift)}m</em>{/if}</span>
    </span>
    <span class="lb-pr"><span class="lb-pf" class:lb-c={time.over}>{time.fig}</span><span class="lb-pq">{dm.isPast ? 'lived' : time.over ? 'over' : 'longest gap'}</span></span>
  </div>
  <div class="lb-prow">
    <span class="lb-pl">Money</span>
    {#if money.big || money.rows.length}
      <span class="lb-pm">
        {#if money.rows[0]}<b>{money.rows[0].label}</b><span>{money.rows[0].value}{#if money.rows[1]}{' '}· {money.rows[1].value} clear{/if}</span>{:else}<b>No bills ahead</b>{/if}
      </span>
      <span class="lb-pr">{#if money.big}<span class="lb-pf">{money.big.fig}</span><span class="lb-pq">{money.big.qual.replace(' to spend', '')}</span>{/if}</span>
    {:else}
      <span class="lb-pm"><span>No Finance data yet</span><a href="#/finance">Open Finance ›</a></span><span></span>
    {/if}
  </div>
  <div class="lb-prow">
    <span class="lb-pl">Body</span>
    <span class="lb-pm">
      <b>{workoutText ? `${workoutText} logged` : 'No workout logged'}</b>
      <span>{#if energy}Energy {energy.level}{:else}No energy tap yet{/if}{#if water}{' '}· water {water}{/if}</span>
    </span>
    <span class="lb-pr">{#if sleep}<span class="lb-pf">{fmtDur(sleep.min)}</span><span class="lb-pq">slept</span>{/if}</span>
  </div>
  {#if dm.isToday}
    <div class="lb-prow lb-prow-en"><span class="lb-pl">Energy</span><span class="lb-pm"><EnergyTap compact /></span><span></span></div>
  {/if}
{/if}

<style>
  /* Fact cards (GLASS.md §9.7): each sits in an L2 card the page draws — a 15/600 title with ink-3 meta, a big
     tabular figure, then rows split by soft hairlines. Phone rows are label | two-line middle | figure. */
  .lb-fact { min-width: 0; }
  .lb-fact :where(p, dl, dd) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; }
  .lb-fh b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-fh span { min-width: 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-big { display: flex; align-items: baseline; gap: 8px; min-height: 42px; padding-bottom: 10px; white-space: nowrap; overflow: hidden; }
  .lb-fig { font: 600 var(--lb-t-fig-m) var(--lb-f-ui); letter-spacing: -.02em; color: var(--lb-ink); }
  .lb-q { font: 500 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); overflow: hidden; text-overflow: ellipsis; }
  .lb-empty { min-height: 42px; padding-bottom: 10px; font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-empty a, .lb-lnk, .lb-pm a { color: var(--lb-accent-ink); font-weight: 500; text-decoration: underline 1px transparent; text-underline-offset: 3px; transition: text-decoration-color var(--lb-d-hover) var(--lb-ease); }
  .lb-empty a:hover, .lb-lnk:hover, .lb-pm a:hover { text-decoration-color: currentColor; }
  .lb-lnk { margin: 0; padding: 0; border: 0; border-radius: var(--lb-r-xs); background: none; box-shadow: none; font: inherit; font-weight: 500; cursor: pointer; }
  .lb-rows { padding: 2px 0 0; }
  .lb-rows > div { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 26px; padding: 2px 0; border-top: 1px solid var(--lb-rule-2); font: 400 var(--lb-t-row) var(--lb-f-ui); }
  .lb-rows dt { color: var(--lb-ink-2); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-rows dd { font-weight: 600; color: var(--lb-ink); white-space: nowrap; }
  .lb-rows .lb-en-row { min-height: 30px; }
  .lb-why { font-weight: 400; color: var(--lb-ink-3); font-size: 11.5px; }
  .lb-none { font-weight: 400; color: var(--lb-ink-3); }
  /* course: over capacity and drift (§2.3) */
  .lb-c { color: var(--lb-course); }
  .lb-why.lb-c { color: var(--lb-course); font-weight: 600; }

  /* phone fact rows (§6.3): 62px | 1fr | auto, min 56 high, soft hairlines */
  .lb-prow { display: grid; grid-template-columns: 62px 1fr auto; gap: 10px; align-items: center; min-height: 56px; padding: 8px 0; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-pl { font: 600 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-pm { display: grid; min-width: 0; font: 400 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-pm > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-pm b { font-weight: 600; color: var(--lb-ink); }
  .lb-pm em { font-style: normal; font-weight: 600; }
  .lb-pr { display: grid; justify-items: end; }
  .lb-pf { font: 600 var(--lb-t-fig-m) var(--lb-f-ui); letter-spacing: -.02em; color: var(--lb-ink); }
  .lb-pq { font: 400 12px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-prow-en { min-height: 48px; }
</style>
