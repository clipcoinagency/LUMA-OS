<script lang="ts">
  // The Day Dial (DESIGN §5.25; GLASS.md §9.7): one day as a 24-hour SVG dial — a glass ring. Full dials sit on a white
  // glass disc with a soft inner highlight; a fill-2 track carries the plan (tinted arcs: fixed outlined, flexible dashed,
  // buffer a neutral well); the inner ring is what was lived (luminous area colour, the lived tint on closed days) and
  // sleep; a course hand with a ringed dot for "now" (today).
  //
  // API (props are FINAL — Today, Line and Review mount it):
  //   <DayDial date="2026-12-15" />                     28px glyph (day headers, phone week row): no ticks or text
  //   <DayDial date={d} size={120} />                   tablet Day Sheet: ticks, centre time 28
  //   <DayDial date={d} size={280} label="…" />          Close screen / widget face: ticks, hour labels, centre figure
  //   inverted                                          on a selected (tinted or filled) cell: the face, plan arc and hand
  //                                                     take the cell's text colour (currentColor)
  //   centre="kept"                                     (optional, full dials) the Close screen: "82% kept" instead of the time
  // It is an image: role="img" with `label` as its name, or a computed one ("Tue: 7h 10m planned, 2h 40m lived").
  import type { DateKey } from '../types';
  import { addDays } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { fmtDur, hm, weekdayShort } from '../logic/time';
  import { arcPath, dialAngle, dialSummary, hourTicks, plannedSpans, polar, sectorPath } from './geometry';
  import { dialData } from './data';

  let { date, size = 28, inverted = false, label, centre: centreMode = 'auto' }: { date: DateKey; size?: number; inverted?: boolean; label?: string; centre?: 'auto' | 'kept' } = $props();
  const uid = $props.id();

  const d = $derived(meridian.day(date));
  const rh = $derived(meridian.rhythmOn(date));
  const keptPct = $derived(rh?.closedAt ? (rh.keptPct ?? d.diff.keptPct) : d.diff.keptPct);
  const data = $derived(dialData(d, meridian.snapshotOn(date), { wake: rh?.sleepEnd ?? null, bed: meridian.rhythmOn(addDays(date, 1))?.sleepStart ?? null }, meridian.nowMin));
  const name = $derived(label ?? dialSummary({ weekday: weekdayShort(date), plannedMin: data.plannedMin, livedMin: data.livedMin, overMin: d.capacity.overMin, keptPct: d.isFuture ? null : keptPct, closed: d.closed }));

  const ac = (a: string): string => (a === 'sleep' ? 'buffer' : a);
  const mini = $derived(size < 100);
  const c = $derived(size / 2);
  const R = $derived(mini ? size / 2 - 0.5 : size / 2 - 1);
  const ticks = hourTicks();
  const now = $derived(meridian.nowMin);

  /** The centre figure and line (full dials only). */
  const centre = $derived.by((): { fig: string; unit: string; sub: string } => {
    if (centreMode === 'kept' && !d.isFuture && keptPct != null) return { fig: String(keptPct), unit: '%', sub: d.closed ? 'kept · closed' : d.isToday ? 'kept so far' : 'kept' };
    if (d.isToday && !d.closed) {
      const r = d.running, n = d.next;
      const sub = r ? `${r.item.title} · ${fmtDur(Math.max(0, r.item.end! - now))} left` : n ? `${n.item.title} in ${fmtDur(Math.max(0, n.start - now))}` : 'Free until bedtime';
      return { fig: hm(now), unit: '', sub };
    }
    if (!d.isFuture && keptPct != null) return { fig: String(keptPct), unit: '%', sub: d.closed ? 'kept · closed' : 'kept' };
    if (!d.isFuture) return { fig: fmtDur(data.livedMin), unit: '', sub: 'lived' };
    return { fig: fmtDur(data.plannedMin), unit: '', sub: 'planned' };
  });
  const figPx = $derived(size >= 240 ? 40 : size >= 170 ? 32 : 28);
  const hand = $derived(d.isToday ? { a: polar(c, c, R * (mini ? 0 : size >= 170 ? 0.36 : 0.56), dialAngle(now)), b: polar(c, c, R * (mini ? 0.98 : 0.92), dialAngle(now)) } : null);
</script>

