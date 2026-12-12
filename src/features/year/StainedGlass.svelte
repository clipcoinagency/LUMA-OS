<script lang="ts">
  // Glass look: the year in pixels as a stained-glass window. Every logged day is a tinted pane (its mood, or how much
  // got done); unlogged days are clear glass. The window sits in a lifted-paper frame and throws its colours onto the
  // paper below (drawn once, to a tiny canvas the browser smooths into light). Pointing at a pane — or moving onto it
  // with the arrow keys — holds it up to a 1.6× loupe that reads the day back: date, mood and the day's own words.
  // Beside it, the year in a sentence; below, twelve month crystals poured the same way.
  // Before a year begins the page shows the year so far (`year` is then today's year).
  import { tick } from 'svelte';
  import { Share } from '@lucide/svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Crystal from '../glass/Crystal.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { MOODS } from '../../lib/moods';
  import { formatDateKey, type DateKey } from '../../lib/util/dates';
  import {
    activityLevel, dateOf, inkLayers, longestRun, monthLength, monthMoodBands, moodCounts, moodPeaks, steadiestStretch, topMood, yearOf,
    type InkKind, type MoodValue,
  } from '../../lib/domain/year';
  import type { InkDay } from '../../lib/domain/almanac';
  import { pixelStep } from './pixelNav';
  import { GLASS_MOOD, cssColor } from './glassYear';
  import { shareCard } from './shareYear';

  interface Props { year: number; moods: Map<DateKey, MoodValue>; ink: Map<DateKey, InkDay>; lines: Map<DateKey, string> }
  let { year, moods, ink, lines }: Props = $props();

  const locale = $derived(app.settings?.locale ?? undefined);
  let mode = $state<'mood' | 'activity' | ''>('');
  const shown = $derived(mode || (moods.size ? 'mood' : 'activity'));
  const LEVEL = [0, 30, 52, 76, 100];
  const ACT = (l: number) => `color-mix(in srgb, var(--accent-signal, #ff4a1c) ${LEVEL[l]}%, #fff)`;
  const INK_COLOR: Record<InkKind, string> = { habits: 'var(--mod-habits)', tasks: 'var(--mod-tasks)', focus: 'var(--mod-focus)', reading: 'var(--mod-study)', notes: 'var(--mod-notes)' };

  const months = $derived(Array.from({ length: 12 }, (_, i) => {
    const m = i + 1, n = monthLength(year, m);
    return {
      m, n, days: Array.from({ length: n }, (_, j) => dateOf(year, m, j + 1)),
      name: formatDateKey(dateOf(year, m, 1), { month: 'short' }, locale), long: formatDateKey(dateOf(year, m, 1), { month: 'long' }, locale),
    };
  }));

  const colorOf = (d: DateKey): string | null => {
    if (shown === 'mood') { const v = moods.get(d); return v ? GLASS_MOOD[v] : null; }
    const l = activityLevel(ink.get(d)?.score ?? 0);
    return l ? ACT(l) : null;
  };
  const activeDays = $derived([...ink.values()].filter((d) => d.score > 0).map((d) => d.date));

  // ---- the year in a sentence
  const counts = $derived(moodCounts(moods.values()));
  const top = $derived(topMood(moods.values()));
  const great = $derived(moodPeaks(moods, 5));
  const steady = $derived(steadiestStretch(moods));
  const monthLong = (m: number) => formatDateKey(dateOf(year, m, 1), { month: 'long' }, locale);
  const weekdayPlural = (w: number) => `${new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2023, 0, 1 + w))}s`;
  const stretchWhere = (s: { from: DateKey; to: DateKey }) => s.from.slice(5, 7) === s.to.slice(5, 7)
    ? `in ${monthLong(Number(s.from.slice(5, 7)))}`
    : `from ${formatDateKey(s.from, { day: 'numeric', month: 'short' }, locale)} to ${formatDateKey(s.to, { day: 'numeric', month: 'short' }, locale)}`;
  const busiest = $derived.by(() => {
    const per = Array<number>(13).fill(0);
    for (const d of activeDays) per[Number(d.slice(5, 7))]!++;
    let best = 0;
    for (let m = 1; m <= 12; m++) if (per[m]! > (per[best] ?? 0)) best = m;
    return best && per[best] ? best : null;
  });

  // ---- the loupe and the keyboard (one roving stop; arrows move, the day is read back)
  let peek = $state<DateKey | null>(null);
  let cursor = $state<DateKey | null>(null);
  const stop = $derived(cursor && yearOf(cursor) === year ? cursor : yearOf(clock.today) === year ? clock.today : dateOf(year, 1, 1));
  $effect(() => { if (cursor && yearOf(cursor) !== year) cursor = null; });
  let wrapEl: HTMLDivElement | undefined = $state();
  let frameEl: HTMLDivElement | undefined = $state();
  let narrow = $state(false);
  let lp = $state<{ x: number; y: number; below: boolean } | null>(null);
  $effect(() => {
    if (!wrapEl) return;
    const ro = new ResizeObserver((es) => { narrow = (es[0]?.contentRect.width ?? 999) <= 560; });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  });
  function place(d: DateKey | null) {
    peek = d;
    if (!d || !frameEl) { lp = null; return; }
    const b = frameEl.querySelector<HTMLElement>(`button[data-d="${d}"]`);
    if (!b) { lp = null; return; }
    const f = frameEl.getBoundingClientRect(), r = b.getBoundingClientRect();
    const x = Math.max(150, Math.min(f.width - 150, r.left - f.left + r.width / 2));
    const below = r.top - f.top < 132;
    lp = { x, y: below ? r.bottom - f.top + 10 : r.top - f.top - 10, below };
  }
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
  /** the panes around a day, as the loupe sees them (5 × 5, the day in the middle; rows are months on a wide window) */
  function near(d: DateKey): ({ d: DateKey; col: string | null; future: boolean } | null)[] {
    const m = Number(d.slice(5, 7)), day = Number(d.slice(8)), out: ({ d: DateKey; col: string | null; future: boolean } | null)[] = [];
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      const mm = narrow ? m + c : m + r, dd = narrow ? day + r : day + c;
      if (mm < 1 || mm > 12 || dd < 1 || dd > monthLength(year, mm)) { out.push(null); continue; }
      const k = dateOf(year, mm, dd);
      out.push({ d: k, col: colorOf(k), future: k > clock.today });
    }
    return out;
  }
  const finePointer = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: hover)').matches;
  function onpoint(e: PointerEvent) { if (e.pointerType === 'mouse' || finePointer()) { const d = (e.target as HTMLElement).dataset?.d; if (d) place(d); } }
  function onclick(e: MouseEvent) { const d = (e.target as HTMLElement).dataset?.d; if (d) place(d); }
  function onfocus(e: FocusEvent) { const d = (e.target as HTMLElement).dataset?.d; if (d) { cursor = d; place(d); } }
  function onleave() { const a = document.activeElement as HTMLElement | null; place(a && wrapEl?.contains(a) ? a.dataset?.d ?? null : null); }
  async function onkey(e: KeyboardEvent) {
    const d = (e.target as HTMLElement).dataset?.d;
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { place(null); return; }
    const next = pixelStep(d, e.key, narrow, year);
    if (!next) { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') e.preventDefault(); return; }
    e.preventDefault();
    cursor = next;
    await tick();
    wrapEl?.querySelector<HTMLButtonElement>(`button[data-d="${next}"]`)?.focus();
  }

  // ---- the light the window throws: one pixel per day on a tiny canvas, smoothed by the browser into soft colour
  let throwEl: HTMLCanvasElement | undefined = $state();
  $effect(() => {
    const cv = throwEl;
    if (!cv) return;
    const wide = !narrow, W = wide ? 31 : 12, H = wide ? 12 : 31;
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, W, H);
    for (const mo of months) for (let j = 0; j < mo.days.length; j++) {
      const col = colorOf(mo.days[j]!);
      if (!col) continue;
      c.fillStyle = col.startsWith('color-mix') ? cssColor('var(--accent-signal)', '#ff4a1c') : col;
      c.globalAlpha = col.startsWith('color-mix') ? (LEVEL[activityLevel(ink.get(mo.days[j]!)?.score ?? 0)]! / 100) : 1;
      if (wide) c.fillRect(j, mo.m - 1, 1, 1); else c.fillRect(mo.m - 1, j, 1, 1);
    }
  });

  // ---- the month crystals
  const shelf = $derived(months.map((mo) => {
    const first = mo.days[0]!, last = mo.days[mo.days.length - 1]!;
    const future = first > clock.today, done = last < clock.today;
    let layers: { color: string; frac: number }[] = [];
    if (shown === 'mood') layers = monthMoodBands(moods, year, mo.m).map((l) => ({ color: GLASS_MOOD[l.value], frac: l.frac }));
    else layers = inkLayers(mo.days.map((d) => ink.get(d)).filter((x): x is InkDay => !!x), mo.n * 5).map((l) => ({ color: cssColor(INK_COLOR[l.kind]), frac: l.frac }));
    const logged = shown === 'mood' ? mo.days.filter((d) => moods.has(d)).length : mo.days.filter((d) => (ink.get(d)?.score ?? 0) > 0).length;
    return { ...mo, layers, future, done, logged, now: !future && !done };
  }));

  let sharing = $state(false);
  async function share() {
    if (sharing) return;
    sharing = true;
    try {
      const n = shown === 'mood' ? moods.size : activeDays.length;
      const r = await shareCard({
        year, title: `${year}, in stained glass`, color: colorOf,
        lines: [shown === 'mood' ? `${n} days logged${top ? ` · mostly ${MOODS[top - 1]!.label}` : ''}` : `${n} active days`, steady ? `Steadiest stretch: ${steady.days} days` : ''].filter(Boolean),
      });
      if (r === 'saved') toast('Saved your year as a picture.');
    } catch { toast('Couldn’t make the picture on this device.', { tone: 'danger' }); } finally { sharing = false; }
  }

  const monthRow = (days: DateKey[]) => {
    if (shown === 'mood') { const vals = days.map((d) => moods.get(d)).filter((v): v is MoodValue => !!v); const t = topMood(vals); return { n: vals.length, extra: t ? MOODS[t - 1]!.label : '—' }; }
    const act = days.filter((d) => (ink.get(d)?.score ?? 0) > 0);
    return { n: act.length, extra: act.length ? String(longestRun(act)) : '—' };
  };
  const summary = $derived(shown === 'mood'
    ? (moods.size ? `${moods.size} day${moods.size === 1 ? '' : 's'} with a mood in ${year}; most often ${MOODS[(top ?? 3) - 1]!.label}.` : `No moods recorded in ${year} yet.`)
    : (activeDays.length ? `${activeDays.length} active day${activeDays.length === 1 ? '' : 's'} in ${year}; longest run ${longestRun(activeDays)} days.` : `Nothing recorded in ${year} yet.`));
