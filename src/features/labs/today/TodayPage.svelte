<script lang="ts">
  // Today — the Day Sheet (DESIGN §5.3–5.8, §6). One survey sheet per day: masthead (date, day type, Life status, plan
  // chip), "today in one line" + Fit, "You are here", the Day Strip, the Departures table, Time / Money / Body facts,
  // Carried, Proof habits, Goal, Echoes and the collar with the legend. Phone (< 768) is one scrolling column with the
  // next departures, fact rows and the week's mini dials. Keys: P plan · R reflow · J/K previous/next day · T today.
  // Writes go through the store: tick done (the one Life OS write here), plan, reflow, timers, rhythm, placements.
  import { MediaQuery } from 'svelte/reactivity';
  import type { DateKey } from '../types';
  import type { DayBlock } from '../logic/day';
  import type { ProofRow } from '../logic/proof';
  import type { Echo } from '../logic/echoes';
  import { addDays } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import { dayNum, fmtDayShort, hm, minuteOfIsoOn, monthLong, sheetInfo, weekdayLong, weekdayShort } from '../logic/time';
  import { startOn, stopTimer, toggleTimer } from '../timer/control.svelte';
  import LbSheet from '../ui/LbSheet.svelte';
  import LbLegend from '../ui/LbLegend.svelte';
  import LbReflow from '../ui/LbReflow.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import StatusMenu from '../rhythm/StatusMenu.svelte';
  import DayDial from '../dial/DayDial.svelte';
  import DayTypeChip from './DayTypeChip.svelte';
  import Position from './Position.svelte';
  import Fit from './Fit.svelte';
  import DayStrip from './DayStrip.svelte';
  import Departures from './Departures.svelte';
  import Facts from './Facts.svelte';
  import Carried from './Carried.svelte';
  import Proof from './Proof.svelte';
  import Goal from './Goal.svelte';
  import Echoes from './Echoes.svelte';
  import NextDepartures from './NextDepartures.svelte';
  import WeekRow from './WeekRow.svelte';
  import { MinuteClock } from './clock.svelte';
  import { dueNow, keepFigures, pastHeadline, planSetAt, sleepFor, surveyedText } from './sheet';

  /** the date the Day Sheet shows (from #/labs/today/<date>); null = today */
  const props: { date?: DateKey | null } = $props();

  const phoneMq = new MediaQuery('max-width: 767px');
  const tabletMq = new MediaQuery('(min-width: 768px) and (max-width: 1199px)');
  const landMq = new MediaQuery('orientation: landscape');
  const phone = $derived(phoneMq.current);
  const tabletLand = $derived(tabletMq.current && landMq.current);
  const desktopMq = new MediaQuery('min-width: 1200px');
  // a window under 1000px tall keeps the whole sheet above the fold: fewer departure rows (the rest are on the Line)
  const shortWin = new MediaQuery('max-height: 999px');

  const clock = new MinuteClock();
  $effect(() => clock.start());

  const date = $derived<DateKey>(props.date ?? meridian.today);
  // a sheet outside the loaded window widens it (another day's sheet from #/labs/today/<date>)
  $effect(() => {
    const d = date;
    if (d < meridian.from || d > meridian.to) void meridian.ensureRange(addDays(d, -7), addDays(d, 7));
  });

  const dm = $derived(meridian.day(date));
  const isToday = $derived(dm.isToday);
  /** the needle's minute: steps once a minute (SBB, §8.3) */
  const minute = $derived(isToday ? clock.minute : meridian.nowMin);
  const info = $derived(sheetInfo(date));
  const snapshot = $derived(meridian.snapshotOn(date));
  const planAt = $derived(planSetAt(snapshot, (iso) => minuteOfIsoOn(iso, date)));
  const hl = $derived(dm.isPast
    ? pastHeadline({ weekday: weekdayLong(date), keptPct: dm.diff.keptPct, livedMin: dm.capacity.livedMin, plannedMin: dm.capacity.plannedMin, skipped: dm.skippedCount, blocks: dm.blocks })
    : meridian.headlineOn(date));
  /** a long sentence (over + money clause) steps down a size so it still fits the three lines */
  const longHl = $derived(hl.lead.length + hl.rest.length > 96);
  const rh = $derived(meridian.rhythmOn(date));
  const wellness = $derived(meridian.life?.wellness.find((w) => w.date === date));
  const sleep = $derived(sleepFor(rh, wellness));
  const bed = $derived(meridian.rhythmOn(addDays(date, 1))?.sleepStart ?? meridian.prefs.sleepMin);
  const reflow = $derived(dm.isPast ? null : meridian.reflowPreview(date));
  // over capacity with nothing flexible left: the preview still opens, to say so (Shelve or shorten a fixed item)
  const canReflow = $derived(!!reflow && (!reflow.noop || dm.capacity.over));
  const risk = $derived(new Set(dm.capacity.over && reflow ? [...reflow.spills.map((s) => s.id), ...reflow.toShelf.map((s) => s.id)] : []));
  const sample = $derived(meridian.sampleLoaded);

  // ---------------------------------------------------------------- footer reads (async, cached per day)
  let proofRows = $state<ProofRow[]>([]);
  let proofLoading = $state(true);
  $effect(() => {
    void meridian.today; void meridian.life; void meridian.timers.length;
    let live = true;
    void meridian.proof(30).then((r) => { if (live) { proofRows = r; proofLoading = false; } }).catch(() => { if (live) proofLoading = false; });
    return () => { live = false; };
  });
  let echoes = $state<Echo[]>([]);
  let echoLoading = $state(true);
  $effect(() => {
    const d = date;
    void meridian.sampleExtras;           // the sample week brings its own (labelled) Echoes
    let live = true;
    echoLoading = true;
    void meridian.echoes(d, 2).then((r) => { if (live) { echoes = r; echoLoading = false; } }).catch(() => { if (live) echoLoading = false; });
    return () => { live = false; };
  });

  // ---------------------------------------------------------------- actions
  async function plan() {
    if (dm.isPast) { lbToast.show('A past day’s plan stays as it was.'); return; }
    const again = !!snapshot;
    await meridian.commitPlan(date);
    lbToast.show(again ? `Plan set again for ${fmtDayShort(date)}. Changes from now on show against it.` : 'Plan set. Changes from now on show against it.');
  }
  let reflowOpen = $state(false);
  let reflowEl = $state<HTMLElement | null>(null);
  let phoneReflowEl = $state<HTMLElement | null>(null);
  function openReflow() { if (canReflow) reflowOpen = true; }
  function openOnLine(id: string) {
    meridian.select(id);
    meridian.sidePanel = 'inspector';
    meridian.setZoom(1);
    meridian.go('line', date);
  }
  function timerOn(b: DayBlock) {
    if (meridian.runningTimer?.itemId === b.item.id) void stopTimer();
    else void startOn({ itemId: b.item.id, title: b.item.title, area: b.item.area, sample: b.item.sample });
  }
  function startSomething() {
    if (toggleTimer()) return;
    const due = dueNow(dm.blocks, minute);
    if (due) void startOn({ itemId: due.item.id, title: due.item.title, area: due.item.area, sample: due.item.sample });
    else if (dm.next) void startOn({ itemId: dm.next.item.id, title: dm.next.item.title, area: dm.next.item.area, sample: dm.next.item.sample });
    else meridian.openCommand('add');
  }
  const goDay = (d: DateKey) => meridian.go('today', d === meridian.today ? undefined : d);

  $effect(() => labsKeys.register([
    { key: 'p', label: 'Set the plan for this day', run: () => { void plan(); } },
    { key: 'r', label: 'Reflow after now (preview)', run: () => { if (!canReflow) { lbToast.show('Nothing needs to move: the rest of the day still fits.'); return; } openReflow(); } },
    { key: 'j', label: 'Previous day’s sheet', run: () => goDay(addDays(date, -1)) },
    { key: 'k', label: 'Next day’s sheet', run: () => goDay(addDays(date, 1)) },
    { key: 't', label: 'Today’s sheet', when: () => !isToday, run: () => goDay(meridian.today) },
  ]));

  const collarTitle = $derived(sample ? 'MERIDIAN · SAMPLE SHEET' : 'MERIDIAN');
  const collarMeta = $derived(`Sheet ${info.sheet} · ${fmtDayShort(date)} ${date.slice(0, 4)}`);