<span class="lb-dd" class:lb-dd-inv={inverted} class:lb-dd-mini={mini} style="width:{size}px;height:{size}px" role="img" aria-label={name}>
  <svg width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="{uid}-g" cx="50%" cy="34%" r="66%"><stop class="lb-dd-g0" offset="0%" /><stop class="lb-dd-g1" offset="100%" /></radialGradient>
    </defs>
    {#if mini}
      <circle class="lb-dd-face" class:lb-dd-over={d.capacity.over} cx={c} cy={c} r={R} />
      {#each data.lived as s, i (i)}
        <path class="lb-dd-lv lb-a-{ac(s.area)}" class:lb-dd-pr={d.closed} d={sectorPath(c, c, 0, R - 4.5, s.start, s.end)} />
      {/each}
      {#each plannedSpans(data.plan) as s, i (i)}
        <path class="lb-dd-pl" class:lb-dd-plover={d.capacity.over} d={arcPath(c, c, R - 2, s.start, s.end)} />
      {/each}
    {:else}
      <circle class="lb-dd-face" cx={c} cy={c} r={R} style="fill:url(#{uid}-g)" />
      <circle class="lb-dd-neat" cx={c} cy={c} r={R * 0.97} />
      {#each ticks as t (t.hour)}
        {@const a = polar(c, c, R * 0.97, dialAngle(t.min))}
        {@const b = polar(c, c, R * (t.major ? 0.91 : 0.93), dialAngle(t.min))}
        <line class="lb-dd-tick" class:lb-dd-major={t.major} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      {/each}
      {#if d.capacity.over}<circle class="lb-dd-overring" cx={c} cy={c} r={R * 0.94} />{/if}
      <!-- outer ring: the plan -->
      <circle class="lb-dd-track" cx={c} cy={c} r={R * 0.84} style="stroke-width:{R * 0.12}px" />
      {#each data.plan as s, i (i)}
        <path class="lb-dd-plan lb-dd-{s.style} lb-a-{ac(s.area)}" d={sectorPath(c, c, R * 0.785, R * 0.895, s.start, s.end)} />
      {/each}
      <!-- inner ring: lived (and sleep) -->
      {#each data.sleep as s, i (i)}
        <path class="lb-dd-sleep" d={sectorPath(c, c, R * 0.6, R * 0.74, s.start, s.end)} />
      {/each}
      {#each data.lived as s, i (i)}
        <path class="lb-dd-lv lb-a-{ac(s.area)}" class:lb-dd-pr={d.closed} class:lb-dd-lvbuf={s.style === 'buffer'} d={sectorPath(c, c, R * 0.6, R * 0.74, s.start, s.end)} />
      {/each}
      {#if size >= 200}
        {#each ticks.filter((t) => t.major) as t (t.hour)}
          {@const p = polar(c, c, R * 0.52, dialAngle(t.min))}
          <text class="lb-dd-lab" x={p.x} y={p.y} text-anchor="middle" dominant-baseline="central">{t.label}</text>
        {/each}
      {/if}
    {/if}
    {#if hand}
      <line class="lb-dd-hand" class:lb-dd-hand-mini={mini} x1={hand.a.x} y1={hand.a.y} x2={hand.b.x} y2={hand.b.y} />
      {#if !mini}<circle class="lb-dd-fix" cx={hand.b.x} cy={hand.b.y} r={size >= 170 ? 8 : 6} /><circle class="lb-dd-fixdot" cx={hand.b.x} cy={hand.b.y} r={size >= 170 ? 4 : 3} />{/if}
    {/if}
  </svg>
  {#if !mini}
    <span class="lb-dd-c" style="width:{Math.round(R * 1.08)}px">
      <span class="lb-dd-fig" style="font-size:{figPx}px">{centre.fig}{#if centre.unit}<span class="lb-dd-unit">{centre.unit}</span>{/if}</span>
      <span class="lb-dd-sub">{centre.sub}</span>
    </span>
  {/if}
</span>

<style>
  .lb-dd { position: relative; display: inline-block; flex: none; vertical-align: middle; line-height: 0; }
  .lb-dd svg { display: block; overflow: visible; }
  /* full dials: a white glass disc with a light rim and a soft drop (L2 + lift) */
  .lb-dd:not(.lb-dd-mini) { border-radius: 50%; box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-dd-g0 { stop-color: var(--lb-glass-thumb); }
  .lb-dd-g1 { stop-color: var(--lb-glass-2); }
  .lb-dd-face { stroke: var(--lb-edge); stroke-width: 1px; }
  .lb-dd-neat { fill: none; stroke: var(--lb-edge-2); stroke-width: 1px; }
  .lb-dd-tick { stroke: var(--lb-edge-3); stroke-width: 1px; stroke-linecap: round; }
  .lb-dd-tick.lb-dd-major { stroke: var(--lb-ink-3); stroke-width: 1.5px; }
  /* over capacity (§5.25): a course circle at 0.94R with a faint course glow */
  .lb-dd-overring { fill: none; stroke: var(--lb-course); stroke-width: 1.5px; filter: drop-shadow(0 0 3px var(--lb-course-glow)); }
  /* the plan ring: a neutral track with tinted arcs (§6: fixed outlined, flexible dashed, buffer a well) */
  .lb-dd-track { fill: none; stroke: var(--lb-fill-2); }
  .lb-dd-plan { fill: var(--at); stroke: var(--ae); stroke-width: .9px; stroke-linejoin: round; }
  .lb-dd-flexible { stroke-dasharray: 3 2; }
  .lb-dd-plan.lb-dd-buffer { fill: var(--lb-fill-2); stroke: var(--lb-edge-3); stroke-width: .75px; stroke-dasharray: 1.5 2; }
  /* the lived ring: luminous area colour; the lived tint once the day is closed */
  .lb-dd-sleep { fill: var(--lb-sleep); stroke: none; }
  .lb-dd-lv { fill: var(--a); stroke: var(--a); stroke-width: 1px; stroke-linejoin: round; }
  .lb-dd-lv.lb-dd-pr { fill: var(--ap); stroke: var(--ae); stroke-width: .9px; }
  .lb-dd-lv.lb-dd-lvbuf { fill: var(--lb-buf-lived-bg); stroke: var(--lb-edge-3); }
  .lb-dd-lab { fill: var(--lb-ink-3); font: 500 11px var(--lb-f-ui); }
  @media (max-width: 767px) { .lb-dd-lab { font-size: 12px; } }
  /* now (§6 "now needle"): the one course hand, today only, with a ringed dot at its tip */
  .lb-dd-hand { stroke: var(--lb-course); stroke-width: 2px; stroke-linecap: round; }
  .lb-dd-hand-mini { stroke-width: 1.25px; }
  .lb-dd-fix { fill: var(--lb-course-t); stroke: none; }
  .lb-dd-fixdot { fill: var(--lb-course); stroke: var(--lb-glass-thumb); stroke-width: 1.5px; }

  /* 28px glyph: a neutral well, the planned arc in a soft ink (course when over), lived wedges, a fine hand */
  .lb-dd-mini .lb-dd-face { fill: var(--lb-fill-1); stroke: var(--lb-edge-3); }
  .lb-dd-mini .lb-dd-face.lb-dd-over { stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-dd-pl { fill: none; stroke: var(--lb-ink-4); stroke-width: 3px; stroke-linecap: round; }
  .lb-dd-pl.lb-dd-plover { stroke: var(--lb-course); }
  .lb-dd-mini .lb-dd-lv { stroke: none; }
  /* inverted: on a selected cell, the strokes take the cell's text colour */
  .lb-dd-inv .lb-dd-face { fill: none; stroke: currentColor; stroke-opacity: .5; }
  .lb-dd-inv .lb-dd-pl:not(.lb-dd-plover) { stroke: currentColor; stroke-opacity: .6; }
  .lb-dd-inv .lb-dd-hand { stroke: currentColor; }

  .lb-dd-c {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 4px;
    text-align: center; line-height: 1; pointer-events: none;
  }
  .lb-dd-fig { font-weight: 600; line-height: 1; letter-spacing: -.03em; color: var(--lb-ink); font-variant-numeric: tabular-nums; }
  .lb-dd-unit { font-size: .45em; font-weight: 500; color: var(--lb-ink-3); margin-left: 2px; letter-spacing: 0; }
  .lb-dd-sub { max-width: 100%; font: 500 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 767px) { .lb-dd-sub { font-size: 12px; } }
</style>
