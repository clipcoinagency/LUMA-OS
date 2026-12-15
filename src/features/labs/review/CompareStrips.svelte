<script lang="ts">
  // Close: the plan overlaid on what was lived (DESIGN §5.26 left column, item 1). Two strips on one shared time axis
  // (the Day Strip ruler, with night compression): "Plan · set 07:58" draws every snapshot item as a dotted course
  // outline; "Lived" draws the lived blocks. Moved items are joined by a 1px course diagonal from plan to lived/new
  // position, and every changed item carries a verdict label ("moved +20", "overran +45", "early −10", "skipped").
  // It is a picture: the Ledger below is its text alternative.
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
    const c = livedBoxes.filter((b) => b.area !== 'buffer' && fitText(b.title, b.x1 - b.x0 - 10, CH) === null)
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
    const out: { x: number; y: number; text: string; soft: boolean }[] = [];
    const nx = nowXRaw();
    for (const c of changed) {
      const wpx = c.text.length * (narrow ? 6.2 : 5.6) + 6;
      // keep at least 6px clear of the now needle: step to its right (or left when there is no room)
      let lx = Math.min(c.x, LAB + plotW - wpx);
      if (nx !== null && lx < nx + 6 && lx + wpx > nx - 6) lx = nx + 6 + wpx <= LAB + plotW ? nx + 6 : nx - 6 - wpx;
      const t = lx >= end[0]! ? 0 : lx >= end[1]! ? 1 : -1;
      if (t < 0) continue;
      end[t] = lx + wpx;
      out.push({ x: lx, y: t === 0 ? Y.tier2 : Y.tier1, text: c.text, soft: c.soft });
    }
    return out;
  });

  const nowXRaw = () => (day.isToday && !day.closed && nowMin >= (narrow ? 360 : 0) ? x(nowMin) : null);
  const nowX = $derived(nowXRaw());
</script>

