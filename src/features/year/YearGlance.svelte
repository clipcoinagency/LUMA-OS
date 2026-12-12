<script lang="ts">
  // The whole year on one screen: twelve small months, a dot for each kind of thing on a day (goal deadlines, exams,
  // deadlines, meetings, events, bills due). One keyboard stop — the arrow keys only walk the focus across the days —
  // and choosing a day (click, Enter or Space) reads it back underneath with a shortcut to plan something on it.
  import { tick } from 'svelte';
  import { CalendarPlus, CalendarDays } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { router } from '../../lib/router.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { addDays, formatDateKey, type DateKey } from '../../lib/util/dates';
  import { MARK_LABEL, MARK_ORDER, dateOf, markKinds, monthWeeks, weekdayLabels, yearOf, type DayMark, type MarkKind } from '../../lib/domain/year';

  interface Props { year: number; marks: Map<DateKey, DayMark[]> }
  let { year, marks }: Props = $props();

  const locale = $derived(app.settings?.locale ?? undefined);
  const ws = $derived(app.settings?.weekStartsOn ?? 1);
  const calendarOn = $derived(app.workspace?.enabledModules.includes('calendar') ?? false);
  const labels = $derived(weekdayLabels(ws, locale));
  const months = $derived(Array.from({ length: 12 }, (_, i) => ({ m: i + 1, name: formatDateKey(dateOf(year, i + 1, 1), { month: 'long' }, locale), weeks: monthWeeks(year, i + 1, ws) })));
  const inYear = $derived(yearOf(clock.today) === year);

  let selected = $state<DateKey | null>(null);
  // where the arrow keys have taken the focus (this is NOT a choice: only Enter, Space or a click chooses a day)
  let cursor = $state<DateKey | null>(null);
  // the roving keyboard stop: where the focus was last, else the chosen day, else today, else 1 January
  const stop = $derived(cursor && yearOf(cursor) === year ? cursor : selected && yearOf(selected) === year ? selected : inYear ? clock.today : dateOf(year, 1, 1));
  $effect(() => { if (selected && yearOf(selected) !== year) selected = null; if (cursor && yearOf(cursor) !== year) cursor = null; });

  const used = $derived(MARK_ORDER.filter((k) => [...marks.values()].some((l) => l.some((x) => x.kind === k))));
  const dayMarks = $derived(selected ? marks.get(selected) ?? [] : []);
  let root: HTMLDivElement | undefined = $state();

  function dayLabel(d: DateKey): string {
    const l = marks.get(d);
    const base = formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' }, locale);
    const extra = l?.length ? `: ${l.map((x) => `${MARK_LABEL[x.kind]} ${x.title}`).join(', ')}` : '';
    return `${base}${d === clock.today ? ', today' : ''}${extra}`;
  }
  async function move(e: KeyboardEvent, d: DateKey) {
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    let next: DateKey | null = null;
    if (step !== undefined) next = addDays(d, step);
    else if (e.key === 'Home') next = dateOf(year, 1, 1);
    else if (e.key === 'End') next = dateOf(year, 12, 31);
    if (!next) return;
    e.preventDefault();
    if (yearOf(next) !== year) return;
    cursor = next;
    await tick();
    root?.querySelector<HTMLButtonElement>(`button[data-d="${next}"]`)?.focus();
  }
  const KIND_COLOR: Record<MarkKind, string> = {
    goal: 'var(--mod-goals)', exam: 'var(--mod-study)', deadline: 'var(--danger)', meeting: 'var(--mod-work)', event: 'var(--mod-calendar)', bill: 'var(--mod-finance)',
  };
</script>

