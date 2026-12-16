<script lang="ts">
  // The 1–5 energy tap for any `date` (DESIGN §5.7 Body column, §5.26 "Energy tonight"). Each tap is logged to
  // Meridian's rhythm store (meridian.tapEnergy) and feeds the learned energy curve. Glass: rounded cells tinted on the
  // relief ramp (1 calm → 5 warm); the latest tap has a crisp amber edge and halo.
  // size: 'compact' 18px cells (Day Sheet; 28 on phone), 'large' 36px cells (Close; 44 on phone). keys: bind 1–5.
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { hm } from '../logic/time';
  import { labsKeys } from '../keys.svelte';

  type Level = 1 | 2 | 3 | 4 | 5;
  let { date, size = 'compact', keys = false, showLine = false }: { date: DateKey; size?: 'compact' | 'large'; keys?: boolean; showLine?: boolean } = $props();
  const LEVELS: Level[] = [1, 2, 3, 4, 5];
  const WORD: Record<Level, string> = { 1: 'drained', 2: 'low', 3: 'steady', 4: 'good', 5: 'sharp' };
  const taps = $derived(meridian.rhythmOn(date)?.energy ?? []);
  const last = $derived(taps.length ? taps[taps.length - 1]! : null);
  let said = $state('');

  async function tap(level: Level) {
    // an earlier day's Close logs "tonight" at that day's close time; today logs at now
    const at = date === meridian.today ? Math.round(meridian.nowMin) : meridian.prefs.closeMin;
    await meridian.tapEnergy(level, at, date);
    said = `Energy ${level} of 5 logged at ${hm(at)}.`;
  }
  $effect(() => {
    if (!keys) return;
    return labsKeys.register(LEVELS.map((l) => ({ key: String(l), label: l === 1 ? 'Energy 1–5' : undefined, run: () => { void tap(l); } })));
  });
</script>

<span class="lb-en lb-en-{size}">
  <span class="lb-en-row" role="group" aria-label="Energy, 1 low to 5 high">
    {#each LEVELS as l (l)}
      <button type="button" class="lb-en-sq" class:lb-en-on={last?.level === l} aria-pressed={last?.level === l}
        aria-label="Energy {l} of 5, {WORD[l]}" title="Energy {l} · {WORD[l]}" onclick={() => tap(l)}>{l}</button>
    {/each}
  </span>
  {#if showLine}
    <span class="lb-en-line">{#if last}Logged {last.level} · {WORD[last.level]} at {hm(last.at)}{#if taps.length > 1}{' '}· {taps.length} taps{/if}{:else}Tap how you feel: 1 low, 5 high{/if}</span>
  {/if}
  <span class="lb-en-sr" role="status" aria-live="polite">{said}</span>
</span>

<style>
  .lb-en { display: inline-flex; flex-direction: column; gap: 8px; }
  .lb-en-row { display: inline-flex; gap: 3px; }
  /* rounded tint cells on the relief ramp: level 1 is the calmest amber, 5 the warmest (GLASS.md §9.7) */
  .lb-en-sq {
    display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin: 0; padding: 0;
    border: 0; border-radius: var(--lb-r-xs); background: var(--lb-fill-1); color: var(--lb-ink-2);
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    font: 500 11px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-en-sq:nth-child(1) { background: var(--lb-gloss), var(--lb-relief-1); }
  .lb-en-sq:nth-child(2) { background: var(--lb-gloss), var(--lb-relief-2); }
  .lb-en-sq:nth-child(3) { background: var(--lb-gloss), var(--lb-relief-3); }
  .lb-en-sq:nth-child(4) { background: var(--lb-gloss), var(--lb-relief-4); }
  .lb-en-sq:nth-child(5) { background: var(--lb-gloss), var(--lb-relief-5); }
  .lb-en-sq:hover { color: var(--lb-ink); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-relief-edge), var(--lb-sh-1); }
  .lb-en-sq:active { transform: scale(var(--lb-press)); }
  /* the latest tap: a crisp amber edge, ink figure and a warm glow under it */
  .lb-en-sq.lb-en-on { color: var(--lb-ink); font-weight: 700; box-shadow: var(--lb-hi-soft), inset 0 0 0 1.5px var(--lb-relief-edge), 0 0 0 3px var(--lb-relief-2), 0 6px 16px -6px var(--lb-wave-glow); }
  .lb-en-large .lb-en-row { gap: 6px; }
  .lb-en-large .lb-en-sq { width: 38px; height: 38px; border-radius: var(--lb-r-pill); font-size: 14px; }
  .lb-en-line { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-en-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 767px) {
    .lb-en-compact .lb-en-sq { width: 28px; height: 28px; font-size: 12px; border-radius: var(--lb-r-sm); }
    .lb-en-large .lb-en-sq { width: 44px; height: 44px; font-size: 15px; border-radius: var(--lb-r-pill); }
    .lb-en-large .lb-en-row { gap: 8px; }
    .lb-en-line { font-size: 12px; }
  }
</style>
