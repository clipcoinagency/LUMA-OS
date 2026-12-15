<script lang="ts">
  // The status bar under the Line (DESIGN §5.33): 32 high bar glass, 11.5px. Left: key hints for what the keys do here. Right: the
  // live drag / resize sentence ("Dragging Gym · Tue 17:00–17:30 · day becomes 7h 30m of 8h 05m") or the time-of-day
  // capacity line, then "Offline · saved on this device" (Meridian keeps its data in this browser only).
  import { meridian } from '../../data/store.svelte';
  import { fmtDur, hm, weekdayShort } from '../../logic/time';
  import LbKey from '../../ui/LbKey.svelte';
  import { becomes } from './geometry';
  import { lineLive } from './actions.svelte';

  const drag = $derived(lineLive.drag);
  const rs = $derived(lineLive.resize);
  const sel = $derived(meridian.selection ? meridian.item(meridian.selection) : undefined);
  const b = $derived(drag ? becomes(drag.plannedMin, drag.capacityMin) : null);
  const z = $derived(meridian.zoom);
  // M marks lived only where it means something (ahead, missed, or undoing a mark), as the Inspector offers it
  const markable = $derived.by(() => {
    if (!sel) return false;
    const blk = meridian.day(sel.date).blocks.find((x) => x.item.id === sel.id);
    return !blk || !!sel.done || blk.state === 'ahead-fixed' || blk.state === 'ahead-flexible' || blk.state === 'missed';
  });
</script>

<div class="lb-stb" role="status" aria-live="polite">
  <span class="lb-stb-k">
    {#if drag}
      <span><LbKey keys="Esc" /> cancel</span><span>Drop on the Shelf to unschedule</span>
    {:else if sel && z <= 2}
      <span><LbKey keys={['[', ']']} /> nudge</span><span><LbKey keys={['Shift', '[', ']']} /> resize</span><span><LbKey keys="Del" /> to Shelf</span><span><LbKey keys="Space" /> timer</span>{#if markable}<span><LbKey keys="M" /> mark lived</span>{/if}
    {:else}
      <span><LbKey keys={['1', '5']} sep="–" /> zoom</span><span><LbKey keys={['J', 'K']} /> page</span>{#if z === 2}<span><LbKey keys={['−', '=']} /> days</span>{/if}<span><LbKey keys="L" /> lens</span><span><LbKey keys="R" /> reflow</span><span><LbKey keys="N" /> add</span>
    {/if}
  </span>
  <span class="lb-stb-r">
    {#if drag && b}
      <span class="lb-stb-live">Dragging {drag.title} · {weekdayShort(drag.date)} {hm(drag.start)}–{hm(drag.end)} ·
        <!-- course: over capacity (§2.3) -->
        <b class:lb-stb-over={b.over}>{b.text}</b>{drag.overlap ? ` · lands after ${drag.overlap}` : ''}</span>
    {:else if rs}
      <span class="lb-stb-live">Resizing {rs.title} · {hm(rs.start)}–{hm(rs.end)} · {fmtDur(rs.end - rs.start)}</span>
    {/if}
    <span class="lb-stb-off">Offline · saved on this device</span>
    <button type="button" class="lb-stb-keys" data-lb-cheat aria-haspopup="dialog" onclick={() => (meridian.cheatOpen = !meridian.cheatOpen)}><LbKey keys="?" /> All keys</button>
  </span>
</div>

<style>
  /* The status bar: the bottom row of the Line's glass frame, on bar glass (no blur: nothing scrolls under it), a
     hairline above, key caps as LbKey. The drag / resize sentence is ink; over capacity is course. */
  .lb-stb {
    display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 32px; padding: 0 10px 0 20px; box-sizing: border-box; flex: none;
    background: var(--lb-glass-bar); box-shadow: inset 0 1px 0 var(--lb-edge-2); font: 500 11.5px/1 var(--lb-f-ui); color: var(--lb-ink-3); overflow: hidden; white-space: nowrap;
  }
  .lb-stb-k { display: inline-flex; gap: 14px; min-width: 0; overflow: hidden; }
  .lb-stb-k > span { display: inline-flex; align-items: center; gap: 5px; }
  .lb-stb-r { display: inline-flex; align-items: center; gap: 14px; min-width: 0; }
  .lb-stb-live { color: var(--lb-ink); overflow: hidden; text-overflow: ellipsis; animation: lb-stb-in var(--lb-d-step) var(--lb-ease-out); }
  @keyframes lb-stb-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
  .lb-stb-live b { font-weight: 650; }
  .lb-stb-over { color: var(--lb-course); }
  .lb-stb-off { flex: none; display: inline-flex; align-items: center; gap: 6px; }
  .lb-stb-off::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--lb-good); box-shadow: 0 0 0 2px var(--lb-good-t); }
  .lb-stb-keys {
    flex: none; display: inline-flex; align-items: center; gap: 6px; height: 24px; margin: 0; padding: 0 10px 0 4px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-fill-1); box-shadow: none; color: var(--lb-ink-2); font: inherit; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-stb-keys:hover { background: var(--lb-fill-2); color: var(--lb-ink); }
  .lb-stb-keys:active { transform: scale(var(--lb-press)); }
  @media (max-width: 1199px) { .lb-stb { padding: 0 8px 0 16px; } }
</style>
