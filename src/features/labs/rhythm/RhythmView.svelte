<script lang="ts">
  // Rhythm and Life status (DESIGN §5.27, synthesis §3.3.2), the Review tab's third view (#/labs/review/rhythm).
  //   Left:  the learned energy curve as relief with today's taps → the last 14 days (status, energy, mood, sleep, close).
  //   Right: Life status (a radiogroup of the five, each with what it does) → what it changes now → Energy now (1–5) →
  //          Mood → Sleep last night.
  // A status lowers capacity, pauses habit marks and hides overdue counts. Nothing here is ever a streak.
  // Glass (GLASS.md §9.7): one L1 sheet; each section an L2 card; the status choice is a list of rounded rows.
  import type { Snippet } from 'svelte';
  import type { DateKey, LifeStatus } from '../types';
  import { LIFE_STATUSES } from '../types';
  import { meridian } from '../data/store.svelte';
  import { STATUS_EFFECT, STATUS_LABEL } from '../logic/status';
  import { LEARNED_AFTER } from '../logic/energy';
  import { dayNum, fmtDayShort, fmtDur, hm, monthLong, sheetInfo, weekdayLong, weekdayShort } from '../logic/time';
  import { lbToast } from '../ui/toast.svelte';
  import LbSheet from '../ui/LbSheet.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import ReviewMast from '../review/ReviewMast.svelte';
  import StatusGlyph from './StatusGlyph.svelte';
  import EnergySquares from './EnergySquares.svelte';
  import EnergyRelief from './EnergyRelief.svelte';
  import MoodChips from './MoodChips.svelte';
  import SleepRow from './SleepRow.svelte';
  import { ENERGY_WORD, MOOD_WORD, rhythmHeadline, rhythmLog, statusEffects, statusSpans } from './rhythm';

  let { date, tools }: { date: DateKey; tools?: Snippet } = $props();

  const st = $derived(meridian.statusOn(date));
  const cap = $derived(meridian.day(date).capacity);
  const base = $derived(meridian.capacityBaseOn(date));
  const en = $derived(meridian.energy);
  const head = $derived(rhythmHeadline({ status: st.status, sinceLabel: st.since && st.since !== date ? fmtDayShort(st.since) : null, capacityMin: cap.capacityMin, baseMin: base, taps: en.taps, learned: en.learned }));
  const log = $derived(rhythmLog(meridian.rhythm, date, 14));
  const spans = $derived(statusSpans([...log].reverse()).filter((s) => s.status !== 'active'));
  const taps = $derived(meridian.rhythmOn(date)?.energy ?? []);
  const info = $derived(sheetInfo(date));
  let host: HTMLDivElement | undefined = $state();
  /** Kept % for the log: the figure saved at close, else the plan diff (days without a frozen plan show —). */
  const kept = (d: DateKey, saved: number | null): string => {
    const k = saved ?? meridian.day(d).diff.keptPct;
    return k !== null ? `${k}%` : '—';
  };

  async function pick(s: LifeStatus) {
    const prev = st.status;
    if (s === prev) return;
    await meridian.setStatus(s, date);
    const c = meridian.day(date).capacity;
    lbToast.show(`Status: ${STATUS_LABEL[s]}. Capacity is ${fmtDur(c.capacityMin)}.`, { label: 'Undo', run: () => meridian.setStatus(prev, date) });
  }
  function keys(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = LIFE_STATUSES.indexOf(st.status);
    const n = LIFE_STATUSES[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + LIFE_STATUSES.length) % LIFE_STATUSES.length]!;
    void pick(n).then(() => host?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  }
</script>

