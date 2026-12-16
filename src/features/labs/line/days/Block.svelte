<script lang="ts">
  // A block on the time grid (DESIGN §5.9, GLASS.md §6): tinted glass, never blurred; state is carried by fill and rim.
  //  lived (--ap tint + area edge) · pressed (closed day, --at) · ahead fixed (white glass, area rim + 3px edge) · ahead
  //  flexible (--at, dashed rim) · buffer (neutral well, dotted) · running (lived part filled to now, area ring and a
  //  breathing glow) · missed / skipped (dotted ink-4) · reflow original (dotted, 35% text). Selected adds the focus
  //  outline, the lift shadow and resize handles.
  // A <button>: Enter/click selects it (Inspector); arrow keys / [ ] are page keys (DaysView).
  import type { DayBlock } from '../../logic/day';
  import { draggable, type DragPayload } from '../../dnd.svelte';
  import { fmtDur, fmtRange, hm } from '../../logic/time';
  import { blockAria, driftChip } from './geometry';

  let {
    b, style, height, selected = false, recede = false, nowMin, past = false, mode, held = false, fresh = false, reflowFrom = false,
    canDrag = false, canResize = false, pxPerMin, onselect, onresize,
  }: {
    b: DayBlock;
    /** top / left / width / height in px or calc() */
    style: string;
    height: number;
    selected?: boolean;
    /** a lens other than its own: lived → pressed, ahead → ink-4 outline */
    recede?: boolean;
    nowMin: number;
    /** the block ended before now (lived buffers use the deeper well) */
    past?: boolean;
    mode: 'days' | 'day' | 'phone';
    /** being dragged elsewhere: drawn as the held placeholder */
    held?: boolean;
    /** just placed: fades in from 60% (§8.6 step 8) */
    fresh?: boolean;
    /** a Reflow preview is moving it: original position, dotted */
    reflowFrom?: boolean;
    canDrag?: boolean;
    canResize?: boolean;
    pxPerMin: number;
    onselect: (id: string) => void;
    onresize: (b: DayBlock, edge: 'start' | 'end', e: PointerEvent) => void;
  } = $props();

  const it = $derived(b.item);
  const chip = $derived(driftChip(b));
  const dur = $derived(b.end - b.start);
  const inline = $derived(height < 36 && mode !== 'days');
  // title 17 + meta 15 + padding: under ~40px a Days block would clip its time line, so it shows the title only
  const showMeta = $derived(height >= (mode === 'days' ? 40 : 36) || inline);
  const meta = $derived(b.state === 'running'
    ? `${it.context ? `${it.context} · ` : ''}${hm(b.lived?.start ?? b.start)}–now`
    : b.state === 'missed' ? `No record · ${fmtRange(b.start, b.end)}`
    : `${it.context && !inline ? `${it.context} · ` : ''}${fmtRange(b.start, b.end)}`);
  const livedPx = $derived(b.state === 'running' ? Math.max(0, Math.min(height, (nowMin - b.start) * pxPerMin)) : 0);
  const leftMin = $derived(Math.max(0, b.end - nowMin));
  // the live status is its own line under the title and the time (never drawn over them): a fixed header row, then status
  const showLeft = $derived(b.state === 'running' && showMeta && !inline && height >= (mode === 'days' ? 58 : 62));
  const onInk = $derived(!recede && !b.pressed && (b.state === 'lived' || (b.state === 'running' && livedPx >= 30)));
  let grabMin = 0;
  const payload = (): DragPayload => ({
    kind: 'item', itemId: it.id, title: it.title, area: it.area, durationMin: dur, grabOffsetMin: grabMin,
    from: { date: it.date, start: b.start, end: b.end },
  });
  function down(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    grabMin = Math.max(0, Math.round((e.clientY - r.top) / pxPerMin));
  }
  /** Draggable only when the block can move: a disabled draggable still sets touch-action: none, which would stop the
   *  phone grid from scrolling under a finger. */
  function dragIf(node: HTMLElement, on: boolean) {
    let h: ReturnType<typeof draggable> | null = null;
    const set = (v: boolean) => {
      if (v && !h) h = draggable(node, { payload });
      else if (!v && h) { h.destroy(); h = null; node.style.touchAction = ''; }
    };
    set(on);
    return { update: set, destroy: () => h?.destroy() };
  }