<div class="lb-cs" class:lb-cs-narrow={narrow} bind:clientWidth={w}>
  {#if narrow}<p class="lb-cs-rowlab">Plan{#if snapshot}{' '}· set {hm(minuteOf(snapshot.committedAt))}{/if} <span>above</span> · Lived <span>below</span></p>{/if}
  <svg width={w} height={Y.h} viewBox="0 0 {w} {Y.h}" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="lb-cs-sleep" patternUnits="userSpaceOnUse" width="3" height="3"><line class="lb-cs-sl" x1="0.5" y1="0" x2="0.5" y2="3" /></pattern>
      <pattern id="lb-cs-hatch" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><line class="lb-cs-hl" x1="0" y1="0" x2="0" y2="5" /></pattern>
    </defs>
    {#if !narrow}
      <text class="lb-cs-lab" x="0" y={Y.plan + 14}>Plan</text>
      <text class="lb-cs-lab lb-cs-labc" x="0" y={Y.plan + 28}>{snapshot ? `set ${hm(minuteOf(snapshot.committedAt))}` : 'not set'}</text>
      <text class="lb-cs-lab" x="0" y={Y.lived + 14}>Lived</text>
      {#if day.closed}<text class="lb-cs-lab lb-cs-lab3" x="0" y={Y.lived + 28}>closed</text>{/if}
    {/if}
    <!-- ruler -->
    <line class="lb-cs-base" x1={LAB} y1={Y.base} x2={LAB + plotW} y2={Y.base} />
    {#each hours as h (h.m)}
      <line class="lb-cs-tick" x1={x(h.m)} y1={Y.base - (h.label ? 8 : 5)} x2={x(h.m)} y2={Y.base} />
      {#if h.label}<text class="lb-cs-hr" x={x(h.m) + 2} y={Y.base - 10}>{String(h.m / 60).padStart(2, '0')}</text>{/if}
      <line class="lb-cs-grid" x1={x(h.m)} y1={Y.plan} x2={x(h.m)} y2={Y.lived + Y.livedH} />
    {/each}
    {#if !narrow && nightEnd > 0}
      {@const bx = x(nightEnd)}
      <path class="lb-cs-break" d="M{bx - 6} {Y.base + 4}l4 -8M{bx - 1} {Y.base + 4}l4 -8" />
      <text class="lb-cs-night" x={LAB + 2} y={Y.lived + Y.livedH + 4}>night, ¼ scale</text>
    {/if}
    <!-- sleep before waking -->
    {#if sleepEnd !== null && sleepEnd > 0}
      <rect class="lb-cs-sleep" x={x(narrow ? 360 : 0)} y={Y.lived + 12} width={Math.max(0, x(sleepEnd) - x(narrow ? 360 : 0))} height={Y.livedH - 24} style="fill:url(#lb-cs-sleep)" />
    {/if}
    <!-- plan row -->
    {#each planBoxes as b (b.id)}
      <g class="lb-a-{b.area}">
        <rect class="lb-cs-plan" x={b.x0 + 0.75} y={Y.plan + 0.75} width={Math.max(1, b.x1 - b.x0 - 1.5)} height={Y.planH - 1.5}><title>{b.title} · planned {b.range}</title></rect>
        {#if fitText(b.title, b.x1 - b.x0 - 8, CH_PLAN)}<text class="lb-cs-t lb-cs-tplan" x={b.x0 + 4} y={Y.plan + 15}>{fitText(b.title, b.x1 - b.x0 - 8, CH_PLAN)}</text>{/if}
      </g>
    {/each}
    {#if !snapshot}<text class="lb-cs-none" x={LAB + 8} y={Y.plan + 24}>No plan was set{day.isToday ? ' today' : ' that day'}, so only lived time is drawn.</text>{/if}
    <!-- links plan → lived -->
    {#each links as l, i (i)}<line class="lb-cs-link" x1={l.x0} y1={Y.plan + Y.planH} x2={l.x1} y2={Y.lived} />{/each}
    <!-- lived row -->
    {#each livedBoxes as b (b.id + b.x0)}
      <g class="lb-a-{b.area}">
        {#if b.area === 'buffer'}
          <rect class="lb-cs-buf" x={b.x0} y={Y.lived} width={Math.max(1, b.x1 - b.x0 - 1)} height={Y.livedH} style="fill:url(#lb-cs-hatch)" />
        {:else if b.kind === 'lived'}
          <rect class="lb-cs-lv" class:lb-cs-pr={b.pressed} x={b.x0} y={Y.lived} width={Math.max(1, b.x1 - b.x0 - 1)} height={Y.livedH} />
          {#if b.pressed}<rect class="lb-cs-edge" x={b.x0} y={Y.lived} width={Math.min(3, Math.max(1, b.x1 - b.x0 - 1))} height={Y.livedH} />{/if}
        {:else}
          <rect class="lb-cs-ahead" class:lb-cs-flex={b.kind === 'flex'} x={b.x0 + 0.5} y={Y.lived + 0.5} width={Math.max(1, b.x1 - b.x0 - 2)} height={Y.livedH - 1} />
        {/if}
        {#if b.area !== 'buffer' && fitText(b.title, b.x1 - b.x0 - 10, CH)}<text class="lb-cs-t" class:lb-cs-ton={b.kind === 'lived' && !b.pressed} x={b.x0 + (b.pressed ? 6 : 4)} y={Y.lived + 15}>{fitText(b.title, b.x1 - b.x0 - 10, CH)}</text>{/if}
      </g>
    {/each}
    <!-- lived titles too long for their block: under the strip, two tiers, ink-4 leaders -->
    {#each under as l (l.id)}
      {@const ty = Y.under + l.tier * 14}
      <line class="lb-cs-lead" x1={l.mid} y1={Y.lived + Y.livedH} x2={l.mid} y2={ty - 9} />
      <text class="lb-cs-u" x={l.x} y={ty}>{l.title}</text>
    {/each}
    <!-- verdict labels -->
    {#each labels as l, i (i)}<text class="lb-cs-v" class:lb-cs-vsoft={l.soft} x={l.x} y={l.y}>{l.text}</text>{/each}
    <!-- now -->
    {#if nowX !== null}
      <line class="lb-cs-now" x1={nowX} y1={Y.base} x2={nowX} y2={Y.lived + Y.livedH} />
      <circle class="lb-cs-fix" cx={nowX} cy={Y.base} r="5" /><circle class="lb-cs-fixdot" cx={nowX} cy={Y.base} r="1.5" />
    {/if}
  </svg>
  <p class="lb-cs-sr">Plan against lived for {fmtDayShort(day.date)}. The ledger lists every change.</p>
</div>


<style>
  .lb-cs { position: relative; width: 100%; }
  .lb-cs > svg { display: block; overflow: visible; }
  .lb-cs-rowlab { margin: 0 0 4px; font: 400 12px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-cs-rowlab span { color: var(--lb-ink-3); }
  .lb-cs-lab { fill: var(--lb-ink-2); font: 400 11px var(--lb-f-ui); }
  .lb-cs-labc { fill: var(--lb-course); }
  .lb-cs-lab3 { fill: var(--lb-ink-3); }
  .lb-cs-base { stroke: var(--lb-ink); stroke-width: 1px; }
  .lb-cs-tick { stroke: var(--lb-ink-4); stroke-width: 1px; }
  .lb-cs-hr { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); }
  .lb-cs-grid { stroke: var(--lb-rule-2); stroke-width: 1px; }
  .lb-cs-break { stroke: var(--lb-ink-3); stroke-width: 1.2px; fill: none; }
  .lb-cs-night { fill: var(--lb-ink-3); font: 400 11px var(--lb-f-ui); dominant-baseline: hanging; }
  .lb-cs-sl { stroke: var(--lb-sleep); stroke-width: 1px; }
  .lb-cs-hl { stroke: var(--lb-a-buf); stroke-width: 1px; }
  .lb-cs-sleep { stroke: none; }
  /* the plan is the course: dotted course outlines (§5.26) */
  .lb-cs-plan { fill: var(--lb-sheet); stroke: var(--lb-course); stroke-width: 1.5px; stroke-dasharray: 1.5 2.5; }
  .lb-cs-t { fill: var(--lb-ink); font: 600 12px var(--lb-f-ui); }
  .lb-cs-tplan { fill: var(--lb-ink-2); font-weight: 400; font-size: 11px; }
  .lb-cs-ton { fill: var(--lb-on-ink); }
  .lb-cs-lead { stroke: var(--lb-ink-4); stroke-width: 1px; }
  .lb-cs-u { fill: var(--lb-ink-2); font: 400 11px var(--lb-f-ui); }
  .lb-cs-none { fill: var(--lb-ink-3); font: 400 12px var(--lb-f-ui); }
  /* plan → lived: the course departs (§1, rule 3) */
  .lb-cs-link { stroke: var(--lb-course); stroke-width: 1px; }
  .lb-cs-lv { fill: var(--a); }
  .lb-cs-lv.lb-cs-pr { fill: var(--ap); }
  .lb-cs-edge { fill: var(--a); }
  .lb-cs-buf { stroke: var(--a); stroke-width: 1px; }
  .lb-cs-ahead { fill: var(--lb-sheet); stroke: var(--a); stroke-width: 1px; }
  .lb-cs-ahead.lb-cs-flex { stroke-dasharray: 4 2; }
  /* verdicts: course for anything but kept/early (§5.26) */
  .lb-cs-v { fill: var(--lb-course); font: 600 11px var(--lb-f-ui); }
  .lb-cs-v.lb-cs-vsoft { fill: var(--lb-ink-2); }
  .lb-cs-now { stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-cs-fix { fill: var(--lb-sheet); stroke: var(--lb-course); stroke-width: 1.5px; }
  .lb-cs-fixdot { fill: var(--lb-course); }
  /* phone: no SVG text under 12px (§2.4) */
  .lb-cs-narrow :is(.lb-cs-hr, .lb-cs-v, .lb-cs-t, .lb-cs-tplan, .lb-cs-none, .lb-cs-u) { font-size: 12px; }
  .lb-cs-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
