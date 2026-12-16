<script lang="ts">
  // A one-line input with live token underlines (DESIGN §5.22): the parser's character ranges are drawn on a mirror
  // under a transparent-text input, 2px underlines coloured by token type — time/date Work blue, repeat Body green,
  // amount Money, area Home, priority/flexible ink 600. The caret and selection stay the input's own.
  // Used by the command bar (size lg, 18px) and the Shelf add line (size md, 12.5px).
  import { parseLine } from '../logic/parse';
  import { segments } from './commands';
  let {
    value = $bindable(''), today, placeholder = '', label, size = 'md', inputEl = $bindable(), onkeydown, oninput,
    combobox,
  }: {
    value?: string;
    today: string;
    placeholder?: string;
    /** accessible name */
    label: string;
    size?: 'md' | 'lg';
    inputEl?: HTMLInputElement;
    onkeydown?: (e: KeyboardEvent) => void;
    oninput?: (v: string) => void;
    /** combobox wiring for the command bar's listbox */
    combobox?: { controls: string; active: string | null; expanded: boolean };
  } = $props();
  let mirror: HTMLDivElement | undefined = $state();
  const segs = $derived(value ? segments(value, parseLine(value, { today }).tokens) : []);
  const sync = () => { if (mirror && inputEl) mirror.style.transform = `translateX(${-inputEl.scrollLeft}px)`; };
  $effect(() => { void value; queueMicrotask(sync); });
</script>

<div class="lb-tf lb-tf-{size}">
  <div class="lb-tf-mirror" bind:this={mirror} aria-hidden="true">
    {#if !value}<span class="lb-tf-ph">{placeholder}</span>{/if}{#each segs as s, i (i)}{#if s.role}<span class="lb-tok lb-tok-{s.role}">{s.text}</span>{:else}{s.text}{/if}{/each}
  </div>
  <input
    class="lb-tf-input" type="text" bind:value bind:this={inputEl} aria-label={label} autocomplete="off" spellcheck="false"
    role={combobox ? 'combobox' : undefined} aria-controls={combobox?.controls} aria-expanded={combobox ? combobox.expanded : undefined}
    aria-activedescendant={combobox?.active ?? undefined} aria-autocomplete={combobox ? 'list' : undefined}
    oninput={() => { oninput?.(value); sync(); }} onscroll={sync} onkeyup={sync} onclick={sync} {onkeydown}
  />
</div>

<style>
  .lb-tf { position: relative; flex: 1; min-width: 0; overflow: hidden; color: transparent; }
  .lb-tf-md { height: 32px; font: 400 13px/32px var(--lb-f-ui); }
  .lb-tf-lg { height: 56px; font: 400 19px/56px var(--lb-f-ui); }
  .lb-tf-mirror {
    position: absolute; inset: 0 auto 0 0; white-space: pre; pointer-events: none; color: var(--lb-ink); font: inherit; letter-spacing: 0;
  }
  .lb-tf-ph { color: var(--lb-ink-3); font-weight: 400; opacity: .68; }
  /* the input inherits "transparent" from .lb-tf (the Meridian reset sets color: inherit on inputs) */
  .lb-tf-input { position: relative; display: block; width: 100%; height: 100%; caret-color: var(--lb-ink); letter-spacing: 0; }
  /* glass v2: each token is a soft luminous highlight in its colour (a tint behind it, no padding, so the mirror stays
     glyph-for-glyph aligned with the caret) with a rounded 2px underline */
  .lb-tok {
    border-radius: var(--lb-r-xs); -webkit-box-decoration-break: clone; box-decoration-break: clone;
    text-decoration: underline 2px; text-underline-offset: 5px; text-decoration-skip-ink: none;
  }
  .lb-tf-md .lb-tok { text-underline-offset: 3px; }
  .lb-tok-when { color: var(--lb-a-work); text-decoration-color: var(--lb-a-work); background: var(--lb-a-work-t); }
  .lb-tok-repeat { color: var(--lb-a-body); text-decoration-color: var(--lb-a-body); background: var(--lb-a-body-t); }
  .lb-tok-amount { color: var(--lb-a-money); text-decoration-color: var(--lb-a-money); background: var(--lb-a-money-t); }
  .lb-tok-area { color: var(--lb-a-home); text-decoration-color: var(--lb-a-home); background: var(--lb-a-home-t); }
  /* "600" without changing glyph widths (the mirror must stay aligned with the caret) */
  .lb-tok-mark { color: var(--lb-ink); -webkit-text-stroke: .4px currentColor; text-decoration-color: var(--lb-ink); }
  .lb-tok-other { text-decoration-color: var(--lb-ink-3); }
  @media (max-width: 767px) { .lb-tf-md { height: 44px; font-size: 16px; line-height: 44px; } }
</style>
