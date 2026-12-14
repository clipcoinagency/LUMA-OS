<script lang="ts">
  // The Day Dial (DESIGN §5.25): one day as a 24-hour SVG dial, redrawn from Instrument in ink on paper.
  // Noon at the top, midnight at the bottom. Outer ring = the plan (fixed outline, flexible dashed, buffer hatch);
  // inner ring = what was lived (solid area colour, pressed on closed days) and sleep; a course hand for "now" (today).
  //
  // API (props are FINAL — Today, Line and Review mount it):
  //   <DayDial date="2026-12-15" />                     28px glyph (day headers, phone week row): no ticks or text
  //   <DayDial date={d} size={120} />                   tablet Day Sheet: ticks, centre time 28
  //   <DayDial date={d} size={280} label="…" />          Close screen / widget face: ticks, hour labels, centre figure
  //   inverted                                          for an ink cell (today in the phone week row): on-ink strokes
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
  const hand = $derived(d.isToday ? { a: polar(c, c, R * (mini ? 0 : 0.2), dialAngle(now)), b: polar(c, c, R * (mini ? 0.98 : 0.92), dialAngle(now)) } : null);
</script>

<span class="lb-dd" class:lb-dd-inv={inverted} class:lb-dd-mini={mini} style="width:{size}px;height:{size}px" role="img" aria-label={name}>
  <svg width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="{uid}-h" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)"><rect class="lb-dd-hbg" width="4" height="4" /><line class="lb-dd-hl" x1="0" y1="0" x2="0" y2="4" /></pattern>
      <pattern id="{uid}-s" patternUnits="userSpaceOnUse" width="3" height="3"><line class="lb-dd-sl" x1="0.5" y1="0" x2="0.5" y2="3" /></pattern>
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
      <circle class="lb-dd-face" cx={c} cy={c} r={R} />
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
        <path class="lb-dd-plan lb-dd-{s.style} lb-a-{ac(s.area)}" d={sectorPath(c, c, R * 0.78, R * 0.9, s.start, s.end)} style={s.style === 'buffer' ? `fill:url(#${uid}-h)` : undefined} />
      {/each}
      <!-- inner ring: lived (and sleep) -->
      {#each data.sleep as s, i (i)}
        <path class="lb-dd-sleep" d={sectorPath(c, c, R * 0.6, R * 0.74, s.start, s.end)} style="fill:url(#{uid}-s)" />
      {/each}
      {#each data.lived as s, i (i)}
        <path class="lb-dd-lv lb-a-{ac(s.area)}" class:lb-dd-pr={d.closed} class:lb-dd-lvbuf={s.style === 'buffer'} d={sectorPath(c, c, R * 0.6, R * 0.74, s.start, s.end)} style={s.style === 'buffer' ? `fill:url(#${uid}-h)` : undefined} />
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
      {#if !mini}<circle class="lb-dd-fix" cx={hand.b.x} cy={hand.b.y} r="5.5" /><circle class="lb-dd-fixdot" cx={hand.b.x} cy={hand.b.y} r="1.6" />{/if}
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
  .lb-dd-face { fill: var(--lb-sheet); stroke: var(--lb-ink); stroke-width: 1px; }
  .lb-dd-neat { fill: none; stroke: var(--lb-rule); stroke-width: 1px; }
  .lb-dd-tick { stroke: var(--lb-ink-4); stroke-width: 1px; }
  .lb-dd-tick.lb-dd-major { stroke: var(--lb-ink); stroke-width: 1.5px; }
  /* over capacity (§5.25): a 1.5px course circle at 0.94R */
  .lb-dd-overring { fill: none; stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-dd-track { fill: none; stroke: var(--lb-page); }
  .lb-dd-plan { fill: var(--lb-sheet); stroke: var(--a); stroke-width: 1px; }
  .lb-dd-flexible { stroke-dasharray: 3 2; }
  .lb-dd-buffer { stroke-width: .75px; }
  .lb-dd-hbg { fill: var(--lb-sheet); }
  .lb-dd-hl { stroke: var(--lb-a-buf); stroke-width: 1px; }
  .lb-dd-sl { stroke: var(--lb-ink-4); stroke-width: 1px; }
  .lb-dd-sleep { stroke: var(--lb-rule); stroke-width: .5px; }
  .lb-dd-lv { fill: var(--a); stroke: var(--lb-sheet); stroke-width: .75px; }
  .lb-dd-lv.lb-dd-pr { fill: var(--ap); stroke: var(--a); stroke-width: .75px; }
  .lb-dd-lv.lb-dd-lvbuf { stroke: var(--lb-a-buf); }
  .lb-dd-lab { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  @media (max-width: 767px) { .lb-dd-lab { font-size: 12px; } }
  /* now (§5.25): the one course hand, today only, with the position-fix mark at its tip */
  .lb-dd-hand { stroke: var(--lb-course); stroke-width: 1.5px; stroke-linecap: square; }
  .lb-dd-hand-mini { stroke-width: 1px; }
  .lb-dd-fix { fill: var(--lb-sheet); stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-dd-fixdot { fill: var(--lb-course); }

  /* 28px glyph: outer planned arc in ink-4 (course when over), lived wedges, a 1px hand */
  .lb-dd-mini .lb-dd-face { stroke: var(--lb-rule); }
  .lb-dd-mini .lb-dd-face.lb-dd-over { stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-dd-pl { fill: none; stroke: var(--lb-ink-4); stroke-width: 3px; }
  .lb-dd-pl.lb-dd-plover { stroke: var(--lb-course); }
  .lb-dd-mini .lb-dd-lv { stroke: none; }
  .lb-dd-inv .lb-dd-face { fill: none; stroke: var(--lb-on-ink); stroke-opacity: .55; }
  .lb-dd-inv .lb-dd-pl:not(.lb-dd-plover) { stroke: var(--lb-on-ink); stroke-opacity: .6; }
  .lb-dd-inv .lb-dd-hand { stroke: var(--lb-on-ink); }

  .lb-dd-c {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px;
    text-align: center; line-height: 1; pointer-events: none;
  }
  .lb-dd-fig { font-weight: 300; line-height: 1; letter-spacing: -.01em; color: var(--lb-ink); background: var(--lb-sheet); padding: 0 2px; font-variant-numeric: tabular-nums; }
  .lb-dd-unit { font-size: .45em; font-weight: 400; color: var(--lb-ink-2); margin-left: 1px; letter-spacing: 0; }
  .lb-dd-sub { max-width: 100%; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); background: var(--lb-sheet); padding: 0 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 767px) { .lb-dd-sub { font-size: 12px; } }
</style>
