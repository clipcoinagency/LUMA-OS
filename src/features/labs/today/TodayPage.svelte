<script lang="ts">
  // Today — the Day Sheet (DESIGN §5.3–5.8, §6; look: docs/labs/GLASS.md §9.7). One L1 glass panel per day holding
  // L2 cards: masthead (date, day type, Life status, plan chip), "today in one line" + Fit, the "You are here" card,
  // the Day Strip card, Departures and the Time / Money / Body cards, then Carried, Proof habits, Goal and Echoes, and
  // the collar with the legend. Phone (< 768) is a column of glass panels: the day, the strip, the next departures,
  // fact rows, the week's mini dials and an echo. Keys: P plan · R reflow · J/K previous/next day · T today.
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
      <span class="lb-pchip lb-pmuted">Sheet {info.sheet}</span>
      {#if !snapshot && !dm.isPast}<button type="button" class="lb-pchip lb-pbtn lb-sheen" onclick={plan}>Plan not set</button>{/if}
    {:else}
      <button type="button" class="lb-pchip lb-pbtn lb-sheen" class:lb-pset={!!planAt} onclick={plan} disabled={dm.isPast} title={dm.isPast ? 'A past day’s plan stays as it was' : snapshot ? 'Set the plan again (P)' : 'Freeze the plan (P)'}>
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
    <div class="lb-pcard lb-ph-hero lb-iris">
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
          <span class="lb-ph-rf" bind:this={phoneReflowEl}><LbButton size="touch" variant="outline" onclick={openReflow}>Reflow after {hm(minute)}</LbButton></span>
        {/if}
      </div>
    </div>
    <div class="lb-pcard lb-ph-strip">
      <DayStrip {date} {dm} {minute} phone curve={meridian.energy.curve} learned={meridian.energy.learned} plan={snapshot?.items ?? null} {planAt} {sleep} wake={meridian.prefs.wakeMin} {bed} onopen={openOnLine} />
    </div>
    <div class="lb-pcard">
      {#if isToday}
        <NextDepartures {dm} {minute} onopen={openOnLine} ontimer={timerOn} />
      {:else}
        <NextDepartures {dm} minute={dm.isPast ? 1441 : -1} onopen={openOnLine} ontimer={timerOn} />
      {/if}
    </div>
    <div class="lb-pcard lb-ph-facts">
      <Facts {date} {dm} variant="rows" />
      <Carried {date} variant="row" />
    </div>
    <div class="lb-pcard"><WeekRow {date} /></div>
    {#if echoes.length}<div class="lb-pcard"><Echoes items={echoes} variant="phone" /></div>{/if}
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
        <div class="lb-m-pos lb-iris">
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
          <button type="button" class="lb-pg lb-sheen" onclick={() => goDay(addDays(date, -1))} aria-label="Previous day, {fmtDayShort(addDays(date, -1))} (J)" title="J"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" /></svg></button>
          {#if !isToday}<button type="button" class="lb-pg lb-pg-t lb-sheen" onclick={() => goDay(meridian.today)} title="T">Today</button>{/if}
          <button type="button" class="lb-pg lb-sheen" onclick={() => goDay(addDays(date, 1))} aria-label="Next day, {fmtDayShort(addDays(date, 1))} (K)" title="K"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg></button>
        </span>
        <span class="lb-surv">{surveyedText({ isToday, isPast: dm.isPast, closed: dm.closed, minute })}<span class="lb-close">{' '}· Close at {hm(meridian.prefs.closeMin)}</span></span>
        <button type="button" class="lb-ck" onclick={() => meridian.go('review', isToday ? undefined : date)} aria-label="Close the day (C)" title="Close the day"><LbKey keys="C" /></button>
      {/snippet}
    </LbSheet>
  </div>
{/if}

<LbReflow open={reflowOpen} {date} anchor={phone ? phoneReflowEl : reflowEl} onclose={() => (reflowOpen = false)} />

<style>
  /* Glass Day Sheet (GLASS.md §9.4, §9.5): the sheet is one L1 panel (LbSheet); inside it every block of content is
     an L2 card (gloss over glass-2, no blur, bright rim, radius lg) separated by --lb-gap; the "You are here" card is
     the hero (white glass, an iris rim). No rules between columns: whitespace and
     the cards do the grouping. Phone is a column of small L1 panels. */

  /* ---------------------------------------------------------------- shared type */
  /* doubled: the guarded reset's :-webkit-any(h1…) fallback counts 0,2,0 and would reset font-size */
  .lb-date.lb-date {
    margin: 0; font: 300 var(--lb-t-date) var(--lb-f-ui); letter-spacing: var(--lb-track-display); color: var(--lb-ink-2);
    --lb-h-weight: 300; --lb-h-track: var(--lb-track-display); white-space: nowrap;
  }
  .lb-date b { font-weight: 650; color: var(--lb-ink); }
  .lb-sub { margin: 10px 0 0; font: 500 14px/1.3 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink-2); white-space: nowrap; }
  .lb-sub span { color: var(--lb-ink-3); font-weight: 400; }
  .lb-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
  /* status / plan chip: a 26-high glass pill (the LbChip recipe) */
  .lb-pchip {
    position: relative; display: inline-flex; align-items: center; gap: 7px; height: 26px; padding: 0 11px; margin: 0; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); color: var(--lb-ink-2); font: 500 12px/1 var(--lb-f-ui); white-space: nowrap;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-hover) var(--lb-ease-spring);
  }
  .lb-pmuted { background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink-3); }
  .lb-pbtn { cursor: pointer; }
  .lb-pbtn:hover:not(:disabled) { background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-pbtn:active:not(:disabled) { transform: scale(var(--lb-press)); }
  .lb-pbtn:disabled { cursor: default; background: var(--lb-fill-1); box-shadow: none; color: var(--lb-ink-3); }
  /* course: a set plan is drawn as the course line on the strip, so its chip carries a short course dash */
  .lb-pset::before { content: ''; width: 12px; height: 3px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-voice-lab { display: flex; justify-content: space-between; gap: 12px; margin: 0; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-voice-lab span + span { font-weight: 400; }
  .lb-voice {
    margin: 8px 0 0; font: 500 var(--lb-t-voice) var(--lb-f-voice); letter-spacing: var(--lb-track-title); color: var(--lb-ink-2); text-wrap: balance;
    display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
    font-variant-numeric: tabular-nums lining-nums;
  }
  .lb-voice b { font-weight: 650; color: var(--lb-ink); }
  .lb-voice.lb-long { font-size: 19.5px; line-height: 1.3; }
  .lb-blank { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 0; }

  /* ---------------------------------------------------------------- L2 card recipe (inside the L1 sheet) */
  /* gloss over glass-2, the bright rim and a soft lilac depth (--lb-sh-glass-2); no blur — the sheet already blurs */
  .lb-m-pos, .lb-band-strip, .lb-band-lower > :global(*), .lb-band-foot > .lb-cell {
    position: relative; min-width: 0; box-sizing: border-box; padding: 14px 16px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
  }
  /* the hero card ("You are here"): a brighter glass with a faint prismatic rim and a soft accent glow */
  .lb-m-pos { --lb-iris-o: .75; background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-sh-glass-2), 0 14px 36px -18px var(--lb-iris-glow); }

  /* ---------------------------------------------------------------- desktop sheet (§6.1) */
  .lb-wrap { padding: 6px 24px 28px; }
  .lb-mast { display: grid; grid-template-columns: 340px minmax(0, 1fr) 318px; gap: 0 28px; align-items: start; padding: 4px 0 2px; }
  .lb-m-date { min-width: 0; padding-top: 2px; }
  .lb-m-voice { min-width: 0; padding-top: 4px; }
  .lb-m-pos { padding: 14px 16px 16px; }
  .lb-band-strip { margin-top: 18px; padding: 12px 14px 8px; }
  .lb-band-lower { display: grid; grid-template-columns: minmax(0, 1.55fr) repeat(3, minmax(0, 1fr)); gap: var(--lb-gap); margin-top: var(--lb-gap); }
  /* the lowest cards usually start below the fold: content-visibility skips their layout and paint until they scroll near.
     Paint containment clips at the wrapper, so it carries 20px of padding (netted out by margin) for the cards' shadows */
  .lb-band-foot {
    display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.2fr) minmax(0, .9fr) minmax(0, 1.1fr); gap: var(--lb-gap);
    padding: 20px; margin: calc(var(--lb-gap) - 20px) -20px -20px;
    content-visibility: auto; contain-intrinsic-size: auto 260px;
  }

  /* collar right: pager, survey status, C */
  .lb-pager { display: inline-flex; gap: 4px; margin-right: 4px; }
  .lb-pg {
    position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; padding: 0 8px; margin: 0; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); color: var(--lb-ink-2); font: 500 12px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-hover) var(--lb-ease-spring);
  }
  .lb-pg:not(.lb-pg-t) { padding: 0; }
  .lb-pg svg { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .lb-pg:hover { background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-pg:active { transform: scale(var(--lb-press)); }
  .lb-pg-t, .lb-pg-t:hover { color: var(--lb-accent-ink); background: var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p), 0 4px 12px -6px var(--lb-accent-glow); }
  .lb-surv { white-space: nowrap; }
  .lb-ck { margin: 0; padding: 0; border: 0; border-radius: var(--lb-r-xs); background: none; box-shadow: none; cursor: pointer; transition: transform var(--lb-d-snap) var(--lb-ease); }
  .lb-ck:active { transform: scale(var(--lb-press)); }

  /* ---------------------------------------------------------------- tablet (§6.2) */
  @media (max-width: 1199px) {
    .lb-wrap { padding: 6px 16px 20px; }
    .lb-mast { grid-template-columns: minmax(0, 1fr) 290px; grid-template-areas: "date pos" "voice pos"; gap: 16px 20px; }
    .lb-mast.lb-dial-on { grid-template-columns: minmax(0, 1fr) 260px 136px; grid-template-areas: "date pos dial" "voice pos dial"; }
    .lb-m-date { grid-area: date; }
    .lb-m-voice { grid-area: voice; padding-top: 0; }
    .lb-m-pos { grid-area: pos; align-self: stretch; }
    .lb-m-dial { grid-area: dial; display: flex; justify-content: flex-end; align-items: flex-start; }
    .lb-band-lower { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .lb-band-lower > .lb-c-dep { grid-column: 1 / -1; }
    .lb-band-foot { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 14px; margin: calc(var(--lb-gap) - 14px) -14px -14px; }
    .lb-close { display: none; }
  }

  /* ---------------------------------------------------------------- phone (§6.3): a column of small L1 panels */
  .lb-ph { display: grid; gap: var(--lb-gap); padding: 2px 10px 16px; }
  .lb-pcard {
    position: relative; min-width: 0; padding: 14px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-1); -webkit-backdrop-filter: var(--lb-blur-1); backdrop-filter: var(--lb-blur-1);
    box-shadow: var(--lb-sh-glass-1);
  }
  /* the phone hero: the day, its line and Fit, with a faint prismatic rim */
  .lb-ph-hero { --lb-iris-o: .7; padding: 16px 16px 14px; }
  .lb-ph-mast .lb-chips { margin-top: 12px; }
  .lb-ph-mast .lb-pchip { height: 34px; font-size: 13px; padding: 0 13px; }
  .lb-ph-voice { padding: 14px 0 0; }
  .lb-ph-voice .lb-voice { margin: 0; -webkit-line-clamp: 4; line-clamp: 4; }
  .lb-ph-rf { display: block; margin-top: 12px; }
  .lb-ph-strip { padding: 8px 10px 10px; }
  .lb-ph-facts { padding-top: 4px; padding-bottom: 4px; }
  .lb-ph-facts > :global(:last-child) { border-bottom: 0; }
</style>
