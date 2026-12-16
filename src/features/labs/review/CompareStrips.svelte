<script lang="ts">
  // Close: the plan overlaid on what was lived (DESIGN §5.26 left column, item 1). Two strips on one shared time axis
  // (the Day Strip ruler, with night compression): "Plan · set 07:58" draws every snapshot item as a dotted course
  // outline; "Lived" draws the lived blocks. Moved items are joined by a 1px course diagonal from plan to lived/new
  // position, and every changed item carries a verdict label ("moved +20", "overran +45", "early −10", "skipped").
  // It is a picture: the Ledger below is its text alternative.
  // Glass (GLASS.md §6): both rows run in soft glass lanes; the plan row is tinted dashed glass under a glowing course
  // plan line; lived blocks are floating capsules in the lived tint with a crisp area edge and a soft glow in their
  // colour; verdicts are course-tint pills; the now needle is a glowing course line with a ringed dot.
  import type { DateKey, PlanSnapshot } from '../types';
  import type { DayModel } from '../logic/day';
  import { verdictLabel, type DiffRow } from '../logic/diff';
  import { compressedPos } from '../logic/ribbon';
  import { placeLabels } from '../today/sheet';
  import { fmtDayShort, fmtRange, hm, minutesOf, weekdayShort } from '../logic/time';
  const minuteOf = (iso: string): number => Math.floor(minutesOf(new Date(iso)));

  let { day, snapshot, rows, wake, sleepEnd, nowMin, narrow = false }: {
    day: DayModel; snapshot: PlanSnapshot | null; rows: DiffRow[]; wake: number; sleepEnd: number | null; nowMin: number;
    /** phone: 06–24 only, no night */
    narrow?: boolean;
  } = $props();

  let w = $state(800);
  const LAB = $derived(narrow ? 0 : 72);
  const plotW = $derived(Math.max(120, w - LAB));
  const nightEnd = $derived(Math.max(0, Math.floor((wake - 30) / 60) * 60));
  const x = (m: number): number => {
    if (narrow) return LAB + (Math.min(1440, Math.max(360, m)) - 360) / 1080 * plotW;
    return LAB + compressedPos(m, nightEnd, 0.25) * plotW;
  };
  // vertical layout
  const Y = { base: 24, tier1: 38, tier2: 52, plan: 60, planH: 40, lived: 120, livedH: 40, under: 182, h: 202 } as const;
  /** approximate glyph width (px) of the strip's titles: 12/600 lived, 11/400 plan */
  const CH = $derived(narrow ? 6.6 : 6.3);
  const CH_PLAN = $derived(narrow ? 6.2 : 5.6);
  /** the title as it fits in `room` px: whole, cut with an ellipsis, or null when fewer than 6 characters would show */
  const fitText = (t: string, room: number, ch: number): string | null => {
    const n = Math.floor(room / ch);
    if (t.length <= n) return t;
    // at least 6 characters of the title must show before the ellipsis
    return n >= 7 ? `${t.slice(0, n - 1).trimEnd()}…` : null;
  };

  /** the title as up to two lines inside `room` px (a long title wraps at a space before it is cut with an ellipsis) */
  const fitLines = (t: string, room: number, ch: number): string[] | null => {
    const n = Math.floor(room / ch);
    if (t.length <= n) return [t];
    const words = t.split(' ');
    let l1 = '';
    let i = 0;
    while (i < words.length && (l1 ? l1 + ' ' + words[i] : words[i]!).length <= n) { l1 = l1 ? l1 + ' ' + words[i] : words[i]!; i++; }
    if (!l1 || n < 5) { const one = fitText(t, room, ch); return one ? [one] : null; }
    const rest = words.slice(i).join(' ');
    if (!rest) return [l1];
    return [l1, rest.length <= n ? rest : n >= 5 ? `${rest.slice(0, n - 1).trimEnd()}…` : ''].filter(Boolean);
  };

  const hours = $derived.by(() => {
    const out: { m: number; label: boolean }[] = [];
    const step = narrow ? 3 : plotW > 900 ? 1 : 2;
    for (let h = narrow ? 6 : 0; h <= 24; h++) {
      if (!narrow && h > 0 && h * 60 < nightEnd) continue;          // inside the compressed night: only 00 and the break
      out.push({ m: h * 60, label: h % step === 0 && h < 24 });
    }
    return out;
  });

  type Box = { id: string; x0: number; x1: number; title: string; area: string; range?: string };
  const planBoxes = $derived<Box[]>((snapshot?.items ?? []).map((p) => ({ id: p.itemId, x0: x(p.start), x1: x(p.end), title: p.title, area: p.area, range: fmtRange(p.start, p.end) })));

  type Lived = Box & { kind: 'lived' | 'ahead' | 'flex'; pressed: boolean };
  const livedBoxes = $derived.by<Lived[]>(() => {
    const out: Lived[] = [];
    for (const b of day.blocks) {
      if (b.state === 'buffer' && !(day.isPast || b.end <= nowMin)) continue;
      const iv = b.lived ?? (b.state === 'lived' || b.state === 'buffer' ? { start: b.start, end: b.end } : null);
      if (iv) out.push({ id: b.item.id, x0: x(iv.start), x1: x(b.state === 'running' ? nowMin : iv.end), title: b.item.title, area: b.item.area, kind: 'lived', pressed: day.closed });
    }
    for (const u of day.unplanned) out.push({ id: u.id, x0: x(u.start), x1: x(u.end ?? nowMin), title: u.title, area: u.area, kind: 'lived', pressed: day.closed });
    // planned items moved later on the same day and not lived yet: drawn where they now are, as outlines
    for (const r of rows) {
      if (r.verdict !== 'moved' || !r.now || r.now.date !== day.date || r.now.start === null || r.now.end === null) continue;
      const b = day.blocks.find((k) => k.item.id === r.itemId);
      out.push({ id: r.itemId, x0: x(r.now.start), x1: x(r.now.end), title: r.title, area: r.area, kind: b?.item.flexible ? 'flex' : 'ahead', pressed: false });
    }
    return out.sort((a, b) => a.x0 - b.x0);
  });

  /** lived titles that don't fit inside their block go under the strip like the Day Strip's (two tiers, ink-4 leaders);
   *  one that fits in neither tier is dropped (the Ledger lists every item) */
  const under = $derived.by(() => {
    const c = livedBoxes.filter((b) => b.area !== 'buffer' && fitLines(b.title, b.x1 - b.x0 - 10, CH) === null)
      .map((b) => ({ id: b.id + b.x0, x: Math.max(LAB, (b.x0 + b.x1) / 2 - 2), w: b.title.length * CH + 6, title: b.title, mid: (b.x0 + b.x1) / 2 }));
    const tiers = placeLabels(c, { tiers: 2, gap: 8, maxX: LAB + plotW });
    return c.filter((l) => tiers.has(l.id)).map((l) => ({ ...l, tier: tiers.get(l.id)! }));
  });

  /** diagonals from the planned slot to where it was lived (or moved to) */
  const links = $derived.by(() => {
    const out: { x0: number; x1: number }[] = [];
    for (const r of rows) {
      if (!r.plan || r.verdict === 'kept' || r.verdict === 'pending' || r.verdict === 'skipped') continue;
      const to = r.lived ?? (r.now && r.now.date === day.date && r.now.start !== null && r.now.end !== null ? { start: r.now.start, end: r.now.end } : null);
      if (!to) continue;
      out.push({ x0: (x(r.plan.start) + x(r.plan.end)) / 2, x1: (x(to.start) + x(to.end)) / 2 });
    }
    return out;
  });

  /** verdict labels over changed items: two tiers, a label that fits in neither is dropped (it's in the Ledger) */
  const labels = $derived.by(() => {
    const changed = rows.filter((r) => r.plan && r.verdict !== 'kept' && r.verdict !== 'pending' && r.verdict !== 'added')
      .map((r) => ({ x: x(r.plan!.start), text: verdictLabel(r, (d: DateKey) => weekdayShort(d)), soft: r.verdict === 'early' }))
      .sort((a, b) => a.x - b.x);
    const end = [-Infinity, -Infinity];
    const out: { x: number; y: number; w: number; text: string; soft: boolean }[] = [];
    const nx = nowXRaw();
    for (const c of changed) {
      const wpx = c.text.length * (narrow ? 6.4 : 5.9) + 12;
      // keep at least 6px clear of the now needle: step to its right (or left when there is no room)
      let lx = Math.min(c.x, LAB + plotW - wpx);
      if (nx !== null && lx < nx + 6 && lx + wpx > nx - 6) lx = nx + 6 + wpx <= LAB + plotW ? nx + 6 : nx - 6 - wpx;
      const t = lx >= end[0]! ? 0 : lx >= end[1]! ? 1 : -1;
      if (t < 0) continue;
      end[t] = lx + wpx + 4;
      out.push({ x: lx, y: t === 0 ? Y.tier2 : Y.tier1, w: wpx, text: c.text, soft: c.soft });
    }
    return out;
  });

  const nowXRaw = () => (day.isToday && !day.closed && nowMin >= (narrow ? 360 : 0) ? x(nowMin) : null);
  const nowX = $derived(nowXRaw());
