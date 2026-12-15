<script lang="ts">
  // Day Strip (DESIGN §5.5; look: GLASS.md §6, §9.7): the day across 24 hours — ruler (night at ¼ scale with a //
  // break), a soft rounded energy relief, the plan course (only where the lived day departed from it), blocks in the
  // glass block grammar (tinted, rounded, no blur), sleep and free time as soft wells, label tags in up to two tiers,
  // and the "now" needle with its course fix ring and time pill.
  // It is an image: the departures table is its text alternative (§9). Hover shows a card; click opens the Line.
  import type { DateKey, PlanSnapshotItem } from '../types';
  import type { DayBlock, DayModel } from '../logic/day';
  import { energySteps, peakAndDip, type Curve } from '../logic/energy';
  import { fmtDrift, fmtDur, fmtRange, hm } from '../logic/time';
  import { nightEndFor, placeLabels, planCourse, rulerTicks, stripScale } from './sheet';

  let { date, dm, minute, phone = false, curve, learned, plan, planAt, sleep, wake, bed, onopen }: {
    date: DateKey;
    dm: DayModel;
    /** minute now (only drawn on today's sheet) */
    minute: number;
    phone?: boolean;
    curve: Curve;
    learned: boolean;
    plan: PlanSnapshotItem[] | null;
    /** "07:58" when the plan was set */
    planAt: string | null;
    /** last night's bed and wake times (minutes), if known */
    sleep: { start: number | null; end: number | null } | null;
    wake: number;
    bed: number;
    onopen: (id: string) => void;
  } = $props();

  let w = $state(0);
  let vh = $state(900);
  const uid = `lbs${Math.random().toString(36).slice(2, 7)}`;

  // ---------------------------------------------------------------- geometry
  const G = $derived(phone
    ? { label: 0, base: 32, rT: 36, rH: 32, unit: 6, cT: 70, cH: 14, lT: 86, lH: 80, tiers: 1, t0: 184, tStep: 0, H: 192, font: 12 }
    // §5.5 rows: ruler 24 · relief 56 · course 20 · blocks 64 · labels 20 (a second label tier only on a tall window)
    : vh >= 1000
      ? { label: 72, base: 24, rT: 24, rH: 56, unit: 10, cT: 80, cH: 20, lT: 100, lH: 64, tiers: 2, t0: 178, tStep: 16, H: 200, font: 12.5 }
      : { label: 72, base: 24, rT: 24, rH: 56, unit: 10, cT: 80, cH: 20, lT: 100, lH: 64, tiers: 1, t0: 178, tStep: 16, H: 184, font: 12.5 });
  const wakeAt = $derived(sleep?.end ?? wake);
  const from = $derived(phone ? 360 : 0);
  const s = $derived(stripScale({ x0: G.label + (phone ? 1 : 4), x1: Math.max(G.label + 40, w - (phone ? 1 : 6)), from, to: 1440, nightEnd: phone ? null : nightEndFor(wakeAt), gap: 12 }));
  const ticks = $derived(rulerTicks(s, phone ? 3 : 1));
  const now = $derived(dm.isToday ? minute : dm.isPast ? Infinity : -Infinity);
  const nx = $derived(dm.isToday ? s.x(minute) : 0);
  const lB = $derived(G.lT + G.lH);
  /** an hour label the now time ("14:34") would cover is left out (the needle names the time) */
  const underNow = (x: number) => dm.isToday && (nx + 46 > w
    ? x + 16 > nx - 46 && x < nx + 4                                            // pill flipped to the needle's left
    : x + 16 > nx - 2 && x < nx + 46);
  const cy = $derived(G.cT + G.cH - 7);

  // ---------------------------------------------------------------- text measuring (labels collide in pixels)
  let ctx: CanvasRenderingContext2D | null = null;
  function tw(text: string, size: number, weight = 400): number {
    if (typeof document === 'undefined') return text.length * size * 0.5;
    ctx ??= document.createElement('canvas').getContext('2d');
    if (!ctx) return text.length * size * 0.5;
    ctx.font = `${weight} ${size}px "Meridian UI", Bahnschrift, "Arial Narrow", sans-serif`;
    return ctx.measureText(text).width;
  }
  let fontsReady = $state(0);
  $effect(() => { void document.fonts?.ready.then(() => { fontsReady++; }); });

  // ---------------------------------------------------------------- relief
  const steps = $derived(energySteps(curve, from, 1440));
  const rBottom = $derived(G.rT + G.rH);
  /** a polyline with its corners rounded (quadratic, radius r, never more than half a side); `sharp` points stay square */
  function roundPath(pts: { x: number; y: number; sharp?: boolean }[], r: number, closed: boolean): string {
    const n = pts.length;
    let d = '';
    for (let i = 0; i < n; i++) {
      const p = pts[i]!;
      const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
      const next = closed ? pts[(i + 1) % n] : pts[i + 1];
      const l1 = prev ? Math.hypot(prev.x - p.x, prev.y - p.y) : 0;
      const l2 = next ? Math.hypot(next.x - p.x, next.y - p.y) : 0;
      const rr = p.sharp || !prev || !next ? 0 : Math.min(r, l1 / 2, l2 / 2);
      if (rr < 0.5) { d += `${d ? 'L' : 'M'}${p.x} ${p.y} `; continue; }
      const ax = p.x + ((prev!.x - p.x) * rr) / l1, ay = p.y + ((prev!.y - p.y) * rr) / l1;
      const cx = p.x + ((next!.x - p.x) * rr) / l2, cy2 = p.y + ((next!.y - p.y) * rr) / l2;
      d += `${d ? 'L' : 'M'}${ax} ${ay} Q${p.x} ${p.y} ${cx} ${cy2} `;
    }
    return closed ? `${d}Z` : d;
  }
  /** the relief's top outline: each step's level as a flat run, the steps joined by rounded risers */
  const reliefPts = $derived(steps.flatMap((st) => {
    const y = rBottom - st.level * G.unit;
    return [{ x: s.x(st.start), y }, { x: s.x(st.end), y }];
  }));
  const reliefTop = $derived(roundPath(reliefPts, phone ? 4 : 5, false));
  /** the relief's silhouette (clips the level bands so the tops read as one soft, rounded ramp) */
  const reliefShape = $derived(reliefPts.length
    ? roundPath([{ x: reliefPts[0]!.x, y: rBottom, sharp: true }, ...reliefPts, { x: reliefPts[reliefPts.length - 1]!.x, y: rBottom, sharp: true }], phone ? 4 : 5, true)
    : '');
  const pd = $derived(peakAndDip(curve, Math.max(from, wake), bed));
  const reliefLabels = $derived.by(() => {
    void fontsReady;
    const out: { text: string; x: number; y: number; w: number }[] = [];
    const put = (text: string, st: { start: number; end: number; level: number }) => {
      const tw0 = tw(text, phone ? 12 : 11) + 6;
      let x = (s.x(st.start) + s.x(st.end)) / 2 - tw0 / 2;
      if (dm.isToday && x < nx + 8 && x + tw0 > nx - 8) x = nx + 8;       // never under the needle
      x = Math.min(Math.max(s.x0, x), s.x1 - tw0);
      out.push({ text, x, y: Math.max(G.rT + 2, rBottom - st.level * G.unit + 3), w: tw0 });
    };
    put('peak', pd.peak);
    if (pd.dip && !phone) put('dip · keep it light', pd.dip);
    else if (pd.dip) put('dip', pd.dip);
    return out;
  });

  // ---------------------------------------------------------------- course, blocks, labels
  const course = $derived(planCourse(plan, dm.blocks, now));
  const px = (b: { start: number; end: number }) => Math.max(1, s.x(b.end) - s.x(b.start) - 1);
  const blocks = $derived(dm.blocks.filter((b) => b.end > from));
  const labels = $derived.by(() => {
    void fontsReady;
    const cands = blocks.filter((b) => b.state !== 'buffer' && px(b) >= (phone ? 14 : 24)).map((b) => {
      const t = b.item.title.length > 30 ? `${b.item.title.slice(0, 29)}…` : b.item.title;
      return { id: b.item.id, x: s.x(b.start), w: tw(t, G.font) + 8, t };
    });
    const tiers = placeLabels(cands, { tiers: G.tiers, gap: 4, maxX: s.x1 + 4 });
    return cands.filter((c) => tiers.has(c.id)).map((c) => ({ ...c, tier: tiers.get(c.id)! }));
  });
  const gapsDrawn = $derived(dm.gaps.map((g) => ({ ...g, x: s.x(g.start), w: s.x(g.end) - s.x(g.start) - 1 })).filter((g) => g.w > 6));
  const sleepRuns = $derived([
    { a: from, b: Math.max(from, wakeAt) },
    { a: bed, b: 1440 },
  ].filter((r) => r.b > r.a));
  const sleepText = $derived(sleep?.start != null && sleep.end != null ? `asleep ${hm(sleep.start)}–${hm(sleep.end)}` : null);

  // ---------------------------------------------------------------- hover card
  let hover = $state<{ b: DayBlock; x: number } | null>(null);
  function blockAt(e: PointerEvent): DayBlock | null {
    const id = (e.target as Element | null)?.closest?.('[data-id]')?.getAttribute('data-id');
    return id ? blocks.find((b) => b.item.id === id) ?? null : null;
  }
  function onmove(e: PointerEvent) {
    const b = blockAt(e);
    hover = b ? { b, x: s.x(b.start) } : null;
  }
  function onclick(e: MouseEvent) {
    const b = blockAt(e as PointerEvent);
    if (b) onopen(b.item.id);
  }
  const planFor = (id: string) => plan?.find((p) => p.itemId === id) ?? null;

  const summary = $derived(`Day strip for ${date}: ${fmtDur(dm.capacity.plannedMin)} planned, ${fmtDur(dm.capacity.livedMin)} lived${dm.isToday ? `, now ${hm(minute)}` : ''}. The departures table lists every item.`);
  const blockClass = (b: DayBlock) => `lb-a-${b.item.area} lb-s-${b.state}${b.pressed ? ' lb-s-pressed' : ''}`;
