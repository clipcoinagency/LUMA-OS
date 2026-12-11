<script lang="ts">
  // Single-choice segmented control: radio-group semantics, roving tabindex, arrow keys.
  // Equal columns by default. If a label cannot fit its column (a look that never breaks words, five options on a
  // 360px phone) the control switches to content-sized columns and scrolls sideways; the pill is then placed from
  // the real button instead of a fraction of the width. Looks that wrap long labels never get there.
  import { tick } from 'svelte';
  import { overflowsColumns, scrollTarget } from './segFit';
  import { reducedMotion } from '../motion';
  interface Option { value: string; label: string }
  interface Props { label: string; options: Option[]; value?: string; onchange?: (v: string) => void; size?: 'sm' | 'md' }
  let { label, options, value = $bindable(''), onchange, size = 'md' }: Props = $props();
  let buttons: HTMLButtonElement[] = $state([]);
  let host: HTMLDivElement | undefined = $state();
  let scroll = $state(false);
  let pillAt = $state({ left: 0, width: 0 });
  const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));

  function fit(move = false) {
    const h = host;
    if (!h) return;
    const btns = buttons.filter(Boolean);
    if (!scroll && overflowsColumns(btns.map((b) => ({ content: b.scrollWidth, box: b.clientWidth })))) scroll = true;
    if (!scroll) return;
    const b = buttons[index];
    if (!b) return;
    pillAt = { left: b.offsetLeft, width: b.offsetWidth };
    if (move && h.scrollWidth > h.clientWidth + 1) {
      const left = scrollTarget({ left: b.offsetLeft, width: b.offsetWidth }, h.clientWidth, h.scrollWidth);
      if (Math.abs(h.scrollLeft - left) > 2) h.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }
  $effect(() => {
    void index; void options.length;
    void tick().then(() => fit(true));
  });
  $effect(() => {
    const h = host;
    if (!h || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => fit(false));
    ro.observe(h);
    void document.fonts?.ready.then(() => fit(false));
    return () => ro.disconnect();
  });

  function select(i: number, focus = false) {
    const o = options[i];
    if (!o) return;
    value = o.value;
    onchange?.(o.value);
    if (focus) buttons[i]?.focus();
  }
  function onkey(e: KeyboardEvent) {
    const n = options.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select((index + 1) % n, true); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select((index - 1 + n) % n, true); }
  }
</script>

<div class="seg {size}" class:scroll bind:this={host} role="radiogroup" aria-label={label} tabindex="-1" onkeydown={onkey}
  style="--n:{options.length};--i:{index};--pl:{pillAt.left}px;--pw:{pillAt.width}px">
  <span class="pill" aria-hidden="true"></span>
  {#each options as o, i (o.value)}
    <button bind:this={buttons[i]} type="button" role="radio" aria-checked={o.value === value}
      tabindex={o.value === value || (!value && i === 0) ? 0 : -1} onclick={() => select(i)}>{o.label}</button>
  {/each}
</div>

<style>
  .seg {
    position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); padding: 4px;
    border-radius: calc(var(--radius-btn) + 4px); background: var(--surface-2); border: 1px solid var(--border);
  }
  :global([data-theme='dark']) .seg { border-radius: calc(var(--radius-sm) + 2px); }
  .pill {
    position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / var(--n));
    transform: translateX(calc(var(--i) * 100%)); border-radius: var(--radius-btn); background: var(--surface);
    box-shadow: var(--shadow-1), var(--glow); transition: transform var(--dur-slow) var(--ease-out);
  }
  :global([data-theme='dark']) .pill { border-radius: var(--radius-sm); background: var(--surface-3); }
  button {
    position: relative; z-index: 1; min-height: 40px; border: 0; background: none; cursor: pointer; font-weight: 600;
    color: var(--text-2); border-radius: var(--radius-btn); padding: 0 var(--space-3); transition: color var(--dur) var(--ease-out);
    min-width: 0; line-height: 1.15; overflow-wrap: anywhere;   /* long labels wrap instead of pushing the control off the screen */
  }
  .sm button { min-height: 32px; font-size: var(--text-sm); }
  @media (max-width: 420px) { button { padding: 4px 4px; } }
  button[aria-checked='true'] { color: var(--text); }
  /* labels did not fit equal columns: content-sized columns, sideways scroll, pill placed from the real button */
  .seg.scroll { grid-template-columns: repeat(var(--n), minmax(max-content, 1fr)); overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .seg.scroll::-webkit-scrollbar { display: none; }
  .seg.scroll button { white-space: nowrap; }
  .seg.scroll .pill { left: 0; width: var(--pw); transform: translateX(var(--pl)); transition: transform var(--dur-slow) var(--ease-out), width var(--dur-slow) var(--ease-out); }

  /* ---- Almanac ---------------------------------------------------------------- */
  :global(:root[data-style='almanac']) .seg { background: transparent; border: 1px solid var(--text); padding: 3px; border-radius: 999px; }
  :global(:root[data-style='almanac']) .pill { top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / var(--n)); background: var(--text); box-shadow: none; border-radius: 999px; }
  :global(:root[data-style='almanac']) button { font-weight: 500; }
  :global(:root[data-style='almanac']) button[aria-checked='true'] { color: var(--bg); }
</style>