</script>

<button
  type="button"
  class="lb-block lb-a-{it.area} lb-st-{b.state}"
  class:lb-pressed={b.pressed}
  class:lb-recede={recede}
  class:lb-sel={selected}
  class:lb-held={held}
  class:lb-fresh={fresh}
  class:lb-rf-from={reflowFrom}
  class:lb-past={past}
  class:lb-oni={onInk}
  class:lb-inline={inline}
  class:lb-grab={canDrag}
  class:lb-m-day={mode === 'day'}
  class:lb-dr={!!chip}
  {style}
  data-id={it.id}
  data-item-id={it.id}
  aria-label={blockAria(b, nowMin)}
  aria-pressed={selected}
  onpointerdown={down}
  onclick={() => onselect(it.id)}
  use:dragIf={canDrag}
>
  {#if b.state === 'running'}<i class="lb-fill" style="height:{livedPx}px" aria-hidden="true"></i>{/if}
  <span class="lb-bt">
    <span class="lb-ttl">{it.title}</span>
    {#if showMeta}<span class="lb-meta">{meta}</span>{/if}
    {#if showLeft}<span class="lb-left">{fmtDur(leftMin)} left · {b.overrun ? 'running over' : 'on course'}</span>{/if}
  </span>
  {#if chip}<span class="lb-drift">{chip}</span>{/if}
  {#if selected && canResize}
    <!-- 16×3 handles with an 8px hit zone (§5.9); pointer only — Shift+[ ] resizes from the keyboard -->
    <i class="lb-h lb-h-top" aria-hidden="true" onpointerdown={(e) => { e.stopPropagation(); onresize(b, 'start', e); }}></i>
    <i class="lb-h lb-h-bot" aria-hidden="true" onpointerdown={(e) => { e.stopPropagation(); onresize(b, 'end', e); }}></i>
  {/if}
</button>

<style>
  /* Block grammar, glass (GLASS.md §6): tinted glass, never blurred. The inner edge (area bar + rim) and the outer
     depth are two custom properties, so hover and selection only swap the depth. */
  .lb-block {
    --bk-text: var(--lb-ink); --bk-meta: var(--lb-ink-2);
    --lb-bk-in: inset 3px 0 0 var(--a), inset 0 0 0 1px var(--ae); --lb-bk-out: var(--lb-sh-1);
    /* a column flex box: a <button> would otherwise centre its content vertically (titles sit at the top of tall blocks) */
    position: absolute; z-index: 2; display: flex; flex-direction: column; justify-content: flex-start; box-sizing: border-box; margin: 0; padding: 4px 7px 4px 10px; overflow: hidden;
    background: var(--lb-gloss), var(--lb-glass-thumb); border: 0; border-radius: var(--lb-r-sm); color: var(--bk-text);
    box-shadow: var(--lb-bk-in), var(--lb-bk-out);
    text-align: left; font: 400 var(--lb-t-meta) var(--lb-f-ui); cursor: pointer;
    transition: top var(--lb-d-snap) var(--lb-ease), height var(--lb-d-snap) var(--lb-ease), background-color var(--lb-d-step) var(--lb-ease),
      box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-grab { cursor: grab; }
  .lb-bt { position: relative; display: block; min-width: 0; padding-right: 2px; }
  .lb-ttl { display: block; font: 600 var(--lb-t-row) var(--lb-f-ui); letter-spacing: -.005em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-meta { display: block; margin-top: 1px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--bk-meta); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Day zoom (§6.1): a larger title, and a block cut off at the top of the grid keeps its title in view (overflow: clip
     is not a scroll container, so the title sticks to the grid under the day header) */
  .lb-m-day { overflow: clip; padding: 6px 10px 6px 13px; border-radius: var(--lb-r-md); }
  .lb-m-day .lb-bt { position: sticky; top: var(--lb-stick, 0px); }
  .lb-m-day .lb-ttl { font: 600 15px/1.25 var(--lb-f-ui); letter-spacing: var(--lb-track-title); }
  .lb-m-day .lb-meta { font: 400 12.5px/1.3 var(--lb-f-ui); margin-top: 2px; }
  .lb-inline { padding-top: 2px; padding-bottom: 2px; border-radius: var(--lb-r-xs); }
  .lb-inline .lb-bt { display: flex; align-items: baseline; gap: 10px; }
  .lb-inline .lb-ttl { flex: 0 1 auto; }
  .lb-inline .lb-meta { flex: 0 1 auto; margin: 0; }

  /* ahead fixed is the default above: gloss white glass, an area rim and a 3px area edge */
  /* ahead flexible: a light area tint with a dashed rim and no depth (only flexible moves in Reflow) */
  .lb-st-ahead-flexible {
    --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: var(--at); border: 1px dashed var(--ae); padding-left: 9px;
  }
  .lb-st-ahead-flexible .lb-ttl { color: var(--lb-ink-2); }
  /* lived: the lived tint with the area edge, glowing softly in its own colour */
  .lb-st-lived { --lb-bk-in: inset 3px 0 0 var(--a), var(--lb-hi-soft); --lb-bk-out: 0 6px 16px -8px var(--ag); background: var(--lb-gloss), var(--ap); }
  /* lived on a closed day: pressed, a step lighter, no glow */
  .lb-st-lived.lb-pressed { background: var(--at); --bk-meta: var(--lb-ink-3); --lb-bk-out: inset 0 0 0 0 transparent; }
  /* buffer / travel: a neutral well with a dotted rim */
  .lb-st-buffer {
    --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: var(--lb-fill-1); border: 1px dotted var(--lb-edge-3); padding-left: 9px;
  }
  .lb-st-buffer.lb-past { background: var(--lb-fill-2); }
  .lb-st-buffer .lb-ttl { font-weight: 500; }
  .lb-st-buffer .lb-bt { display: flex; gap: 6px; align-items: baseline; flex-wrap: wrap; }
  .lb-st-buffer .lb-ttl, .lb-st-buffer .lb-meta { display: inline; }
  /* missed: its time passed with no sign it happened */
  .lb-st-missed {
    --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: transparent; border: 1px dotted var(--lb-ink-4); padding-left: 9px;
  }
  /* skipped (Day zoom slips are drawn by the column; a skipped box only shows under the Plan filter) */
  .lb-st-skipped {
    --bk-text: var(--lb-ink-3); --bk-meta: var(--lb-ink-3); --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: transparent; border: 1px dotted var(--lb-ink-4); padding-left: 9px;
  }
  .lb-st-skipped .lb-ttl { font-weight: 500; text-decoration: line-through; }
  /* running: the lived part fills to now, the rest is ahead glass; an area ring and a soft breathing glow in its colour
     (static under reduced motion: the duration token is 0) */
  .lb-st-running {
    --lb-bk-out: 0 0 0 1px var(--ae), 0 8px 22px -6px var(--ag);
    animation: lb-run-glow var(--lb-d-breathe) var(--lb-ease-inout) infinite alternate;
  }
  @keyframes lb-run-glow {
    from { box-shadow: var(--lb-bk-in), 0 0 0 1px var(--ae), 0 8px 22px -6px var(--ag); }
    to { box-shadow: var(--lb-bk-in), 0 0 0 1px var(--ae), 0 12px 32px -6px var(--ag); }
  }
  .lb-fill {
    position: absolute; left: 0; right: 0; top: 0; background: var(--lb-gloss), var(--ap); box-shadow: inset 3px 0 0 var(--a), inset 0 -1px 0 var(--ae);
    transition: height var(--lb-d-needle) var(--lb-ease-spring);
  }
  .lb-left { display: block; margin-top: 3px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* a running block hides whatever else is drawn beneath it (free-gap labels, pins): it is the one thing happening now */
  .lb-st-running { z-index: 6; }
  .lb-st-running:not(.lb-recede) { background: var(--lb-gloss), var(--lb-glass-solid); }
  .lb-m-day .lb-left { font-size: 12.5px; }

  /* lens recession: the block steps back to neutral glass, its text to ink-2 */
  /* beats the area class (.lb-root .lb-a-*) that sets the area variables */
  .lb-block.lb-recede.lb-recede {
    --a: var(--lb-ink-4); --ae: var(--lb-edge-3); --at: var(--lb-fill-1); --ap: var(--lb-fill-2); --ag: transparent;
    --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3);
  }
  .lb-recede.lb-st-ahead-fixed { background: var(--lb-glass-2); --lb-bk-out: inset 0 0 0 0 transparent; }
  .lb-recede.lb-st-running { animation: none; --lb-bk-out: inset 0 0 0 0 transparent; }
  .lb-recede .lb-left { color: var(--lb-ink-3); }

  /* drift chip: a course pill (§6: drift figures) */
  .lb-drift {
    position: absolute; top: 4px; right: 4px; height: 16px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-course-t); color: var(--lb-course); font: 650 10.5px/16px var(--lb-f-ui); white-space: nowrap;
  }
  .lb-m-day .lb-drift { top: 6px; right: 6px; height: 18px; font-size: 11.5px; line-height: 18px; }
  /* the title never runs under the drift chip */
  .lb-dr .lb-ttl { padding-right: 34px; }
  .lb-m-day.lb-dr .lb-ttl { padding-right: 46px; }

  /* hover: a 2px lift and a deeper shadow (lived keeps its glow); press: the detent scale */
  .lb-block:hover:not(.lb-sel):not(.lb-held):not(.lb-rf-from) { transform: translateY(var(--lb-lift)); --lb-bk-out: var(--lb-sh-2); }
  .lb-st-lived:not(.lb-pressed):hover:not(.lb-sel) { --lb-bk-out: var(--lb-sh-2), 0 8px 20px -8px var(--ag); }
  .lb-block:active:not(.lb-held) { transform: scale(var(--lb-press)); }
  /* selected: the focus outline and the lift shadow, plus the resize handles */
  .lb-sel { outline: 2px solid var(--lb-focus); outline-offset: 1px; z-index: 8; }
  .lb-block.lb-sel { --lb-bk-out: var(--lb-sh-lift); animation: none; }
  .lb-h { position: absolute; left: 50%; width: 24px; height: 10px; margin-left: -12px; cursor: ns-resize; z-index: 9; touch-action: none; }
  .lb-h::after {
    content: ''; position: absolute; left: 2px; right: 2px; top: 3px; height: 4px; border-radius: var(--lb-r-pill);
    background: var(--a); box-shadow: 0 0 0 1.5px var(--lb-glass-thumb);
  }
  .lb-h-top { top: 0; }
  .lb-h-bot { bottom: 0; }

  /* the held placeholder while the block is being dragged */
  .lb-block.lb-held {
    --bk-text: var(--lb-ink-3); --bk-meta: var(--lb-ink-3); --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: var(--lb-fill-1); border: 1px dashed var(--lb-edge-3); animation: none;
  }
  .lb-held .lb-fill, .lb-held .lb-drift { display: none; }
  /* Reflow preview: original position */
  .lb-block.lb-rf-from {
    --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); --lb-bk-in: inset 0 0 0 0 transparent; --lb-bk-out: inset 0 0 0 0 transparent;
    background: transparent; border: 1px dotted var(--lb-ink-4); animation: none;
  }
  .lb-rf-from .lb-bt, .lb-rf-from .lb-drift, .lb-rf-from .lb-fill { opacity: .35; }

  .lb-block.lb-fresh { animation: lb-fresh var(--lb-d-panel) var(--lb-ease-out); }
  @keyframes lb-fresh { from { opacity: .4; transform: scale(.97); } to { opacity: 1; transform: none; } }
  .lb-block:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 1px; }
</style>