</script>

{#snippet chips(compact: boolean)}
  <div class="lb-chips">
    <DayTypeChip {date} phone={compact} />
    <StatusMenu {date} />
    {#if compact}
      <span class="lb-pchip">Sheet {info.sheet}</span>
      {#if !snapshot && !dm.isPast}<button type="button" class="lb-pchip lb-pbtn" onclick={plan}>Plan not set</button>{/if}
    {:else}
      <button type="button" class="lb-pchip lb-pbtn" onclick={plan} disabled={dm.isPast} title={dm.isPast ? 'A past day’s plan stays as it was' : snapshot ? 'Set the plan again (P)' : 'Freeze the plan (P)'}>
        {#if planAt}Plan set {planAt}{:else if dm.isPast}No plan was set{:else}Plan not set · P{/if}
      </button>
    {/if}
  </div>
{/snippet}

{#snippet voice()}
  <p class="lb-voice-lab"><span>{isToday ? 'Today in one line' : `${weekdayLong(date)} in one line`}</span><span>Written from your plan, not by AI</span></p>
  <p class="lb-voice" class:lb-long={longHl}><b>{keepFigures(hl.lead)}</b>{keepFigures(hl.rest)}</p>
  {#if hl.template === 'blank'}
    <p class="lb-blank">
      {#if !sample}<LbButton size="sm" variant="outline" onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/if}
      <LbButton size="sm" variant="quiet" key="N" onclick={() => meridian.openCommand('add')}>Add your first item</LbButton>
    </p>
  {/if}
{/snippet}

{#if phone}
  <!-- ---------------------------------------------------------------- phone (§6.3) -->
  <article class="lb-ph" aria-label="Day sheet, {weekdayLong(date)} {dayNum(date)} {monthLong(date)}">
    <header class="lb-ph-mast">
      <h1 class="lb-date"><b>{weekdayLong(date)}</b> {dayNum(date)} {monthLong(date).slice(0, 3)}</h1>
      {@render chips(true)}
    </header>
    <div class="lb-ph-voice">
      <p class="lb-voice"><b>{keepFigures(hl.lead)}</b>{keepFigures(hl.rest)}</p>
      {#if hl.template === 'blank'}
        <p class="lb-blank">
          {#if !sample}<LbButton size="touch" variant="outline" onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/if}
          <LbButton size="touch" variant="quiet" onclick={() => meridian.openCommand('add')}>Add your first item</LbButton>
        </p>
      {/if}
      <Fit cap={dm.capacity} phone {canReflow} actions={false} onplan={plan} onreflow={openReflow} />
      {#if canReflow && dm.capacity.over}
        <span class="lb-ph-rf" bind:this={phoneReflowEl}><LbButton size="touch" variant="quiet" onclick={openReflow}>Reflow after {hm(minute)}</LbButton></span>
      {/if}
    </div>
    <div class="lb-ph-strip">
      <DayStrip {date} {dm} {minute} phone curve={meridian.energy.curve} learned={meridian.energy.learned} plan={snapshot?.items ?? null} {planAt} {sleep} wake={meridian.prefs.wakeMin} {bed} onopen={openOnLine} />
    </div>
    {#if isToday}
      <NextDepartures {dm} {minute} onopen={openOnLine} ontimer={timerOn} />
    {:else}
      <NextDepartures {dm} minute={dm.isPast ? 1441 : -1} onopen={openOnLine} ontimer={timerOn} />
    {/if}
    <div class="lb-ph-facts">
      <Facts {date} {dm} variant="rows" />
      <Carried {date} variant="row" />
    </div>
    <WeekRow {date} />
    <Echoes items={echoes} variant="phone" />
  </article>
{:else}
  <!-- ---------------------------------------------------------------- desktop / tablet (§6.1, §6.2) -->
  <div class="lb-wrap">
    <LbSheet title={collarTitle} meta={collarMeta} label="Day sheet, {weekdayLong(date)} {dayNum(date)} {monthLong(date)} {date.slice(0, 4)}">
      <header class="lb-mast" class:lb-dial-on={tabletLand}>
        <div class="lb-m-date">
          <h1 class="lb-date"><b>{weekdayLong(date)}</b> {dayNum(date)}</h1>
          <p class="lb-sub">{monthLong(date)} {date.slice(0, 4)} · Week {info.week} · <span>Sheet {info.sheet} of {info.of}</span></p>
          {@render chips(false)}
        </div>
        <div class="lb-m-voice">
          {@render voice()}
          <Fit cap={dm.capacity} {canReflow} actions={!dm.isPast} onplan={plan} onreflow={openReflow} bind:reflowEl />
        </div>
        <div class="lb-m-pos">
          <Position {date} {dm} {minute} onstart={startSomething} />
        </div>
        {#if tabletLand}
          <div class="lb-m-dial"><DayDial {date} size={120} /></div>
        {/if}
      </header>

      <div class="lb-band-strip">
        <DayStrip {date} {dm} {minute} curve={meridian.energy.curve} learned={meridian.energy.learned} plan={snapshot?.items ?? null} {planAt} {sleep} wake={meridian.prefs.wakeMin} {bed} onopen={openOnLine} />
      </div>

      <div class="lb-band-lower">
        <div class="lb-cell lb-c-dep"><Departures {date} {dm} {minute} {risk} plan={snapshot?.items ?? null} onopen={openOnLine} ontimer={timerOn} maxAhead={shortWin.current ? 4 : 6} /></div>
        <Facts {date} {dm} />
      </div>

      <div class="lb-band-foot">
        <div class="lb-cell"><Carried {date} /></div>
        <div class="lb-cell"><Proof rows={proofRows} loading={proofLoading} /></div>
        <div class="lb-cell"><Goal {date} {dm} /></div>
        <div class="lb-cell"><Echoes items={echoes} loading={echoLoading} /></div>
      </div>

      {#snippet centre()}{#if desktopMq.current}<LbLegend {planAt} />{/if}{/snippet}
      {#snippet right()}
        <span class="lb-pager">
          <button type="button" class="lb-pg" onclick={() => goDay(addDays(date, -1))} aria-label="Previous day, {fmtDayShort(addDays(date, -1))} (J)" title="J">‹</button>
          {#if !isToday}<button type="button" class="lb-pg lb-pg-t" onclick={() => goDay(meridian.today)} title="T">Today</button>{/if}
          <button type="button" class="lb-pg" onclick={() => goDay(addDays(date, 1))} aria-label="Next day, {fmtDayShort(addDays(date, 1))} (K)" title="K">›</button>
        </span>
        <span class="lb-surv">{surveyedText({ isToday, isPast: dm.isPast, closed: dm.closed, minute })}<span class="lb-close">{' '}· Close at {hm(meridian.prefs.closeMin)}</span></span>
        <button type="button" class="lb-ck" onclick={() => meridian.go('review', isToday ? undefined : date)} aria-label="Close the day (C)" title="Close the day"><LbKey keys="C" /></button>
      {/snippet}
    </LbSheet>
  </div>
{/if}

<LbReflow open={reflowOpen} {date} anchor={phone ? phoneReflowEl : reflowEl} onclose={() => (reflowOpen = false)} />

<style>
  /* ---------------------------------------------------------------- shared type */
  /* doubled: the guarded reset's :-webkit-any(h1…) fallback counts 0,2,0 and would reset font-size */
  .lb-date.lb-date { margin: 0; font: 300 var(--lb-t-date) var(--lb-f-ui); letter-spacing: -0.02em; color: var(--lb-ink); --lb-h-weight: 300; --lb-h-track: -0.02em; white-space: nowrap; }
  .lb-date b { font-weight: 600; }
  .lb-sub { margin: 8px 0 0; font: 400 15px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; }
  .lb-sub span { color: var(--lb-ink-3); }
  .lb-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .lb-pchip {
    display: inline-flex; align-items: center; height: 24px; padding: 0 8px; margin: 0; box-sizing: border-box; border: 1px solid var(--lb-rule); border-radius: 0;
    background: var(--lb-sheet); box-shadow: none; color: var(--lb-ink-3); font: 400 12px/1 var(--lb-f-ui); white-space: nowrap;
  }
  .lb-pbtn { cursor: pointer; transition: background-color var(--lb-d-step) var(--lb-ease); }
  .lb-pbtn:hover:not(:disabled) { background: var(--lb-page-2); color: var(--lb-ink); }
  .lb-pbtn:disabled { cursor: default; }
  .lb-voice-lab { display: flex; justify-content: space-between; gap: 12px; margin: 0; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-voice {
    margin: 6px 0 0; font: 400 var(--lb-t-voice) var(--lb-f-voice); letter-spacing: -0.005em; color: var(--lb-ink); text-wrap: balance;
    display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
    font-variant-numeric: tabular-nums lining-nums;
  }
  .lb-voice b { font-weight: 600; }
  .lb-voice.lb-long { font-size: 20px; line-height: 1.24; }
  .lb-blank { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0; }

  /* ---------------------------------------------------------------- desktop sheet (§6.1) */
  .lb-wrap { padding: 12px 24px 24px; }
  .lb-mast { display: grid; grid-template-columns: 372px minmax(0, 1fr) 330px; padding: 0 0 14px; border-bottom: 1px solid var(--lb-ink); box-sizing: border-box; }
  .lb-m-date { min-width: 0; padding-right: 20px; }
  .lb-m-voice { min-width: 0; padding: 0 28px; border-left: 1px solid var(--lb-rule); border-right: 1px solid var(--lb-rule); }
  .lb-m-pos { min-width: 0; padding-left: 28px; }
  .lb-band-strip { padding: 8px 0 0; border-bottom: 1px solid var(--lb-ink); }
  .lb-band-lower { display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(0, 1fr)); padding: 14px 0; border-bottom: 1px solid var(--lb-ink); min-height: 212px; box-sizing: border-box; }
  .lb-band-foot { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.2fr) minmax(0, .9fr) minmax(0, 1.1fr); padding: 16px 0 12px; min-height: 188px; box-sizing: border-box; }
  .lb-band-lower > :global(*), .lb-band-foot > .lb-cell { padding: 0 16px; border-left: 1px solid var(--lb-rule); min-width: 0; }
  .lb-band-lower > :global(:first-child), .lb-band-foot > .lb-cell:first-child { padding-left: 0; border-left: 0; }
  .lb-band-lower > :global(:last-child), .lb-band-foot > .lb-cell:last-child { padding-right: 0; }

  /* collar right: pager, survey status, C */
  .lb-pager { display: inline-flex; gap: 2px; margin-right: 6px; }
  .lb-pg { min-width: 24px; height: 22px; padding: 0 4px; margin: 0; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); box-shadow: none; color: var(--lb-ink-2); font: 400 13px/1 var(--lb-f-ui); cursor: pointer; }
  .lb-pg:hover { background: var(--lb-page-2); color: var(--lb-ink); }
  .lb-pg-t { font-size: 11px; }
  .lb-surv { white-space: nowrap; }
  .lb-ck { margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; cursor: pointer; }

  /* ---------------------------------------------------------------- tablet (§6.2) */
  @media (max-width: 1199px) {
    .lb-wrap { padding: 12px 16px 16px; }
    .lb-mast { grid-template-columns: minmax(0, 1fr) 300px; grid-template-areas: "date pos" "voice pos"; row-gap: 14px; }
    .lb-mast.lb-dial-on { grid-template-columns: minmax(0, 1fr) 260px 136px; grid-template-areas: "date pos dial" "voice pos dial"; }
    .lb-m-date { grid-area: date; }
    .lb-m-voice { grid-area: voice; padding: 12px 20px 0 0; border-left: 0; border-right: 0; border-top: 1px solid var(--lb-rule); }
    .lb-m-pos { grid-area: pos; padding-left: 20px; border-left: 1px solid var(--lb-rule); }
    .lb-m-dial { grid-area: dial; display: flex; justify-content: flex-end; align-items: flex-start; padding-left: 16px; }
    .lb-band-lower { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 16px; }
    .lb-band-lower > .lb-c-dep { grid-column: 1 / -1; padding: 0 0 16px; border-left: 0; border-bottom: 1px solid var(--lb-rule); }
    .lb-band-lower > :global(:nth-child(2)) { padding-left: 0; border-left: 0; }
    .lb-band-foot { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 16px; }
    .lb-close { display: none; }
    .lb-band-foot > .lb-cell:nth-child(3) { padding-left: 0; border-left: 0; padding-top: 16px; border-top: 1px solid var(--lb-rule); }
    .lb-band-foot > .lb-cell:nth-child(4) { padding-top: 16px; border-top: 1px solid var(--lb-rule); padding-right: 0; }
    .lb-band-foot > .lb-cell:nth-child(2) { padding-right: 0; }
  }

  /* ---------------------------------------------------------------- phone (§6.3) */
  .lb-ph { padding: 0 16px 16px; }
  .lb-ph-mast { padding: 12px 0 10px; border-bottom: 1px solid var(--lb-ink); }
  .lb-ph-mast .lb-chips { margin-top: 10px; }
  .lb-ph-mast .lb-pchip { height: 32px; font-size: 13px; padding: 0 10px; }
  .lb-ph-voice { padding: 12px 0 14px; }
  .lb-ph-voice .lb-voice { margin: 0; -webkit-line-clamp: 4; line-clamp: 4; }
  .lb-ph-rf { display: block; margin-top: 10px; }
  .lb-ph-strip { padding: 10px 0 12px; border-top: 1px solid var(--lb-rule); }
  .lb-ph-facts { border-top: 1px solid var(--lb-rule-2); }
</style>
