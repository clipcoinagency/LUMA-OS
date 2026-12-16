<script lang="ts">
  // Line zoom 5, the Year Ribbon (DESIGN §5.23, §5.24, §6.1–6.3). One stripe per day, time of day running down, 00–06
  // at ¼ scale with a // break; lens-switchable (lived time, busyness, spending, habits, mood, plan accuracy).
  // Above: the headline, Life-status and goal annotations, the month axis and "you are here". Below: the loupe (one
  // month at full width), four lens strips, the legend and the stats band. Painted on canvas (ribbon + overlay);
  // keyboard: the ribbon is a slider over the days (←/→ day, Shift ←/→ week, PageUp/PageDown month, Enter opens the
  // day, L lens, Esc closes the loupe); every figure is also in a data table (hidden, or shown with "Show as table").
  // Phone: rotated, days run down (2px each) and time runs across.
  import { tick, untrack } from 'svelte';
  import type { DateKey, YearLens } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { labsKeys } from '../../keys.svelte';
  import LbSegmented from '../../ui/LbSegmented.svelte';
  import LbButton from '../../ui/LbButton.svelte';
  import LbKey from '../../ui/LbKey.svelte';
  import { compressedPos, compressedMinute, monthOffsets } from '../../logic/ribbon';
  import { fmtDur, fmtMoney, fmtDayShort, MONTHS_LONG, MONTHS_SHORT, WEEKDAYS_SHORT, dayNum, weekdayLong } from '../../logic/time';
  import { weekday } from '../../../../lib/util/dates';
  import { periodShift } from './period';
  import { paintRibbon, readPalette, type Palette } from './paint';
  import { bitmapCanvas, drawLoupe, drawOverlay, drawRibbon, drawStrips, fitCanvas, loupeSlot, STRIP_H, timeLens } from './draw';
  import {
    buildYear, cellWords, dayAreaMinutes, fmtSpan, lensReading, monthFigures, placeLabels, statusRows, STRIPS, yearCopy, YEAR_LENSES, type YearModel,
  } from './year';

  let { year, lens, onlens, onpick }: { year: number; lens: YearLens; onlens: (l: YearLens) => void; onpick: (date: DateKey) => void } = $props();

  // ---------------------------------------------------------------- layout
  let phone = $state(false), tablet = $state(false), dark = $state(false);
  $effect(() => {
    if (typeof matchMedia !== 'function') return;
    const qp = matchMedia('(max-width: 767px)'), qt = matchMedia('(max-width: 1199px)'), qd = matchMedia('(prefers-color-scheme: dark)');
    const set = () => { phone = qp.matches; tablet = qt.matches && !qp.matches; dark = qd.matches; };
    set();
    for (const q of [qp, qt, qd]) q.addEventListener('change', set);
    return () => { for (const q of [qp, qt, qd]) q.removeEventListener('change', set); };
  });
  const AXIS = 72;
  let hostW = $state(0);
  // clientWidth includes the section padding (24, or 16 on tablet and phone)
  const plotW = $derived(Math.max(200, hostW - 2 * (phone || tablet ? 16 : 24) - (phone ? 32 : AXIS)));
  // while the close-up is open the ribbon gives it room: clamp(220px, 32vh, 340px), so the loupe's figures stay above the fold
  let winH = $state(typeof window === 'undefined' ? 900 : window.innerHeight);
  const ribbonH = $derived.by(() => {
    const base = tablet ? 280 : 360;
    if (loupe === null || phone) return base;
    return Math.round(Math.min(base, Math.max(220, Math.min(340, winH * 0.32))));
  });

  // ---------------------------------------------------------------- data (the whole year, read on demand)
  type Source = Awaited<ReturnType<typeof meridian.yearSource>>;
  let src = $state<{ year: number; data: Source } | null>(null);
  let loadError = $state<string | null>(null);
  $effect(() => {
    const y = year;
    void meridian.life;                                   // re-read after any store reload or Meridian write
    void meridian.today;
    let live = true;
    const delay = untrack(() => (src && src.year === y ? 150 : 0));
    const t = setTimeout(() => {
      meridian.yearSource(y)
        .then((data) => { if (live) { src = { year: y, data }; loadError = null; } })
        .catch((e) => { if (live) loadError = e instanceof Error ? e.message : 'Could not read Life OS.'; });
    }, delay);
    return () => { live = false; clearTimeout(t); };
  });

  const nowQ = $derived(Math.floor(meridian.nowMin / 15) * 15);
  function modelFor(y: number, d: Source): YearModel {
    const v = d.view;
    return buildYear({
      year: y, today: meridian.today, nowMin: nowQ, items: v.items, lived: v.lived, habits: v.habits, workouts: v.workouts,
      focus: v.focus, notes: v.notes, expenses: d.expenses, financeActive: v.money.financeActive, rhythm: meridian.rhythm,
      snapshots: meridian.snapshots, goals: v.goals, wellness: v.wellness,
    });
  }
  const model = $derived(src && src.year === year ? modelFor(year, src.data) : null);
  // §5.28: fewer than 7 closed days — the ribbon area says how stripes print (over the unsurveyed pattern when nothing
  // has been lived yet either; over the drawn ribbon otherwise, so sample or lived time stays visible)
  const closedN = $derived(model ? model.days.filter((d) => d.closed).length : 0);
  const yearEmpty = $derived(!!model && closedN < 7 && year <= Number(meridian.today.slice(0, 4)));
  const closeToday = () => meridian.go('review');
  const cur = $derived(src?.data.currency ?? 'USD');
  const money = (m: number) => fmtMoney(m, cur);
  const n = $derived(model?.dates.length ?? 365);
  const dayW = $derived(plotW / n);

  // "Same day last year": read the previous year once, after this one is drawn
  let prev = $state<{ year: number; model: YearModel } | null>(null);
  $effect(() => {
    const y = year;
    if (!model || prev?.year === y - 1) return;
    let live = true;
    const t = setTimeout(() => {
      meridian.yearSource(y - 1).then((d) => { if (live) prev = { year: y - 1, model: modelFor(y - 1, d) }; }).catch(() => {});
    }, 400);
    return () => { live = false; clearTimeout(t); };
  });

  // ---------------------------------------------------------------- selection, hover, loupe
  let sel = $state<number | null>(null);
  let hover = $state<{ ix: number; min: number | null; where: 'ribbon' | 'loupe' | 'strips' } | null>(null);
  let loupe = $state<number | null>(null);
  let selYear = -1;
  $effect(() => {
    const m = model;
    if (!m || selYear === m.year) return;
    selYear = m.year;
    sel = Math.min(m.dates.length - 1, Math.max(0, m.todayIx));
    loupe = null;
  });
  const selDate = $derived(model && sel !== null ? model.dates[sel]! : null);
  const monthOf = (ix: number) => (model ? Number(model.dates[ix]!.slice(5, 7)) - 1 : 0);
  const months = $derived(monthOffsets(year).map((m, i, a) => ({ ...m, end: (a[i + 1]?.offset ?? n) - 1 })));
  const loupeIxs = $derived(loupe === null ? [] : Array.from({ length: months[loupe]!.end - months[loupe]!.offset + 1 }, (_, k) => months[loupe!]!.offset + k));

  function select(ix: number, opts: { follow?: boolean } = {}) {
    if (!model) return;
    const c = Math.min(model.dates.length - 1, Math.max(0, ix));
    sel = c;
    if (opts.follow && loupe !== null) loupe = monthOf(c);
  }
  function openLoupe(m: number) {
    loupe = m;
    if (model && (sel === null || monthOf(sel) !== m)) {
      const t = model.todayIx;
      sel = t >= months[m]!.offset && t <= months[m]!.end ? t : months[m]!.offset;
    }
  }
  function closeLoupe() {
    const m = loupe;
    loupe = null;
    if (m !== null) queueMicrotask(() => host?.querySelector<HTMLElement>(`[data-month="${m}"]`)?.focus());
  }
  function stepMonth(dir: -1 | 1) {
    if (!model || sel === null) return;
    const m = Math.min(11, Math.max(0, monthOf(sel) + dir));
    const dom = dayNum(model.dates[sel]!) - 1;
    select(Math.min(months[m]!.end, months[m]!.offset + dom));
    if (loupe !== null) loupe = m;
  }

  // ---------------------------------------------------------------- keyboard
  let host: HTMLElement | undefined = $state();
  const onControl = () => {
    const a = document.activeElement as HTMLElement | null;
    return !!a && (a.tagName === 'BUTTON' || a.tagName === 'A' || a.tagName === 'SELECT' || a.tagName === 'SUMMARY' || a.getAttribute('role') === 'radio');
  };
  const cycle = (dir: 1 | -1) => { const i = YEAR_LENSES.findIndex((l) => l.value === lens); onlens(YEAR_LENSES[(i + dir + YEAR_LENSES.length) % YEAR_LENSES.length]!.value); };
  const stepYear = (dir: -1 | 1) => meridian.setAnchor(periodShift(5, meridian.anchor, dir));
  // registered a tick late so this layer sits above LinePage's (its L cycles the Line lens, T only moves the anchor)
  const yearKeys = () => labsKeys.register([
    { key: 'ArrowLeft', when: () => !!model && !onControl(), run: () => { if (loupe !== null) stepMonth(-1); else select((sel ?? 0) - 1); } },
    { key: 'ArrowRight', when: () => !!model && !onControl(), run: () => { if (loupe !== null) stepMonth(1); else select((sel ?? 0) + 1); } },
    { key: 'ArrowLeft', shift: true, when: () => !!model && !onControl(), run: () => select((sel ?? 0) - (loupe !== null ? 1 : 7), { follow: true }) },
    { key: 'ArrowRight', shift: true, when: () => !!model && !onControl(), run: () => select((sel ?? 0) + (loupe !== null ? 1 : 7), { follow: true }) },
    { key: 'PageUp', when: () => !!model, run: () => stepMonth(-1) },
    { key: 'PageDown', when: () => !!model, run: () => stepMonth(1) },
    { key: 'Home', when: () => !!model && !onControl(), run: () => select(0, { follow: true }) },
    { key: 'End', when: () => !!model && !onControl(), run: () => select(n - 1, { follow: true }) },
    { key: 'Enter', label: 'Open the selected day', when: () => !!selDate && !onControl(), run: () => { onpick(selDate!); } },
    { key: 'l', label: 'Year lens', run: () => cycle(1) },
    { key: 'j', label: 'Previous year', run: () => stepYear(-1) },
    { key: 'k', label: 'Next year', run: () => stepYear(1) },
    { key: 't', label: 'Today', run: () => { meridian.setAnchor(meridian.today); if (model && model.todayIx >= 0 && model.todayIx < n) select(model.todayIx, { follow: true }); } },
    { key: 'Escape', when: () => loupe !== null, run: () => closeLoupe() },
  ]);
  $effect(() => {
    let off: (() => void) | null = null, live = true;
    void tick().then(() => { if (live) off = yearKeys(); });
    return () => { live = false; off?.(); };
  });

  // ---------------------------------------------------------------- palette (tokens) and painting
  let palette = $state<Palette | null>(null);
  $effect(() => {
    void dark;
    if (!host) return;
    const cs = getComputedStyle(host);
    palette = readPalette((name) => cs.getPropertyValue(name));
  });
  // the offscreen source canvas and its context are set up once, before any data arrives (not part of the timed draw)
  let srcCanvas: HTMLCanvasElement | null = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  srcCanvas?.getContext('2d');
  let painted = $state(0);
  let paintMs = $state(0), drawMs = $state<number | null>(null);
  $effect(() => {
    const m = model, p = palette, l = lens, rot = phone;
    if (!m || !p) return;
    const t0 = performance.now();
    const bm = paintRibbon(m, l, p, rot);
    srcCanvas = bitmapCanvas(bm, srcCanvas);
    paintMs = performance.now() - t0;
    painted = untrack(() => painted) + 1;               // a write, not a dependency (else the effect re-runs itself)
  });
  let ribbonEl: HTMLCanvasElement | undefined = $state(), overlayEl: HTMLCanvasElement | undefined = $state();
  let stripsEl: HTMLCanvasElement | undefined = $state(), loupeEl: HTMLCanvasElement | undefined = $state();
  const rW = $derived(phone ? plotW : plotW), rH = $derived(phone ? n * 2 : ribbonH);
  $effect(() => {
    void painted;
    const p = palette, el = ribbonEl;
    if (!painted || !srcCanvas || !p || !el) return;
    const t0 = performance.now();
    const ctx = fitCanvas(el, rW, rH);
    if (ctx) drawRibbon(ctx, srcCanvas, rW, rH, p);
    drawMs = untrack(() => paintMs) + performance.now() - t0;
  });
  $effect(() => {
    void painted;
    const p = palette, el = overlayEl, m = model;
    if (!p || !el || !m) return;
    const ctx = fitCanvas(el, rW, rH);
    const lp = loupe;
    if (ctx) drawOverlay(ctx, rW, rH, p, {
      days: m.dates.length, todayIx: m.todayIx, hover: hover?.ix ?? null, selected: sel, rotated: phone, noon: timeLens(lens),
      bracket: lp === null ? null : [months[lp]!.offset, months[lp]!.end],
    });
  });
  $effect(() => {
    const p = palette, el = stripsEl, m = model;
    if (!p || !el || !m || phone) return;
    const ctx = fitCanvas(el, plotW, STRIP_H * STRIPS.length);
    if (ctx) drawStrips(ctx, plotW, m, p, { hover: hover?.ix ?? null, selected: sel });
  });
  const FIGS = 300;
  // phone: the plot width plus the month column (32), minus the day labels (40) and the loupe card padding (.lb-ploupe, 12 + 12)
  const loupeW = $derived(phone ? plotW + 32 - 40 - 2 * 12 : plotW - (tablet ? 220 : FIGS));
  const loupeH = $derived(phone ? Math.max(1, loupeIxs.length) * 16 : 136);
  $effect(() => {
    void painted;
    const p = palette, el = loupeEl, m = model;
    if (!p || !el || !m || !srcCanvas || loupe === null) return;
    const ctx = fitCanvas(el, loupeW, loupeH);
    if (ctx) drawLoupe(ctx, srcCanvas, loupeW, loupeH, p, { ixs: loupeIxs, lens, todayIx: m.todayIx, nowMin: meridian.nowMin, selected: sel, hover: hover?.where === 'loupe' ? hover.ix : null, rotated: phone });
  });

  // ---------------------------------------------------------------- pointer
  function ribbonPoint(e: PointerEvent | MouseEvent): { ix: number; min: number } | null {
    if (!model) return null;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const a = phone ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    const t = phone ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    return { ix: Math.min(n - 1, Math.max(0, Math.floor(a * n))), min: compressedMinute(t) };
  }
  function ribbonMove(e: PointerEvent) { const pt = ribbonPoint(e); hover = pt ? { ...pt, where: 'ribbon' } : null; }
  function ribbonClick(e: MouseEvent) {
    const pt = ribbonPoint(e);
    if (!pt) return;
    sel = pt.ix;
    openLoupe(monthOf(pt.ix));
  }
  function loupePoint(e: PointerEvent | MouseEvent): number | null {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const a = phone ? e.clientY - r.top : e.clientX - r.left, len = phone ? r.height : r.width;
    const k = loupeIxs.findIndex((_, i) => { const [s, l] = loupeSlot(i, loupeIxs.length, len); return a >= s - 1 && a <= s + l + 1; });
    return k >= 0 ? loupeIxs[k]! : null;
  }
  function stripsMove(e: PointerEvent | MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    hover = { ix: Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))), min: null, where: 'strips' };
  }

  // ---------------------------------------------------------------- words
  const copy = $derived(model ? yearCopy(model, lens, money) : null);
  const fmtDayLong = (d: DateKey) => `${weekdayLong(d)} ${dayNum(d)} ${MONTHS_LONG[Number(d.slice(5, 7)) - 1]}`;
  function dayText(ix: number): string {
    if (!model) return '';
    const d = model.days[ix]!;
    const bits = [fmtDayShort(d.date) + (ix === model.todayIx ? ', today' : ''), lensReading(model, ix, lens, money)];
    if (lens !== 'accuracy' && d.keptPct !== null) bits.push(`${d.keptPct}% kept`);
    if (d.status !== 'active') bits.push(`${d.status} status`);
    return bits.join(' · ');
  }
  // (the lens reading is dropped when it only repeats the cell, e.g. "nothing recorded · nothing recorded")
  const hoverText = $derived.by(() => {
    if (!model || !hover) return '';
    if (hover.min === null || !timeLens(lens)) return dayText(hover.ix);
    const cell = cellWords(model, hover.ix, hover.min), read = lensReading(model, hover.ix, lens, money);
    return `${fmtDayShort(model.dates[hover.ix]!)} · ${cell}${read && !cell.includes(read) ? ` · ${read}` : ''}`;
  });
  const hoverLeft = $derived(hover ? Math.min(plotW - 300, Math.max(0, (hover.ix + 0.5) * dayW - 150)) : 0);

  // annotations: two tiers, greedy, labels flip left near the right edge
  const notes = $derived.by(() => {
    if (!model || phone) return [];
    const est = (a: { title: string; sub: string }) => a.title.length * 6.6 + a.sub.length * 5.8 + 20;   // + the pill padding
    const items = model.annotations.map((a) => {
      const x = (a.from + 0.5) * dayW, w = est(a), flip = x + w > plotW;
      return { a, x, w, flip, left: flip ? x - w : x };
    });
    const tiers = placeLabels(items.map((i) => ({ x: i.left, w: i.w, at: i.x })), 2, 12);
    return items.map((i, k) => ({ ...i, tier: tiers[k]! })).filter((i) => i.tier >= 0);
  });
  const hereX = $derived(model && model.todayIx >= 0 && model.todayIx < n ? (model.todayIx + 0.5) * dayW : null);

  // stats
  const AREA_ROWS = [['work', 'Work'], ['body', 'Body'], ['home', 'Home'], ['mind', 'Mind'], ['money', 'Money'], ['buffer', 'Travel']] as const;
  const hoursMax = $derived(model ? Math.max(1, ...AREA_ROWS.map(([a]) => model!.hoursByArea[a])) : 1);
  const keptVals = $derived(model ? model.keptByMonth.filter((v): v is number => v !== null) : []);
  const keptMin = $derived(keptVals.length ? Math.min(...keptVals) : null);
  const keptAvg = $derived(keptVals.length ? Math.round(keptVals.reduce((s, v) => s + v, 0) / keptVals.length) : null);
  const hrs = (min: number) => `${Math.round(min / 60).toLocaleString('en-US')}h`;
  const lastDay = $derived(model ? model.dates[Math.min(n - 1, Math.max(0, model.todayIx))]! : null);
  const sameLastYear = $derived.by(() => {
    if (!selDate) return null;
    if (!prev || prev.year !== year - 1) return 'Reading…';
    const ix = prev.model.dates.indexOf(`${year - 1}${selDate.slice(4)}` as DateKey);
    if (ix < 0) return 'No such day';
    const d = prev.model.days[ix]!;
    return d.livedMin ? `${fmtDur(d.livedMin)} lived${d.keptPct !== null ? ` · ${d.keptPct}% kept` : ''}` : 'Nothing recorded';
  });
  const selFigures = $derived(model && sel !== null ? monthFigures(model, monthOf(sel)) : null);
  const loupeFigures = $derived(model && loupe !== null ? monthFigures(model, loupe) : null);
  const tableOpen = $state({ v: false });
  const monthsWithDays = $derived(model ? MONTHS_LONG.map((name, m) => ({ name, m, ixs: Array.from({ length: months[m]!.end - months[m]!.offset + 1 }, (_, k) => months[m]!.offset + k) })) : []);
  const hourTicks = [9, 12, 15, 18, 21];
  const axisTicks = [0, 6, 12, 18, 24];
  const legendSteps = $derived(lens === 'busy' ? ['fewer hours', 'more'] : lens === 'spend' ? ['less', 'more'] : lens === 'mood' ? ['low', 'high'] : lens === 'accuracy' ? ['little kept', 'all kept'] : null);
  const lensWord = $derived(YEAR_LENSES.find((l) => l.value === lens)?.label ?? '');