<LbSheet title={meridian.sampleLoaded ? 'MERIDIAN · SAMPLE SHEET' : 'MERIDIAN · RHYTHM'} meta="Sheet {info.sheet} · {fmtDayShort(date)} {date.slice(0, 4)}" label="Rhythm and Life status">
  <ReviewMast kicker="Rhythm" strong={weekdayLong(date)} rest={String(dayNum(date))} sub="{monthLong(date)} {date.slice(0, 4)} · Week {info.week} ·" subDim="energy, mood, sleep, status"
    lead={head.lead} sentence={head.rest} voiceLabel="Your rhythm in one line" {tools} />

  <div class="lb-rv">
    <div class="lb-rv-left">
      <section class="lb-rv-sec lb-rv-card lb-rv-hero lb-iris" aria-label="Energy curve">
        <div class="lb-rv-hd"><h2>Energy, {en.learned ? 'learned' : 'default'}</h2>
          <span>{en.learned ? `from ${en.taps} taps and when things got done` : `default until ${LEARNED_AFTER} taps · ${en.taps} so far`}</span></div>
        <EnergyRelief curve={en.curve} wake={meridian.prefs.wakeMin} sleep={meridian.prefs.sleepMin} {taps} nowMin={date === meridian.today ? meridian.nowMin : null} height={120} />
        <p class="lb-rv-cap">The wave is your energy, 1–5 by hour. Dots are today's taps. Meridian uses this curve to suggest light work in the dip and to warn when a heavy block sits in a low slot.</p>
      </section>

      <section class="lb-rv-sec lb-rv-card lb-rv-rule" aria-label="Last 14 days">
        <table class="lb-rv-tb">
          <caption>Last 14 days</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Status</th><th scope="col" class="lb-rv-n">Energy</th><th scope="col">Mood</th><th scope="col" class="lb-rv-n">Slept</th><th scope="col" class="lb-rv-n">Kept</th></tr></thead>
          <tbody>
            {#each log as r (r.date)}
              <tr class:lb-rv-today={r.date === date}>
                <td><a href="#/labs/review/{r.date}">{fmtDayShort(r.date)}</a></td>
                <td><span class="lb-rv-st"><StatusGlyph status={r.status} />{STATUS_LABEL[r.status]}{#if r.changed && r.status !== 'active'}<span class="lb-rv-set">{' '}· set</span>{/if}</span></td>
                <td class="lb-rv-n">{r.energy !== null ? r.energy : '—'}{#if r.taps > 1}<span class="lb-rv-dim">{' '}· {r.taps} taps</span>{/if}</td>
                <td>{r.mood ? MOOD_WORD[r.mood] : '—'}</td>
                <td class="lb-rv-n">{r.slept !== null ? fmtDur(r.slept) : '—'}</td>
                <td class="lb-rv-n">{r.date <= meridian.today ? kept(r.date, r.keptPct) : '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if spans.length}
          <p class="lb-rv-spans">{spans.map((s) => `${STATUS_LABEL[s.status]} ${s.days === 1 ? fmtDayShort(s.from) : `${fmtDayShort(s.from)} – ${fmtDayShort(s.to)}`}`).join(' · ')}. Habits and goals were not counted against you on those days.</p>
        {/if}
      </section>
    </div>

    <div class="lb-rv-right">
      <section class="lb-rv-sec lb-rv-card" aria-label="Life status">
        <div class="lb-rv-hd"><h2>Life status</h2><span>from {fmtDayShort(date)} on, until you change it</span></div>
        <div class="lb-rv-sts" role="radiogroup" aria-label="Life status" bind:this={host} tabindex="-1" onkeydown={keys}>
          {#each LIFE_STATUSES as s (s)}
            <button type="button" role="radio" aria-checked={st.status === s} tabindex={st.status === s ? 0 : -1} class="lb-rv-sb" onclick={() => pick(s)}>
              <span class="lb-rv-g"><StatusGlyph status={s} size={11} /></span>
              <span class="lb-rv-t"><b>{STATUS_LABEL[s]}</b><span>{STATUS_EFFECT[s]}</span></span>
            </button>
          {/each}
        </div>
        <dl class="lb-rv-fx">
          <div><dt>Capacity {weekdayShort(date)}</dt><dd>{fmtDur(cap.capacityMin)}{#if cap.capacityMin !== base}<span>{' '}of {fmtDur(base)}</span>{/if}</dd></div>
          {#each statusEffects(st.status) as f (f.label)}<div><dt>{f.label}</dt><dd class="lb-rv-fxv">{f.value}</dd></div>{/each}
        </dl>
        {#if st.since && st.status !== 'active'}<p class="lb-rv-since">Since {fmtDayShort(st.since)}{st.status === 'rest' ? ' · ends by itself after 7 days' : ''}</p>{/if}
      </section>

      <section class="lb-rv-sec lb-rv-card" aria-label="Energy now">
        <div class="lb-rv-hd"><h2>Energy {date === meridian.today ? 'now' : 'that day'}</h2><span class="lb-rv-keys"><LbKey keys={['1', '5']} sep="–" /></span></div>
        <EnergySquares {date} size="large" keys showLine />
        {#if taps.length > 1}<p class="lb-rv-taps">{taps.map((t) => `${hm(t.at)} ${t.level} ${ENERGY_WORD[t.level]}`).join(' · ')}</p>{/if}
      </section>

      <section class="lb-rv-sec lb-rv-card" aria-label="Mood">
        <div class="lb-rv-hd"><h2>Mood</h2><span>one word for the day</span></div>
        <MoodChips {date} />
      </section>

      <section class="lb-rv-sec lb-rv-card" aria-label="Sleep">
        <div class="lb-rv-hd"><h2>Sleep, last night</h2><span>draws the sleep band</span></div>
        <SleepRow {date} />
        <p class="lb-rv-hint">Also from Ctrl K: “energy 3”, “slept 23:40 6:30”.</p>
      </section>
    </div>
  </div>

  {#snippet right()}<span>Kept on this device in Meridian, not in Life OS backups</span>{/snippet}
</LbSheet>

<style>
  /* two columns of L2 glass cards inside the L1 sheet (GLASS.md §3, §9.7) */
  .lb-rv { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--lb-gap); align-items: start; }
  .lb-rv-left, .lb-rv-right { min-width: 0; display: flex; flex-direction: column; gap: var(--lb-gap); }
  .lb-rv-card {
    min-width: 0; padding: 16px 18px 18px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
  }
  .lb-rv-hero { position: relative; --lb-iris-o: .5; box-shadow: var(--lb-sh-glass-2), 0 14px 34px -18px var(--lb-wave-glow); }
  .lb-rv-hd { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 10px; }
  .lb-rv-hd h2 { --lb-h-weight: 600; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); white-space: nowrap; }
  .lb-rv-hd > span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); text-align: right; display: inline-flex; gap: 4px; align-items: center; }
  .lb-rv-cap, .lb-rv-hint, .lb-rv-since, .lb-rv-taps { margin: 10px 0 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); line-height: 1.4; color: var(--lb-ink-3); }
  .lb-rv-spans { margin: 10px 0 0; padding: 8px 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); font: 400 12.5px/1.4 var(--lb-f-ui); color: var(--lb-ink-2); }

  /* the last 14 days: glass rows with hairlines, the shown day as an accent-tint row */
  .lb-rv-tb { width: 100%; border-collapse: separate; border-spacing: 0; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-rv-tb caption { text-align: left; padding: 0 0 10px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-rv-tb th { height: 26px; padding: 0 12px 6px 8px; vertical-align: bottom; text-align: left; border-bottom: 1px solid var(--lb-rule-2); font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-rv-tb td { height: 30px; padding: 0 12px 0 8px; border-bottom: 1px solid var(--lb-rule-2); white-space: nowrap; transition: background-color var(--lb-d-hover) var(--lb-ease); }
  .lb-rv-tb tr:last-child td { border-bottom: 0; }
  .lb-rv-tb tbody tr:hover td { background: var(--lb-fill-1); }
  .lb-rv-tb tbody tr td:first-child { border-radius: var(--lb-r-sm) 0 0 var(--lb-r-sm); }
  .lb-rv-tb tbody tr td:last-child { border-radius: 0 var(--lb-r-sm) var(--lb-r-sm) 0; }
  .lb-rv-tb td a { color: var(--lb-ink); font-weight: 500; text-decoration: none; border-radius: var(--lb-r-xs); }
  .lb-rv-tb td a:hover { color: var(--lb-accent-ink); text-decoration: underline 1px; text-underline-offset: 3px; }
  .lb-rv-tb .lb-rv-n { text-align: right; }
  .lb-rv-today td, .lb-rv-tb tbody tr.lb-rv-today:hover td { background: var(--lb-accent-t); color: var(--lb-ink); font-weight: 600; border-bottom-color: transparent; }
  .lb-rv-today td a { color: var(--lb-accent-ink); font-weight: 600; }
  .lb-rv-st { display: inline-flex; align-items: center; gap: 7px; color: var(--lb-ink); }
  .lb-rv-set, .lb-rv-dim { color: var(--lb-ink-3); font-weight: 400; }

  /* life status: a radiogroup of rounded rows; the chosen one is the accent-tint selection (§7) */
  .lb-rv-sts { display: grid; gap: 2px; }
  .lb-rv-sb {
    display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 44px; padding: 6px 10px 6px 8px; margin: 0;
    border: 0; border-radius: var(--lb-r-md); background: none; box-shadow: none; text-align: left; cursor: pointer; color: var(--lb-ink);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-rv-sb:hover { background: var(--lb-fill-1); }
  .lb-rv-sb:active { transform: scale(var(--lb-press)); }
  .lb-rv-sb[aria-checked='true'] { background: var(--lb-gloss), var(--lb-accent-t); color: var(--lb-accent-ink); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), 0 6px 18px -10px var(--lb-accent-glow); }
  .lb-rv-sb[aria-checked='true'] .lb-rv-t span { color: var(--lb-ink-2); }
  .lb-rv-g {
    display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink);
  }
  .lb-rv-sb[aria-checked='true'] .lb-rv-g { color: var(--lb-accent-ink); }
  .lb-rv-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lb-rv-t b { font: 600 13px/1.2 var(--lb-f-ui); }
  .lb-rv-t span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-rv-fx { margin: 12px 0 0; padding: 4px 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  .lb-rv-fx div { display: flex; justify-content: space-between; gap: 12px; min-height: 30px; align-items: center; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-rv-fx div:last-child { border-bottom: 0; }
  .lb-rv-fx dt { font: 400 12.5px/1.2 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-rv-fx dd { margin: 0; font: 600 12.5px/1.2 var(--lb-f-ui); color: var(--lb-ink); text-align: right; }
  .lb-rv-fx dd span { font-weight: 400; color: var(--lb-ink-3); }
  .lb-rv-fx dd.lb-rv-fxv { font-weight: 500; color: var(--lb-ink); font-size: 12px; }

  @media (max-width: 1199px) {
    .lb-rv { grid-template-columns: minmax(0, 1fr); }
    .lb-rv-right { display: grid; grid-template-columns: 1fr 1fr; gap: var(--lb-gap); align-items: start; }
    .lb-rv-right > .lb-rv-card:first-child { grid-row: span 3; }
    .lb-rv-sb { min-height: 48px; }
  }
  @media (max-width: 767px) {
    .lb-rv-right { grid-template-columns: minmax(0, 1fr); }
    .lb-rv-right > .lb-rv-card:first-child { grid-row: auto; }
    .lb-rv-card { padding: 14px; }
    .lb-rv-hd { flex-wrap: wrap; }
    .lb-rv-hd h2 { font-size: 15px; }
    .lb-rv-hd > span, .lb-rv-cap, .lb-rv-hint, .lb-rv-since, .lb-rv-taps, .lb-rv-t span { font-size: 12px; text-align: left; }
    .lb-rv-sb { min-height: 52px; }
    .lb-rv-t b { font-size: 14px; }
    .lb-rv-tb { font-size: 13px; }
    .lb-rv-tb th:nth-child(4), .lb-rv-tb td:nth-child(4), .lb-rv-tb th:nth-child(6), .lb-rv-tb td:nth-child(6) { display: none; }
    .lb-rv-tb td { height: 44px; }
    .lb-rv-tb th { font-size: 12px; }
    .lb-rv-fx div { min-height: 40px; }
    .lb-rv-hd > .lb-rv-keys { display: none; }
  }
</style>
