<script lang="ts">
  // Mood chips (synthesis §3.3.2): five words, no faces, no colours. One per day, saved to Meridian's rhythm store
  // (meridian.setMood). Choosing the chosen one again clears it. A radiogroup: ←/→ move, Space/Enter picks.
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { MOODS, MOOD_WORD, type Mood } from './rhythm';

  let { date, label = 'Mood' }: { date: DateKey; label?: string } = $props();
  let host: HTMLSpanElement | undefined = $state();
  const mood = $derived((meridian.rhythmOn(date)?.mood ?? null) as Mood | null);

  async function pick(m: Mood) {
    await meridian.setMood(date, mood === m ? null : m);
  }
  function keys(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = mood ? MOODS.indexOf(mood) : -1;
    const n = MOODS[Math.min(4, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)))]!;
    void pick(n).then(() => host?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  }
</script>

<span class="lb-md" role="radiogroup" aria-label={label} bind:this={host} tabindex="-1" onkeydown={keys}>
  {#each MOODS as m (m)}
    <button type="button" role="radio" aria-checked={mood === m} tabindex={mood === m || (mood === null && m === 3) ? 0 : -1}
      class="lb-md-chip" onclick={() => pick(m)} title={mood === m ? 'Choose again to clear' : undefined}>{MOOD_WORD[m]}</button>
  {/each}
</span>

<style>
  .lb-md { display: inline-flex; flex-wrap: wrap; gap: 6px; }
  /* five glass pills; the chosen word is the accent-tint selection (GLASS.md §7) */
  .lb-md-chip {
    height: 28px; padding: 0 12px; margin: 0; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-2);
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    color: var(--lb-ink-2); font: 500 12.5px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-md-chip:hover { background: var(--lb-gloss), var(--lb-glass-thumb); color: var(--lb-ink); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1); }
  .lb-md-chip:active { transform: scale(var(--lb-press)); }
  .lb-md-chip[aria-checked='true'], .lb-md-chip[aria-checked='true']:hover {
    background: var(--lb-gloss), var(--lb-accent-t); color: var(--lb-accent-ink); font-weight: 600; box-shadow: inset 0 0 0 1px var(--lb-accent-glow), 0 4px 14px -6px var(--lb-accent-glow);
  }
  @media (max-width: 1199px) { .lb-md-chip { height: 40px; padding: 0 14px; font-size: 13px; } }
  @media (max-width: 767px) { .lb-md-chip { height: 44px; font-size: 14px; flex: 1 1 0; padding: 0 6px; } .lb-md { display: flex; } }
</style>