</script>

<svelte:window bind:innerHeight={vh} />
<div class="lb-strip" class:lb-phone={phone} bind:clientWidth={w} style="height:{G.H}px" role="img" aria-label={summary}>
  {#if !phone}
    <p class="lb-rl" style="top:{G.rT + 6}px">Energy<br /><span class="lb-rl-r">{learned ? 'learned' : 'default'}</span></p>
    <p class="lb-rl" style="top:{G.cT - 4}px">Plan<br />{#if planAt}<span class="lb-rl-c">set {planAt}</span>{:else}<span>not set{dm.isPast ? '' : ' · P'}</span>{/if}</p>
    <p class="lb-rl" style="top:{G.lT + 12}px"><span class="lb-rl-2">Lived</span><br /><span class="lb-rl-2">&amp; ahead</span></p>
  {/if}
  {#if w > 0}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <svg class="lb-svg" width={w} height={G.H} aria-hidden="true" onpointermove={onmove} onpointerleave={() => (hover = null)} {onclick}>
      <defs>
        <clipPath id="{uid}r"><path d={reliefShape} /></clipPath>
      </defs>

      <!-- ruler -->
      {#each ticks as t (t.min)}
        <line class="lb-tick" class:lb-tick-h={t.hour} x1={t.x} x2={t.x} y1={G.base - (t.hour ? 6 : 3)} y2={G.base} />
        {#if t.hour && !phone}<line class="lb-grid" x1={t.x} x2={t.x} y1={G.base + 2} y2={lB} />{/if}
        {#if t.label && !underNow(t.x)}<text class="lb-hr" x={t.x + 2} y={G.base - 9}>{t.label}</text>{/if}
      {/each}
      <line class="lb-base" x1={s.x0} x2={s.x1} y1={G.base} y2={G.base} />

      <!-- energy relief: the level bands clipped to one rounded silhouette, with a soft amber top edge -->
      <g clip-path="url(#{uid}r)">
        {#each steps as st (st.start)}
          <rect class="lb-rel lb-rel-{st.level}" x={s.x(st.start)} y={rBottom - st.level * G.unit} width={Math.max(0, s.x(st.end) - s.x(st.start) + 0.5)} height={st.level * G.unit} />
        {/each}
      </g>
      <path class="lb-rel-edge" d={reliefTop} />
      {#each reliefLabels as l (l.text)}
        <rect class="lb-tag" x={l.x} y={l.y} width={l.w} height={phone ? 15 : 14} rx={phone ? 7.5 : 7} />
        <text class="lb-rel-t" x={l.x + 3} y={l.y + (phone ? 11.5 : 10.5)}>{l.text}</text>
      {/each}
      {#if s.nightEnd !== null}
        <text class="lb-meta" x={s.x0 + 2} y={G.rT + 12}>night, ¼ scale</text>
      {/if}

      <!-- sleep and free time: soft wells behind the blocks -->
      {#each sleepRuns as r (r.a)}
        {@const sw = Math.max(0, s.x(r.b) - s.x(r.a) - 2)}
        <rect class="lb-sleep" x={s.x(r.a) + 1} y={G.lT + 6} width={sw} height={G.lH - 12} rx={Math.min(8, sw / 2)} />
      {/each}
      {#each gapsDrawn as g (g.start)}
        {@const gw = Math.max(0, g.w - 2)}
        <rect class="lb-gap" x={g.x + 1} y={G.lT + 1} width={gw} height={G.lH - 2} rx={Math.min(8, gw / 2)} />
      {/each}

      <!-- the course: plan line where the lived day departed from it (§5.9) -->
      <g class="lb-course-g">
        {#each course.dotted as d (d.start)}
          <line class="lb-course-dot" x1={s.x(d.start)} x2={s.x(d.end)} y1={cy} y2={cy} />
        {/each}
        {#each course.solid as c, i (i)}
          <rect class="lb-course" x={s.x(c.start)} y={cy - 1.25} width={Math.max(2.5, s.x(c.end) - s.x(c.start))} height="2.5" rx="1.25" />
        {/each}
        {#each course.ticks as t (t)}
          <line class="lb-course-tick" x1={s.x(t)} x2={s.x(t)} y1={cy - 4} y2={cy + 4} />
        {/each}
      </g>

      <!-- blocks (GLASS.md §6): tinted glass, rounded, a 3px area bar on lived and fixed blocks -->
      {#each blocks as b, bi (b.item.id)}
        {@const x = s.x(b.start)}
        {@const bw = px(b)}
        {@const bx = x + 1}
        {@const bw2 = Math.max(1, bw - 2)}
        {@const rr = Math.min(phone ? 7 : 8, bw2 / 2)}
        {@const bar = bw2 >= 14}
        <g class={blockClass(b)} data-id={b.item.id}>
          {#if b.state === 'running'}
            {@const lx = Math.max(bx, Math.min(nx, bx + bw2))}
            <rect class="lb-b-glow" x={bx} y={G.lT} width={bw2} height={G.lH} rx={rr} />
            <rect class="lb-b-ahead lb-b-fixed" x={bx} y={G.lT} width={bw2} height={G.lH} rx={rr} />
            <clipPath id="{uid}c{bi}"><rect x={bx} y={G.lT} width={bw2} height={G.lH} rx={rr} /></clipPath>
            <rect class="lb-b-fill" clip-path="url(#{uid}c{bi})" x={bx} y={G.lT} width={Math.max(0, lx - bx)} height={G.lH} />
            <rect class="lb-b-run" x={bx + 0.5} y={G.lT + 0.5} width={Math.max(0, bw2 - 1)} height={G.lH - 1} rx={Math.max(0, rr - 0.5)} />
            {#if bar}<rect class="lb-b-bar" x={bx + 3} y={G.lT + 6} width="3" height={G.lH - 12} rx="1.5" />{/if}
            {#if bx + bw2 - lx >= 84 && !phone}
              <text class="lb-b-left" x={lx + 7} y={G.lT + 17}>{fmtDur(Math.max(0, (b.item.end ?? b.end) - minute))} left</text>
            {/if}
          {:else if b.state === 'lived'}
            <rect class="lb-b-fill" x={bx} y={G.lT} width={bw2} height={G.lH} rx={rr} />
            {#if bar}<rect class="lb-b-bar" x={bx + 3} y={G.lT + 6} width="3" height={G.lH - 12} rx="1.5" />{/if}
          {:else if b.state === 'buffer'}
            <rect class="lb-b-buf" class:lb-b-buf-past={b.end <= now} x={bx + 0.5} y={G.lT + 0.5} width={Math.max(0, bw2 - 1)} height={G.lH - 1} rx={Math.max(0, rr - 0.5)} />
          {:else}
            <rect class="lb-b-ahead" class:lb-b-fixed={b.state === 'ahead-fixed'} class:lb-b-dash={b.state === 'ahead-flexible'} class:lb-b-dot={b.state === 'skipped' || b.state === 'missed'} x={bx + 0.5} y={G.lT + 0.5} width={Math.max(0, bw2 - 1)} height={G.lH - 1} rx={Math.max(0, rr - 0.5)} />
            {#if b.state === 'ahead-fixed' && bar}<rect class="lb-b-bar" x={bx + 3} y={G.lT + 6} width="3" height={G.lH - 12} rx="1.5" />{/if}
            {#if b.state === 'skipped' && bw > 10}<line class="lb-b-strike" x1={bx + 5} x2={bx + bw2 - 5} y1={G.lT + G.lH / 2} y2={G.lT + G.lH / 2} />{/if}
          {/if}
          {#if b.added && b.state !== 'buffer'}<rect class="lb-course" x={bx} y={G.lT - 4.5} width="8" height="2.5" rx="1.25" />{/if}
          {#if (b.drift !== null || b.overrun !== null) && bw >= 30 && !phone}
            {@const chip = b.overrun !== null ? fmtDrift(b.overrun) : fmtDrift(b.drift!)}
            {@const cw = tw(chip, 11, 600) + 10}
            <rect class="lb-chip-bg" x={bx + bw2 - cw - 4} y={G.lT + 4} width={cw} height="16" rx="8" />
            <rect class="lb-chip" x={bx + bw2 - cw - 4} y={G.lT + 4} width={cw} height="16" rx="8" />
            <text class="lb-drift" x={bx + bw2 - 9} y={G.lT + 15.5} text-anchor="end">{chip}</text>
          {/if}
        </g>
      {/each}

      <!-- free time ahead: label when it fits -->
      {#each gapsDrawn as g (g.start)}
        {@const t = `${fmtDur(g.min)} free`}
        {@const tw0 = tw(t, phone ? 12 : 11) + 8}
        {#if g.w >= tw0 + 4}
          <text class="lb-meta lb-meta-2" x={g.x + g.w / 2} y={G.lT + G.lH / 2 + 4} text-anchor="middle">{t}</text>
        {/if}
      {/each}
      {#if sleepText && !phone && s.nightEnd !== null}
        <text class="lb-meta lb-sleep-t" x={s.x0 + 8} y={G.lT + G.lH / 2 + 4}>{sleepText}</text>
      {/if}
      {#if s.breakX !== null}
        {#each [G.base, lB - 4] as by (by)}
          <path class="lb-break" d="M{s.breakX - 5} {by + 5} l4 -10 M{s.breakX + 1} {by + 5} l4 -10" />
        {/each}
      {/if}

      <!-- labels with leaders: leaders first, then each label on a glass tag, so a second-tier leader passes behind a
           first-tier label instead of through its letters -->
      {#each labels as l (l.id)}
        <line class="lb-leader" x1={l.x + 1.5} x2={l.x + 1.5} y1={lB + 2} y2={G.t0 + l.tier * G.tStep - 4} />
      {/each}
      {#each labels as l (l.id)}
        {@const ty = G.t0 + l.tier * G.tStep}
        <rect class="lb-ltag" x={l.x + 1} y={ty - G.font - 1} width={l.w} height={G.font + 6} rx={(G.font + 6) / 2} />
        <text class="lb-lab" x={l.x + 5} y={ty}>{l.t}</text>
      {/each}

      <!-- now: the needle, the course fix ring and the time pill (course = now, §2.3) -->
      {#if dm.isToday}
        {@const nw = tw(hm(minute), 11, 600) + 12}
        <!-- the time pill flips to the needle's left when it would run off the strip's right edge (late evening) -->
        {@const pillX = nx + 7 + nw > w ? -(7 + nw) : 7}
        <g class="lb-needle" style="transform: translateX({nx}px)">
          <line class="lb-needle-l" x1="0" x2="0" y1={phone ? 20 : 17} y2={lB + 4} />
          <circle class="lb-fix-ring" cx="0" cy={G.base} r="8.5" />
          <circle class="lb-fix" cx="0" cy={G.base} r="4.5" />
          <circle class="lb-fix-dot" cx="0" cy={G.base} r="2" />
          <rect class="lb-now-bg" x={pillX} y="0" width={nw} height="15" rx="7.5" />
          <text class="lb-now" x={pillX + nw / 2} y="11" text-anchor="middle">{hm(minute)}</text>
        </g>
      {/if}
    </svg>
  {/if}
  {#if hover}
    {@const b = hover.b}
    {@const p = planFor(b.item.id)}
    <div class="lb-card lb-a-{b.item.area}" aria-hidden="true" style="left:{Math.min(Math.max(0, hover.x), Math.max(0, w - 248))}px;top:{G.lT - (phone ? 78 : 84)}px">
      <b>{b.item.title}</b>
      <span>{p ? `Planned ${fmtRange(p.start, p.end)}` : `${fmtRange(b.item.start ?? b.start, b.item.end ?? b.end)}${b.added ? ' · added after the plan' : ''}`}</span>
      <span>{b.lived ? `Lived ${fmtRange(b.lived.start, b.state === 'running' ? minute : b.lived.end)}` : b.state === 'skipped' ? 'Skipped' : b.state === 'missed' ? 'Not marked done' : b.state === 'buffer' ? 'Buffer' : 'Ahead'}{#if b.drift !== null}{' '}· <em>{fmtDrift(b.drift)}m</em>{/if}{#if b.overrun !== null}{' '}· <em>ran {fmtDrift(b.overrun)}m</em>{/if}</span>
    </div>
  {/if}
</div>

<style>
  /* Glass strip (GLASS.md §6): no paper, hatching or square ink. Blocks are tinted glass without blur; only the hover
     card is an L3 floating layer. The course colour marks the plan line, drift and now — nothing else. */
  .lb-strip { position: relative; width: 100%; user-select: none; }
  .lb-svg { position: absolute; left: 0; top: 0; overflow: visible; display: block; cursor: default; }
  .lb-svg :global([data-id]) { cursor: pointer; }
  .lb-rl { position: absolute; left: 0; margin: 0; width: 70px; font: 500 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-rl span { color: var(--lb-ink-3); font-weight: 400; }
  .lb-rl .lb-rl-2 { color: var(--lb-ink-2); font-weight: 500; }
  .lb-rl .lb-rl-r { color: var(--lb-relief-ink); }
  /* course: the plan's colour labels the plan row (§2.3) */
  .lb-rl .lb-rl-c { color: var(--lb-course); font-weight: 600; }

  .lb-tick { stroke: var(--lb-ink-4); stroke-width: 1; stroke-linecap: round; }
  .lb-tick-h { stroke: var(--lb-ink-3); stroke-width: 1.2; }
  .lb-grid { stroke: var(--lb-fill-2); stroke-width: 1; }
  .lb-base { stroke: var(--lb-edge-3); stroke-width: 1; }
  .lb-hr { font: 500 10.5px var(--lb-f-ui); fill: var(--lb-ink-3); font-variant-numeric: tabular-nums; }
  .lb-meta { font: 500 11px var(--lb-f-ui); fill: var(--lb-ink-3); }
  .lb-meta-2 { fill: var(--lb-ink-3); }
  .lb-tag { fill: var(--lb-glass-thumb); }

  .lb-rel-1 { fill: var(--lb-relief-1); } .lb-rel-2 { fill: var(--lb-relief-2); } .lb-rel-3 { fill: var(--lb-relief-3); }
  .lb-rel-4 { fill: var(--lb-relief-4); } .lb-rel-5 { fill: var(--lb-relief-5); }
  .lb-rel-edge { fill: none; stroke: var(--lb-relief-edge); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
  .lb-rel-t { font: 600 10.5px var(--lb-f-ui); fill: var(--lb-relief-ink); }

  .lb-sleep { fill: var(--lb-sleep); }
  .lb-sleep-t { fill: var(--lb-ink-3); }
  .lb-gap { fill: var(--lb-fill-1); }

  /* course: the plan line, waypoint ticks, "new" ticks (§2.3) — one colour, a soft glow */
  .lb-course-g { filter: drop-shadow(0 0 3px var(--lb-course-glow)); }
  .lb-course { fill: var(--lb-course); }
  .lb-course-tick { stroke: var(--lb-course); stroke-width: 2; stroke-linecap: round; }
  .lb-course-dot { stroke: var(--lb-course); stroke-width: 1.6; stroke-linecap: round; stroke-dasharray: .1 4.5; }

  /* blocks (§6) */
  .lb-b-fill { fill: var(--ap); }
  .lb-s-pressed .lb-b-fill { fill: var(--at); }
  .lb-b-bar { fill: var(--a); }
  .lb-b-ahead { fill: var(--at); stroke: var(--ae); stroke-width: 1; }
  .lb-b-fixed { fill: var(--lb-glass-thumb); }
  .lb-b-dash { stroke-dasharray: 4 3; }
  .lb-b-dot { fill: none; stroke: var(--lb-ink-4); stroke-dasharray: .1 3.5; stroke-linecap: round; stroke-width: 1.4; }
  .lb-b-strike { stroke: var(--lb-ink-4); stroke-width: 1; stroke-linecap: round; }
  .lb-b-buf { fill: var(--lb-fill-1); stroke: var(--lb-edge-3); stroke-width: 1.4; stroke-dasharray: .1 3.5; stroke-linecap: round; }
  .lb-b-buf-past { fill: var(--lb-fill-2); }
  /* running: the area edge with a soft area glow that breathes (static under reduced motion: the duration is 0) */
  .lb-b-run { fill: none; stroke: var(--ae); stroke-width: 1; }
  .lb-b-glow { fill: var(--ap); filter: drop-shadow(0 4px 9px var(--ag)); animation: lb-breathe calc(var(--lb-d-tween) * 5) var(--lb-ease) infinite alternate; }
  @keyframes lb-breathe { from { opacity: .55; } to { opacity: 1; } }
  .lb-b-left { font: 600 11px var(--lb-f-ui); fill: var(--a); }
  /* course: drift figures (§2.3) on a course-tint pill */
  .lb-chip-bg { fill: var(--lb-glass-thumb); }
  .lb-chip { fill: var(--lb-course-t); }
  .lb-drift { font: 600 11px var(--lb-f-ui); fill: var(--lb-course); font-variant-numeric: tabular-nums; }
  .lb-break { stroke: var(--lb-ink-4); stroke-width: 1.2; stroke-linecap: round; fill: none; }
  .lb-leader { stroke: var(--lb-edge-3); stroke-width: 1; }
  .lb-ltag { fill: var(--lb-glass-thumb); }
  .lb-lab { font: 500 12px var(--lb-f-ui); fill: var(--lb-ink); }

  .lb-needle { transition: transform var(--lb-d-needle) var(--lb-ease-spring); }
  /* course: now needle, fix ring and time pill (§2.3) */
  .lb-needle-l { stroke: var(--lb-course); stroke-width: 2; stroke-linecap: round; }
  .lb-fix-ring { fill: var(--lb-course-t); }
  .lb-fix { fill: var(--lb-glass-thumb); stroke: var(--lb-course); stroke-width: 1.8; }
  .lb-fix-dot { fill: var(--lb-course); }
  .lb-now-bg { fill: var(--lb-course); }
  .lb-now { font: 600 10.5px var(--lb-f-ui); fill: var(--lb-on-ink); font-variant-numeric: tabular-nums; }

  /* hover card: an L3 floating layer that rises in */
  .lb-card {
    position: absolute; z-index: 8; width: 248px; padding: 9px 12px 10px; display: grid; gap: 2px; pointer-events: none; box-sizing: border-box;
    border-radius: var(--lb-r-md); background: var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    box-shadow: inset 3px 0 0 var(--a), var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-3);
    font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2);
    animation: lb-card-in var(--lb-d-hover) var(--lb-ease-out);
  }
  @keyframes lb-card-in { from { opacity: 0; transform: translateY(4px) scale(.98); } }
  .lb-card b { font: 600 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-card em { font-style: normal; font-weight: 600; color: var(--lb-course); }

  .lb-phone .lb-hr, .lb-phone .lb-meta, .lb-phone .lb-rel-t { font-size: 12px; }
  .lb-phone .lb-lab { font-size: 12px; }
</style>
