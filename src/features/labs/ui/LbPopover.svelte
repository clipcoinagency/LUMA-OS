<script lang="ts">
  // Popover / menu (DESIGN §5.32): sheet fill, 1px ink, float shadow, max 320 wide. Opens below its anchor and flips
  // above when cramped. Esc and a press outside close it and return focus to the anchor. Rendered in #lb-layer.
  // Menu rows: give buttons the class "lb-row" (28 high, 44 on phone) and put an LbKey at the end.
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
  let pos = $state({ top: 0, left: 0 });

  function place() {
    if (!anchor || !el) return;
    const a = anchor.getBoundingClientRect();
    const h = el.offsetHeight, w = Math.min(width, window.innerWidth - 16);
    // phone: keep clear of the bottom nav and the toast above it (62 + 16 + 48), so a toast never covers the actions
    const bottomLimit = window.innerHeight - (window.innerWidth < 768 ? 126 : 16);
    // below when it fits, else above when it fits, else as low as it can go without passing the limit
    const top = a.bottom + 4 + h <= bottomLimit ? a.bottom + 4 : a.top - 4 - h >= 8 ? a.top - 4 - h : Math.max(8, bottomLimit - h);
    const left = align === 'end' ? a.right - w : a.left;
    // an anchor below the fold (a page footer) still opens the popover inside the window
    pos = { top: Math.max(8, Math.min(top, bottomLimit - h)), left: Math.max(8, Math.min(left, window.innerWidth - w - 8)) };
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
  <div class="lb-pop" use:portal bind:this={el} {role} aria-label={label} style="top:{pos.top}px;left:{pos.left}px;width:{width}px">
    {@render children()}
  </div>
{/if}

<style>
  .lb-pop {
    position: fixed; z-index: 30; max-width: min(320px, calc(100vw - 16px)); max-height: calc(100dvh - 24px); overflow: auto; box-sizing: border-box; padding: 8px 0;
    background: var(--lb-sheet); color: var(--lb-ink); border: 1px solid var(--lb-ink); box-shadow: var(--lb-shadow-float);
    font: 400 12.5px/1.3 var(--lb-f-ui);
  }
  .lb-pop :global(.lb-row) {
    display: flex; align-items: center; gap: 8px; width: 100%; min-height: 28px; padding: 0 12px; margin: 0; border: 0; border-radius: 0;
    background: none; color: var(--lb-ink); font: 400 12.5px/1.2 var(--lb-f-ui); text-align: left; cursor: pointer; box-shadow: none;
  }
  .lb-pop :global(.lb-row > .lb-keys) { margin-left: auto; }
  .lb-pop :global(.lb-row:hover) { background: var(--lb-page-2); }
  .lb-pop :global(.lb-row[aria-disabled='true']) { color: var(--lb-ink-4); cursor: default; background: none; }
  .lb-pop :global(.lb-sep) { height: 0; margin: 6px 0; border-top: 1px solid var(--lb-rule-2); }
  @media (max-width: 767px) { .lb-pop :global(.lb-row) { min-height: 44px; font-size: 14px; } }
</style>
