<script lang="ts">
  // Single-choice segmented control: radio-group semantics, roving tabindex, arrow keys.
  // Equal columns by default. If a label cannot fit its column (a look that never breaks words, five options on a
  // 360px phone) the control switches to content-sized columns and scrolls sideways; the pill is then placed from
  // the real button instead of a fraction of the width. Looks that wrap long labels never get there.
  import { tick } from 'svelte';
  import { overflowsColumns, scrollTarget } from './segFit';
  import { reducedMotion, dur } from '../motion';
  import { lens } from './lens';
  interface Option { value: string; label: string }
  interface Props { label: string; options: Option[]; value?: string; onchange?: (v: string) => void; size?: 'sm' | 'md' }
  let { label, options, value = $bindable(''), onchange, size = 'md' }: Props = $props();
  let buttons: HTMLButtonElement[] = $state([]);
  let host: HTMLDivElement | undefined = $state();
  let scroll = $state(false);
  let pillAt = $state({ left: 0, width: 0 });
  const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));
  let pill: HTMLSpanElement | undefined = $state();

  // Glass: the thumb is a clear lens capsule that stretches with its speed while it travels (scaleX 1 + |v|·0.0008,
  // at most 1.25), squashes to .94 when it stops and springs back. Individual `scale`, so it composes with the
  // translate the CSS transition is doing. Never under reduced motion.
  let lastIndex = -1;
  $effect(() => {
    const i = index;
    const from = lastIndex;
    lastIndex = i;
    const p = pill;
    if (from < 0 || from === i || !p || document.documentElement.dataset.style !== 'glass' || reducedMotion() || typeof p.animate !== 'function') return;
    const ms = dur(420);
    if (!ms) return;
    const dist = Math.abs(i - from) * (p.offsetWidth || 60);
    const v = dist / (ms / 1000) * 0.6;   // px/s over the busy part of the glide
    const sx = 1 + Math.min(v * 0.0008, 0.25);
    p.animate([
      { scale: '1 1' },
      { scale: `${sx.toFixed(3)} ${(1 - (sx - 1) * 0.35).toFixed(3)}`, offset: 0.35 },
      { scale: '.94 1.04', offset: 0.72 },
      { scale: '1 1' },
    ], { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  });

  function fit(move = false) {
    const h = host;
    if (!h) return;
    const btns = buttons.filter(Boolean);
    // Glass only: every other look keeps main's equal columns (its long labels wrap instead)
    if (document.documentElement.dataset.style !== 'glass') { scroll = false; return; }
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
  <span class="pill" aria-hidden="true" bind:this={pill} use:lens={{ mag: 1.12, xl: true, bezel: 5, disp: 5 }}></span>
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

  /* ---- Glass (light table) ------------------------------------------------------
     the track is Regular glass; the thumb a clear lens capsule riding in it (on the roomiest desktops it refracts
     and magnifies the track, 1.12×: lens.ts, { xl }) */
  :global(:root[data-style='glass']) .seg {
    border: 0; padding: 4px; border-radius: 999px;
    background: linear-gradient(var(--light), rgba(255, 255, 255, .42), rgba(255, 255, 255, .14)), rgba(14, 21, 48, .065);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .8), inset 0 -1px 1px rgba(255, 255, 255, .5), 0 0 0 .5px rgba(14, 21, 48, .12), inset 0 1px 3px rgba(14, 21, 48, .07);
    -webkit-backdrop-filter: blur(10px) saturate(1.7); backdrop-filter: blur(10px) saturate(1.7);
  }
  :global(:root[data-style='glass']) .pill {
    border-radius: 999px; transform-origin: 50% 50%;
    background:
      radial-gradient(80% 70% at 40% 0%, #fff, rgba(255, 255, 255, .78)),
      rgba(255, 255, 255, .5);
    box-shadow: inset 0 1px 0 #fff, inset 0 -4px 8px -6px rgba(14, 21, 48, .12), 0 0 0 .5px rgba(14, 21, 48, .12), 0 4px 10px -4px rgba(14, 21, 48, .25);
    transition: transform var(--t-mid) var(--spring);
  }
  :global(:root[data-style='glass'].lens-xl) .pill.lens {
    background: radial-gradient(80% 70% at 40% 0%, rgba(255, 255, 255, .85), rgba(255, 255, 255, .35)), rgba(255, 255, 255, .18);
    -webkit-backdrop-filter: saturate(1.2) brightness(1.04); backdrop-filter: var(--lens, ) saturate(1.2) brightness(1.04);
  }
  :global(:root[data-style='glass']) button { color: var(--text-3); font-weight: 600; }
  :global(:root[data-style='glass']) button[aria-checked='true'] { color: var(--text); }
  :global(:root[data-style='glass']) .seg.scroll .pill { transition: transform var(--t-mid) var(--spring), width var(--t-mid) var(--spring); }
  @media (prefers-reduced-transparency: reduce) { :global(:root[data-style='glass']) .seg { -webkit-backdrop-filter: none; backdrop-filter: none; background: #fbfbfd; } }
</style>
