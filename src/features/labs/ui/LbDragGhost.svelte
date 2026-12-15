<script lang="ts">
  // The card under the pointer while something is dragged OUTSIDE a day column (GLASS.md §9.6; DESIGN §8.6). Inside a column the
  // Line draws the lifted card clipped to that column and the landing shadow itself (labsDnd.overId = 'day:<date>'),
  // so this hides there. Mounted once by LabsApp. Not rotated under reduced motion (the rotation is a transition-free
  // static tilt, removed by the reduced-motion rule below).
  import { labsDnd } from '../dnd.svelte';
  import { AREA_LABEL } from '../logic/areas';
  import { fmtDur } from '../logic/time';
  const p = $derived(labsDnd.active);
  const show = $derived(!!p && !(labsDnd.overId ?? '').startsWith('day:'));
  const sub = $derived(p ? `${fmtDur(p.durationMin)} · ${AREA_LABEL[p.area]} · ${p.kind === 'shelf' ? 'from Shelf' : labsDnd.hint?.kind === 'shelf' ? 'back to Shelf' : 'moving'}` : '');
</script>

{#if show && p}
  <div class="lb-ghost lb-a-{p.area}" style="left:{labsDnd.pointer.x + 12}px;top:{labsDnd.pointer.y + 10}px" aria-hidden="true">
    <span class="lb-g-t">{p.title}</span>
    <span class="lb-g-s">{sub}</span>
  </div>
{/if}

<style>
  /* a lifted white glass card (no blur: it moves every frame) with the area's left accent and a coloured lift glow */
  .lb-ghost {
    position: fixed; z-index: 20; pointer-events: none; display: grid; gap: 2px; width: 210px; padding: 7px 10px 8px 13px; box-sizing: border-box;
    border-radius: var(--lb-r-md); background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink);
    box-shadow: var(--lb-hi), inset 3px 0 0 var(--a, var(--lb-accent)), inset 0 0 0 1px var(--ae, var(--lb-edge-2)), var(--lb-sh-lift), 0 12px 28px -10px var(--ag, var(--lb-accent-glow));
    transform: rotate(-1.5deg) scale(1.02);
    animation: lb-ghost-in var(--lb-d-step) var(--lb-ease-spring) both;
  }
  @keyframes lb-ghost-in { from { transform: rotate(0deg) scale(.98); opacity: .6; } }
  .lb-g-t { font: 600 12.5px/1.3 var(--lb-f-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-g-s { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (prefers-reduced-motion: reduce) { .lb-ghost { transform: none; } }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-ghost { transform: none; }
</style>
