<script lang="ts">
  // One day column of the Line (DESIGN §5.9–5.12, §8.6): sleep pattern, free gaps, blocks in lanes, pins for anything
  // shorter than 22px, the plan's course brackets (only where the day departed from it), skipped brackets / slips,
  // the now needle, and — while something is dragged over it — the 15-minute guides, the landing shadow and the
  // lifted card clipped to this column. A drop target with id `day:<date>`.
  import type { DayBlock, DayModel } from '../../logic/day';
  import type { Gap } from '../../logic/gaps';
  import type { Move } from '../../logic/reflow';
  import type { Lens, MItem, PlanSnapshotItem } from '../../types';
  import { dropTarget, type DropTargetSpec } from '../../dnd.svelte';
  import { layoutColumn, stackPins } from '../../logic/layout';
  import { energySteps, type Curve } from '../../logic/energy';
  import { AREA_LABEL } from '../../logic/areas';
  import { fmtDrift, fmtDur, fmtMoney, fmtRange, hm, weekdayLong } from '../../logic/time';
  import { gapLabel, keepsFull, reliefWave, type ColumnLanding } from './geometry';
  import Block from './Block.svelte';

  let {
    date, model, blocks, from, to, pxPerMin, mode, lens, selection, nowMin, sleep, plan = [], showGaps = true, showBrackets = true,
    moneyPins = [], focusSpans = [], landing = null, heldId = null, reflowMoves = [], reflowArrivals = [], spillNote = null, freshId = null,
    curve = null, dropSpec, resizeTip = null, canDrag, onselect, onresize, ongap, onpins,
  }: {
    date: string;
    model: DayModel;
    /** the blocks to draw (Show filter and live resize already applied) */
    blocks: DayBlock[];
    from: number;
    to: number;
    pxPerMin: number;
    mode: 'days' | 'day' | 'phone';
    lens: Lens;
    selection: string | null;
    nowMin: number;
    sleep: { wakeEnd: number; bedStart: number };
    /** Show: Plan — the snapshot as dotted course outlines */
    plan?: PlanSnapshotItem[];
    showGaps?: boolean;
    showBrackets?: boolean;
    moneyPins?: MItem[];
    focusSpans?: { start: number; end: number }[];
    landing?: ColumnLanding | null;
    heldId?: string | null;
    reflowMoves?: Move[];
    reflowArrivals?: Move[];
    spillNote?: string | null;
    freshId?: string | null;
    /** Day zoom: the 24px relief band at the column's left edge */
    curve?: Curve | null;
    dropSpec: DropTargetSpec;
    resizeTip?: { min: number; text: string } | null;
    canDrag: (b: DayBlock) => boolean;
    onselect: (id: string) => void;
    onresize: (b: DayBlock, edge: 'start' | 'end', e: PointerEvent) => void;
    ongap: (g: Gap, el: HTMLElement) => void;
    onpins: (ids: string[], el: HTMLElement) => void;
  } = $props();

  let el: HTMLDivElement | undefined = $state();
  let width = $state(150);
  const y = (m: number) => (m - from) * pxPerMin;
  const H = $derived((to - from) * pxPerMin);

  // horizontal geometry: rail lane on the left (brackets), blocks in lanes, the Day zoom slip lane on the right
  const band = $derived(mode === 'day' && curve ? 24 : 0);
  const rail = $derived(band + 12);
  const rightIn = $derived(mode === 'phone' ? 16 : 4);
  const slipped = $derived(blocks.filter((b) => b.state === 'skipped'));
  const slipLane = $derived(mode !== 'days' && slipped.length > 0);
  // Day zoom always keeps the 32% right lane (slips, notes): a block never spans the whole sheet like a generic calendar
  const areaW = $derived(slipLane || mode === 'day' ? `68% - ${rail}px` : `100% - ${rail + rightIn}px`);
  const boxes = $derived(blocks.filter((b) => !(b.state === 'skipped' && (mode !== 'days' || !plan.length))));
  // the running block owns its extent: free gaps are clipped away from it (a gap label never shows through it)
  const openGaps = $derived.by((): Gap[] => {
    const runs = blocks.filter((b) => b.state === 'running');
    if (!runs.length) return model.gaps;
    return model.gaps.flatMap((g) => {
      let parts = [{ start: g.start, end: g.end }];
      for (const r of runs) parts = parts.flatMap((p) => (r.end <= p.start || r.start >= p.end ? [p] : [{ start: p.start, end: r.start }, { start: r.end, end: p.end }].filter((q) => q.end - q.start >= 30)));
      return parts.map((p) => ({ ...g, start: p.start, end: p.end, min: p.end - p.start }));
    });
  });
  const lay = $derived(layoutColumn(boxes.map((b) => ({ id: b.item.id, start: b.start, end: b.end })), { origin: from, pxPerMin, minBoxPx: 22 }));
  const byId = $derived(new Map(boxes.map((b) => [b.item.id, b])));
  const pins = $derived(lay.filter((l) => l.pin));
  const pinLabels = $derived(stackPins(pins.map((p) => ({ id: p.id, y: p.top })), { gapPx: 16, windowPx: 48, maxGroup: 3 }));
  const labelled = $derived(width >= 90);
  // Show: Plan — the snapshot laid out like live blocks: lanes, and a pin below 22px with the same label stacking
  const planLay = $derived(layoutColumn(plan.map((p) => ({ id: p.itemId, start: p.start, end: p.end })), { origin: from, pxPerMin, minBoxPx: 22 }));
  const planById = $derived(new Map(plan.map((p) => [p.itemId, p])));
  const planPins = $derived(stackPins(planLay.filter((l) => l.pin).map((l) => ({ id: l.id, y: l.top })), { gapPx: 16, windowPx: 48, maxGroup: 3 }));
  // blocks stand 2px apart in time (glass needs air between neighbours): the drawn box is 2px shorter than its slot
  const boxStyle = (lane: number, lanes: number, top: number, h: number) =>
    `top:${top}px;height:${h >= 16 ? h - 2 : h}px;left:calc(${rail}px + (${areaW}) * ${lane} / ${lanes});width:calc((${areaW}) / ${lanes} - ${lanes > 1 ? 2 : 0}px)`;
  const moving = $derived(new Set(reflowMoves.map((m) => m.id)));
  const brackets = $derived(showBrackets ? blocks.filter((b) => b.bracket && b.state !== 'skipped') : []);
  const added = $derived(showBrackets ? blocks.filter((b) => b.added && !b.bracket && b.item.area !== 'buffer') : []);
  // the hour grid (GLASS.md §9.7): a hairline at every hour, every other hour on a faint fill
  const hourMarks = $derived(Array.from({ length: Math.max(0, Math.ceil(to / 60) - Math.floor(from / 60) + 1) }, (_, k) => (Math.floor(from / 60) + k) * 60).filter((h) => h > from && h < to));
  // while a Reflow preview is open on this day its proposed blocks own the free time
  const previewing = $derived(reflowMoves.length > 0 || reflowArrivals.length > 0);
  const relief = $derived(curve ? energySteps(curve, from, to) : []);
  // the Day band's energy wave: level → x (4.5–22.5px), the fill closes back to the column's left edge
  const bandWave = $derived(reliefWave(relief, y, (lv) => 4.5 + (lv - 1) * 4.5, 0));
  const uid = $props.id();
  const landH = $derived(landing ? Math.max(14, landing.dur * pxPerMin) : 0);
  const cardTop = $derived(landing ? (landing.cardY ?? y(landing.shownStart)) : 0);

  $effect(() => {
    if (!el) return;
    const node = el;
    const ro = new ResizeObserver(() => { width = node.clientWidth; });
    ro.observe(node);
    return () => ro.disconnect();
  });
  const pinItem = (id: string) => byId.get(id);
  // a pin label sits centred on its line; when a box ends just above the line (its meta line would be covered) and
  // there is room below, the label drops under the line instead
  const boxSpans = $derived(lay.filter((l) => !l.pin).map((l) => ({ top: l.top, bottom: l.top + l.height })));
  // labels within 16px of each other form a stack (§5.12): centred on their lines, 16px apart with ink-4 leaders. A
  // lone pin's label drops just under its line when a box ends just above it.
  const dropOf = $derived.by(() => {
    const m = new Map<string, boolean>();
    const groups: (typeof pinLabels)[] = [];
    for (const pl of pinLabels) {
      const g = groups[groups.length - 1];
      if (g && pl.labelY - g[g.length - 1]!.labelY <= 16) g.push(pl); else groups.push([pl]);
    }
    for (const g of groups) {
      const pl = g[0]!;
      const coversAbove = boxSpans.some((b) => b.top < pl.labelY && b.bottom > pl.labelY - 8);
      // only a lone label drops: in a stack the next pin's line would cross a dropped label
      const roomBelow = !boxSpans.some((b) => b.top >= pl.labelY && b.top < pl.labelY + 15);
      for (const x of g) m.set(x.ids.join(), g.length === 1 && coversAbove && roomBelow);
    }
    return m;
  });
  const labelTop = (key: string, labelY: number, lineY: number): number => (dropOf.get(key) ? labelY - lineY + 1 : labelY - lineY - 7);
