<script lang="ts">
  // A gentle writing prompt above a journal box: today's prompt (the same all day), tap it to use it,
  // or ask for another. Nothing is written for you unless you tap.
  import { Shuffle, PenLine } from '@lucide/svelte';
  import { fade } from 'svelte/transition';
  import { clock } from '../../lib/clock.svelte';
  import { dur } from '../../lib/motion';
  import { CATEGORY_LABEL, promptFor, type PromptPlace } from '../../lib/domain/prompts';

  let { place = 'journal', onuse, used = false }: { place?: PromptPlace; onuse: (text: string) => void; used?: boolean } = $props();

  let shuffle = $state(0);
  let lastDay = clock.today;
  $effect(() => { if (clock.today !== lastDay) { lastDay = clock.today; shuffle = 0; } });
  const p = $derived(promptFor(clock.today, shuffle, place));
</script>

<div class="prompt" class:used role="group" aria-label="Writing prompt">
  <span class="pk"><PenLine size={13} aria-hidden="true" />Prompt · {CATEGORY_LABEL[p.category]}</span>
  <div class="row">
    {#key p.id}
      <button type="button" class="pt" in:fade={{ duration: dur(200) }} onclick={() => onuse(p.text)}>
        <span class="q">{p.text}</span><span class="use">{used ? 'In your entry' : 'Use'}</span>
      </button>
    {/key}
    <button type="button" class="another" onclick={() => (shuffle += 1)} aria-label="Another prompt" title="Another prompt"><Shuffle size={15} aria-hidden="true" /></button>
  </div>
  {#if shuffle > 0}<span class="sr-only" role="status">New prompt: {p.text}</span>{/if}
</div>

<style>
  .prompt { display: grid; gap: 4px; }
  .pk { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--text-3); }
  .pk :global(svg) { color: var(--mod-notes); }
  .row { display: flex; align-items: stretch; gap: 6px; }
  .pt {
    flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3);
    padding: 8px 8px 8px 14px; border-radius: var(--radius-md); cursor: pointer; text-align: left;
    color: var(--text); background: color-mix(in srgb, var(--mod-notes) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--mod-notes) 22%, var(--border));
    box-shadow: inset 3px 0 0 color-mix(in srgb, var(--mod-notes) 70%, transparent);
    transition: background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), transform var(--dur-fast) var(--ease-out);
  }
  .pt:hover { background: color-mix(in srgb, var(--mod-notes) 12%, transparent); border-color: color-mix(in srgb, var(--mod-notes) 45%, var(--border)); }
  .pt:active { transform: scale(.99); }
  .q { font-family: var(--font-display); font-size: var(--text-md); line-height: 1.4; font-style: italic; letter-spacing: -.005em; }
  .use { flex: none; align-self: center; padding: 3px 10px; border-radius: 999px; font-size: var(--text-xs); font-weight: 700; color: var(--mod-notes); background: var(--surface); border: 1px solid color-mix(in srgb, var(--mod-notes) 30%, var(--border)); }
  .used .pt { background: transparent; box-shadow: inset 3px 0 0 var(--border-strong); }
  .used .use { color: var(--text-3); border-color: var(--border); }
  .another {
    flex: none; width: 44px; display: grid; place-items: center; border-radius: var(--radius-md); cursor: pointer;
    color: var(--text-2); background: none; border: 1px solid var(--border);
    transition: color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  }
  .another:hover { color: var(--text); border-color: var(--border-strong); }
  .another:active :global(svg) { transform: rotate(-12deg); }
  .another :global(svg) { transition: transform var(--dur) var(--ease-emphasis); }

  :global(:root[data-style='almanac']) .pt { border-radius: 0; border: 0; border-left: 2px solid var(--text); box-shadow: none; background: transparent; padding-left: 12px; }
  :global(:root[data-style='almanac']) .use, :global(:root[data-style='almanac']) .another { border-radius: 0; }
  :global(:root[data-style='almanac']) .pk { font: 500 10px var(--font-mono); letter-spacing: .1em; }
</style>
