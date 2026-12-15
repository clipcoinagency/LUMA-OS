<script lang="ts">
  // A block on the time grid (DESIGN §5.9): state is carried by line style, never by extra colour.
  //  lived (printed, --a fill) · pressed (closed day, --ap) · ahead fixed (solid outline + 3px edge) · ahead flexible
  //  (dashed) · buffer (hatch) · running (lived part filled to now, the rest drawn; inset course outline) · missed
  //  (dashed ink-4) · reflow original (dotted, 35% text). Selected adds the 2px ink ring and resize handles.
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
    /** the block ended before now (lived buffers use the darker hatch) */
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
  const showMeta = $derived(height >= 36 || inline);
  const meta = $derived(b.state === 'running'
    ? `${it.context ? `${it.context} · ` : ''}${hm(b.lived?.start ?? b.start)}–now`
    : b.state === 'missed' ? `No record · ${fmtRange(b.start, b.end)}`
    : `${it.context && !inline ? `${it.context} · ` : ''}${fmtRange(b.start, b.end)}`);
  const livedPx = $derived(b.state === 'running' ? Math.max(0, Math.min(height, (nowMin - b.start) * pxPerMin)) : 0);
  const leftMin = $derived(Math.max(0, b.end - nowMin));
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
  </span>
  {#if chip}<span class="lb-drift">{chip}</span>{/if}
  {#if b.state === 'running' && height - livedPx >= 20}
    <span class="lb-left" style="top:{livedPx + 3}px">{fmtDur(leftMin)} left · {b.overrun ? 'running over' : 'on course'}</span>
  {/if}
  {#if selected && canResize}
    <!-- 16×3 handles with an 8px hit zone (§5.9); pointer only — Shift+[ ] resizes from the keyboard -->
    <i class="lb-h lb-h-top" aria-hidden="true" onpointerdown={(e) => { e.stopPropagation(); onresize(b, 'start', e); }}></i>
    <i class="lb-h lb-h-bot" aria-hidden="true" onpointerdown={(e) => { e.stopPropagation(); onresize(b, 'end', e); }}></i>
  {/if}
</button>

<style>
  .lb-block {
    --bk-fill: var(--lb-sheet); --bk-border: 1px solid var(--a); box-shadow: none; --bk-text: var(--lb-ink); --bk-meta: var(--lb-ink-2);
    position: absolute; z-index: 2; display: block; box-sizing: border-box; margin: 0; padding: 3px 6px 3px 8px; overflow: hidden;
    background: var(--bk-fill); border: var(--bk-border); border-radius: 0; color: var(--bk-text);
    text-align: left; font: 400 var(--lb-t-meta) var(--lb-f-ui); cursor: pointer;
    transition: top var(--lb-d-snap) var(--lb-ease), height var(--lb-d-snap) var(--lb-ease), background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-grab { cursor: grab; }
  .lb-bt { position: relative; display: block; min-width: 0; padding-right: 2px; }
  .lb-ttl { display: block; font: 600 var(--lb-t-row) var(--lb-f-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-meta { display: block; margin-top: 1px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--bk-meta); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Day zoom (§6.1): a larger title, and a block cut off at the top of the grid keeps its title in view (overflow: clip
     is not a scroll container, so the title sticks to the grid under the day header) */
  .lb-m-day { overflow: clip; }
  .lb-m-day .lb-bt { position: sticky; top: var(--lb-stick, 0px); }
  .lb-m-day .lb-ttl { font: 600 15px/1.25 var(--lb-f-ui); }
  .lb-m-day .lb-meta { font: 400 12.5px/1.3 var(--lb-f-ui); margin-top: 2px; }
  .lb-inline .lb-bt { display: flex; align-items: baseline; gap: 10px; }
  .lb-inline .lb-ttl { flex: 0 1 auto; }
  .lb-inline .lb-meta { flex: 0 1 auto; margin: 0; }

  /* ahead fixed: solid outline + 3px inset edge */
  .lb-st-ahead-fixed { box-shadow: inset 3px 0 0 var(--a); padding-left: 9px; }
  /* ahead flexible: dashed, no edge (only flexible moves in Reflow) */
  .lb-st-ahead-flexible { --bk-border: 1px dashed var(--a); }
  /* lived, today: printed */
  .lb-st-lived { --bk-fill: var(--a); --bk-text: var(--lb-on-ink); --bk-meta: var(--lb-on-ink); }
  /* lived on a closed day: pressed (32% tint, 3px full edge, ink text) */
  .lb-st-lived.lb-pressed { --bk-fill: var(--ap); --bk-border: 1px solid var(--ap); box-shadow: inset 3px 0 0 var(--a); --bk-text: var(--lb-ink); --bk-meta: var(--lb-ink-2); padding-left: 9px; }
  /* buffer / travel: hatch, title on a knocked-out chip */
  .lb-st-buffer {
    --bk-fill: var(--lb-sheet); background: repeating-linear-gradient(135deg, var(--a) 0 1px, transparent 1px 5px), var(--lb-sheet);
  }
  .lb-st-buffer.lb-past { background: repeating-linear-gradient(135deg, var(--lb-buf-lived) 0 1.2px, transparent 1.2px 5px), var(--lb-buf-lived-bg); }
  .lb-st-buffer .lb-ttl, .lb-st-buffer .lb-meta { display: inline; padding: 0 3px; background: var(--lb-sheet); color: var(--lb-ink); }
  .lb-st-buffer .lb-bt { display: flex; gap: 4px; align-items: baseline; flex-wrap: wrap; }
  /* missed: its time passed with no sign it happened */
  .lb-st-missed { --bk-border: 1px dashed var(--lb-ink-4); --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); }
  /* skipped (Day zoom slips are drawn by the column; a skipped box only shows under the Plan filter) */
  .lb-st-skipped { --bk-border: 1px dotted var(--lb-ink-4); --bk-text: var(--lb-ink-3); --bk-meta: var(--lb-ink-3); }
  .lb-st-skipped .lb-ttl { font-weight: 400; text-decoration: line-through; }
  /* running: lived part filled to now, inset course outline — course here means "now" (§2.3) */
  .lb-st-running { --bk-border: 1px dashed var(--a); box-shadow: inset 0 0 0 1.5px var(--lb-course); }
  .lb-fill { position: absolute; left: 0; right: 0; top: 0; background: var(--a); transition: height var(--lb-d-needle) var(--lb-ease-detent); }
  .lb-st-running.lb-oni { --bk-text: var(--lb-on-ink); --bk-meta: var(--lb-on-ink); }
  .lb-left { position: absolute; left: 8px; right: 6px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* lens recession: lived → pressed colours, ahead → ink-4 outlines, text ink-2 */
  /* beats the area class (.lb-root .lb-a-*) that sets --a */
  .lb-block.lb-recede.lb-recede { --a: var(--lb-ink-4); --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); }
  .lb-recede.lb-st-lived, .lb-recede.lb-st-running { --bk-fill: var(--lb-rule-2); --bk-border: 1px solid var(--lb-rule); box-shadow: none; }
  .lb-recede .lb-fill { background: var(--lb-rule-2); }
  .lb-recede .lb-left { color: var(--lb-ink-3); }

  /* drift chip: knocked out, course figure (§2.3: drift figures) */
  .lb-drift {
    position: absolute; top: 3px; right: 4px; padding: 0 3px; background: var(--lb-sheet); color: var(--lb-course);
    font: 600 var(--lb-t-meta) var(--lb-f-ui); white-space: nowrap;
  }
  .lb-st-lived:not(.lb-pressed) .lb-bt, .lb-st-running .lb-bt { padding-right: 44px; }

  /* selected: 2px ink ring (never magenta) + handles */
  .lb-sel { outline: 2px solid var(--lb-ink); outline-offset: 1px; z-index: 8; }
  .lb-h { position: absolute; left: 50%; width: 16px; height: 8px; margin-left: -8px; cursor: ns-resize; z-index: 9; touch-action: none; }
  .lb-h::after { content: ''; position: absolute; left: 0; right: 0; top: 2px; height: 3px; background: var(--lb-ink); }
  .lb-h-top { top: -1px; }
  .lb-h-bot { bottom: -1px; }

  /* the held placeholder while the block is being dragged */
  .lb-held { --bk-fill: var(--lb-sheet); --bk-border: 1px solid var(--lb-rule); box-shadow: none; --bk-text: var(--lb-ink-3); --bk-meta: var(--lb-ink-3);
    background: repeating-linear-gradient(135deg, var(--lb-page-3) 0 1px, transparent 1px 5px), var(--lb-sheet); }
  .lb-held .lb-fill { display: none; }
  /* Reflow preview: original position */
  .lb-rf-from { --bk-fill: transparent; --bk-border: 1px dotted var(--lb-ink-4); box-shadow: none; --bk-text: var(--lb-ink-2); --bk-meta: var(--lb-ink-3); background: transparent; }
  .lb-rf-from .lb-bt, .lb-rf-from .lb-drift, .lb-rf-from .lb-fill { opacity: .35; }

  .lb-fresh { animation: lb-fresh var(--lb-d-step) var(--lb-ease); }
  @keyframes lb-fresh { from { opacity: .6; } to { opacity: 1; } }
  .lb-block:hover:not(.lb-sel) { outline: 1px solid var(--lb-ink-2); outline-offset: 0; }
  .lb-block:focus-visible { outline: 2px solid var(--lb-ink); outline-offset: 1px; }
</style>