</script>

<div
  class="lb-col"
  class:lb-today={model.isToday}
  class:lb-over-drop={!!landing}
  class:lb-col-ph={mode === 'phone'}
  bind:this={el}
  style="height:{H}px"
  role="group"
  aria-label="{weekdayLong(date)} {Number(date.slice(8, 10))}, {blocks.length} {blocks.length === 1 ? 'item' : 'items'}"
  data-date={date}
  use:dropTarget={dropSpec}
>
  <!-- sleep pattern: bedtime to wake -->
  {#if sleep.wakeEnd > from}<i class="lb-sleep" style="top:0;height:{y(Math.min(sleep.wakeEnd, to))}px" aria-hidden="true"></i>{/if}
  {#if sleep.bedStart < to}<i class="lb-sleep" style="top:{y(Math.max(sleep.bedStart, from))}px;bottom:0" aria-hidden="true"></i>{/if}

  {#if band}
    <svg class="lb-band" width="24" height={H} aria-hidden="true">
      <!-- the energy as a soft glowing wave (GLASS.md §10.4): level → width, warm wave fill, a glowing crest -->
      <defs>
        <linearGradient id="{uid}-bw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--lb-wave-2)" /><stop offset="1" style="stop-color:var(--lb-wave-1)" /></linearGradient>
      </defs>
      {#if bandWave.fill}
        <path class="lb-bw" d={bandWave.fill} style="fill:url(#{uid}-bw)" />
        <path class="lb-bw-crest" d={bandWave.crest} />
      {/if}
      <line x1="23.5" x2="23.5" y1="0" y2={H} style="stroke:var(--lb-rule-2)" />
    </svg>
  {/if}

  {#if lens === 'body'}
    {#each blocks.filter((b) => b.item.sourceKind === 'routine' || b.item.sourceKind === 'habit') as b (b.item.id)}
      <i class="lb-habit" style="left:{band}px;top:{y(b.start)}px;height:{Math.max(4, (b.end - b.start) * pxPerMin)}px" aria-hidden="true"></i>
    {/each}
  {/if}

  {#each hourMarks as h (h)}
    {#if (h / 60) % 2 === 1}<i class="lb-hband" style="top:{y(h)}px;height:{60 * pxPerMin}px" aria-hidden="true"></i>{/if}
    <i class="lb-cross" style="top:{y(h)}px" aria-hidden="true"></i>
  {/each}

  {#if landing}<i class="lb-guides" style="background-image:repeating-linear-gradient(180deg, var(--lb-rule-2) 0 1px, transparent 1px {15 * pxPerMin}px);background-position:0 {(((-from) % 15) + 15) % 15 * pxPerMin}px" aria-hidden="true"></i>{/if}

  <!-- free gaps (today and later, ≥ 30m inside the waking window) -->
  {#if showGaps && !previewing}
    {#each openGaps as g (g.start)}
      {@const h = (g.end - g.start) * pxPerMin}
      {#if h >= 14 && g.start >= from && g.end <= to}
        <button type="button" class="lb-gap" style="top:{y(g.start) + 4}px;height:{h - 8}px;left:calc({rail}px + 4px);width:calc({areaW} - 8px)"
          aria-label="{gapLabel(g.min)}, {fmtRange(g.start, g.end, true)}. Show Shelf items that fit" onclick={(e) => ongap(g, e.currentTarget)}>
          {#if h >= 26}<span>{gapLabel(g.min)}</span>{/if}
        </button>
      {/if}
    {/each}
  {/if}

  <!-- Show: Plan — every snapshot item as a dotted course outline -->
  {#each planLay.filter((l) => !l.pin) as l (l.id)}
    {@const p = planById.get(l.id)!}
    <div class="lb-ghost-plan" style={boxStyle(l.lane, l.lanes, l.top, l.height)} aria-hidden="true">
      <span class="lb-gp-ttl">{p.title}</span>{#if l.height >= 36}<span class="lb-gp-m">Plan {fmtRange(p.start, p.end)}</span>{/if}
    </div>
  {/each}
  {#each planPins as pl (pl.ids.join())}
    {@const p = planById.get(pl.ids[0]!)}
    {#if p}
      <div class="lb-ghost-pin" style="top:{pl.y}px;left:{rail}px;width:calc({areaW})" aria-hidden="true">
        {#if pl.labelY !== pl.y}<i class="lb-pin-lead" style="height:{pl.labelY - pl.y}px"></i>{/if}
        {#if labelled}<span class="lb-pin-label" style="top:{pl.labelY - pl.y - 7}px">{pl.collapsed ? `${hm(p.start)} +${pl.ids.length} short items` : `${hm(p.start)} ${p.title}`}</span>{/if}
      </div>
    {/if}
  {/each}

  <!-- course brackets: the plan, drawn once and only where the lived day departed from it (§5.9) -->
  {#each brackets as b (b.item.id)}
    <i class="lb-bracket" style="left:{band + 3}px;top:{y(b.bracket!.start)}px;height:{Math.max(2, (b.bracket!.end - b.bracket!.start) * pxPerMin)}px" aria-hidden="true"></i>
  {/each}
  {#each added as b (b.item.id)}<i class="lb-new" style="left:{band + 3}px;top:{y(b.start)}px" aria-hidden="true"></i>{/each}

  <!-- skipped: a dotted ink-4 bracket in the margin (Days) or a slip in the right lane (Day, phone) -->
  {#each slipped as b (b.item.id)}
    {#if mode === 'days'}
      <i class="lb-skipbr" style="left:{band + 3}px;top:{y(b.start)}px;height:{(b.end - b.start) * pxPerMin}px" aria-hidden="true"></i>
    {:else}
      <button type="button" class="lb-slip" class:lb-sel={selection === b.item.id} style="top:{y(b.start)}px;min-height:22px;height:{(b.end - b.start) * pxPerMin}px"
        data-item-id={b.item.id} aria-label="{b.item.title}, {fmtRange(b.start, b.end, true)}, skipped" onclick={() => onselect(b.item.id)}>
        <span>{b.item.title}</span><span class="lb-slip-m">Skipped · {fmtRange(b.start, b.end)}</span>
      </button>
      {#if showBrackets}<i class="lb-bracket" style="left:{band + 3}px;top:{y(b.start)}px;height:{(b.end - b.start) * pxPerMin}px" aria-hidden="true"></i>{/if}
    {/if}
  {/each}

  <!-- boxes -->
  {#each lay.filter((l) => !l.pin) as l (l.id)}
    {@const b = byId.get(l.id)!}
    <Block {b} style={boxStyle(l.lane, l.lanes, l.top, l.height)} height={l.height} selected={selection === l.id}
      recede={!keepsFull(lens, b.item, b.end - b.start)} {nowMin} past={b.end <= nowMin || model.isPast} {mode}
      held={heldId === l.id} fresh={freshId === l.id} reflowFrom={moving.has(l.id)} canDrag={canDrag(b)} canResize={canDrag(b) && mode !== 'phone'}
      {pxPerMin} {onselect} {onresize} />
  {/each}

  <!-- pins: anything shorter than a readable box (§5.12) -->
  {#each pinLabels as pl (pl.ids.join())}
    {#if pl.collapsed}
      <button type="button" class="lb-pin lb-pin-many" style="top:{pl.y}px;left:{rail}px;width:calc({areaW})" aria-label="{hm(pinItem(pl.ids[0]!)?.start ?? 0)}, {pl.ids.length} short items"
        onclick={(e) => onpins(pl.ids, e.currentTarget)}>
        <i class="lb-pin-line"></i><i class="lb-pin-sq"></i>
        {#if labelled}<span class="lb-pin-label" style="top:{pl.labelY - pl.y - 7}px">{hm(pinItem(pl.ids[0]!)?.start ?? 0)} +{pl.ids.length} short items</span>{/if}
      </button>
    {:else}
      {@const b = pinItem(pl.ids[0]!)}
      {#if b}
        <button type="button" class="lb-pin lb-a-{b.item.area}" class:lb-pin-lived={b.state === 'lived' || b.state === 'running'} class:lb-pin-skip={b.state === 'skipped' || b.state === 'missed'}
          class:lb-sel={selection === b.item.id} class:lb-recede={!keepsFull(lens, b.item, b.end - b.start)}
          style="top:{pl.y}px;left:{rail}px;width:calc({areaW})" data-item-id={b.item.id} title="{hm(b.start)} {b.item.title}"
          aria-label="{b.item.title}, {b.item.end === null || b.item.end <= b.item.start! ? hm(b.start) : fmtRange(b.start, b.end, true)}, {b.state.replace('ahead-', '')}" onclick={() => onselect(b.item.id)}>
          <i class="lb-pin-line"></i><i class="lb-pin-sq"></i>
          {#if labelled}
            {#if pl.labelY !== pl.y}<i class="lb-pin-lead" style="height:{pl.labelY - pl.y + (dropOf.get(pl.ids.join()) ? 8 : 0)}px"></i>{/if}
            <span class="lb-pin-label" style="top:{labelTop(pl.ids.join(), pl.labelY, pl.y)}px">{hm(b.start)} {b.item.title}{b.item.end !== null && b.item.end > b.item.start! ? ` · ${fmtDur(b.end - b.start)}` : ''}</span>
          {/if}
        </button>
      {/if}
    {/if}
  {/each}

  <!-- Money lens: bills and paydays as pins (they have no time; drawn at the top of the column, above the morning) -->
  {#each moneyPins as m, i (m.id)}
    <div class="lb-pin lb-a-money lb-pin-money" style="top:{y(from) + 10 + i * 18}px;left:{rail}px;width:calc({areaW})" role="note"
      aria-label="{m.direction === 'in' ? 'Payday' : 'Bill'} {m.title} {fmtMoney(m.amountMinor ?? 0, m.currency, m.direction === 'in' ? 'in' : 'out')}">
      <i class="lb-pin-line"></i>
      {#if labelled}<span class="lb-pin-label" style="top:-7px">{m.direction === 'in' ? '▲' : '▼'} {m.title} {fmtMoney(m.amountMinor ?? 0, m.currency, m.direction === 'in' ? 'in' : 'out')}</span>{/if}
    </div>
  {/each}

  <!-- Focus lens: focus sessions as 2px ink ticks every 25m -->
  {#each focusSpans as f, i (i)}
    {#each Array.from({ length: Math.max(1, Math.floor((f.end - f.start) / 25)) }, (_, k) => f.start + k * 25) as t (t)}
      <i class="lb-ftick" style="top:{y(t)}px;right:{rightIn + 2}px" aria-hidden="true"></i>
    {/each}
  {/each}

  <!-- Reflow preview: proposed positions with a course leader from the original (§5.20) -->
  {#each reflowArrivals as m (m.id)}
    {@const same = m.from.date === m.to.date}
    {#if same}
      <i class="lb-leader" style="left:calc({rail}px + 10px);top:{y(Math.min(m.from.start, m.to.start)) + 6}px;height:{Math.abs(y(m.to.start) - y(m.from.start))}px" aria-hidden="true"></i>
    {/if}
    <div class="lb-preview" style="top:{y(m.to.start)}px;height:{Math.max(22, (m.to.end - m.to.start) * pxPerMin)}px;left:calc({rail}px);width:calc({areaW})" role="note"
      aria-label="{m.title}: proposed {fmtRange(m.to.start, m.to.end, true)}">
      <span class="lb-pv-t">{m.title}</span>
      {#if same}<span class="lb-pv-chip">{fmtDrift(m.to.start - m.from.start)}m</span>{:else}<span class="lb-pv-chip">from {weekdayLong(m.from.date).slice(0, 3)}</span>{/if}
    </div>
  {/each}

  <!-- now needle: 1.5px course on today, 1px dotted on the other visible days -->
  {#if nowMin >= from && nowMin <= to}
    <i class="lb-now" class:lb-now-today={model.isToday} style="top:{y(nowMin)}px" aria-hidden="true"></i>
    {#if model.isToday}<i class="lb-now-mark" class:lb-now-dot={mode === 'days'} style="top:{y(nowMin)}px;width:{rail}px" aria-hidden="true"></i>{/if}
  {/if}

  <!-- dragging: landing shadow + lifted card (clipped to this column by its overflow) -->
  {#if landing}
    <div class="lb-landing" class:lb-landing-over={!!landing.overlap}
      style="top:{y(landing.shownStart)}px;height:{landH}px;left:calc({rail}px);width:calc({areaW})" aria-hidden="true">
      <span class="lb-land-t">{landing.overlap ? `Overlaps ${landing.overlap.title} · lands ${hm(landing.start)}` : fmtRange(landing.start, landing.end)}</span>
    </div>
    {#if landing.low}
      <span class="lb-lowe" style="top:{y(landing.shownStart) + landH + 3}px;left:calc({rail}px + 4px)"><i></i>Low energy slot</span>
    {/if}
    <div class="lb-lifted lb-a-{landing.area}" style="top:{cardTop}px;left:{rail - 2}px;width:calc({areaW} + 2px)" aria-hidden="true">
      <span class="lb-lf-t">{landing.title}</span>
      <span class="lb-lf-s">{fmtDur(landing.dur)} · {AREA_LABEL[landing.area]} · {landing.from === 'shelf' ? 'from Shelf' : 'moving'}</span>
    </div>
  {/if}

  {#if resizeTip}<span class="lb-rtip" style="top:{y(resizeTip.min) - 9}px">{resizeTip.text}</span>{/if}

  {#if spillNote}<span class="lb-spill">{spillNote}</span>{/if}
</div>

<style>
  /* A day column (GLASS.md §9.7): clear glass on the Line frame, a hairline between days, the hour grid in hairlines
     with every other hour on a faint fill. Today wears a soft accent wash. Nothing in a column is blurred. */
  /* overflow: clip (not hidden): a clipped column is not a scroll container, so a Day-zoom block title can stick to the grid
     under the day header (Block.svelte) instead of sticking inside the column */
  .lb-col { position: relative; overflow: hidden; overflow: clip; border-left: 1px solid var(--lb-rule-2); background: transparent; min-width: 0; }
  .lb-today::before {
    content: ''; position: absolute; inset: 0; z-index: 0; pointer-events: none;
    background: linear-gradient(180deg, var(--lb-accent-t), var(--lb-accent-t) 40%, transparent); opacity: .7;
  }
  .lb-col-ph { border-left: 0; }
  .lb-sleep { position: absolute; left: 0; right: 0; z-index: 1; background: var(--lb-sleep); pointer-events: none; }
  .lb-band { position: absolute; left: 0; top: 0; z-index: 1; display: block; overflow: visible; }
  .lb-bw { animation: lb-bw-in var(--lb-d-print) var(--lb-ease-out) both; }
  .lb-bw-crest {
    fill: none; stroke: var(--lb-wave-line); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round;
    filter: drop-shadow(0 0 3px var(--lb-wave-glow)); animation: lb-bw-in var(--lb-d-print) var(--lb-ease-out) both;
  }
  @keyframes lb-bw-in { from { opacity: 0; } to { opacity: 1; } }
  .lb-habit { position: absolute; width: 4px; z-index: 1; border-radius: var(--lb-r-pill); background: var(--lb-a-body-p); }
  .lb-hband { position: absolute; left: 0; right: 0; z-index: 0; background: var(--lb-fill-1); pointer-events: none; }
  /* night: the hour stripes and the column are lifted glass, never a near-black band (white .04 stripes on glass-2) */
  @media (prefers-color-scheme: dark) {
    .lb-col { background: var(--lb-glass-2); }
    .lb-hband { background: var(--lb-stripe); }
  }
  .lb-cross { position: absolute; left: 0; right: 0; height: 1px; margin-top: -0.5px; z-index: 1; background: var(--lb-rule-2); pointer-events: none; }
  .lb-guides { position: absolute; inset: 0; z-index: 1; pointer-events: none; }

  /* a free gap: a soft neutral well with a centred label; hover invites a click (Shelf items that fit) */
  .lb-gap {
    position: absolute; z-index: 1; display: grid; place-items: center; margin: 0; padding: 0; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-sm); background: var(--lb-fill-1); box-shadow: none; cursor: pointer;
    font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-gap:hover, .lb-gap:focus-visible { background: var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p), 0 6px 16px -10px var(--lb-accent-glow); color: var(--lb-accent-ink); }
  .lb-gap:active { transform: scale(var(--lb-press)); }
  .lb-gap span { padding: 0 4px; white-space: nowrap; }
  .lb-over-drop .lb-gap { pointer-events: none; }

  /* course = the plan (§2.3): a rounded course bar with a soft glow where the lived day left the plan */
  .lb-bracket { position: absolute; z-index: 3; width: 3px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); pointer-events: none; }
  .lb-new { position: absolute; z-index: 3; width: 7px; height: 7px; margin: -3px 0 0 -2px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 0 2px var(--lb-course-t); pointer-events: none; }
  .lb-skipbr { position: absolute; z-index: 3; width: 0; border-left: 2px dotted var(--lb-ink-4); pointer-events: none; }
  .lb-ghost-plan {
    position: absolute; z-index: 2; box-sizing: border-box; display: flex; flex-direction: column; gap: 1px; padding: 4px 7px 4px 9px;
    border: 1px dashed var(--lb-course); border-radius: var(--lb-r-sm); background: var(--lb-gloss), var(--lb-glass-2); pointer-events: none; overflow: hidden;
  }
  .lb-gp-ttl { font: 600 12px/1.25 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-gp-m { font: 500 11px/1.25 var(--lb-f-ui); color: var(--lb-course); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-col-ph .lb-gp-m, .lb-col-ph .lb-gp-ttl { font-size: 12.5px; }
  .lb-ghost-pin { position: absolute; z-index: 3; height: 0; border-top: 1.5px dashed var(--lb-course); pointer-events: none; }
  .lb-ghost-pin .lb-pin-label { color: var(--lb-ink-2); }
  .lb-slip {
    position: absolute; z-index: 2; right: 4px; width: calc(32% - 8px); box-sizing: border-box; display: flex; flex-direction: column; gap: 1px;
    margin: 0; padding: 4px 8px; border: 1px dotted var(--lb-ink-4); border-radius: var(--lb-r-sm); background: transparent; box-shadow: none; cursor: pointer;
    text-align: left; color: var(--lb-ink-3); font: 500 var(--lb-t-row) var(--lb-f-ui); overflow: hidden;
    transition: background-color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-slip:hover { background: var(--lb-fill-1); }
  .lb-slip span:first-child { text-decoration: line-through; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-slip-m { font: 400 var(--lb-t-meta) var(--lb-f-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-slip.lb-sel { outline: 2px solid var(--lb-focus); outline-offset: 1px; box-shadow: var(--lb-sh-lift); }

  /* pins: anything too short for a box — a rounded area line with a glass dot and a small glass label */
  .lb-pin { position: absolute; z-index: 3; height: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; cursor: pointer; text-align: left; overflow: visible; }
  .lb-pin::before { content: ''; position: absolute; left: 0; right: 0; top: -6px; height: 12px; }
  .lb-pin-line { position: absolute; left: 0; right: 0; top: -1px; height: 2px; border-radius: var(--lb-r-pill); background: var(--a, var(--lb-ink-3)); opacity: .7; }
  .lb-pin-sq {
    position: absolute; left: -1px; top: -4px; width: 8px; height: 8px; box-sizing: border-box; border-radius: 50%;
    background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1.5px var(--a, var(--lb-ink-3));
  }
  .lb-pin-lived .lb-pin-sq { background: var(--a); }
  .lb-pin-skip .lb-pin-line { background: var(--lb-ink-4); }
  .lb-pin-skip .lb-pin-label { text-decoration: line-through; color: var(--lb-ink-3); }
  .lb-pin.lb-recede.lb-recede { --a: var(--lb-ink-4); }
  .lb-pin-lead { position: absolute; left: 10px; top: 0; width: 1px; background: var(--lb-ink-4); }
  .lb-pin-label {
    position: absolute; left: 10px; max-width: calc(100% - 12px); padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    /* solid glass: a translucent label would let the pin line strike through its text at night */
    background: var(--lb-glass-solid); box-shadow: inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink);
    font: 500 var(--lb-t-meta) var(--lb-f-ui); line-height: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .lb-pin:hover .lb-pin-label { box-shadow: inset 0 0 0 1px var(--ae, var(--lb-edge-3)), var(--lb-sh-1); }
  .lb-pin.lb-sel .lb-pin-label { outline: 2px solid var(--lb-focus); outline-offset: 1px; }
  .lb-pin-money { cursor: default; }
  .lb-pin-money .lb-pin-label { color: var(--lb-a-money); font-weight: 600; }
  .lb-ftick { position: absolute; z-index: 4; width: 8px; height: 2px; border-radius: var(--lb-r-pill); background: var(--lb-ink-2); pointer-events: none; }

  /* Reflow preview: the proposed place, a course-tinted card with a dashed course rim (§5.9) */
  .lb-preview {
    position: absolute; z-index: 4; box-sizing: border-box; padding: 4px 7px 4px 9px; overflow: hidden;
    border: 1px dashed var(--lb-course); border-radius: var(--lb-r-sm); color: var(--lb-ink-2);
    background: var(--lb-course-t); box-shadow: 0 6px 16px -8px var(--lb-course-glow);
    animation: lb-pv-in var(--lb-d-panel) var(--lb-ease-out);
  }
  @keyframes lb-pv-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  .lb-pv-t { display: block; font: 600 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 44px; }
  .lb-pv-chip {
    position: absolute; top: 4px; right: 4px; height: 16px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-thumb); color: var(--lb-course); font: 650 10.5px/16px var(--lb-f-ui);
  }
  .lb-leader { position: absolute; z-index: 4; width: 2px; margin-left: -0.5px; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); pointer-events: none; }

  /* now (course = now). The needle runs UNDER the blocks (it never strikes a title through); on today a short course
     mark stays on top in the rail, so where now is reads even across a block */
  .lb-now {
    position: absolute; left: 0; right: 0; z-index: 1; height: 0; border-top: 1px dashed var(--lb-course); opacity: .45; pointer-events: none;
    transition: top var(--lb-d-needle) var(--lb-ease-spring);
  }
  .lb-now-today { height: 2px; margin-top: -1px; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); opacity: 1; }
  .lb-now-mark {
    position: absolute; left: 0; z-index: 6; height: 3px; margin-top: -1.5px; border-radius: 0 var(--lb-r-pill) var(--lb-r-pill) 0;
    background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); pointer-events: none; transition: top var(--lb-d-needle) var(--lb-ease-spring);
  }
  /* Days: the now dot at the rail's end of today's column, course ringed in course tint (GLASS.md §6 now needle); Day
     and phone already carry it on the gutter edge beside the now pill */
  .lb-now-dot::after {
    content: ''; position: absolute; right: -4px; top: 50%; width: 9px; height: 9px; margin-top: -4.5px; box-sizing: border-box; border-radius: 50%;
    background: var(--lb-course); box-shadow: 0 0 0 3px var(--lb-course-t), 0 0 10px var(--lb-course-glow);
  }

  /* dragging: the landing shadow (course = where it lands) and the lifted card (§6 dragging) */
  .lb-landing {
    position: absolute; z-index: 5; box-sizing: border-box; border-radius: var(--lb-r-sm); pointer-events: none;
    background: var(--lb-course-t); box-shadow: inset 0 0 0 1.5px var(--lb-course), 0 0 0 3px var(--lb-course-t);
    transition: top var(--lb-d-snap) var(--lb-ease);
  }
  .lb-landing-over { background: transparent; box-shadow: none; border: 1px dotted var(--lb-ink-3); }
  .lb-land-t {
    position: absolute; top: 3px; right: 4px; max-width: calc(100% - 8px); height: 16px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-thumb); color: var(--lb-course); font: 650 10.5px/16px var(--lb-f-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .lb-landing-over .lb-land-t { color: var(--lb-ink-2); }
  .lb-lowe {
    position: absolute; z-index: 5; display: inline-flex; align-items: center; gap: 5px; height: 18px; padding: 0 7px 0 5px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1); color: var(--lb-ink-2); font: 500 var(--lb-t-meta) var(--lb-f-ui); pointer-events: none;
  }
  .lb-lowe i { width: 10px; height: 4px; border-radius: var(--lb-r-pill); background: var(--lb-relief-5); box-shadow: inset 0 0 0 1px var(--lb-relief-edge); }
  .lb-lifted {
    position: absolute; z-index: 20; box-sizing: border-box; display: grid; gap: 2px; padding: 5px 9px 6px 12px; pointer-events: none; border-radius: var(--lb-r-sm);
    background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink);
    box-shadow: inset 3px 0 0 var(--a), inset 0 0 0 1px var(--ae), var(--lb-hi-soft), var(--lb-sh-lift), 0 10px 26px -8px var(--ag);
    transform: rotate(-1.5deg) scale(1.02);
  }
  .lb-lf-t { font: 600 var(--lb-t-row) var(--lb-f-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-lf-s { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (prefers-reduced-motion: reduce) { .lb-lifted { transform: none; } }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-lifted { transform: none; }

  .lb-rtip {
    position: absolute; right: 6px; z-index: 9; height: 18px; padding: 0 7px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-ink); color: var(--lb-on-ink); font: 600 var(--lb-t-meta) var(--lb-f-ui); line-height: 18px; box-shadow: var(--lb-sh-1); pointer-events: none;
  }
  .lb-spill {
    position: absolute; left: 8px; right: 6px; bottom: 6px; z-index: 4; padding: 2px 8px; border-radius: var(--lb-r-pill);
    background: var(--lb-course-t); color: var(--lb-course); font: 500 var(--lb-t-meta) var(--lb-f-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
</style>
