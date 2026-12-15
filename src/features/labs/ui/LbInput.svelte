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
  .lb-field { display: grid; gap: 5px; }
  .lb-lab { font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2); }
  /* the well: a translucent neutral fill cut into the glass; on focus it turns white glass with a soft accent ring */
  .lb-box {
    display: flex; align-items: center; height: 32px; padding: 0 11px; box-sizing: border-box; border-radius: var(--lb-r-md);
    background: var(--lb-fill-1); box-shadow: inset 0 1px 2px var(--lb-fill-1), inset 0 0 0 1px var(--lb-edge-2); font: 400 13px/1 var(--lb-f-ui); color: var(--lb-ink);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-box:hover { background: var(--lb-fill-2); }
  .lb-box:focus-within { background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  /* the input itself inherits font and colour (the Meridian reset neutralises inputs) */
  .lb-box input { flex: 1; min-width: 0; }
  .lb-box input::placeholder { color: var(--lb-ink-3); opacity: 1; }
  .lb-mono { font-family: var(--lb-f-key); }
  /* no outside glyphs: the native clock / calendar button is hidden; the field still takes typed times */
  .lb-box input::-webkit-calendar-picker-indicator { display: none; }
  @media (max-width: 767px) { .lb-box { height: 44px; font-size: 16px; border-radius: var(--lb-r-lg); } .lb-lab { font-size: 12px; } }
</style>
