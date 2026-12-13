<script lang="ts">
  // The card under the pointer while something is dragged OUTSIDE a day column (DESIGN §8.6). Inside a column the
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
  .lb-ghost {
    position: fixed; z-index: 20; pointer-events: none; display: grid; gap: 2px; width: 200px; padding: 4px 8px 5px 10px;
    background: var(--lb-sheet); border: 1px solid var(--lb-ink); box-shadow: var(--lb-shadow-lift), inset 3px 0 0 var(--a, var(--lb-ink));
    transform: rotate(-1.2deg); color: var(--lb-ink);
  }
  .lb-g-t { font: 600 12.5px/1.3 var(--lb-f-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-g-s { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (prefers-reduced-motion: reduce) { .lb-ghost { transform: none; } }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-ghost { transform: none; }
</style>
