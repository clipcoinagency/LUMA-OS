<script lang="ts">
  // Close the day (DESIGN §5.26). Props are FINAL (CONTRACTS.md): { date }; `tools` (the Day | Week | Rhythm switch and
  // pager) is an optional extra the Review page passes into the masthead.
  //   Left:  comparison strips (plan over lived, verdict labels) → Ledger → this week's mini dials.
  //   Right: Day Dial 280 → Energy tonight → Mood → One line → Carried decisions → "Close the day" (Enter).
  //   After closing: the last 30 stripes, today's printing in (--lb-d-print), "Printed. Sheet 349 of 365."
  // Writes go to Meridian only (rhythm, placements, Shelf). The note is never written to the Life OS journal; that
  // option is shown as an integration boundary.
  import { untrack, type Snippet } from 'svelte';
  import type { DateKey } from '../types';
  import { addDays, eachDay, startOfWeek } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { closeHeadline } from '../logic/headline';
  import { dayNum, fmtDayShort, fmtDur, hm, minutesOf, monthLong, sheetInfo, weekdayLong, weekdayShort } from '../logic/time';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import LbSheet from '../ui/LbSheet.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbChip from '../ui/LbChip.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import LbBoundary from '../ui/LbBoundary.svelte';
  import DayDial from '../dial/DayDial.svelte';
  import StatusMenu from '../rhythm/StatusMenu.svelte';
  import EnergySquares from '../rhythm/EnergySquares.svelte';
  import MoodChips from '../rhythm/MoodChips.svelte';
  import ReviewMast from './ReviewMast.svelte';
  import CompareStrips from './CompareStrips.svelte';
  import Ledger from './Ledger.svelte';
  import CarryList from './CarryList.svelte';
  import MiniRibbon from './MiniRibbon.svelte';
  import { carryCandidates, carrySummary, closeStory, defaultChoices, tomorrowAfter, type CarryChoice } from './close';
  import { applyCarry } from './carry';
  import { carryTarget, reviewArg } from './week';
  import { noteDraft } from './draft';

  let { date, tools }: { date: DateKey; tools?: Snippet } = $props();

  let vw = $state(1440);
  const phone = $derived(vw < 768);
  const today = $derived(meridian.today);
  const target = $derived(carryTarget(date, today));
  // the day, its neighbours and the carry target must be loaded
  $effect(() => { void meridian.ensureRange(addDays(date, -7), addDays(target.date, 1)); });

  const d = $derived(meridian.day(date));
  const snap = $derived(meridian.snapshotOn(date));
  const rh = $derived(meridian.rhythmOn(date));
  const closed = $derived(!!rh?.closedAt);
  // buffers and travel are never frozen into the plan, so they are not "added" changes either
  const rows = $derived(d.diff.rows.filter((r) => !(r.verdict === 'added' && r.area === 'buffer')));
  const keptPct = $derived(closed ? (rh?.keptPct ?? d.diff.keptPct) : d.diff.keptPct);
  const empty = $derived(!d.blocks.length && !d.unplanned.length && !rows.length);
  const info = $derived(sheetInfo(date));
  const sample = $derived(meridian.sampleLoaded);

  const head = $derived.by(() => {
    if (d.isFuture) return { lead: `${weekdayLong(date)} hasn't happened yet.`, rest: ` ${fmtDur(d.capacity.plannedMin)} planned. Close it on the evening itself.` };
    if (empty) return { lead: 'Nothing to compare.', rest: ` Nothing was planned or lived on ${fmtDayShort(date)}.` };
    const h = closeHeadline(keptPct, closeStory(rows, (x) => (x === addDays(date, 1) ? 'tomorrow' : weekdayShort(x))));
    if (keptPct === null && d.capacity.livedMin > 0) return { lead: h.lead, rest: ` ${fmtDur(d.capacity.livedMin)} lived.` };
    return h;
  });

  // ---------------------------------------------------------------- carried decisions
  // rows still ahead today (their time has not come) stay where they are: they are listed, never carried or skipped
  const cands = $derived(closed || d.isFuture ? [] : carryCandidates(d));
  const carryRows = $derived(cands.filter((r) => r.why !== 'ahead'));
  const aheadRows = $derived(cands.filter((r) => r.why === 'ahead'));
  const tday = $derived(meridian.day(target.date));
  const defaults = $derived(defaultChoices(carryRows, tday.capacity.freeMin));
  let picked = $state<Record<string, CarryChoice>>({});
  const choices = $derived(Object.fromEntries(carryRows.map((r) => [r.item.id, picked[r.item.id] ?? defaults.get(r.item.id) ?? 'shelf'])) as Record<string, CarryChoice>);
  const after = $derived(tomorrowAfter(tday.capacity.plannedMin, tday.capacity.capacityMin, carryRows, new Map(Object.entries(choices))));

  // ---------------------------------------------------------------- note + close
  let note = $state(untrack(() => noteDraft.get(date)));   // the page re-mounts per date ({#key})
  $effect(() => { noteDraft.set(date, note); });
  let busy = $state(false);
  let printed = $state(false);

  async function close() {
    if (busy || closed || d.isFuture) return;
    busy = true;
    try {
      const n = carryRows.length ? carryRows : null;
      const picks = new Map(Object.entries(choices));
      // close first, so the kept % is the day as lived (carrying moves items and would change the diff); the store keeps
      // what carrying changed with the close, so Reopen reverses it
      const moved = (await meridian.closeDay(date, note.trim(), n ? () => applyCarry(n, picks, target.date) : undefined)) ?? null;
      noteDraft.clear(date);
      printed = true;
      const carried = moved ? carrySummary(moved, target.label === 'Today' ? 'today' : target.label === 'Tomorrow' ? 'tomorrow' : target.label) : '';
      lbToast.show(`Closed ${fmtDayShort(date)}${carried ? `. ${carried}` : ''}.`, { label: 'Undo', run: () => reopen() });
    } finally {
      busy = false;
    }
  }
  async function reopen() {
    printed = false;
    await meridian.reopenDay(date);
    note = rh?.note ?? note;
    lbToast.show(`${fmtDayShort(date)} is open again.`);
  }

  $effect(() => labsKeys.register([{
    key: 'Enter', allowInInput: true, label: 'Close the day',
    when: () => {
      if (closed || d.isFuture || busy) return false;
      const el = document.activeElement as HTMLElement | null;
      return !el || !el.closest('button, a[href], [role="radio"], [role="menuitemradio"], textarea, [type="time"]');
    },
    run: () => { void close(); },
  }]));

  // ---------------------------------------------------------------- this week, as mini dials
  const weekDays = $derived(eachDay(startOfWeek(date, 1), addDays(startOfWeek(date, 1), 6)));
  const keptOn = (x: DateKey): number | null => {
    const r = meridian.rhythmOn(x);
    return r?.closedAt ? (r.keptPct ?? meridian.day(x).diff.keptPct) : x <= today ? meridian.day(x).diff.keptPct : null;
  };
  const href = (arg: string) => `#/labs/review/${arg}`;
  const dialSize = $derived(vw >= 1200 ? 280 : 200);
  // no frozen plan yet today: offer P here too (LabsApp binds the key; this is the visible way to it)
  const plannedNow = $derived(d.blocks.filter((b) => b.item.area !== 'buffer').length);
  const canSetPlan = $derived(!snap && d.isToday && !closed && plannedNow > 0);
  async function setPlan() {
    await meridian.commitPlan(date);
    lbToast.show('Plan set. Changes from now on show against it.');
  }
  const planChip = $derived(snap ?`Plan set ${hm(Math.floor(minutesOf(new Date(snap.committedAt))))}${snap.auto ? ' · auto' : ''}` : 'Plan not set');
  const closedAt = $derived(rh?.closedAt ? hm(Math.floor(minutesOf(new Date(rh.closedAt)))) : null);