<section class="gl gcard" aria-labelledby="gl-h">
  <header class="glh">
    <h2 id="gl-h">{year} at a glance</h2>
    {#if used.length}
      <ul class="legend" aria-label="Dot colours">
        {#each used as k (k)}<li><i style="--k:{KIND_COLOR[k]}"></i>{MARK_LABEL[k]}</li>{/each}
      </ul>
    {/if}
  </header>

  <div class="months" bind:this={root}>
    {#each months as mo (mo.m)}
      <div class="mo" role="group" aria-label={mo.name}>
        <p class="mn" aria-hidden="true">{mo.name}</p>
        <div class="wd" aria-hidden="true">{#each labels as l, i (i)}<span>{l}</span>{/each}</div>
        <div class="days">
          {#each mo.weeks as w, wi (wi)}
            {#each w as d, di (di)}
              {#if d}
                {@const kinds = markKinds(marks.get(d))}
                <button type="button" class="d" data-d={d} style={kinds.length ? `--k0:${KIND_COLOR[kinds[0]!]}` : undefined} class:today={d === clock.today} class:past={d < clock.today} class:sel={d === selected} class:has={kinds.length > 0}
                  tabindex={d === stop ? 0 : -1} aria-label={dayLabel(d)} aria-pressed={d === selected}
                  onclick={() => { cursor = d; selected = selected === d ? null : d; }} onkeydown={(e) => move(e, d)}>
                  <span class="n">{Number(d.slice(8))}</span>
                  {#if kinds.length}<span class="dots" aria-hidden="true">{#each kinds.slice(0, 3) as k (k)}<i style="--k:{KIND_COLOR[k]}"></i>{/each}</span>{/if}
                </button>
              {:else}<span class="d blank" aria-hidden="true"></span>{/if}
            {/each}
          {/each}
        </div>
      </div>
    {/each}
  </div>

  <div class="detail" aria-live="polite">
    {#if selected}
      <div class="dt">
        <p class="dd">{formatDateKey(selected, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, locale)}{#if selected === clock.today} · Today{/if}</p>
        {#if dayMarks.length}
          <ul class="dl">{#each dayMarks as m, i (i)}<li><i style="--k:{KIND_COLOR[m.kind]}" aria-hidden="true"></i><span class="k">{MARK_LABEL[m.kind]}</span><span class="t">{m.title}</span></li>{/each}</ul>
        {:else}<p class="muted free">Nothing planned — a free day.</p>{/if}
      </div>
      <div class="da">
        {#if calendarOn}
          <Button size="sm" variant="secondary" onclick={() => openQuick('event', { date: selected })}>{#snippet icon()}<CalendarPlus />{/snippet}Add an event</Button>
          <Button size="sm" variant="ghost" onclick={() => router.go({ name: 'module', module: 'calendar' })}>{#snippet icon()}<CalendarDays />{/snippet}Open calendar</Button>
        {/if}
      </div>
    {:else}
      <p class="muted hint">Choose a day to see what’s on it{calendarOn ? ' or to plan something' : ''}.</p>
    {/if}
  </div>
</section>

<style>
  .gl { --c: var(--mod-calendar); padding: var(--space-5); container-type: inline-size; min-width: 0; }
  .glh { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2) var(--space-5); flex-wrap: wrap; margin-bottom: var(--space-4); }
  h2 { margin: 0; font-size: var(--text-xl); }
  .legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); font-size: var(--text-xs); color: var(--text-2); }
  .legend li { display: inline-flex; align-items: center; gap: 5px; }
  .legend i, .dl i { width: 7px; height: 7px; border-radius: 50%; background: var(--k); flex: none; }
  .months { display: grid; gap: var(--space-5) var(--space-4); grid-template-columns: repeat(auto-fill, minmax(min(100%, 176px), 1fr)); }
  /* a phone: two months across, and day cells at least 26px tall so a thumb can pick one */
  @container (max-width: 420px) { .months { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4) var(--space-3); } .d { aspect-ratio: auto; min-height: 26px; } }
  .mo { min-width: 0; }
  .mn { margin: 0 0 var(--space-2); font: 600 var(--text-sm) var(--font-display); color: var(--text); }
  .wd, .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .wd span { text-align: center; font: 600 10px/1.8 var(--font-mono); color: var(--text-2); text-transform: uppercase; }
  .d {
    position: relative; aspect-ratio: 1; min-width: 0; display: grid; place-items: center; padding: 0; border: 0; background: none; cursor: pointer;
    border-radius: 999px; color: var(--text-2); font: 500 11px var(--font-body); font-variant-numeric: tabular-nums;
    transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
  }
  .d.blank { cursor: default; }
  .d.past { color: var(--text-3); }
  .d.has { color: var(--text); font-weight: 700; }
  .d:hover:not(.blank) { background: color-mix(in srgb, var(--text) 8%, transparent); }
  .d:active:not(.blank) { transform: scale(.9); }
  .d:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; box-shadow: none; }
  .d.today:focus-visible { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .d.today { color: var(--accent-ink); box-shadow: inset 0 0 0 1.5px var(--accent); font-weight: 800; }
  .d.sel { background: var(--text); color: var(--bg); }
  .d.sel .dots i { box-shadow: 0 0 0 1px var(--bg); }
  .n { line-height: 1; }
  .dots { position: absolute; bottom: 8%; left: 50%; transform: translateX(-50%); display: flex; gap: 1.5px; }
  .dots i { width: 3.5px; height: 3.5px; border-radius: 50%; background: var(--k); }
  .detail { margin-top: var(--space-5); padding-top: var(--space-4); border-top: 1px solid var(--border); display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; min-height: 48px; }
  .dt { min-width: 0; flex: 1 1 240px; }
  .dd { margin: 0 0 var(--space-2); font: 600 var(--text-md) var(--font-display); font-variant-numeric: tabular-nums; }
  .dl { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: var(--text-sm); }
  .dl li { display: flex; align-items: baseline; gap: var(--space-2); min-width: 0; }
  .dl i { transform: translateY(-1px); }
  .k { color: var(--text-2); font-size: var(--text-xs); font-weight: 600; flex: none; }
  .t { min-width: 0; overflow-wrap: anywhere; }
  .free, .hint { margin: 0; font-size: var(--text-sm); }
  .da { display: flex; gap: var(--space-2); flex-wrap: wrap; }

  :global(:root[data-style='almanac']) .d { border-radius: 0; }
  :global(:root[data-style='almanac']) .gl { border-radius: 0; }
  /* ---- Glass: on paper, no card. Each month is a grid of dots; a day that matters is a small glass marble ---------- */
  :global(:root[data-style='glass']) .gl { padding: 0; background: none; border: 0; border-radius: 0; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(:root[data-style='glass']) .gl::before, :global(:root[data-style='glass']) .gl::after { display: none; }
  :global(:root[data-style='glass']) .glh { margin-bottom: 22px; }
  :global(:root[data-style='glass']) .gl h2 { font: 700 30px/1.1 var(--font-display); letter-spacing: -0.035em; }
  :global(:root[data-style='glass']) .legend { font: 600 13px var(--font-body); color: var(--text-3); }
  /* the year in even rows — 6 × 2 on a desk, 4 × 3 on a tablet, 2 × 6 on a phone (thumb-sized days): never an orphan row */
  :global(:root[data-style='glass']) .months { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 28px 22px; }
  @container (min-width: 460px) { :global(:root[data-style='glass']) .months { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @container (min-width: 640px) { :global(:root[data-style='glass']) .months { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 30px 20px; } }
  @container (max-width: 420px) { :global(:root[data-style='glass']) .months { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px 18px; } }
  :global(:root[data-style='glass']) .mn { font: 650 14px var(--font-body); margin-bottom: 10px; }
  :global(:root[data-style='glass']) .wd { display: none; }
  :global(:root[data-style='glass']) .days { gap: 1px; }
  :global(:root[data-style='glass']) .d { border-radius: 50%; }
  :global(:root[data-style='glass']) .d .n { position: absolute; opacity: 0; }
  :global(:root[data-style='glass']) .d .dots { display: none; }
  :global(:root[data-style='glass']) .d::before { content: ''; width: 56%; aspect-ratio: 1; border-radius: 50%; background: rgba(14, 21, 48, .09); transition: transform 160ms var(--spring, ease); }
  :global(:root[data-style='glass']) .d.blank::before { display: none; }
  :global(:root[data-style='glass']) .d.past::before { background: rgba(14, 21, 48, .06); }
  :global(:root[data-style='glass']) .d.has::before {
    transform: scale(1.3);
    background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--k0) 38%, #fff), var(--k0) 70%);
    box-shadow: inset 0 -1px 1px color-mix(in srgb, var(--k0) 70%, #000), 0 3px 6px -2px color-mix(in srgb, var(--k0) 80%, transparent);
  }
  :global(:root[data-style='glass']) .d:hover:not(.blank) { background: none; }
  :global(:root[data-style='glass']) .d:hover:not(.blank)::before { transform: scale(1.5); }
  :global(:root[data-style='glass']) .d.today { box-shadow: inset 0 0 0 1.5px var(--accent); }
  :global(:root[data-style='glass']) .d.sel { background: none; }
  :global(:root[data-style='glass']) .d.sel::before { background: var(--text); box-shadow: 0 0 0 3px #fff, 0 0 0 4px var(--text); transform: scale(1.2); }
  :global(:root[data-style='glass']) .detail { border-top-color: var(--border); }
</style>
