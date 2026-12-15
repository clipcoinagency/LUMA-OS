<script lang="ts">
  // Day Strip (DESIGN §5.5): the day across 24 hours as a survey strip — ruler (night at ¼ scale with a // break),
  // energy relief, the plan course (only where the lived day departed from it), lived blocks printed and ahead blocks
  // drawn, sleep, free time ahead (unsurveyed dots), labels in two tiers, and the SBB "now" needle with the fix mark.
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
  const underNow = (x: number) => dm.isToday && x + 16 > nx - 2 && x < nx + 46;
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
  const reliefTop = $derived.by(() => {
    let d = '';
    for (const st of steps) {
      const y = rBottom - st.level * G.unit;
      d += `${d ? 'L' : 'M'}${s.x(st.start)} ${y} L${s.x(st.end)} ${y} `;
    }
    return d;
  });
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
        <pattern id="{uid}h" width="5" height="5" patternUnits="userSpaceOnUse"><path class="lb-hatch" d="M0 5 L5 0 M-1 1 L1 -1 M4 6 L6 4" /></pattern>
        <pattern id="{uid}hl" width="5" height="5" patternUnits="userSpaceOnUse"><rect class="lb-hatch-bg" width="5" height="5" /><path class="lb-hatch-l" d="M0 5 L5 0 M-1 1 L1 -1 M4 6 L6 4" /></pattern>
        <pattern id="{uid}z" width="3" height="8" patternUnits="userSpaceOnUse"><rect class="lb-sleep" width="1" height="8" /></pattern>
        <pattern id="{uid}d" width="6" height="6" patternUnits="userSpaceOnUse"><circle class="lb-dot" cx="1.5" cy="1.5" r=".75" /></pattern>
      </defs>

      <!-- ruler -->
      {#each ticks as t (t.min)}
        <line class="lb-tick" class:lb-tick-h={t.hour} x1={t.x} x2={t.x} y1={G.base - (t.hour ? 8 : 4)} y2={G.base} />
        {#if t.hour && !phone}<line class="lb-grid" x1={t.x} x2={t.x} y1={G.base} y2={lB} />{/if}
        {#if t.label && !underNow(t.x)}<text class="lb-hr" x={t.x + 2} y={G.base - 10}>{t.label}</text>{/if}
      {/each}
      <line class="lb-base" x1={s.x0} x2={s.x1} y1={G.base} y2={G.base} />

      <!-- energy relief: stepped bands, level × unit high -->
      {#each steps as st (st.start)}
        <rect class="lb-rel lb-rel-{st.level}" x={s.x(st.start)} y={rBottom - st.level * G.unit} width={Math.max(0, s.x(st.end) - s.x(st.start) + 0.5)} height={st.level * G.unit} />
      {/each}
      <path class="lb-rel-edge" d={reliefTop} />
      <line class="lb-rel-base" x1={s.x0} x2={s.x1} y1={rBottom} y2={rBottom} />
      {#each reliefLabels as l (l.text)}
        <rect class="lb-knock" x={l.x} y={l.y} width={l.w} height={phone ? 15 : 14} />
        <text class="lb-rel-t" x={l.x + 3} y={l.y + (phone ? 12 : 11)}>{l.text}</text>
      {/each}
      {#if s.nightEnd !== null}
        <text class="lb-meta" x={s.x0 + 2} y={G.rT + 12}>night, ¼ scale</text>
      {/if}

      <!-- sleep and free time (behind the blocks) -->
      {#each sleepRuns as r (r.a)}
        <rect fill="url(#{uid}z)" x={s.x(r.a)} y={G.lT + 8} width={Math.max(0, s.x(r.b) - s.x(r.a) - 1)} height={G.lH - 16} />
      {/each}
      {#each gapsDrawn as g (g.start)}
        <rect fill="url(#{uid}d)" x={g.x} y={G.lT} width={g.w} height={G.lH} />
      {/each}

      <!-- the course: plan line where the lived day departed from it (§5.9) -->
      {#each course.dotted as d (d.start)}
        <line class="lb-course-dot" x1={s.x(d.start)} x2={s.x(d.end)} y1={cy} y2={cy} />
      {/each}
      {#each course.solid as c, i (i)}
        <rect class="lb-course" x={s.x(c.start)} y={cy - 1} width={Math.max(1, s.x(c.end) - s.x(c.start))} height="2" />
      {/each}
      {#each course.ticks as t (t)}
        <line class="lb-course-tick" x1={s.x(t)} x2={s.x(t)} y1={cy - 4} y2={cy + 4} />
      {/each}

      <!-- blocks: lived printed, ahead drawn -->
      {#each blocks as b (b.item.id)}
        {@const x = s.x(b.start)}
        {@const bw = px(b)}
        <g class={blockClass(b)} data-id={b.item.id}>
          {#if b.state === 'running'}
            {@const lx = Math.max(x, Math.min(nx, x + bw))}
            <rect class="lb-b-ahead" class:lb-b-dash={b.item.flexible} x={lx} y={G.lT + 0.5} width={Math.max(0, x + bw - lx - 0.5)} height={G.lH - 1} />
            <rect class="lb-b-fill" x={x} y={G.lT} width={Math.max(0, lx - x)} height={G.lH} />
            <rect class="lb-b-run" x={x + 0.75} y={G.lT + 0.75} width={Math.max(0, bw - 1.5)} height={G.lH - 1.5} />
            {#if x + bw - lx >= 84 && !phone}
              <text class="lb-b-left" x={lx + 6} y={G.lT + 16}>{fmtDur(Math.max(0, (b.item.end ?? b.end) - minute))} left</text>
            {/if}
          {:else if b.state === 'lived'}
            <rect class="lb-b-fill" {x} y={G.lT} width={bw} height={G.lH} />
            {#if b.pressed}<rect class="lb-b-edge" {x} y={G.lT} width={Math.min(3, bw)} height={G.lH} />{/if}
          {:else if b.state === 'buffer'}
            <rect fill="url(#{uid}{b.end <= now ? 'hl' : 'h'})" x={x + 0.5} y={G.lT + 0.5} width={Math.max(0, bw - 1)} height={G.lH - 1} />
            <rect class="lb-b-buf" x={x + 0.5} y={G.lT + 0.5} width={Math.max(0, bw - 1)} height={G.lH - 1} />
          {:else}
            <rect class="lb-b-ahead" class:lb-b-dash={b.state === 'ahead-flexible'} class:lb-b-dot={b.state === 'skipped' || b.state === 'missed'} x={x + 0.5} y={G.lT + 0.5} width={Math.max(0, bw - 1)} height={G.lH - 1} />
            {#if b.state === 'ahead-fixed'}<rect class="lb-b-edge" x={x + 0.5} y={G.lT + 0.5} width={Math.min(3, bw)} height={G.lH - 1} />{/if}
            {#if b.state === 'skipped' && bw > 10}<line class="lb-b-strike" x1={x + 3} x2={x + bw - 3} y1={G.lT + G.lH / 2} y2={G.lT + G.lH / 2} />{/if}
          {/if}
          {#if b.added && b.state !== 'buffer'}<rect class="lb-course" x={x} y={G.lT - 3} width="6" height="2" />{/if}
          {#if (b.drift !== null || b.overrun !== null) && bw >= 30 && !phone}
            {@const chip = b.overrun !== null ? fmtDrift(b.overrun) : fmtDrift(b.drift!)}
            <rect class="lb-knock" x={x + bw - tw(chip, 11, 600) - 8} y={G.lT + 3} width={tw(chip, 11, 600) + 6} height="14" />
            <text class="lb-drift" x={x + bw - 5} y={G.lT + 14} text-anchor="end">{chip}</text>
          {/if}
        </g>
      {/each}

      <!-- free time ahead: label when it fits -->
      {#each gapsDrawn as g (g.start)}
        {@const t = `${fmtDur(g.min)} free`}
        {@const tw0 = tw(t, phone ? 12 : 11) + 8}
        {#if g.w >= tw0 + 4}
          <rect class="lb-knock" x={g.x + g.w / 2 - tw0 / 2} y={G.lT + G.lH / 2 - 8} width={tw0} height="16" />
          <text class="lb-meta lb-meta-2" x={g.x + g.w / 2} y={G.lT + G.lH / 2 + 4} text-anchor="middle">{t}</text>
        {/if}
      {/each}
      {#if sleepText && !phone && s.nightEnd !== null}
        {@const t0 = tw(sleepText, 11) + 6}
        <rect class="lb-knock" x={s.x0} y={G.lT + G.lH / 2 - 8} width={t0} height="15" />
        <text class="lb-meta" x={s.x0 + 3} y={G.lT + G.lH / 2 + 3}>{sleepText}</text>
      {/if}
      {#if s.breakX !== null}
        {#each [G.base, lB - 4] as by (by)}
          <path class="lb-break" d="M{s.breakX - 5} {by + 5} l4 -10 M{s.breakX + 1} {by + 5} l4 -10" />
        {/each}
      {/if}

      <!-- labels with leaders: leaders first, then each label on a knocked-out sheet chip, so a second-tier leader
           passes behind a first-tier label instead of through its letters -->
      {#each labels as l (l.id)}
        <line class="lb-leader" x1={l.x + 0.5} x2={l.x + 0.5} y1={lB} y2={G.t0 + l.tier * G.tStep - 2} />
      {/each}
      {#each labels as l (l.id)}
        {@const ty = G.t0 + l.tier * G.tStep}
        <rect class="lb-lknock" x={l.x + 2} y={ty - G.font + 1} width={l.w - 4} height={G.font + 3} />
        <text class="lb-lab" x={l.x + 4} y={ty}>{l.t}</text>
      {/each}

      <!-- now: SBB needle and position fix (course = now, §2.3) -->
      {#if dm.isToday}
        <g class="lb-needle" style="transform: translateX({nx}px)">
          <line class="lb-needle-l" x1="0" x2="0" y1={phone ? 18 : 14} y2={lB + 4} />
          <circle class="lb-fix" cx="0" cy={G.base} r="5.5" />
          <circle class="lb-fix-dot" cx="0" cy={G.base} r="2.3" />
          <rect class="lb-knock" x="7" y={phone ? 1 : 1} width={tw(hm(minute), 11, 600) + 6} height="14" />
          <text class="lb-now" x="10" y="12">{hm(minute)}</text>
        </g>
      {/if}
    </svg>
  {/if}
  {#if hover}
    {@const b = hover.b}
    {@const p = planFor(b.item.id)}
    <div class="lb-card" aria-hidden="true" style="left:{Math.min(Math.max(0, hover.x), Math.max(0, w - 240))}px;top:{G.lT - (phone ? 70 : 76)}px">
      <b>{b.item.title}</b>
      <span>{p ? `Planned ${fmtRange(p.start, p.end)}` : `${fmtRange(b.item.start ?? b.start, b.item.end ?? b.end)}${b.added ? ' · added after the plan' : ''}`}</span>
      <span>{b.lived ? `Lived ${fmtRange(b.lived.start, b.state === 'running' ? minute : b.lived.end)}` : b.state === 'skipped' ? 'Skipped' : b.state === 'missed' ? 'Not marked done' : b.state === 'buffer' ? 'Buffer' : 'Ahead'}{#if b.drift !== null} · <em>{fmtDrift(b.drift)}m</em>{/if}{#if b.overrun !== null} · <em>ran {fmtDrift(b.overrun)}m</em>{/if}</span>
    </div>
  {/if}
</div>

<style>
  .lb-strip { position: relative; width: 100%; user-select: none; }
  .lb-svg { position: absolute; left: 0; top: 0; overflow: visible; display: block; cursor: default; }
  .lb-svg :global([data-id]) { cursor: pointer; }
  .lb-rl { position: absolute; left: 0; margin: 0; width: 70px; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-2); }
  .lb-rl span { color: var(--lb-ink-3); }
  .lb-rl .lb-rl-2 { color: var(--lb-ink-2); }
  .lb-rl .lb-rl-r { color: var(--lb-relief-ink); }
  /* course: the plan's colour labels the plan row (§2.3) */
  .lb-rl .lb-rl-c { color: var(--lb-course); }

  .lb-tick { stroke: var(--lb-ink-4); stroke-width: 1; }
  .lb-tick-h { stroke: var(--lb-ink); }
  .lb-grid { stroke: var(--lb-rule-2); stroke-width: 1; }
  .lb-base { stroke: var(--lb-ink); stroke-width: 1; }
  .lb-hr { font: 400 11px var(--lb-f-ui); fill: var(--lb-ink-3); }
  .lb-meta { font: 400 11px var(--lb-f-ui); fill: var(--lb-ink-3); }
  .lb-meta-2 { fill: var(--lb-ink-2); }
  .lb-knock { fill: var(--lb-sheet); }

  .lb-rel-1 { fill: var(--lb-relief-1); } .lb-rel-2 { fill: var(--lb-relief-2); } .lb-rel-3 { fill: var(--lb-relief-3); }
  .lb-rel-4 { fill: var(--lb-relief-4); } .lb-rel-5 { fill: var(--lb-relief-5); }
  .lb-rel-edge { fill: none; stroke: var(--lb-relief-edge); stroke-width: 1; }
  .lb-rel-base { stroke: var(--lb-rule); stroke-width: 1; }
  .lb-rel-t { font: 400 11px var(--lb-f-ui); fill: var(--lb-relief-ink); }

  .lb-hatch { stroke: var(--lb-a-buf); stroke-width: 1; }
  .lb-hatch-l { stroke: var(--lb-buf-lived); stroke-width: 1.2; }
  .lb-hatch-bg { fill: var(--lb-buf-lived-bg); }
  .lb-sleep { fill: var(--lb-sleep); }
  .lb-dot { fill: var(--lb-ink-4); }

  /* course: the plan line, waypoint ticks, "new" ticks (§2.3) */
  .lb-course { fill: var(--lb-course); }
  .lb-course-tick { stroke: var(--lb-course); stroke-width: 1.5; }
  .lb-course-dot { stroke: var(--lb-course); stroke-width: 1; stroke-dasharray: 1 3; }

  .lb-b-fill { fill: var(--a); transition: width var(--lb-d-step) var(--lb-ease); }
  .lb-s-pressed .lb-b-fill { fill: var(--ap); }
  .lb-b-edge { fill: var(--a); }
  .lb-b-ahead { fill: var(--lb-sheet); stroke: var(--a); stroke-width: 1; }
  .lb-b-dash { stroke-dasharray: 3 2; }
  .lb-b-dot { stroke-dasharray: 1 2; }
  .lb-s-skipped .lb-b-ahead { stroke: var(--lb-ink-4); }
  .lb-b-strike { stroke: var(--lb-ink-4); stroke-width: 1; }
  .lb-b-buf { fill: none; stroke: var(--a); stroke-width: 1; }
  /* course: the running block's outline is "now" (§5.9) */
  .lb-b-run { fill: none; stroke: var(--lb-course); stroke-width: 1.5; }
  .lb-b-left { font: 600 11px var(--lb-f-ui); fill: var(--a); }
  /* course: drift figures (§2.3) */
  .lb-drift { font: 600 11px var(--lb-f-ui); fill: var(--lb-course); }
  .lb-break { stroke: var(--lb-ink-3); stroke-width: 1.1; fill: none; }
  .lb-leader { stroke: var(--lb-ink-4); stroke-width: 1; }
  .lb-lab { font: 400 12.5px var(--lb-f-ui); fill: var(--lb-ink); }
  .lb-lknock { fill: var(--lb-sheet); }

  .lb-needle { transition: transform var(--lb-d-needle) var(--lb-ease-detent); }
  /* course: now needle, fix mark and time (§2.3) */
  .lb-needle-l { stroke: var(--lb-course); stroke-width: 1.5; }
  .lb-fix { fill: var(--lb-sheet); stroke: var(--lb-course); stroke-width: 1.5; }
  .lb-fix-dot { fill: var(--lb-course); }
  .lb-now { font: 600 11px var(--lb-f-ui); fill: var(--lb-course); }

  .lb-card {
    position: absolute; z-index: 8; width: 240px; padding: 6px 10px; display: grid; gap: 2px; pointer-events: none;
    background: var(--lb-sheet); border: 1px solid var(--lb-ink); box-shadow: var(--lb-shadow-float);
    font: 400 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-card b { font: 600 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-card em { font-style: normal; font-weight: 600; color: var(--lb-course); }

  .lb-phone .lb-hr, .lb-phone .lb-meta, .lb-phone .lb-rel-t { font-size: 12px; }
  .lb-phone .lb-lab { font-size: 12px; }
</style>
