<script lang="ts">
  // Life-status glyph (DESIGN §5.27): shapes, not colours, all in the current text colour (soft rounded corners).
  // Active = filled · Low = bottom half filled · Sick = hatched · Away = outline · Rest week = dotted outline.
  import type { LifeStatus } from '../types';
  let { status, size = 7 }: { status: LifeStatus; size?: number } = $props();
  const s = $derived(size);
</script>

<svg class="lb-sg" width={s} height={s} viewBox="0 0 7 7" aria-hidden="true" focusable="false">
  {#if status === 'active'}
    <rect class="lb-sg-fill" x="0" y="0" width="7" height="7" rx="1.6" />
  {:else if status === 'low'}
    <rect class="lb-sg-line" x=".5" y=".5" width="6" height="6" rx="1.3" /><path class="lb-sg-fill" d="M0 3.5H7V5.4A1.6 1.6 0 0 1 5.4 7H1.6A1.6 1.6 0 0 1 0 5.4Z" />
  {:else if status === 'sick'}
    <rect class="lb-sg-line" x=".5" y=".5" width="6" height="6" rx="1.3" />
    <path class="lb-sg-hatch" d="M0 3.5L3.5 0M0 7L7 0M3.5 7L7 3.5" />
  {:else if status === 'away'}
    <rect class="lb-sg-line" x=".5" y=".5" width="6" height="6" rx="1.3" />
  {:else}
    <rect class="lb-sg-dot" x=".5" y=".5" width="6" height="6" rx="1.3" />
  {/if}
</svg>

<style>
  .lb-sg { display: inline-block; flex: none; overflow: visible; }
  .lb-sg-fill { fill: currentColor; }
  .lb-sg-line { fill: none; stroke: currentColor; stroke-width: 1px; }
  .lb-sg-hatch { fill: none; stroke: currentColor; stroke-width: .9px; stroke-linecap: round; }
  .lb-sg-dot { fill: none; stroke: currentColor; stroke-width: 1px; stroke-dasharray: 1 1; }
</style>