</script>

<svelte:window bind:innerHeight={winH} />
<section class="lb-year" class:lb-phone={phone} class:lb-tablet={tablet} aria-label="Year {year}" bind:this={host} bind:clientWidth={hostW}>
  <header class="lb-yhead">
    <div class="lb-ytext">
      {#if copy}
        <h2 class="lb-voice"><span class="lb-lead">{copy.lead}</span> {copy.rest}</h2>
        <p class="lb-ysub">{copy.sub}</p>
      {:else}
        <h2 class="lb-voice"><span class="lb-lead">{year}.</span> {loadError ? 'Could not read the year.' : `Reading ${year} from Life OS…`}</h2>
        <p class="lb-ysub">{loadError ?? 'Everything is read on this device; nothing is sent anywhere.'}</p>
      {/if}
    </div>
    {#if phone}
      <label class="lb-lsel"><span>Lens</span>
        <span class="lb-selbox"><select value={lens} onchange={(e) => onlens((e.currentTarget as HTMLSelectElement).value as YearLens)}>
          {#each YEAR_LENSES as l (l.value)}<option value={l.value}>{l.label}</option>{/each}
        </select></span>
      </label>
    {:else}
      <LbSegmented options={YEAR_LENSES} value={lens} onchange={onlens} label="Year lens" size="lg" />
    {/if}
  </header>

  {#if !phone}
    <!-- ======================================================== desktop and tablet: days run across -->
    <div class="lb-plot" style:--lb-axis="{AXIS}px">
      <!-- annotations: Life status runs, goals, milestones; and "you are here" -->
      <div class="lb-notes" class:lb-notes-empty={!notes.length} aria-label="Annotations" role="list">
        {#each notes as nt (nt.a.title + nt.a.from)}
          <span class="lb-note" class:lb-flip={nt.flip} role="listitem" style:left="{nt.left}px" style:top="{nt.tier * 22 + 2}px" style:width="{nt.w}px">
            <b>{nt.a.title}</b> {nt.a.sub}
          </span>
          <span class="lb-leader" aria-hidden="true" style:left="{Math.round(nt.x)}px" style:top="{nt.tier * 22 + 2}px"></span>
        {/each}
        {#if !notes.length && model}
          <span class="lb-noteempty">Life status changes (Review) and goal milestones from Life OS are labelled here.</span>
        {/if}
        {#if hereX !== null && model}
          <span class="lb-here lb-iris" class:lb-flip={hereX > 200} style:left="{hereX}px">{fmtDayShort(model.dates[model.todayIx]!)} · you are here</span>
          <span class="lb-hereline" aria-hidden="true" style:left="{hereX}px"></span>
          <span class="lb-fixmark lb-breathe" aria-hidden="true" data-lb-zoom-anchor style:left="{hereX}px"></span>
        {/if}
      </div>
      <!-- month axis: click (or Enter) opens the loupe on that month -->
      <div class="lb-maxis">
        {#each months as m (m.month)}
          <button type="button" class="lb-month" data-month={m.month} class:lb-on={loupe === m.month} style:left="{m.offset * dayW}px"
            aria-expanded={loupe === m.month} aria-label="{MONTHS_LONG[m.month]}: open the close-up"
            onclick={() => (loupe === m.month ? closeLoupe() : openLoupe(m.month))}>{MONTHS_SHORT[m.month]}</button>
        {/each}
      </div>
      <!-- the ribbon -->
      <div class="lb-rrow" style:height="{ribbonH}px">
        <div class="lb-yaxis" aria-hidden="true">
          {#each axisTicks as h (h)}<span class="lb-tick" style:top="{compressedPos(h * 60) * ribbonH}px">{String(h).padStart(2, '0')}</span>{/each}
          <span class="lb-break" style:top="{compressedPos(180) * ribbonH}px" title="00–06 is drawn at a quarter scale">¼</span>
        </div>
        <div class="lb-ribbon" role="slider" tabindex="0" aria-label="Year ribbon {year}: choose a day"
          aria-valuemin={1} aria-valuemax={n} aria-valuenow={(sel ?? 0) + 1} aria-valuetext={sel !== null ? dayText(sel) : ''}
          onpointermove={ribbonMove} onpointerleave={() => (hover = null)} onclick={ribbonClick} onkeydown={() => {}}>
          <canvas bind:this={ribbonEl} class="lb-cv" aria-hidden="true"></canvas>
          <canvas bind:this={overlayEl} class="lb-cv lb-ov" aria-hidden="true"></canvas>
          {#if timeLens(lens)}<span class="lb-noon" aria-hidden="true" style:top="{compressedPos(720) * ribbonH}px">noon</span>{/if}
          {#if !model}<span class="lb-reading">{loadError ?? `Reading ${year}…`}</span>{/if}
          {#if yearEmpty}
            <div class="lb-yempty" class:lb-yempty-fill={model!.surveyed < 7}>
              <div class="lb-yempty-box" role="note">
                <p>Stripes print when you close a day. {closedN} closed so far.</p>
                <LbButton size="sm" key="C" onclick={closeToday}>Close today</LbButton>
              </div>
            </div>
          {/if}
          {#if hover && hoverText}<span class="lb-hovertag" aria-hidden="true" style:left="{hoverLeft}px">{hoverText}</span>{/if}
        </div>
      </div>

      {#if loupe !== null && model && loupeFigures}
        <!-- the loupe: the month at full width, under the ribbon -->
        {@const m0 = months[loupe]!}
        <div class="lb-loupe" role="region" aria-label="Close-up of {MONTHS_LONG[loupe]} {year}">
          <svg class="lb-conn" width={plotW} height="16" aria-hidden="true">
            <line x1={m0.offset * dayW} y1="0" x2="0" y2="16" />
            <line x1={(m0.end + 1) * dayW} y1="0" x2={loupeW} y2="16" />
          </svg>
          <div class="lb-lgrid">
            <div class="lb-laxis" aria-hidden="true">
              {#if timeLens(lens)}{#each hourTicks as h (h)}<span style:top="{((h * 60 - 360) / 1080) * loupeH}px">{String(h).padStart(2, '0')}</span>{/each}{/if}
            </div>
            <div class="lb-lplot">
              <canvas bind:this={loupeEl} class="lb-cv lb-lcv" aria-hidden="true"
                onpointermove={(e) => { const ix = loupePoint(e); hover = ix === null ? null : { ix, min: null, where: 'loupe' }; }}
                onpointerleave={() => (hover = null)}
                onclick={(e) => { const ix = loupePoint(e); if (ix !== null) sel = ix; }}
                ondblclick={(e) => { const ix = loupePoint(e); if (ix !== null) onpick(model!.dates[ix]!); }}></canvas>
              <div class="lb-ldays" aria-hidden="true">
                {#each loupeIxs as ix, k (ix)}
                  {@const sl = loupeSlot(k, loupeIxs.length, loupeW)}
                  <span class:lb-sel={ix === sel} class:lb-now={ix === model.todayIx} style:left="{sl[0]}px" style:width="{sl[1]}px">{dayNum(model.dates[ix]!)}<i>{WEEKDAYS_SHORT[weekday(model.dates[ix]!)]!.slice(0, 1)}</i></span>
                {/each}
              </div>
            </div>
            <div class="lb-figs">
              <div class="lb-lhead">
                <b>{MONTHS_LONG[loupe]}</b>
                <button type="button" class="lb-pg lb-sheen" aria-label="Previous month" disabled={loupe === 0} onclick={() => stepMonth(-1)}>‹</button>
                <button type="button" class="lb-pg lb-sheen" aria-label="Next month" disabled={loupe === 11} onclick={() => stepMonth(1)}>›</button>
                <button type="button" class="lb-close lb-sheen" onclick={closeLoupe}><LbKey keys="Esc" /> Close</button>
              </div>
              <dl>
                <div><dt>kept in {MONTHS_SHORT[loupe]}</dt><dd>{loupeFigures.keptPct !== null ? `${loupeFigures.keptPct}%` : '—'}</dd></div>
                <div><dt>days closed</dt><dd>{loupeFigures.closed} / {loupeFigures.elapsed || loupeFigures.total}</dd></div>
                <div><dt>{loupeFigures.workouts === 1 ? 'workout' : 'workouts'}</dt><dd>{loupeFigures.workouts}</dd></div>
                <div><dt>deep work</dt><dd>{fmtDur(loupeFigures.workMin)}</dd></div>
              </dl>
            </div>
          </div>
        </div>
      {/if}

      <!-- lens strips on the same x-axis -->
      <div class="lb-strips">
        <div class="lb-slabels" aria-hidden="true">{#each STRIPS as s (s.id)}<span style:height="{STRIP_H}px">{s.label}</span>{/each}</div>
        <canvas bind:this={stripsEl} class="lb-cv" aria-hidden="true" onpointermove={stripsMove} onpointerleave={() => (hover = null)}
          onclick={(e) => { stripsMove(e); if (hover) select(hover.ix, { follow: true }); }}></canvas>
      </div>
    </div>
  {:else}
    <!-- ======================================================== phone: rotated, days run down -->
    {#if loupe !== null && model && loupeFigures}
      <div class="lb-loupe lb-ploupe" role="region" aria-label="Close-up of {MONTHS_LONG[loupe]} {year}">
        <div class="lb-lhead">
          <b>{MONTHS_LONG[loupe]}</b>
          <button type="button" class="lb-pg lb-sheen" aria-label="Previous month" disabled={loupe === 0} onclick={() => stepMonth(-1)}>‹</button>
          <button type="button" class="lb-pg lb-sheen" aria-label="Next month" disabled={loupe === 11} onclick={() => stepMonth(1)}>›</button>
          <button type="button" class="lb-close lb-sheen" onclick={closeLoupe}>Close</button>
        </div>
        {#if timeLens(lens)}
          <div class="lb-ptime lb-ltime" aria-hidden="true" style:margin-left="40px">{#each [6, 12, 18, 24] as h (h)}<span style:left="{((h * 60 - 360) / 1080) * loupeW}px">{String(h).padStart(2, '0')}</span>{/each}</div>
        {/if}
        <div class="lb-prow">
          <div class="lb-pdays" aria-hidden="true">
            {#each loupeIxs as ix, k (ix)}
              {@const sl = loupeSlot(k, loupeIxs.length, loupeH)}
              <span class:lb-sel={ix === sel} class:lb-now={ix === model.todayIx} style:top="{sl[0]}px" style:height="{sl[1]}px">{dayNum(model.dates[ix]!)} <i>{WEEKDAYS_SHORT[weekday(model.dates[ix]!)]!.slice(0, 1)}</i></span>
            {/each}
          </div>
          <canvas bind:this={loupeEl} class="lb-cv" aria-hidden="true"
            onclick={(e) => { const ix = loupePoint(e); if (ix !== null) { if (ix === sel) onpick(model!.dates[ix]!); else sel = ix; } }}></canvas>
        </div>
        <dl class="lb-pfigs">
          <div><dt>kept in {MONTHS_SHORT[loupe]}</dt><dd>{loupeFigures.keptPct !== null ? `${loupeFigures.keptPct}%` : '—'}</dd></div>
          <div><dt>days closed</dt><dd>{loupeFigures.closed} / {loupeFigures.elapsed || loupeFigures.total}</dd></div>
          <div><dt>{loupeFigures.workouts === 1 ? 'workout' : 'workouts'}</dt><dd>{loupeFigures.workouts}</dd></div>
          <div><dt>deep work</dt><dd>{fmtDur(loupeFigures.workMin)}</dd></div>
        </dl>
        <p class="lb-phint">Tap a day to select it, tap it again to open it.</p>
      </div>
    {/if}
    <div class="lb-pplot">
      <div class="lb-ptime" aria-hidden="true"><span class="lb-pbreak" style:left="0px" title="00–06, drawn at a quarter scale">night ¼</span>{#each [6, 12, 18, 24] as h (h)}<span class:lb-pend={h === 24} style:left="{compressedPos(h * 60) * plotW}px">{String(h).padStart(2, '0')}</span>{/each}</div>
      <div class="lb-prow">
        <div class="lb-pmonths">
          {#each months as m (m.month)}
            <button type="button" class="lb-month" data-month={m.month} class:lb-on={loupe === m.month} style:top="{m.offset * 2}px" style:height="{(m.end - m.offset + 1) * 2}px"
              aria-expanded={loupe === m.month} aria-label="{MONTHS_LONG[m.month]}: open the close-up"
              onclick={() => { openLoupe(m.month); host?.scrollIntoView({ block: 'start' }); }}>{MONTHS_SHORT[m.month]}</button>
          {/each}
        </div>
        <div class="lb-ribbon" role="slider" tabindex="0" aria-label="Year ribbon {year}: choose a day"
          aria-valuemin={1} aria-valuemax={n} aria-valuenow={(sel ?? 0) + 1} aria-valuetext={sel !== null ? dayText(sel) : ''}
          onclick={(e) => { const pt = ribbonPoint(e); if (pt) { sel = pt.ix; openLoupe(monthOf(pt.ix)); host?.scrollIntoView({ block: 'start' }); } }} onkeydown={() => {}}>
          <canvas bind:this={ribbonEl} class="lb-cv" aria-hidden="true"></canvas>
          <canvas bind:this={overlayEl} class="lb-cv lb-ov" aria-hidden="true"></canvas>
          {#if hereX !== null && model}<span class="lb-phere lb-iris" style:top="{model.todayIx * 2}px">{fmtDayShort(model.dates[model.todayIx]!)} · you are here</span>{/if}
          {#if !model}<span class="lb-reading">{loadError ?? `Reading ${year}…`}</span>{/if}
          {#if yearEmpty}
            <div class="lb-yempty" class:lb-yempty-fill={model!.surveyed < 7}>
              <div class="lb-yempty-box" role="note">
                <p>Stripes print when you close a day. {closedN} closed so far.</p>
                <LbButton size="sm" key="C" onclick={closeToday}>Close today</LbButton>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  <!-- legend -->
  <p class="lb-legend" aria-label="Legend">
    {#if lens === 'lived'}
      {#each AREA_ROWS as [a, label] (a)}<span><i class="lb-sw lb-a-{a}"></i>{label}</span>{/each}
      <span><i class="lb-sw lb-sw-sleep"></i>Sleep</span>
      <span><i class="lb-sw lb-sw-plan"></i>Plan, not lived yet</span>
    {:else if lens === 'habits'}
      <span><i class="lb-sw lb-a-body"></i>Done that day</span>
    {:else if legendSteps}
      <span class="lb-steps lb-steps-{lens}">{legendSteps[0]}<i></i><i></i><i></i><i></i><i></i>{legendSteps[1]}</span>
    {/if}
    <span class="lb-sp"></span>
    {#if !phone}<span class="lb-ldim">Strips share the ribbon's days</span>{/if}
  </p>

  <!-- stats band -->
  {#if model}
    <div class="lb-stats">
      <section class="lb-stat" aria-label="Hours by area">
        <h3><span>Hours by area</span><small>lived, 1 Jan – {lastDay ? fmtSpan(lastDay, lastDay) : ''}</small></h3>
        <ul class="lb-hbars">
          {#each AREA_ROWS as [a, label] (a)}
            {#if a !== 'buffer' || model.hoursByArea.buffer > 0}
              <li><span>{label}</span><span class="lb-htrack"><i class="lb-a-{a}" style:width="{(model.hoursByArea[a] / hoursMax) * 100}%"></i></span><b>{hrs(model.hoursByArea[a])}</b></li>
            {/if}
          {/each}
        </ul>
      </section>
      <section class="lb-stat" aria-label="Plan kept by month">
        <h3><span>Plan kept, by month</span><small>{keptAvg !== null ? `avg ${keptAvg}%` : 'no plan measured yet'}</small></h3>
        <div class="lb-kbars">
          {#each model.keptByMonth as v, m (m)}
            <span class="lb-kcol" title="{MONTHS_LONG[m]}: {v === null ? 'no plan measured' : `${v}% kept`}">
              <span class="lb-ktrack">{#if v !== null}<i class:lb-low={v === keptMin && keptVals.length > 1} style:height="{Math.max(2, v)}%"></i>{/if}</span>
              <small>{MONTHS_SHORT[m]!.slice(0, 1)}</small>
            </span>
          {/each}
        </div>
      </section>
      <section class="lb-stat" aria-label="Life status">
        <h3><span>Life status</span><small>days, not streaks</small></h3>
        <ul class="lb-rows">
          {#each statusRows(model) as r (r.label)}<li><span>{r.label}</span><b>{r.days} {r.days === 1 ? 'day' : 'days'}</b></li>{/each}
        </ul>
      </section>
      <section class="lb-stat" aria-label="Selected day">
        {#if selDate && sel !== null}
          {@const d = model.days[sel]!}
          <h3><span>Selected · {fmtDayShort(selDate)}</span><small>{phone ? '' : 'Enter to open'}</small></h3>
          <ul class="lb-rows">
            <li><span>{d.when === 'future' ? 'Planned' : 'Lived / planned'}</span><b>{d.when === 'future' ? fmtDur(d.planMin) : `${fmtDur(d.livedMin)} / ${fmtDur(d.planMin)}`}</b></li>
            {#if lens !== 'lived' && lens !== 'busy'}<li><span>{lensWord}</span><b>{lensReading(model, sel, lens, money)}</b></li>{/if}
            <li><span>Same day last year</span><b>{sameLastYear}</b></li>
            {#if selFigures}<li><span>{MONTHS_LONG[monthOf(sel)]} so far</span><b>{selFigures.keptPct !== null ? `${selFigures.keptPct}% kept` : 'no plan measured'}{selFigures.spendMinor ? ` · ${money(selFigures.spendMinor)} spent` : ''}</b></li>{/if}
          </ul>
          <div class="lb-open"><LbButton variant="outline" size={phone ? 'touch' : 'sm'} key={phone ? undefined : 'Enter'} onclick={() => onpick(selDate!)}>Open {fmtDayShort(selDate)}</LbButton></div>
        {/if}
      </section>
    </div>
  {/if}

  <footer class="lb-yfoot">
    {#if !phone}
      <span><LbKey keys={['←', '→']} /> {loupe !== null ? 'month' : 'day'}</span>
      <span><LbKey keys={['Shift', '←']} /> {loupe !== null ? 'day' : 'week'}</span>
      <span><LbKey keys="Enter" /> open day</span>
      <span><LbKey keys="L" /> lens</span>
      {#if loupe !== null}<span><LbKey keys="Esc" /> close the close-up</span>{/if}
    {/if}
    <button type="button" class="lb-tbtn lb-sheen" aria-expanded={tableOpen.v} onclick={() => (tableOpen.v = !tableOpen.v)}>{tableOpen.v ? 'Hide the table' : 'Show as table'}</button>
    <span class="lb-sp"></span>
    {#if drawMs !== null}<span class="lb-ms">{n} stripes drawn locally in {drawMs < 10 ? drawMs.toFixed(1) : Math.round(drawMs)} ms</span>{/if}
  </footer>

  <!-- the text alternative: one table per month (visually hidden unless "Show as table") -->
  {#if model}
    <div class="lb-tables" class:lb-sr={!tableOpen.v}>
      {#each monthsWithDays as mo (mo.m)}
        <table>
          <caption>{mo.name} {year}{model.keptByMonth[mo.m] !== null ? ` · ${model.keptByMonth[mo.m]}% kept` : ''}</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Lived</th><th scope="col">Work</th><th scope="col">Body</th><th scope="col">Home</th><th scope="col">Mind</th><th scope="col">Money</th><th scope="col">Planned</th><th scope="col">Kept</th><th scope="col">{lensWord}</th></tr></thead>
          <tbody>
            {#each mo.ixs as ix (ix)}
              {@const d = model.days[ix]!}
              {@const am = dayAreaMinutes(model, ix)}
              <tr class:lb-trsel={ix === sel}>
                <th scope="row">{fmtDayLong(d.date)}</th>
                <td>{d.livedMin ? fmtDur(d.livedMin) : '—'}</td><td>{am.work ? fmtDur(am.work) : ''}</td><td>{am.body ? fmtDur(am.body) : ''}</td>
                <td>{am.home ? fmtDur(am.home) : ''}</td><td>{am.mind ? fmtDur(am.mind) : ''}</td><td>{am.money ? fmtDur(am.money) : ''}</td>
                <td>{d.planMin ? fmtDur(d.planMin) : '—'}</td><td>{d.keptPct !== null ? `${d.keptPct}%` : '—'}</td><td>{lensReading(model, ix, lens, money)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/each}
    </div>
  {/if}
  <p class="lb-sr" aria-live="polite">{selDate && sel !== null ? dayText(sel) : ''}</p>
</section>

<style>
  /* GLASS.md §9.4–9.5: the year is one L1 glass panel (gloss over glass-1). The ribbon sits in a rounded glass well
     (empty quarter-hours are transparent, so the gloss and the sky show through); the loupe is an L3 floating glass
     card (blur-3); the four stats are L2 glass cards; "you are here" is a course pill with an iris rim and a breathing
     dot; the hover read-out is a glass pill (no blur: it moves with the pointer). The section's
     side padding (24, 16 on tablet and phone) is part of the plot-width sum in the script: keep them in step. */
  .lb-year {
    margin: 4px 12px 12px; padding: 4px 24px 6px; min-width: 0; box-sizing: border-box;
    border-radius: var(--lb-r-xl); background: var(--lb-gloss), var(--lb-glass-1);
    -webkit-backdrop-filter: var(--lb-blur-1); backdrop-filter: var(--lb-blur-1);
    box-shadow: var(--lb-sh-glass-1);
  }
  .lb-yhead { display: flex; align-items: flex-end; gap: 24px; padding: 16px 0 14px; min-height: 76px; box-sizing: border-box; box-shadow: inset 0 -1px 0 var(--lb-rule-2); }
  .lb-ytext { flex: 1; min-width: 0; }
  /* .lb-year raises this above the guarded h1–h6 reset (its :-webkit-any() fallback weighs 0,2,0) */
  .lb-year .lb-voice.lb-voice { margin: 0; font: 500 var(--lb-t-voice) var(--lb-f-voice); color: var(--lb-ink-2); --lb-h-track: var(--lb-track-title); letter-spacing: var(--lb-track-title); }
  .lb-lead { font-weight: 650; color: var(--lb-ink); }
  .lb-ysub { margin: 6px 0 0; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-lsel { display: flex; align-items: center; gap: 10px; font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-selbox { position: relative; flex: 1; display: flex; }
  .lb-selbox::after { content: "▾"; position: absolute; right: 14px; top: 50%; transform: translateY(-50%); font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); pointer-events: none; }
  .lb-year.lb-year.lb-year .lb-lsel.lb-lsel select:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 2px; background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  .lb-year.lb-year.lb-year .lb-lsel.lb-lsel select {
    flex: 1; height: 44px; padding: 0 34px 0 14px; border: 0; border-radius: var(--lb-r-md); appearance: none; -webkit-appearance: none;
    background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink); font: 600 14px/1 var(--lb-f-ui);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }

  .lb-plot { position: relative; padding-left: var(--lb-axis); }
  .lb-notes { position: relative; height: 66px; }
  .lb-notes-empty { height: 44px; }
  /* annotations: small glass pills with a leader down to the ribbon */
  .lb-note {
    position: absolute; box-sizing: border-box; height: 19px; white-space: nowrap; padding: 0 8px; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    font: 400 11px/19px var(--lb-f-ui); color: var(--lb-ink-3); overflow: hidden; text-overflow: ellipsis;
  }
  .lb-note b { font-weight: 600; color: var(--lb-ink); }
  .lb-note.lb-flip { text-align: right; }
  .lb-leader { position: absolute; bottom: -24px; width: 1px; margin-top: 19px; background: linear-gradient(180deg, var(--lb-ink-4), transparent); }
  .lb-noteempty { position: absolute; left: 0; top: 12px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  /* you are here (course: now): a course pill, a glowing needle and a ringed dot */
  .lb-here {
    position: absolute; bottom: 14px; margin-left: 8px; padding: 3px 10px; border-radius: var(--lb-r-pill); white-space: nowrap; --lb-iris-o: .75;
    background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), 0 4px 14px -4px var(--lb-course-glow);
    font: 600 11px/1.25 var(--lb-f-ui); color: var(--lb-course);
  }
  .lb-here.lb-flip { transform: translateX(-100%); margin-left: -8px; }
  .lb-hereline { position: absolute; bottom: -24px; height: 34px; width: 1.5px; margin-left: -.75px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-fixmark { position: absolute; bottom: -15px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 0 4px var(--lb-course-t), 0 0 10px var(--lb-course-glow); z-index: 2; }

  /* month axis: pill buttons (the open month is a white glass thumb) */
  .lb-maxis { position: relative; height: 28px; }
  .lb-month {
    position: absolute; bottom: 3px; height: 22px; padding: 0 8px; margin: 0 0 0 -2px; border: 0; border-radius: var(--lb-r-pill); background: transparent; box-shadow: none;
    font: 600 12px/22px var(--lb-f-ui); color: var(--lb-ink-2); cursor: pointer; text-align: left;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-month::before { content: ''; position: absolute; left: 2px; bottom: -3px; height: 5px; width: 1px; background: var(--lb-ink-4); }
  .lb-month:hover { background: var(--lb-fill-2); color: var(--lb-ink); }
  .lb-month:active { transform: scale(var(--lb-press)); }
  .lb-month.lb-on { background: var(--lb-gloss), var(--lb-glass-sel); color: var(--lb-sel-ink); box-shadow: var(--lb-sh-glass-2), 0 2px 10px -2px var(--lb-iris-glow); }

  .lb-rrow { position: relative; }
  .lb-yaxis { position: absolute; left: calc(-1 * var(--lb-axis)); width: var(--lb-axis); top: 0; bottom: 0; }
  .lb-tick { position: absolute; right: 12px; transform: translateY(-50%); font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tick::after { content: ''; position: absolute; right: -10px; top: 50%; width: 5px; height: 1px; border-radius: var(--lb-r-pill); background: var(--lb-ink-4); }
  .lb-tick:first-child { transform: none; }
  .lb-tick:nth-child(5) { transform: translateY(-100%); }
  /* the quarter-scale night: a small glass pill, not a break mark */
  .lb-break {
    position: absolute; right: 36px; transform: translateY(-50%); padding: 2px 6px; border-radius: var(--lb-r-pill); background: var(--lb-glass-2);
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); font: 600 10.5px/1 var(--lb-f-ui); color: var(--lb-ink-2);
  }
  /* the ribbon: a rounded glass well; the rim is drawn above the canvases by ::after */
  .lb-ribbon { position: relative; height: 100%; cursor: crosshair; border-radius: var(--lb-r-lg); overflow: hidden; background: var(--lb-gloss), var(--lb-glass-2); outline-offset: 3px; box-shadow: var(--lb-sh-1); }
  .lb-ribbon::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 2; box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2); }
  .lb-cv { display: block; }
  .lb-yempty { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 3; }
  .lb-yempty-fill { background: linear-gradient(180deg, var(--lb-accent-t), transparent 70%), var(--lb-fill-1); }
  .lb-yempty-box {
    display: grid; justify-items: start; gap: 10px; max-width: min(360px, calc(100% - 32px)); padding: 16px 18px; pointer-events: auto;
    border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-3); box-shadow: var(--lb-sh-glass-3);
  }
  .lb-yempty-box p { margin: 0; font: 400 var(--lb-t-body) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-ov { position: absolute; left: 0; top: 0; pointer-events: none; }
  .lb-noon { position: absolute; right: 8px; transform: translateY(-115%); padding: 1px 7px; border-radius: var(--lb-r-pill); background: var(--lb-glass-thumb); font: 500 10.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); pointer-events: none; z-index: 1; }
  .lb-reading { position: absolute; left: 16px; top: 40%; font: 400 var(--lb-t-body) var(--lb-f-ui); color: var(--lb-ink-3); }
  /* the hover read-out: a frosted pill (no blur: it moves with the pointer) */
  .lb-hovertag {
    position: absolute; top: 6px; width: 300px; box-sizing: border-box; padding: 4px 10px; pointer-events: none; z-index: 3; text-align: center;
    border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-3); box-shadow: var(--lb-sh-glass-2);
    color: var(--lb-ink); font: 500 11px/1.3 var(--lb-f-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  /* loupe: an L3 floating glass card (gloss over glass-3, blur-3) that springs open under the ribbon */
  .lb-loupe { position: relative; animation: lb-open var(--lb-d-sheet) var(--lb-ease-spring); transform-origin: 50% 0; }
  @keyframes lb-open { from { opacity: 0; transform: translateY(-8px) scale(.98); } to { opacity: 1; transform: none; } }
  .lb-conn { display: block; overflow: visible; }
  .lb-conn line { stroke: var(--lb-accent); stroke-opacity: .55; stroke-width: 1.25; stroke-dasharray: 2 4; stroke-linecap: round; }
  .lb-lgrid {
    display: flex; align-items: flex-start; margin-left: calc(-1 * var(--lb-axis)); padding: 12px 16px 6px 0;
    border-radius: var(--lb-r-xl); background: var(--lb-gloss), var(--lb-glass-3); box-shadow: var(--lb-sh-glass-3);
    -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
  }
  .lb-laxis { position: relative; flex: none; width: var(--lb-axis); height: 136px; }
  .lb-laxis span { position: absolute; right: 12px; transform: translateY(-50%); font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-lplot { flex: none; }
  .lb-lcv { cursor: pointer; }
  .lb-ldays { position: relative; height: 30px; }
  .lb-ldays span { position: absolute; top: 4px; display: flex; flex-direction: column; align-items: center; padding: 1px 0 2px; border-radius: var(--lb-r-xs); font: 500 11px/1.15 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-ldays i, .lb-pdays i { font-style: normal; font-weight: 400; color: var(--lb-ink-3); }
  .lb-ldays .lb-sel, .lb-pdays .lb-sel { color: var(--lb-accent-ink); font-weight: 650; background: var(--lb-accent-t); }
  .lb-ldays .lb-sel i, .lb-pdays .lb-sel i { color: var(--lb-accent-ink); }
  .lb-ldays .lb-now, .lb-pdays .lb-now { color: var(--lb-course); font-weight: 650; }
  .lb-figs { flex: 1; min-width: 0; padding-left: 20px; }
  .lb-lhead { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
  .lb-lhead b { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); margin-right: auto; }
  /* small glass pill buttons (paging, close, the table toggle) */
  .lb-pg, .lb-close, .lb-tbtn {
    position: relative; height: 26px; min-width: 26px; padding: 0 10px; margin: 0; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-2);
    box-shadow: var(--lb-sh-glass-2);
    color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-step) var(--lb-ease-spring);
  }
  .lb-pg { padding: 0; font-size: 15px; }
  .lb-pg:disabled { color: var(--lb-ink-4); cursor: default; background: var(--lb-fill-1); box-shadow: none; }
  .lb-pg:not(:disabled):hover, .lb-close:hover, .lb-tbtn:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-pg:not(:disabled):active, .lb-close:active, .lb-tbtn:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-sh-glass-2); transition-duration: var(--lb-d-flap); }
  .lb-close { padding-left: 4px; }
  .lb-figs dl, .lb-pfigs { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
  .lb-figs dl div, .lb-pfigs div { display: flex; flex-direction: column-reverse; gap: 3px; }
  .lb-figs dd, .lb-pfigs dd { margin: 0; font: 600 var(--lb-t-fig-m) var(--lb-f-ui); letter-spacing: -.02em; color: var(--lb-ink); white-space: nowrap; }
  .lb-figs dt, .lb-pfigs dt { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-strips { position: relative; margin-top: 10px; }
  .lb-slabels { position: absolute; left: calc(-1 * var(--lb-axis)); width: var(--lb-axis); top: 0; display: flex; flex-direction: column; }
  .lb-slabels span { display: flex; align-items: center; font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-2); }

  .lb-legend { margin: 0; padding: 8px 0 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-legend span { display: inline-flex; align-items: center; gap: 6px; }
  .lb-sw { display: inline-block; width: 10px; height: 10px; border-radius: var(--lb-r-xs); background: var(--a); box-shadow: inset 0 1px 0 var(--lb-spec-2); }
  .lb-sw.lb-a-buffer { background: var(--lb-a-buf); }
  .lb-sw-sleep { background: var(--lb-sleep); box-shadow: inset 0 0 0 1px var(--lb-edge-3); }
  .lb-sw-plan { background: var(--lb-a-work-t); box-shadow: inset 0 0 0 1px var(--lb-a-work-e); }
  .lb-steps { gap: 0 !important; }
  .lb-steps i { display: inline-block; width: 14px; height: 10px; }
  .lb-steps i:first-of-type { margin-left: 6px; border-radius: var(--lb-r-pill) 0 0 var(--lb-r-pill); }
  .lb-steps i:last-of-type { margin-right: 6px; border-radius: 0 var(--lb-r-pill) var(--lb-r-pill) 0; }
  .lb-steps-busy i:nth-of-type(1) { background: var(--lb-rule-2); } .lb-steps-busy i:nth-of-type(2) { background: var(--lb-rule); }
  .lb-steps-busy i:nth-of-type(3) { background: var(--lb-ink-4); } .lb-steps-busy i:nth-of-type(4) { background: var(--lb-ink-3); } .lb-steps-busy i:nth-of-type(5) { background: var(--lb-ink); }
  .lb-steps-spend i:nth-of-type(1) { background: var(--lb-a-money-t); } .lb-steps-spend i:nth-of-type(2) { background: var(--lb-a-money-p); }
  .lb-steps-spend i:nth-of-type(3), .lb-steps-spend i:nth-of-type(4), .lb-steps-spend i:nth-of-type(5) { background: var(--lb-a-money); }
  .lb-steps-spend i:nth-of-type(3) { opacity: .55; } .lb-steps-spend i:nth-of-type(4) { opacity: .78; }
  .lb-steps-mood i:nth-of-type(1) { background: var(--lb-ink-3); } .lb-steps-mood i:nth-of-type(2) { background: var(--lb-ink-2); }
  .lb-steps-mood i:nth-of-type(3), .lb-steps-mood i:nth-of-type(4), .lb-steps-mood i:nth-of-type(5) { background: var(--lb-ink); }
  .lb-steps-mood i:nth-of-type(3) { opacity: .75; } .lb-steps-mood i:nth-of-type(4) { opacity: .88; }
  /* plan accuracy: the only data scale in course (the plan's colour) */
  .lb-steps-accuracy i:nth-of-type(1) { background: var(--lb-course-t); } .lb-steps-accuracy i:nth-of-type(2) { background: var(--lb-course); opacity: .4; }
  .lb-steps-accuracy i:nth-of-type(3) { background: var(--lb-course); opacity: .6; } .lb-steps-accuracy i:nth-of-type(4) { background: var(--lb-course); opacity: .8; }
  .lb-steps-accuracy i:nth-of-type(5) { background: var(--lb-course); }
  .lb-sp { flex: 1; }
  .lb-ldim { color: var(--lb-ink-3); }

  /* stats band: four L2 glass cards */
  .lb-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--lb-gap); }
  .lb-stat { padding: 16px 18px; min-width: 0; border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); }
  .lb-year .lb-stat h3 { margin: 0 0 10px; display: flex; align-items: baseline; gap: 8px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); --lb-h-weight: 600; }
  .lb-stat h3 span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-stat h3 small { margin-left: auto; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: 0; color: var(--lb-ink-3); white-space: nowrap; }
  .lb-hbars, .lb-rows { list-style: none; margin: 0; padding: 0; }
  .lb-hbars li { display: grid; grid-template-columns: 52px 1fr 64px; align-items: center; gap: 8px; height: 24px; font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-hbars b, .lb-rows b { font-weight: 600; color: var(--lb-ink); text-align: right; white-space: nowrap; }
  /* hours by area: glass tubes of luminous area liquid */
  .lb-htrack { height: 10px; display: flex; border-radius: var(--lb-r-pill); background: var(--lb-liquid-track); box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2); }
  .lb-htrack i { display: block; height: 100%; border-radius: var(--lb-r-pill); background: linear-gradient(180deg, var(--lb-liquid-hi), transparent 60%), var(--a); box-shadow: inset 0 1px 0 var(--lb-spec-2), 0 0 8px var(--ag); min-width: 4px; transition: width var(--lb-d-tween) var(--lb-ease-spring); }
  .lb-htrack i.lb-a-buffer { background: linear-gradient(180deg, var(--lb-liquid-hi), transparent 60%), var(--lb-a-buf); }
  .lb-kbars { display: grid; grid-template-columns: repeat(12, 1fr); gap: 5px; height: 112px; }
  .lb-kcol { display: flex; flex-direction: column; align-items: stretch; gap: 5px; }
  .lb-kcol small { text-align: center; font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* plan kept by month: upright glass tubes filled with the liquid (like Fit); the lowest month is course-t with a
     course edge (§5.24: course = drift) */
  .lb-ktrack { flex: 1; display: flex; align-items: flex-end; border-radius: var(--lb-r-pill); background: var(--lb-liquid-track); box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2); overflow: hidden; }
  .lb-ktrack i {
    display: block; width: 100%; border-radius: var(--lb-r-pill);
    background: linear-gradient(90deg, var(--lb-liquid-hi), transparent 55%), linear-gradient(0deg, var(--lb-liquid-1), var(--lb-liquid-2) 55%, var(--lb-liquid-3));
    box-shadow: inset 0 1px 0 var(--lb-spec), 0 0 10px var(--lb-liquid-glow); transition: height var(--lb-d-tween) var(--lb-ease-spring);
  }
  .lb-ktrack i.lb-low { background: var(--lb-course-t); box-shadow: inset 0 0 0 1px var(--lb-course), 0 0 8px var(--lb-course-glow); }
  .lb-rows li { display: flex; justify-content: space-between; gap: 12px; min-height: 26px; align-items: center; box-shadow: inset 0 -1px 0 var(--lb-rule-2); font: 400 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); }
  .lb-rows li:last-child { box-shadow: none; }
  .lb-rows li span { color: var(--lb-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-open { margin-top: 12px; }

  .lb-yfoot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; padding: 12px 0 10px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-yfoot > span { display: inline-flex; align-items: center; gap: 6px; }
  .lb-ms { color: var(--lb-ink-3); }

  .lb-tables:not(.lb-sr) { display: grid; grid-template-columns: repeat(auto-fill, minmax(560px, 1fr)); gap: var(--lb-gap); padding-bottom: 18px; }
  .lb-tables:not(.lb-sr) table { border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); }
  .lb-tables table { border-collapse: separate; border-spacing: 0; width: 100%; padding: 4px 12px 10px; box-sizing: border-box; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-tables caption { text-align: left; font: 600 var(--lb-t-h) var(--lb-f-ui); padding: 8px 0 4px; }
  .lb-tables th, .lb-tables td { padding: 3px 6px 3px 0; text-align: right; box-shadow: inset 0 -1px 0 var(--lb-rule-2); white-space: nowrap; }
  .lb-tables thead th { font: 600 11px/1.2 var(--lb-f-ui); color: var(--lb-ink-3); box-shadow: inset 0 -1px 0 var(--lb-rule); }
  .lb-tables th[scope='row'] { text-align: left; font-weight: 400; }
  .lb-tables td:last-child { text-align: left; color: var(--lb-ink-2); white-space: normal; }
  .lb-trsel > * { background: var(--lb-accent-t); }
  .lb-sr { position: absolute !important; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  /* tablet */
  .lb-tablet { margin: 4px 8px 8px; padding: 4px 16px 6px; }
  .lb-tablet .lb-yhead { flex-direction: column; align-items: flex-start; gap: 10px; }
  .lb-tablet .lb-stats { grid-template-columns: 1fr 1fr; }
  .lb-tablet .lb-figs dd { font-size: 26px; }

  /* phone: rotated */
  .lb-phone { margin: 0 8px 8px; padding: 2px 16px 6px; border-radius: var(--lb-r-lg); }
  .lb-phone .lb-yhead { flex-direction: column; align-items: stretch; gap: 12px; min-height: 0; padding-top: 14px; }
  .lb-phone .lb-voice.lb-voice { font-size: 18px; line-height: 1.3; }
  .lb-phone .lb-ysub, .lb-phone .lb-legend, .lb-phone .lb-yfoot { font-size: 12px; }
  .lb-pplot { padding-top: 6px; }
  .lb-ptime { position: relative; height: 20px; margin-left: 32px; }
  .lb-ptime span { position: absolute; top: 3px; transform: translateX(-50%); font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-ptime .lb-pbreak { transform: none; top: 1px; padding: 3px 7px; border-radius: var(--lb-r-pill); background: var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); font-size: 11px; color: var(--lb-ink-2); }
  .lb-ptime .lb-pend { transform: translateX(-100%); }
  .lb-ltime span:first-child { transform: none; }
  .lb-ltime span:last-child { transform: translateX(-100%); }
  .lb-prow { display: flex; align-items: flex-start; }
  .lb-pmonths { position: relative; flex: none; width: 32px; align-self: stretch; }
  .lb-pmonths .lb-month { left: 0; right: 4px; bottom: auto; height: auto; padding: 0 0 0 4px; margin: 0; border-radius: var(--lb-r-sm) 0 0 var(--lb-r-sm); font: 600 12px/20px var(--lb-f-ui); min-height: 44px; box-shadow: inset 0 1px 0 var(--lb-rule); }
  .lb-pmonths .lb-month.lb-on { box-shadow: var(--lb-sh-glass-2); }
  .lb-pmonths .lb-month::before { display: none; }
  .lb-phone .lb-ribbon { flex: 1; cursor: pointer; }
  .lb-phere { position: absolute; right: 6px; transform: translateY(-100%); padding: 3px 10px; border-radius: var(--lb-r-pill); --lb-iris-o: .75; background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), 0 4px 14px -4px var(--lb-course-glow); font: 600 12px/1.2 var(--lb-f-ui); color: var(--lb-course); pointer-events: none; z-index: 3; }
  .lb-ploupe { margin: 12px 0 4px; padding: 12px; border-radius: var(--lb-r-xl); background: var(--lb-gloss), var(--lb-glass-3); box-shadow: var(--lb-sh-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3); }
  .lb-ploupe .lb-pg, .lb-ploupe .lb-close { height: 44px; min-width: 44px; font-size: 14px; }
  .lb-ploupe .lb-close { padding: 0 14px; }
  .lb-ltime { margin-bottom: 2px; }
  .lb-pdays { position: relative; flex: none; width: 40px; }
  .lb-pdays span { position: absolute; left: 0; display: flex; align-items: center; gap: 3px; padding: 0 4px; border-radius: var(--lb-r-xs); font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-pfigs { margin-top: 14px; }
  .lb-pfigs dd { font-size: 22px; }
  .lb-pfigs dt { font-size: 12px; }
  .lb-phint { margin: 10px 0 0; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-phone .lb-legend { padding-top: 10px; }
  .lb-phone .lb-stats { grid-template-columns: 1fr; gap: 10px; }
  .lb-phone .lb-stat { padding: 12px 14px; }
  .lb-phone .lb-rows li, .lb-phone .lb-hbars li { min-height: 32px; font-size: 13.5px; }
  .lb-phone .lb-tbtn { height: 44px; padding: 0 16px; font-size: 13.5px; }
  .lb-phone .lb-tables:not(.lb-sr) { grid-template-columns: 1fr; overflow-x: auto; }
  /* phone: nothing under 12px */
  @media (max-width: 767px) {
    .lb-figs dt, .lb-pfigs dt, .lb-stat h3 small, .lb-kcol small, .lb-yfoot, .lb-legend, .lb-slabels span, .lb-note, .lb-noteempty, .lb-here, .lb-tables table, .lb-tables thead th { font-size: 12px; }
  }
</style>
