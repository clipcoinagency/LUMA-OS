<script lang="ts">
  // Popover / menu (GLASS.md §9.3): L3 glass, max 320 wide. Opens below its anchor (scale-and-fade from that side) and flips
  // above when cramped. Esc and a press outside close it and return focus to the anchor. Rendered in #lb-layer.
  // Menu rows: give buttons the class "lb-row" (30 high, 44 on phone) and put an LbKey at the end.
  import type { Snippet } from 'svelte';
  import { labsKeys } from '../keys.svelte';
  import { portal } from './portal';
  let { open, anchor, onclose, label, role = 'dialog', width = 280, align = 'start', children }: {
    open: boolean;
    anchor: HTMLElement | null | undefined;
    onclose: () => void;
    label: string;
    role?: 'dialog' | 'menu';
    width?: number;
    align?: 'start' | 'end';
    children: Snippet;
  } = $props();
  let el: HTMLDivElement | undefined = $state();
  let pos = $state({ top: 0, left: 0, above: false });

  function place() {
    if (!anchor || !el) return;
    const a = anchor.getBoundingClientRect();
    const h = el.offsetHeight, w = Math.min(width, window.innerWidth - 16);
    // phone: keep clear of the bottom nav and the toast above it (62 + 16 + 48), so a toast never covers the actions
    const bottomLimit = window.innerHeight - (window.innerWidth < 768 ? 126 : 16);
    // below when it fits, else above when it fits, else as low as it can go without passing the limit
    // an 8px anchor offset, and never closer than 8px to the app bar a popover opens from
    const GAP = 8;
    const bar = window.innerWidth >= 768 ? document.querySelector('.lb-root .lb-bar') : null;
    const minTop = Math.max(8, bar ? bar.getBoundingClientRect().bottom + 8 : 8);
    const top = a.bottom + GAP + h <= bottomLimit ? a.bottom + GAP : a.top - GAP - h >= minTop ? a.top - GAP - h : Math.max(minTop, bottomLimit - h);
    const left = align === 'end' ? a.right - w : a.left;
    // an anchor below the fold (a page footer) still opens the popover inside the window
    const t = Math.max(minTop, Math.min(top, bottomLimit - h));
    pos = { top: t, left: Math.max(8, Math.min(left, window.innerWidth - w - 8)), above: t + h <= a.top };
  }

  $effect(() => {
    if (!open) return;
    const prev = anchor;
    queueMicrotask(() => { place(); el?.querySelector<HTMLElement>('button:not([aria-disabled="true"]), [href], input, [tabindex="0"]')?.focus(); });
    const off = labsKeys.register([{ key: 'Escape', allowInInput: true, run: () => onclose() }]);
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (el?.contains(t) || anchor?.contains(t)) return;
      onclose();
    };
    const re = () => place();
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('resize', re);
    window.addEventListener('scroll', re, true);
    return () => {
      off();
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('resize', re);
      window.removeEventListener('scroll', re, true);
      if (prev && document.activeElement && (el?.contains(document.activeElement) || document.activeElement === document.body)) prev.focus();
    };
  });
</script>

{#if open}
  <div class="lb-pop" use:portal bind:this={el} {role} aria-label={label} style="top:{pos.top}px;left:{pos.left}px;width:{width}px;--lb-pop-origin:{pos.above ? 'bottom' : 'top'} {align === 'end' ? 'right' : 'left'};--lb-pop-dy:{pos.above ? 6 : -6}px">
    {@render children()}
  </div>
{/if}

<style>
  /* L3 glass (GLASS.md §3, §9.3): gloss + glass-3 fill + blur-3, the bright rim, sh-3. Opens with a springy
     scale-and-fade from the side of its anchor (--lb-d-panel, --lb-ease-spring); closes instantly. */
  .lb-pop {
    position: fixed; z-index: 30; max-width: min(320px, calc(100vw - 16px)); max-height: calc(100dvh - 24px); overflow: auto; box-sizing: border-box; padding: 8px 0;
    background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    color: var(--lb-ink); border-radius: var(--lb-r-xl); box-shadow: var(--lb-sh-glass-3);
    font: 400 12.5px/1.35 var(--lb-f-ui); transform-origin: var(--lb-pop-origin, top left);
    animation: lb-pop-in var(--lb-d-panel) var(--lb-ease-spring) both;
  }
  @keyframes lb-pop-in { from { opacity: 0; transform: translateY(var(--lb-pop-dy, -6px)) scale(.94); } to { opacity: 1; transform: none; } }
  /* menu rows: inset, rounded, a soft fill on hover */
  .lb-pop :global(.lb-row) {
    display: flex; align-items: center; gap: 8px; width: calc(100% - 12px); min-height: 30px; padding: 0 10px; margin: 0 6px; box-sizing: border-box; border: 0;
    border-radius: var(--lb-r-sm); background: none; color: var(--lb-ink); font: 400 12.5px/1.2 var(--lb-f-ui); text-align: left; cursor: pointer; box-shadow: none;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-pop :global(.lb-row:active) { transform: scale(.985); }
  .lb-pop :global(.lb-row > .lb-keys) { margin-left: auto; }
  .lb-pop :global(.lb-row:hover) { background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), var(--lb-sh-1); }
  .lb-pop :global(.lb-row:active) { background: var(--lb-fill-3); }
  .lb-pop :global(.lb-row[aria-disabled='true']) { color: var(--lb-ink-4); cursor: default; background: none; }
  .lb-pop :global(.lb-sep) { height: 0; margin: 6px 14px; border-top: 1px solid var(--lb-rule-2); }
  @media (max-width: 767px) { .lb-pop { border-radius: var(--lb-r-2xl); } .lb-pop :global(.lb-row) { min-height: 44px; font-size: 14px; border-radius: var(--lb-r-md); } }
</style>
