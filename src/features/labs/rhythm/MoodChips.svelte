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
  .lb-md { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .lb-md-chip {
    height: 24px; padding: 0 8px; margin: 0; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); box-shadow: none;
    color: var(--lb-ink-2); font: 400 12px/1 var(--lb-f-ui); cursor: pointer; transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-md-chip:hover { background: var(--lb-page-2); }
  .lb-md-chip[aria-checked='true'] { background: var(--lb-ink); border-color: var(--lb-ink); color: var(--lb-on-ink); font-weight: 600; }
  @media (max-width: 1199px) { .lb-md-chip { height: 40px; padding: 0 12px; font-size: 13px; } }
  @media (max-width: 767px) { .lb-md-chip { height: 44px; font-size: 14px; flex: 1 1 0; padding: 0 6px; } .lb-md { display: flex; } }
</style>
