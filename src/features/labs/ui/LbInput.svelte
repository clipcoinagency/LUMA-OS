<script lang="ts">
  // Text field. The box is drawn on the wrapper; the inner <input> is neutralised by the Meridian reset (so the
  // Aurora/Glass input borders and focus colours never reach it). The wrapper shows the focus ring.
  let { value = $bindable(''), label, placeholder, type = 'text', id, mono = false, oninput, onkeydown, inputEl = $bindable() }: {
    value?: string;
    /** visible label above the field (omit only when an aria-label-able context names it) */
    label: string;
    placeholder?: string;
    type?: 'text' | 'search' | 'time' | 'number';
    id?: string;
    mono?: boolean;
    oninput?: (v: string) => void;
    onkeydown?: (e: KeyboardEvent) => void;
    inputEl?: HTMLInputElement;
  } = $props();
  const uid = $derived(id ?? `lbin-${Math.random().toString(36).slice(2, 8)}`);
</script>

<label class="lb-field" for={uid}>
  <span class="lb-lab">{label}</span>
  <span class="lb-box" class:lb-mono={mono}><input id={uid} {type} {placeholder} bind:value bind:this={inputEl} oninput={() => oninput?.(value)} {onkeydown} /></span>
</label>

<style>
  .lb-field { display: grid; gap: 4px; }
  .lb-lab { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); letter-spacing: .01em; }
  .lb-box { display: flex; align-items: center; height: 28px; padding: 0 8px; background: var(--lb-sheet); border: 1px solid var(--lb-rule); font: 400 13px/1 var(--lb-f-ui); color: var(--lb-ink); }
  /* the input itself inherits font and colour (the Meridian reset neutralises inputs) */
  .lb-box:focus-within { outline: 2px solid var(--lb-ink); outline-offset: 2px; }
  .lb-box input { flex: 1; min-width: 0; }
  .lb-mono { font-family: var(--lb-f-key); }
  /* no outside glyphs (DESIGN §2.6): the native clock / calendar button is hidden; the field still takes typed times */
  .lb-box input::-webkit-calendar-picker-indicator { display: none; }
  @media (max-width: 767px) { .lb-box { height: 44px; font-size: 16px; } .lb-lab { font-size: 12px; } }
</style>