</script>

<div class="lb-cs" class:lb-cs-narrow={narrow} bind:clientWidth={w}>
  {#if narrow}<p class="lb-cs-rowlab">Plan{#if snapshot}{' '}· set {hm(minuteOf(snapshot.committedAt))}{/if} <span>above</span> · Lived <span>below</span></p>{/if}
  <svg width={w} height={Y.h} viewBox="0 0 {w} {Y.h}" aria-hidden="true" focusable="false">
    {#if !narrow}
      <text class="lb-cs-lab" x="0" y={Y.plan + 14}>Plan</text>
      <text class="lb-cs-lab lb-cs-labc" x="0" y={Y.plan + 28}>{snapshot ? `set ${hm(minuteOf(snapshot.committedAt))}` : 'not set'}</text>
      <text class="lb-cs-lab" x="0" y={Y.lived + 14}>Lived</text>
      {#if day.closed}<text class="lb-cs-lab lb-cs-lab3" x="0" y={Y.lived + 28}>closed</text>{/if}
    {/if}
    <!-- ruler -->
    <line class="lb-cs-base" x1={LAB} y1={Y.base} x2={LAB + plotW} y2={Y.base} />
    <rect class="lb-cs-lane" x={LAB - 4} y={Y.plan - 4} width={plotW + 8} height={Y.planH + 8} rx="12" />
    <rect class="lb-cs-lane" x={LAB - 4} y={Y.lived - 4} width={plotW + 8} height={Y.livedH + 8} rx="12" />
    {#each hours as h (h.m)}
      {#if (h.m / 60) % 3 === 0}<line class="lb-cs-tick" x1={x(h.m)} y1={Y.base - 7} x2={x(h.m)} y2={Y.base} />{/if}
      {#if h.label}<text class="lb-cs-hr" x={x(h.m) + 2} y={Y.base - 10}>{String(h.m / 60).padStart(2, '0')}</text>{/if}
      {#if (h.m / 60) % 3 === 0}<line class="lb-cs-grid" x1={x(h.m)} y1={Y.plan} x2={x(h.m)} y2={Y.lived + Y.livedH} />{/if}
    {/each}
    {#if !narrow && nightEnd > 0}
      <rect class="lb-cs-npill" x={LAB + 2} y={Y.lived + Y.livedH + 5} width="48" height="16" rx="8" />
      <text class="lb-cs-night" x={LAB + 26} y={Y.lived + Y.livedH + 16.5} text-anchor="middle">night ¼</text>
    {/if}
    <!-- sleep before waking -->
    {#if sleepEnd !== null && sleepEnd > 0}
      <rect class="lb-cs-sleep" x={x(narrow ? 360 : 0)} y={Y.lived + 10} width={Math.max(0, x(sleepEnd) - x(narrow ? 360 : 0))} height={Y.livedH - 20} rx="6" />
    {/if}
    <!-- plan row -->
    {#each planBoxes as b (b.id)}
      {@const ln = fitLines(b.title, b.x1 - b.x0 - 8, CH_PLAN)}
      <g class="lb-a-{b.area}">
        <rect class="lb-cs-plan" x={b.x0 + 1} y={Y.plan + 1} width={Math.max(1, b.x1 - b.x0 - 2)} height={Y.planH - 2} rx={Math.min(6, Math.max(0, (b.x1 - b.x0 - 2) / 2))}><title>{b.title} · planned {b.range}</title></rect>
        <line class="lb-cs-pline" x1={b.x0 + 2} y1={Y.plan + 1} x2={Math.max(b.x0 + 2, b.x1 - 2)} y2={Y.plan + 1} />
        {#if ln}<text class="lb-cs-t lb-cs-tplan" x={b.x0 + 5} y={Y.plan + (ln.length > 1 ? 16 : 18)}>{#each ln as s, i (i)}<tspan x={b.x0 + 5} dy={i ? 12.5 : 0}>{s}</tspan>{/each}</text>{/if}
      </g>
    {/each}
    {#if !snapshot}<text class="lb-cs-none" x={LAB + 8} y={Y.plan + 24}>No plan was set{day.isToday ? ' today' : ' that day'}, so only lived time is drawn.</text>{/if}
    <!-- links plan → lived -->
    {#each links as l, i (i)}<line class="lb-cs-link" x1={l.x0} y1={Y.plan + Y.planH} x2={l.x1} y2={Y.lived} />{/each}
    <!-- lived row -->
    {#each livedBoxes as b (b.id + b.x0)}
      {@const ln = b.area !== 'buffer' ? fitLines(b.title, b.x1 - b.x0 - 10, CH) : null}
      <g class="lb-a-{b.area}">
        {#if b.area === 'buffer'}
          <rect class="lb-cs-buf" x={b.x0 + 0.5} y={Y.lived + 0.5} width={Math.max(1, b.x1 - b.x0 - 2)} height={Y.livedH - 1} rx={Math.min(6, Math.max(0, (b.x1 - b.x0 - 2) / 2))} />
        {:else if b.kind === 'lived'}
          <rect class="lb-cs-lv" class:lb-cs-pr={b.pressed} x={b.x0} y={Y.lived} width={Math.max(1, b.x1 - b.x0 - 1)} height={Y.livedH} rx={Math.min(6, Math.max(0, (b.x1 - b.x0 - 1) / 2))} />
          <rect class="lb-cs-edge" x={b.x0} y={Y.lived + 3} width={Math.min(3, Math.max(1, b.x1 - b.x0 - 1))} height={Y.livedH - 6} rx="1.5" />
        {:else}
          <rect class="lb-cs-ahead" class:lb-cs-flex={b.kind === 'flex'} x={b.x0 + 0.5} y={Y.lived + 0.5} width={Math.max(1, b.x1 - b.x0 - 2)} height={Y.livedH - 1} rx={Math.min(6, Math.max(0, (b.x1 - b.x0 - 2) / 2))} />
        {/if}
        {#if ln}<text class="lb-cs-t" class:lb-cs-tah={b.kind !== 'lived'} x={b.x0 + (b.kind === 'lived' ? 8 : 6)} y={Y.lived + (ln.length > 1 ? 15 : 17)}>{#each ln as s, i (i)}<tspan x={b.x0 + (b.kind === 'lived' ? 8 : 6)} dy={i ? 13.5 : 0}>{s}</tspan>{/each}</text>{/if}
      </g>
    {/each}
    <!-- lived titles too long for their block: under the strip, two tiers, ink-4 leaders -->
    {#each under as l (l.id)}
      {@const ty = Y.under + l.tier * 14}
      <line class="lb-cs-lead" x1={l.mid} y1={Y.lived + Y.livedH} x2={l.mid} y2={ty - 9} />
      <text class="lb-cs-u" x={l.x} y={ty}>{l.title}</text>
    {/each}
    <!-- verdict labels -->
    {#each labels as l, i (i)}
      <g class="lb-cs-vg" class:lb-cs-vsoft={l.soft}>
        <rect class="lb-cs-vp" x={l.x} y={l.y - 11.5} width={l.w} height="16" rx="8" />
        <text class="lb-cs-v" x={l.x + 6} y={l.y}>{l.text}</text>
      </g>
    {/each}
    <!-- now -->
    {#if nowX !== null}
      <line class="lb-cs-now" x1={nowX} y1={Y.base} x2={nowX} y2={Y.lived + Y.livedH} />
      <circle class="lb-cs-fix" cx={nowX} cy={Y.base} r="8" /><circle class="lb-cs-fixdot" cx={nowX} cy={Y.base} r="4" />
    {/if}
  </svg>
  <p class="lb-cs-sr">Plan against lived for {fmtDayShort(day.date)}. The ledger lists every change.</p>
</div>


<style>
  .lb-cs { position: relative; width: 100%; }
  .lb-cs > svg { display: block; overflow: visible; }
  .lb-cs-rowlab { margin: 0 0 6px; font: 500 12px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cs-rowlab span { color: var(--lb-ink-3); font-weight: 400; }
  .lb-cs-lab { fill: var(--lb-ink-2); font: 500 12px var(--lb-f-ui); }
  .lb-cs-labc { fill: var(--lb-course); font-weight: 600; font-size: 11px; }
  .lb-cs-lab3 { fill: var(--lb-ink-3); font-weight: 400; font-size: 11px; }
  /* the ruler: a soft hairline with quiet ticks */
  .lb-cs-base { stroke: var(--lb-edge-3); stroke-width: 1px; }
  .lb-cs-tick { stroke: var(--lb-ink-4); stroke-opacity: .7; stroke-width: 1px; stroke-linecap: round; }
  .lb-cs-hr { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  .lb-cs-grid { stroke: var(--lb-fill-2); stroke-width: 1px; }
  .lb-cs-lane { fill: var(--lb-fill-1); stroke: var(--lb-edge-2); stroke-width: 1px; }
  .lb-cs-npill { fill: var(--lb-glass-2); stroke: var(--lb-edge-2); stroke-width: 1px; }
  .lb-cs-night { fill: var(--lb-ink-2); font: 500 11px var(--lb-f-ui); }
  .lb-cs-sleep { fill: var(--lb-sleep); stroke: none; }
  /* the plan: tinted dashed glass (ahead-flexible) under the course plan line (§6) */
  .lb-cs-plan { fill: var(--at); stroke: var(--ae); stroke-width: 1px; stroke-dasharray: 3 2.5; }
  .lb-cs-pline { stroke: var(--lb-course); stroke-width: 2.5px; stroke-linecap: round; filter: drop-shadow(0 0 3px var(--lb-course-glow)); }
  .lb-cs-t { fill: var(--lb-ink); font: 600 12px var(--lb-f-ui); }
  .lb-cs-tplan { fill: var(--lb-ink-2); font-weight: 500; font-size: 11px; }
  .lb-cs-tah { font-weight: 500; fill: var(--lb-ink-2); }
  .lb-cs-lead { stroke: var(--lb-ink-4); stroke-width: 1px; stroke-dasharray: 1 2; }
  .lb-cs-u { fill: var(--lb-ink-2); font: 500 11px var(--lb-f-ui); }
  .lb-cs-none { fill: var(--lb-ink-3); font: 400 12px var(--lb-f-ui); }
  /* plan → lived: the course departs (§1, rule 3) */
  .lb-cs-link { stroke: var(--lb-course); stroke-width: 1.25px; stroke-linecap: round; stroke-opacity: .7; }
  /* lived: the lived tint with a crisp area edge (§6 "lived") */
  .lb-cs-lv { fill: var(--ap); stroke: var(--ae); stroke-width: .75px; filter: drop-shadow(0 4px 6px var(--ag)); }
  .lb-cs-lv.lb-cs-pr { fill: var(--ap); }
  .lb-cs-edge { fill: var(--a); }
  .lb-cs-buf { fill: var(--lb-fill-1); stroke: var(--lb-edge-3); stroke-width: 1px; stroke-dasharray: 1.5 2.5; stroke-linecap: round; }
  .lb-cs-ahead { fill: var(--lb-glass-thumb); stroke: var(--ae); stroke-width: 1px; }
  .lb-cs-ahead.lb-cs-flex { fill: var(--at); stroke-dasharray: 3 2.5; }
  /* verdicts: course-tint pills for anything but kept/early (§5.26); early is a neutral pill */
  .lb-cs-vp { fill: var(--lb-course-t); stroke: var(--lb-course-glow); stroke-width: .75px; }
  .lb-cs-v { fill: var(--lb-course); font: 600 11px var(--lb-f-ui); }
  .lb-cs-vsoft .lb-cs-vp { fill: var(--lb-fill-2); }
  .lb-cs-vsoft .lb-cs-v { fill: var(--lb-ink-2); }
  /* now: a course needle with a ringed dot (§6 "now needle") */
  .lb-cs-now { stroke: var(--lb-course); stroke-width: 2px; stroke-linecap: round; filter: drop-shadow(0 0 4px var(--lb-course-glow)); }
  .lb-cs-fix { fill: var(--lb-course-t); stroke: none; }
  .lb-cs-fixdot { fill: var(--lb-course); stroke: var(--lb-glass-thumb); stroke-width: 1.5px; }
  /* phone: no SVG text under 12px (§2.4) */
  .lb-cs-narrow :is(.lb-cs-hr, .lb-cs-v, .lb-cs-t, .lb-cs-tplan, .lb-cs-none, .lb-cs-u) { font-size: 12px; }
  .lb-cs-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