</script>

<svelte:window bind:innerWidth={vw} />

<LbSheet title={sample ? 'MERIDIAN · SAMPLE SHEET' : 'MERIDIAN · CLOSE'} meta="Sheet {info.sheet} · {fmtDayShort(date)} {date.slice(0, 4)}" label="Close {fmtDayShort(date)}">
  <ReviewMast kicker="Close" strong={weekdayLong(date)} rest={String(dayNum(date))} sub="{monthLong(date)} {date.slice(0, 4)} · Week {info.week} ·" subDim="Sheet {info.sheet} of {info.of}"
    lead={head.lead} sentence={head.rest} {tools}>
    {#snippet chips()}
      <StatusMenu {date} />
      <LbChip muted>{planChip}</LbChip>
      {#if closedAt}<LbChip>Closed {closedAt}{#if keptPct !== null}{' '}· {keptPct}% kept{/if}</LbChip>{/if}
    {/snippet}
  </ReviewMast>

  <div class="lb-cd">
    <div class="lb-cd-left">
      <section class="lb-cd-sec lb-cd-strips" aria-label="Plan against lived">
        <div class="lb-cd-hd"><h2>Plan against lived</h2>
          <span>{#if snap}{snap.items.length} planned · {rows.filter((r) => r.verdict !== 'kept' && r.verdict !== 'pending').length} changed{:else}no plan frozen{/if}</span></div>
        {#if empty}
          <div class="lb-cd-empty">
            <p><b>A blank sheet.</b> Nothing was planned or lived on {fmtDayShort(date)}.</p>
            <p class="lb-cd-empty-act">
              {#if meridian.offerSample}<LbButton onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/if}
              <LbButton variant="quiet" key="N" onclick={() => meridian.openCommand('add')}>Add your first item</LbButton>
            </p>
          </div>
        {:else}
          <CompareStrips day={d} snapshot={snap} {rows} wake={meridian.prefs.wakeMin} sleepEnd={rh?.sleepEnd ?? null} nowMin={meridian.nowMin} narrow={phone} />
          {#if canSetPlan}
            <p class="lb-cd-setplan">
              <span>{plannedNow} timed {plannedNow === 1 ? 'item is' : 'items are'} on today's sheet. Freeze them as the plan to compare the rest of the day against.</span>
              <LbButton variant="quiet" key="P" onclick={setPlan}>Set the plan now</LbButton>
            </p>
          {/if}
        {/if}
      </section>
      {#if !empty}
        <section class="lb-cd-sec lb-cd-ledger" aria-label="Ledger">
          <Ledger {rows} {date} />
          {#if d.unplanned.length}
            <p class="lb-cd-unpl">Unplanned time: {d.unplanned.map((u) => `${u.title} ${fmtDur((u.end ?? meridian.nowMin) - u.start)}`).join(' · ')}</p>
          {/if}
        </section>
      {/if}
      <section class="lb-cd-sec lb-cd-week" aria-label="This week">
        <div class="lb-cd-hd"><h2>This week</h2><a class="lb-cd-link" href={href(reviewArg('week', date, today))}>Week review ›</a></div>
        <ol class="lb-cd-wk">
          {#each weekDays as x (x)}
            {@const k = keptOn(x)}
            <li>
              <a class="lb-cd-wd" class:lb-cd-wd-on={x === date} href={href(reviewArg('day', x, today))} aria-current={x === date ? 'date' : undefined}
                aria-label="{fmtDayShort(x)}{k !== null ? `, ${k}% kept` : ''}{meridian.rhythmOn(x)?.closedAt ? ', closed' : ''}">
                <span class="lb-cd-wl">{weekdayShort(x)}</span>
                <DayDial date={x} size={28} inverted={x === date} />
                <span class="lb-cd-wk-k">{k !== null ? `${k}%` : x > today ? '·' : '—'}</span>
              </a>
            </li>
          {/each}
        </ol>
      </section>
    </div>

    <div class="lb-cd-right">
      <section class="lb-cd-sec lb-cd-dial" aria-label="Day Dial">
        <DayDial {date} size={dialSize} centre="kept" />
        <p class="lb-cd-dl">Outer ring plan · inner ring lived{#if d.isToday && !closed}{' '}· hand now{/if}</p>
      </section>

      <div class="lb-cd-inputs">
        <section class="lb-cd-sec" aria-label="Energy tonight">
          <div class="lb-cd-hd"><h2>Energy tonight</h2><span class="lb-cd-keys"><LbKey keys={['1', '5']} sep="–" /></span></div>
          <EnergySquares {date} size="large" keys={!closed && !d.isFuture} showLine />
        </section>
        <section class="lb-cd-sec" aria-label="Mood">
          <div class="lb-cd-hd"><h2>Mood</h2><span>one word for the day</span></div>
          <MoodChips {date} />
        </section>
        <section class="lb-cd-sec" aria-label="One line">
          <div class="lb-cd-hd"><h2>One line</h2><span>{closed ? 'saved in Meridian' : 'saved when you close'}</span></div>
          {#if closed}
            <p class="lb-cd-note-saved">{rh?.note ? `“${rh.note}”` : 'No line was written.'}</p>
          {:else}
            <label class="lb-cd-note">
              <span class="lb-cd-sr">One line about today</span>
              <input type="text" bind:value={note} placeholder="One line about today" maxlength="200" disabled={d.isFuture} />
            </label>
          {/if}
          <p class="lb-cd-journal">Also as a Life OS journal entry <LbBoundary reason="Meridian writes only tasks to Life OS in this preview" /></p>
        </section>
      </div>

      {#if !closed && !d.isFuture}
        <section class="lb-cd-sec lb-cd-carry" aria-label="Carried decisions">
          <div class="lb-cd-hd"><h2>Carried decisions</h2><span>{carryRows.length ? `${carryRows.length} unfinished · T S D` : 'nothing unfinished'}</span></div>
          {#if aheadRows.length}
            <p class="lb-cd-ahead">Still ahead, staying on {weekdayShort(date)}: {aheadRows.map((r) => `${r.item.title}${r.item.start !== null ? ` ${hm(r.item.start)}` : ''}`).join(' · ')}</p>
          {/if}
          {#if carryRows.length}
            <p class="lb-cd-after" class:lb-cd-over={after.overMin > 0}>
              {target.label} after carrying: <b>{fmtDur(after.plannedMin)} / {fmtDur(after.capacityMin)}</b>{#if after.overMin > 0}{' '}· over by {fmtDur(after.overMin)}{/if}
            </p>
            <CarryList rows={carryRows} {choices} {defaults} target={target.label} touch={vw < 1200} onchoose={(id, c) => (picked = { ...picked, [id]: c })} />
          {:else if !aheadRows.length}
            <p class="lb-cd-none">Everything planned was lived, moved or ticked.</p>
          {/if}
        </section>
      {/if}

      <section class="lb-cd-sec lb-cd-act" class:lb-cd-act-open={!closed} aria-label={closed ? 'Printed' : 'Close'}>
        {#if closed}
          <MiniRibbon end={date} mark={date} print={printed} />
          <p class="lb-cd-printed" role="status">Printed. Sheet {info.sheet} of {info.of}.{#if closedAt}{' '}Closed at {closedAt}.{/if}</p>
          <p class="lb-cd-reopen"><LbButton variant="quiet" onclick={reopen}>Reopen {weekdayShort(date)}</LbButton>
            {#if date === today}<a class="lb-cd-link" href="#/labs/today/{addDays(today, 1)}">Tomorrow's sheet ›</a>{/if}</p>
        {:else}
          <div class="lb-cd-btn">
            <LbButton variant="primary" size={phone ? 'touch' : 'lg'} disabled={d.isFuture || busy} onclick={close} title={d.isFuture ? 'This day has not happened yet' : 'Enter'}>
              {busy ? 'Closing…' : 'Close the day'}{#if !phone}<span class="lb-cd-enter"><LbKey keys="Enter" onInk /></span>{/if}
            </LbButton>
          </div>
          {#if d.isToday && meridian.nowMin < meridian.prefs.closeMin}<p class="lb-cd-early">You can close any time; the usual time is {hm(meridian.prefs.closeMin)}.</p>{/if}
        {/if}
      </section>
    </div>
  </div>

  {#snippet right()}<span>Meridian data is not in Life OS backups</span>{/snippet}
</LbSheet>

<style>
  .lb-cd { display: grid; grid-template-columns: minmax(0, 1fr) 360px; }
  .lb-cd-left { min-width: 0; padding: 0 24px 16px 0; }
  .lb-cd-right { min-width: 0; padding: 0 0 16px 24px; border-left: 1px solid var(--lb-rule); display: flex; flex-direction: column; }
  .lb-cd-sec { padding-top: 16px; }
  .lb-cd-sec + .lb-cd-sec, .lb-cd-inputs > .lb-cd-sec + .lb-cd-sec { margin-top: 4px; }
  .lb-cd-ledger, .lb-cd-week { border-top: 1px solid var(--lb-rule); margin-top: 16px; }
  .lb-cd-hd { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 8px; }
  .lb-cd-hd h2 { --lb-h-weight: 600; font: 600 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cd-hd > span { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); display: inline-flex; align-items: center; gap: 4px; }
  .lb-cd-link { font: 400 12px/1.25 var(--lb-f-ui); color: var(--lb-ink); text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
  .lb-cd-link:hover { text-decoration-color: var(--lb-ink); }
  .lb-cd-empty { display: grid; gap: 10px; padding: 24px; border: 1px dashed var(--lb-ink-4); font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cd-empty p { margin: 0; }
  .lb-cd-empty b { color: var(--lb-ink); font-weight: 600; }
  .lb-cd-empty-act { display: flex; gap: 8px; flex-wrap: wrap; }
  .lb-cd-setplan { margin: 8px 0 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cd-unpl { margin: 8px 0 0; font: 400 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cd-wk { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--lb-rule-2); }
  .lb-cd-wd {
    display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 8px 0; text-decoration: none; color: var(--lb-ink-2);
    border-right: 1px solid var(--lb-rule-2); transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-cd-wk li:last-child .lb-cd-wd { border-right: 0; }
  .lb-cd-wd:hover { background: var(--lb-page-2); }
  .lb-cd-wd-on { background: var(--lb-ink); color: var(--lb-on-ink); --lb-focus: var(--lb-on-ink); }
  .lb-cd-wd-on:hover { background: var(--lb-ink-hover); }
  .lb-cd-wl { font: 400 12px/1 var(--lb-f-ui); }
  .lb-cd-wk-k { font: 600 12px/1 var(--lb-f-ui); }

  .lb-cd-dial { display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .lb-cd-dl { margin: 0; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cd-note { display: block; border-bottom: 1px solid var(--lb-rule); }
  .lb-cd-note:focus-within { border-bottom-color: var(--lb-ink); outline: 2px solid var(--lb-ink); outline-offset: 2px; }
  .lb-cd-note input { width: 100%; height: 30px; font: 400 15px/1.3 var(--lb-f-voice); color: var(--lb-ink); }
  .lb-cd-note input::placeholder { color: var(--lb-ink-3); opacity: 1; }
  .lb-cd-note-saved { margin: 0; font: 400 15px/1.35 var(--lb-f-voice); color: var(--lb-ink); }
  .lb-cd-journal { margin: 8px 0 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cd-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  .lb-cd-after { margin: 0 0 8px; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cd-after b { color: var(--lb-ink); font-weight: 600; }
  /* over capacity after carrying: the course colour (§2.3) */
  .lb-cd-after.lb-cd-over, .lb-cd-after.lb-cd-over b { color: var(--lb-course); }
  .lb-cd-ahead { margin: 0 0 8px; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cd-none { margin: 0; padding: 8px 0; border-top: 1px solid var(--lb-rule); font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cd-act { margin-top: auto; padding-top: 20px; }
  .lb-cd-btn :global(.lb-btn) { width: 100%; justify-content: space-between; }
  .lb-cd-enter { margin-left: auto; padding-left: 8px; }
  .lb-cd-early { margin: 6px 0 0; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cd-printed { margin: 8px 0 0; font: 400 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cd-reopen { margin: 10px 0 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; }

  /* tablet (§6.2): one column — strips, Dial 200 + energy + note side by side, carried, ledger */
  @media (max-width: 1199px) {
    .lb-cd { grid-template-columns: auto minmax(0, 1fr); grid-template-areas: 'strips strips' 'dial inputs' 'carry carry' 'act act' 'ledger ledger' 'week week'; column-gap: 24px; }
    .lb-cd-left, .lb-cd-right { display: contents; }
    .lb-cd-strips { grid-area: strips; }
    .lb-cd-dial { grid-area: dial; }
    .lb-cd-inputs { grid-area: inputs; }
    .lb-cd-carry { grid-area: carry; border-top: 1px solid var(--lb-rule); margin-top: 16px; }
    .lb-cd-act { grid-area: act; }
    .lb-cd-ledger { grid-area: ledger; }
    .lb-cd-week { grid-area: week; }
  }
  /* phone (§6.3): one column, the Close button pinned above the nav */
  @media (max-width: 767px) {
    .lb-cd { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'strips' 'dial' 'inputs' 'carry' 'act' 'ledger' 'week'; }
    .lb-cd-act-open { position: sticky; bottom: calc(62px + env(safe-area-inset-bottom)); z-index: 5; background: var(--lb-sheet); padding: 12px 0; border-top: 1px solid var(--lb-ink); margin-top: 16px; }
    .lb-cd-hd h2 { font-size: 14px; }
    .lb-cd-hd > span, .lb-cd-dl, .lb-cd-journal, .lb-cd-early, .lb-cd-unpl { font-size: 12px; }
    .lb-cd-note input { height: 44px; font-size: 16px; }
    .lb-cd-link { font-size: 13px; }
    .lb-cd-hd > .lb-cd-keys { display: none; }
  }
</style>
