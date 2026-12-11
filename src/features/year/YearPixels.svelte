<script lang="ts">
  // The year in pixels: one square per day, coloured by mood (Wellness check-in, else the day's journal moods) or by
  // how much you did (tasks, habits, focus, reading, notes). Months run down the side on a wide screen and across
  // the top on a phone. Days still to come are dimmed; today is outlined. A hidden table gives the same by month.
  // Every day is a button on one roving keyboard stop (arrows move; the day is read back underneath and named by its own
  // label, so nothing is announced twice). Before the year begins the grid is a one-line "Starts 1 January" with a small
  // preview, and the whole grid is one button away.
  import { tick } from 'svelte';
  import { Eye, EyeOff } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { MOODS } from '../../lib/moods';
  import { formatDateKey, type DateKey } from '../../lib/util/dates';
  import { activityLevel, dateOf, longestRun, monthLength, topMood, yearOf, type MoodValue } from '../../lib/domain/year';
  import type { InkDay } from '../../lib/domain/almanac';
  import { pixelStep } from './pixelNav';

  interface Props { year: number; moods: Map<DateKey, MoodValue>; ink: Map<DateKey, InkDay> }
  let { year, moods, ink }: Props = $props();

  const locale = $derived(app.settings?.locale ?? undefined);
  let mode = $state<'mood' | 'activity' | ''>('');
  const shown = $derived(mode || (moods.size ? 'mood' : 'activity'));
  const LEVEL = [0, 28, 50, 74, 100];

  const months = $derived(Array.from({ length: 12 }, (_, i) => {
    const m = i + 1, n = monthLength(year, m);
    const days = Array.from({ length: n }, (_, j) => dateOf(year, m, j + 1));
    const name = formatDateKey(dateOf(year, m, 1), { month: 'short' }, locale);
    return { m, name, long: formatDateKey(dateOf(year, m, 1), { month: 'long' }, locale), days };
  }));
  const activeDays = $derived([...ink.values()].filter((d) => d.score > 0).map((d) => d.date));
  const ahead = $derived(dateOf(year, 1, 1) > clock.today);
  let preview = $state(false);
  const collapsed = $derived(ahead && !preview);
  const startsOn = $derived(formatDateKey(dateOf(year, 1, 1), { day: 'numeric', month: 'long' }, locale));
  const summary = $derived(ahead
    ? `${year} hasn’t started yet. From 1 January, every day you ${shown === 'mood' ? 'log a mood' : 'get something done'} fills a square.`
    : shown === 'mood'
    ? (moods.size ? `${moods.size} day${moods.size === 1 ? '' : 's'} with a mood in ${year}; most often ${MOODS[(topMood(moods.values()) ?? 3) - 1]!.label}.` : `No moods recorded in ${year} yet.`)
    : (activeDays.length ? `${activeDays.length} active day${activeDays.length === 1 ? '' : 's'} in ${year}; longest run ${longestRun(activeDays)} days.` : `Nothing recorded in ${year} yet.`));

  function cellStyle(d: DateKey): string {
    if (shown === 'mood') { const v = moods.get(d); return v ? `--v:${MOODS[v - 1]!.color}` : ''; }
    const s = ink.get(d)?.score ?? 0;
    const l = activityLevel(s);
    return l ? `--v:color-mix(in srgb, var(--accent) ${LEVEL[l]}%, transparent)` : '';
  }
  const filled = (d: DateKey) => (shown === 'mood' ? moods.has(d) : (ink.get(d)?.score ?? 0) > 0);

  let peek = $state<DateKey | null>(null);
  // the roving keyboard stop: where the focus was last, else today, else 1 January
  let cursor = $state<DateKey | null>(null);
  const stop = $derived(cursor && yearOf(cursor) === year ? cursor : yearOf(clock.today) === year ? clock.today : dateOf(year, 1, 1));
  $effect(() => { if (cursor && yearOf(cursor) !== year) cursor = null; });
  // the phone layout turns the grid (months become columns), so the arrow keys swap meaning
  let wrapEl: HTMLDivElement | undefined = $state();
  let narrow = $state(false);
  $effect(() => {
    if (!wrapEl) return;
    const ro = new ResizeObserver((es) => { narrow = (es[0]?.contentRect.width ?? 999) <= 560; });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  });
  function describe(d: DateKey): string {
    const when = formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' }, locale);
    if (d > clock.today) return `${when} — still to come`;
    if (shown === 'mood') { const v = moods.get(d); return `${when} — ${v ? MOODS[v - 1]!.label : 'no mood recorded'}`; }
    const x = ink.get(d);
    if (!x || x.score <= 0) return `${when} — nothing recorded`;
    const parts: string[] = [];
    if (x.tasks) parts.push(`${x.tasks} task${x.tasks === 1 ? '' : 's'}`);
    if (x.habits) parts.push(`${x.habits} habit${x.habits === 1 ? '' : 's'}`);
    if (x.focusMin) parts.push(`${x.focusMin} min focus`);
    if (x.reading) parts.push(`${x.reading} reading`);
    if (x.notes) parts.push(`${x.notes} note${x.notes === 1 ? '' : 's'}`);
    return `${when} — ${parts.join(' · ')}`;
  }
  function onpoint(e: Event) { const d = (e.target as HTMLElement).dataset?.d; if (d) peek = d; }
  function onfocus(e: FocusEvent) { const d = (e.target as HTMLElement).dataset?.d; if (d) { cursor = d; peek = d; } }
  function onleave() { const a = document.activeElement as HTMLElement | null; peek = a && wrapEl?.contains(a) ? a.dataset?.d ?? null : null; }
  async function onkey(e: KeyboardEvent) {
    const d = (e.target as HTMLElement).dataset?.d;
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
    const next = pixelStep(d, e.key, narrow, year);
    if (!next) { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') e.preventDefault(); return; }
    e.preventDefault();
    cursor = next; peek = next;
    await tick();
    wrapEl?.querySelector<HTMLButtonElement>(`button[data-d="${next}"]`)?.focus();
  }

  const monthRow = (days: DateKey[]) => {
    if (shown === 'mood') { const vals = days.map((d) => moods.get(d)).filter((v): v is MoodValue => !!v); const t = topMood(vals); return { n: vals.length, extra: t ? MOODS[t - 1]!.label : '—' }; }
    const act = days.filter((d) => (ink.get(d)?.score ?? 0) > 0);
    return { n: act.length, extra: act.length ? String(longestRun(act)) : '—' };
  };
</script>

<section class="yp gcard" aria-labelledby="yp-h">
  <header class="yph">
    <div>
      <h2 id="yp-h">{year} in pixels</h2>
      <p class="muted">{ahead ? `Starts ${startsOn}` : summary}</p>
    </div>
    <div class="ctl">
      {#if ahead}
        <Button size="sm" variant="secondary" aria-expanded={preview} onclick={() => { preview = !preview; }}>{#snippet icon()}{#if preview}<EyeOff />{:else}<Eye />{/if}{/snippet}{preview ? 'Hide the grid' : 'Preview the grid'}</Button>
      {/if}
      {#if !collapsed}
        <div class="seg"><Segmented size="sm" label="Colour the days by" options={[{ value: 'mood', label: 'Mood' }, { value: 'activity', label: 'Activity' }]} value={shown} onchange={(v) => { mode = v as 'mood' | 'activity'; }} /></div>
      {/if}
    </div>
  </header>

  <div class="wrap" class:collapsed bind:this={wrapEl} inert={collapsed}>
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
    <div class="px-grid" role="group" aria-label={`${year} in pixels, by ${shown}. ${summary} Arrow keys move between days.`} onpointerover={onpoint} onpointerleave={onleave} onclick={onpoint} onfocusin={onfocus} onfocusout={onleave} onkeydown={onkey}>
      {#each { length: 31 } as _, j (j)}<span class="hd" style="--a:1;--b:{j + 2}" aria-hidden="true">{(j + 1) % 5 === 0 || j === 0 ? j + 1 : ''}</span>{/each}
      {#each months as mo (mo.m)}
        <span class="ml" style="--a:{mo.m + 1};--b:1" aria-hidden="true"><b>{mo.name}</b><i>{mo.name.slice(0, 1)}</i></span>
        {#each mo.days as d, j (d)}
          <button type="button" class="px" data-d={d} style="--a:{mo.m + 1};--b:{j + 2};{cellStyle(d)}" class:f={filled(d)} class:future={d > clock.today} class:today={d === clock.today}
            tabindex={d === stop ? 0 : -1} aria-label={describe(d)}></button>
        {/each}
      {/each}
    </div>
  </div>

  {#if !collapsed}
  <div class="foot">
    <p class="peek" aria-hidden="true">{peek ? describe(peek) : 'Point at a day, or move onto it with the arrow keys, to read it back.'}</p>
    <ul class="legend" aria-hidden="true">
      {#if shown === 'mood'}
        {#each MOODS as m (m.value)}<li><i style="--v:{m.color}" class="f"></i>{m.label}</li>{/each}
      {:else}
        <li>Less</li>{#each LEVEL.slice(1) as l (l)}<li><i class="f" style="--v:color-mix(in srgb, var(--accent) {l}%, transparent)"></i></li>{/each}<li>More</li>
      {/if}
      <li class="gap"><i></i>No entry</li>
    </ul>
  </div>
  {/if}

  <table class="sr-only">
    <caption>{year} by month, {shown === 'mood' ? 'mood' : 'activity'}</caption>
    <thead><tr><th scope="col">Month</th><th scope="col">{shown === 'mood' ? 'Days with a mood' : 'Active days'}</th><th scope="col">{shown === 'mood' ? 'Most common mood' : 'Longest run (days)'}</th></tr></thead>
    <tbody>{#each months as mo (mo.m)}{@const r = monthRow(mo.days)}<tr><th scope="row">{mo.long}</th><td>{r.n}</td><td>{r.extra}</td></tr>{/each}</tbody>
  </table>
</section>

<style>
  .yp { --c: var(--accent); padding: var(--space-5); min-width: 0; }
  .yph { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3) var(--space-5); flex-wrap: wrap; margin-bottom: var(--space-5); }
  .yph h2 { margin: 0 0 4px; font-size: var(--text-xl); }
  .yph p { margin: 0; font-size: var(--text-sm); }
  .ctl { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
  .seg { width: 200px; max-width: 100%; }
  .wrap { container-type: inline-size; }
  /* before the year begins: a small faded preview in the page's one dashed empty-state box */
  .wrap.collapsed { max-height: 84px; overflow: hidden; padding: var(--space-3) var(--space-3) 0; border: 1px dashed var(--border-strong); border-radius: var(--radius-md);
    -webkit-mask-image: linear-gradient(#000 30%, transparent); mask-image: linear-gradient(#000 30%, transparent); }
  .px-grid { display: grid; gap: 3px; grid-template-columns: 36px repeat(31, minmax(0, 1fr)); }
  .px-grid > * { grid-row: var(--a); grid-column: var(--b); }
  .hd { font: 600 10px/1 var(--font-mono); color: var(--text-2); font-variant-numeric: tabular-nums; text-align: center; align-self: end; padding-bottom: 3px; }
  .ml { align-self: center; font: 600 10px var(--font-mono); letter-spacing: .06em; text-transform: uppercase; color: var(--text-2); }
  .ml i { display: none; font-style: normal; }
  .px {
    appearance: none; padding: 0; border: 0; font-size: 0; cursor: default; display: block;
    aspect-ratio: 1; min-width: 0; border-radius: 3px; background: color-mix(in srgb, var(--text) 7%, transparent);
    transition: transform var(--dur-fast) var(--ease-out);
  }
  .px.f { background: var(--v); }
  .px.future { background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 10%, transparent); }
  .px.today { box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--text); position: relative; z-index: 1; }
  .px:hover { transform: scale(1.35); position: relative; z-index: 2; }
  .px:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; box-shadow: none; transform: scale(1.35); position: relative; z-index: 3; }

  /* a phone: months become columns (12 across), days run down */
  @container (max-width: 560px) {
    .px-grid { grid-template-columns: 18px repeat(12, minmax(0, 1fr)); gap: 2px 3px; }
    .px-grid > * { grid-row: var(--b); grid-column: var(--a); }
    .hd { text-align: right; padding: 0 3px 0 0; align-self: center; }
    .ml { text-align: center; padding-bottom: 3px; }
    .ml b { display: none; } .ml i { display: inline; }
    .px { aspect-ratio: 2 / 1; }
  }

  .foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2) var(--space-4); flex-wrap: wrap; margin-top: var(--space-4); }
  .peek { margin: 0; font-size: var(--text-sm); color: var(--text-2); min-height: 1.5em; }
  .legend { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-1) var(--space-3); font-size: var(--text-xs); color: var(--text-2); }
  .legend li { display: inline-flex; align-items: center; gap: 5px; }
  .legend i { width: 11px; height: 11px; border-radius: 3px; background: color-mix(in srgb, var(--text) 7%, transparent); }
  .legend i.f { background: var(--v); }

  :global(:root[data-style='almanac']) .px, :global(:root[data-style='almanac']) .legend i { border-radius: 0; }
  :global(:root[data-style='almanac']) .yp, :global(:root[data-style='almanac']) .wrap.collapsed { border-radius: 0; }
</style>