</script>

<section class="sg" aria-labelledby="yp-h">
  <header class="sh">
    <h2 id="yp-h">{year}, in stained glass</h2>
    <div class="seg"><Segmented size="sm" label="Colour the days by" options={[{ value: 'mood', label: 'Mood' }, { value: 'activity', label: 'Activity' }]} value={shown} onchange={(v) => { mode = v as 'mood' | 'activity'; place(null); }} /></div>
  </header>

  <div class="row">
    <div class="win" bind:this={wrapEl}>
      <div class="fwrap">
      <canvas class="throw" bind:this={throwEl} aria-hidden="true"></canvas>
      <div class="frame" bind:this={frameEl}>
        <!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
        <div class="px-grid" role="group" aria-label={`${year} in pixels, by ${shown}. ${summary} Arrow keys move between days.`}
          onpointerover={onpoint} onpointerleave={onleave} {onclick} onfocusin={onfocus} onfocusout={onleave} onkeydown={onkey}>
          {#each months as mo (mo.m)}
            <span class="ml" style="--a:{mo.m};--b:1" aria-hidden="true"><b>{mo.name.slice(0, 1)}</b></span>
            {#each mo.days as d, j (d)}
              {@const col = colorOf(d)}
              <button type="button" class="px" data-d={d} style="--a:{mo.m};--b:{j + 2};{col ? `--v:${col}` : ''}" class:f={!!col} class:future={d > clock.today} class:today={d === clock.today} class:peek={d === peek}
                tabindex={d === stop ? 0 : -1} aria-label={describe(d)}></button>
            {/each}
          {/each}
        </div>
        {#if peek && lp}

          {@const v = moods.get(peek)}
          <div class="loupe" class:below={lp.below} style="--x:{lp.x}px; --y:{lp.y}px" aria-hidden="true">
            <span class="lens">
              <span class="mag">
                {#each near(peek) as p, i (i)}<i class:f={!!p?.col} class:none={!p} class:fut={p?.future} class:mid={i === 12} style={p?.col ? `--v:${p.col}` : ''}></i>{/each}
              </span>
            </span>
            <span class="lt">
              <b>{formatDateKey(peek, { weekday: 'short', day: 'numeric', month: 'short' }, locale)}</b>
              <em>{peek > clock.today ? 'Still to come' : shown === 'mood' ? (v ? MOODS[v - 1]!.label : 'No mood logged') : describe(peek).split(' — ')[1]}</em>
              {#if lines.get(peek)}<span class="nt">“{lines.get(peek)}”</span>{/if}
            </span>
          </div>
        {/if}
      </div>
      </div>
      <div class="foot">
        <ul class="legend" aria-hidden="true">
          {#if shown === 'mood'}
            {#each MOODS as m (m.value)}<li><i class="f" style="--v:{GLASS_MOOD[m.value]}"></i>{m.label}</li>{/each}
          {:else}
            <li>Less</li>{#each [1, 2, 3, 4] as l (l)}<li><i class="f" style="--v:{ACT(l)}"></i></li>{/each}<li>More</li>
          {/if}
          <li><i></i>Not logged</li>
        </ul>
        <p class="peek" aria-hidden="true">{peek ? describe(peek) : 'Point at a pane to hold it up to the light.'}</p>
      </div>
    </div>

    <aside class="sum" aria-label={`Your ${year}`}>
      <p class="k">Your {year}</p>
      {#if shown === 'mood'}
        <p class="big"><b>{moods.size}</b> day{moods.size === 1 ? '' : 's'} logged</p>
        {#if moods.size}
          <p class="txt">
            Mostly <b>{MOODS[(top ?? 3) - 1]!.label}</b>.
            {#if counts[5]}<b>{counts[5]} Great day{counts[5] === 1 ? '' : 's'}</b>{#if great && counts[5]! >= 3}, most of them in {monthLong(great.month)} and on {weekdayPlural(great.weekday)}{/if}.{/if}
            {#if steady}Your steadiest stretch: <b>{steady.days} days</b> {stretchWhere(steady)}.{/if}
          </p>
        {:else}<p class="txt">Log a mood on any day and its pane fills with colour.</p>{/if}
      {:else}
        <p class="big"><b>{activeDays.length}</b> active day{activeDays.length === 1 ? '' : 's'}</p>
        {#if activeDays.length}
          <p class="txt">Longest run: <b>{longestRun(activeDays)} days</b>.{#if busiest} Busiest month: <b>{monthLong(busiest)}</b>.{/if}</p>
        {:else}<p class="txt">Finish a task, check a habit or focus for a while, and the day lights up.</p>{/if}
      {/if}
      <button type="button" class="share" onclick={() => void share()} disabled={sharing}><Share size={17} aria-hidden="true" />Share your year</button>
    </aside>
  </div>

  <div class="shelf">
    <div class="sk"><p class="k">Month crystals</p><p>Every {shown === 'mood' ? 'logged day, poured by mood, week by week' : 'day, poured by what you did'}.</p></div>
    <ol class="cr" aria-label="Month crystals">
      {#each shelf as mo (mo.m)}
        <li class:now={mo.now} class:future={mo.future}>
          <Crystal layers={mo.layers} size={84} sealed={mo.done && mo.logged > 0}
            label={`${mo.long}: ${mo.future ? 'not yet' : `${mo.logged} of ${mo.n} days ${shown === 'mood' ? 'logged' : 'active'}`}`} />
          <span class="mn" aria-hidden="true">{mo.name}</span>
        </li>
      {/each}
    </ol>
    <span class="ledge" aria-hidden="true"></span>
  </div>

  <table class="sr-only">
    <caption>{year} by month, {shown === 'mood' ? 'mood' : 'activity'}</caption>
    <thead><tr><th scope="col">Month</th><th scope="col">{shown === 'mood' ? 'Days with a mood' : 'Active days'}</th><th scope="col">{shown === 'mood' ? 'Most common mood' : 'Longest run (days)'}</th></tr></thead>
    <tbody>{#each months as mo (mo.m)}{@const r = monthRow(mo.days)}<tr><th scope="row">{mo.long}</th><td>{r.n}</td><td>{r.extra}</td></tr>{/each}</tbody>
  </table>
</section>

<style>
  .sg { margin-top: var(--space-8); container-type: inline-size; }
  .sh { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--space-3) var(--space-5); flex-wrap: wrap; margin-bottom: 20px; }
  .sh h2 { margin: 0; font: 700 30px/1.1 var(--font-display); letter-spacing: -0.035em; }
  .seg { width: 200px; max-width: 100%; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) 248px; gap: 40px; align-items: start; }
  .win { min-width: 0; container-type: inline-size; }
  /* lifted paper: white at .72, a hairline, r 28, no blur */
  .frame {
    position: relative; isolation: isolate; padding: 24px 24px 24px 14px; border-radius: 28px;
    background: linear-gradient(160deg, rgba(255, 255, 255, .86), rgba(255, 255, 255, .62));
    box-shadow: inset 0 1px 0 #fff, inset 0 0 0 1px rgba(255, 255, 255, .7), 0 0 0 .5px rgba(14, 21, 48, .12), 0 30px 60px -34px rgba(14, 21, 48, .3);
  }
  /* the light the window throws onto the paper (behind the frame, so it shows below it and faintly through it) */
  .fwrap { position: relative; isolation: isolate; }
  .throw { position: absolute; left: 40px; right: 24px; top: 24px; bottom: 24px; width: calc(100% - 64px); height: calc(100% - 48px); z-index: -1;
    transform: translate(10px, 38px) skewX(-6deg); filter: blur(18px) saturate(1.5); opacity: .56; mix-blend-mode: multiply; image-rendering: auto; pointer-events: none; }
  .px-grid { display: grid; grid-template-columns: 22px repeat(31, minmax(0, 1fr)); gap: 5px 4px; position: relative; }
  .px-grid > * { grid-row: var(--a); grid-column: var(--b); }
  .ml { display: grid; place-items: center; font: 500 11px var(--font-mono); color: var(--text-3); }
  .px {
    appearance: none; padding: 0; border: 0; font-size: 0; cursor: default; display: block; aspect-ratio: 1; min-width: 0; border-radius: 6px;
    background: rgba(255, 255, 255, .55); box-shadow: inset 0 0 0 1px rgba(14, 21, 48, .07);
    transition: transform 160ms var(--spring, cubic-bezier(.34, 1.4, .5, 1));
  }
  /* a pane: the colour, a soft top highlight, a white inner rim and a darker lead line */
  .px.f {
    background: radial-gradient(120% 90% at 30% 8%, rgba(255, 255, 255, .55), rgba(255, 255, 255, 0) 55%), linear-gradient(160deg, color-mix(in srgb, var(--v) 76%, #fff), var(--v));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .75), inset 0 0 0 1px rgba(255, 255, 255, .18), inset 0 -2px 3px color-mix(in srgb, var(--v) 72%, #000), 0 0 0 .5px color-mix(in srgb, var(--v) 70%, #000);
  }
  .px.future { background: rgba(255, 255, 255, .7); box-shadow: inset 0 0 0 1px rgba(14, 21, 48, .06); }
  .px.today { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px var(--text); position: relative; z-index: 1; }
  .px.peek { transform: scale(1.25); position: relative; z-index: 2; }
  .px:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; transform: scale(1.25); position: relative; z-index: 3; }

  /* the loupe: a small clear-glass card that holds the pane at 1.6× and reads the day back */
  .loupe {
    position: absolute; left: var(--x); top: var(--y); z-index: 5; transform: translate(-50%, -100%); transform-origin: 50% 100%;
    display: flex; align-items: center; gap: 14px; padding: 8px 18px 8px 8px; border-radius: 64px; width: max-content; max-width: 300px; pointer-events: none;
    background: linear-gradient(180deg, rgba(255, 255, 255, .94), rgba(255, 255, 255, .8));
    -webkit-backdrop-filter: blur(14px) saturate(1.9); backdrop-filter: blur(14px) saturate(1.9);
    box-shadow: var(--g-inner, inset 0 1px 0 #fff), 0 0 0 .5px rgba(14, 21, 48, .12), 0 18px 40px -18px rgba(14, 21, 48, .35);
    animation: lp-in 220ms var(--spring, cubic-bezier(.34, 1.4, .5, 1));
  }
  .loupe.below { transform: translate(-50%, 0); transform-origin: 50% 0; }
  @keyframes lp-in { from { opacity: 0; scale: .92; } }
  /* the lens itself: a round loupe that holds the window at 1.6× — the day in the middle, its neighbours running off
     the rim — with a domed highlight and a bright edge, like a jeweller's glass laid on the pane */
  .lens {
    flex: none; position: relative; width: 104px; height: 104px; border-radius: 50%; overflow: hidden;
    background: rgba(255, 255, 255, .7); box-shadow: 0 0 0 .5px rgba(14, 21, 48, .16), 0 10px 22px -12px rgba(14, 21, 48, .45);
  }
  .lens::after {
    content: ''; position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
    background: radial-gradient(70% 45% at 34% 18%, rgba(255, 255, 255, .62), rgba(255, 255, 255, 0) 70%), radial-gradient(circle, transparent 58%, rgba(255, 255, 255, .5) 74%, rgba(255, 255, 255, .95) 97%);
    box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, .95), inset 0 -6px 12px -6px rgba(14, 21, 48, .25);
  }
  .mag { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; grid-template-columns: repeat(5, 34px); grid-auto-rows: 34px; gap: 6px; }
  .mag i { border-radius: 10px; background: rgba(255, 255, 255, .7); box-shadow: inset 0 0 0 1px rgba(14, 21, 48, .08); }
  .mag i.none { background: none; box-shadow: none; }
  .mag i.f {
    background: radial-gradient(120% 90% at 30% 8%, rgba(255, 255, 255, .6), rgba(255, 255, 255, 0) 55%), linear-gradient(160deg, color-mix(in srgb, var(--v) 76%, #fff), var(--v));
    box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, .8), inset 0 -3px 5px color-mix(in srgb, var(--v) 72%, #000), 0 0 0 .5px color-mix(in srgb, var(--v) 70%, #000);
  }
  .mag i:not(.mid) { opacity: .78; }
  .mag i.mid { box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, .8), inset 0 -3px 5px color-mix(in srgb, var(--v, #8d96ad) 72%, #000), 0 0 0 2px #fff, 0 0 0 3px var(--text); }
  .mag i.mid:not(.f) { box-shadow: inset 0 0 0 1px rgba(14, 21, 48, .1), 0 0 0 2px #fff, 0 0 0 3px var(--text); }
  .lt { display: grid; gap: 1px; min-width: 0; }
  .lt b { font: 650 14px var(--font-body); color: var(--text); white-space: nowrap; }
  .lt em { font: 500 13px var(--font-body); font-style: normal; color: var(--text-2); }
  .nt { font: italic 400 13px/1.35 var(--font-body); color: var(--text-2); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }

  .foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2) var(--space-4); flex-wrap: wrap; margin-top: 22px; }
  .legend { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px; font: 600 13.5px var(--font-body); color: var(--text-2); }
  .legend li { display: inline-flex; align-items: center; gap: 7px; }
  .legend i { width: 14px; height: 14px; border-radius: 4px; background: rgba(255, 255, 255, .7); box-shadow: inset 0 0 0 1px rgba(14, 21, 48, .1); }
  .legend i.f { background: var(--v); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .55), 0 0 0 .5px color-mix(in srgb, var(--v) 70%, #000); }
  .peek { margin: 0; font-size: 13.5px; color: var(--text-3); min-height: 1.4em; }

  .sum { display: grid; gap: 10px; align-content: start; padding-top: 8px; }
  .k { margin: 0; font: 600 13px var(--font-body); color: var(--text-3); }
  .big { margin: 0; font: 500 17px var(--font-body); color: var(--text-2); }
  .big b { display: block; font: 220 76px/.9 var(--font-display); letter-spacing: -0.055em; color: var(--text); font-variant-numeric: lining-nums tabular-nums; margin-bottom: 4px; }
  .txt { margin: 0; font-size: 15px; line-height: 1.5; color: var(--text-2); }
  .txt b { color: var(--text); font-weight: 650; }
  .share {
    justify-self: start; margin-top: 8px; height: 44px; padding: 0 18px 0 14px; border-radius: 999px; border: 0; display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
    font: 600 15px var(--font-body); color: var(--text);
    background: linear-gradient(180deg, rgba(255, 255, 255, .96), rgba(255, 255, 255, .78));
    box-shadow: var(--g-inner, inset 0 1px 0 #fff), 0 0 0 .5px rgba(14, 21, 48, .14), 0 10px 22px -14px rgba(14, 21, 48, .4);
    transition: transform 140ms var(--ease-out);
  }
  .share:active { transform: scale(.97); }
  .share:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .share:disabled { opacity: .6; cursor: progress; }

  .shelf { position: relative; display: grid; grid-template-columns: 200px minmax(0, 1fr); align-items: end; gap: 12px 24px; margin-top: 56px; padding-bottom: 6px; }
  .sk p { margin: 0; font-size: 14px; line-height: 1.4; color: var(--text-3); }
  .sk .k { color: var(--text); margin-bottom: 4px; }
  .cr { list-style: none; margin: 0; padding: 0 0 14px; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: end; position: relative; z-index: 1; }
  .cr li { display: grid; justify-items: center; gap: 14px; min-width: 0; }
  .cr li.future { opacity: .55; }
  .mn { font: 600 12px var(--font-body); color: var(--text-3); }
  .now .mn { color: var(--text); }
  /* the glass ledge the crystals stand on */
  .ledge { position: absolute; left: 224px; right: 0; bottom: 34px; height: 12px; border-radius: 999px;
    background: linear-gradient(180deg, rgba(255, 255, 255, .95), rgba(255, 255, 255, .55));
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .12), 0 10px 18px -10px rgba(14, 21, 48, .3); }

  @container (max-width: 980px) {
    .row { grid-template-columns: minmax(0, 1fr); gap: 24px; }
    .sum { grid-template-columns: auto minmax(0, 1fr); column-gap: 24px; align-items: start; }
    .sum .k { grid-column: 1 / -1; }
    .sum .share { grid-column: 1 / -1; }
  }
  @container (max-width: 760px) {
    .shelf { grid-template-columns: minmax(0, 1fr); }
    .cr { grid-template-columns: repeat(6, minmax(0, 1fr)); row-gap: 18px; }
    .ledge { display: none; }
    .sum { grid-template-columns: minmax(0, 1fr); }
  }
  /* a phone: months become columns (12 across), days run down */
  @container (max-width: 560px) {
    .frame { padding: 16px 12px 16px 8px; border-radius: 22px; }
    .throw { left: 8px; right: 12px; top: 30px; width: calc(100% - 20px); height: calc(100% - 46px); transform: translateY(22px); }
    .px-grid { grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 3px 4px; }
    .px-grid > * { grid-row: var(--b); grid-column: var(--a); }
    .ml { grid-row: 1 !important; padding-bottom: 2px; }
    .px { aspect-ratio: 2 / 1; border-radius: 4px; }
    .big b { font-size: 60px; }
    .legend { gap: 6px 11px; font-size: 12.5px; }
    .legend li { gap: 5px; }
    .legend i { width: 12px; height: 12px; }
  }
  @media (prefers-reduced-motion: reduce) { .loupe { animation: none; } .px { transition: none; } }
  @media (prefers-reduced-transparency: reduce) { .loupe { -webkit-backdrop-filter: none; backdrop-filter: none; background: #fff; } }
</style>
