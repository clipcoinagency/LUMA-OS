<script lang="ts">
  // Phone bottom sheet and tablet drawer (DESIGN §5.14 Shelf, §5.16 Inspector, §6.2, §6.3). Rendered in #lb-layer
  // (inside .lb-root, so it has the tokens).
  //  side="bottom": a sheet above the phone bottom nav with a 36×3 grab handle and three detents — peek (196 px:
  //    head + 2 items), half (50%), full (92%). Drag the handle (or use ↑/↓ / Enter on it) to change detent; the
  //    height follows the pointer and snaps to the nearest detent on release. A peeking sheet is not modal.
  //  side="right": the tablet overlay drawer (304 wide, page fill, left ink rule, float shadow).
  // Opening/closing slides with transform only (--lb-d-panel; 0 under reduced motion). `onclose` enables Esc and
  // (when modal) the scrim; omit it for a sheet that can't be dismissed (the phone Shelf peek).
  import type { Snippet } from 'svelte';
  import { labsKeys } from '../keys.svelte';
  import { portal } from './portal';

  type Detent = 'peek' | 'half' | 'full';
  let {
    open, label, side = 'bottom', detent = $bindable('half'), detents = ['peek', 'half', 'full'], peek = 196, modal, aboveNav = true, onclose, head, children,
  }: {
    open: boolean;
    /** accessible name of the sheet */
    label: string;
    side?: 'bottom' | 'right';
    /** current detent (bottom sheets) */
    detent?: Detent;
    /** the detents this sheet may rest at, lowest first */
    detents?: Detent[];
    /** peek height in px (head + 2 rows) */
    peek?: number;
    /** scrim + focus trap. Default: true unless the sheet is peeking */
    modal?: boolean;
    /** sit above the 62px phone bottom nav (+ safe area); false = to the screen bottom */
    aboveNav?: boolean;
    onclose?: () => void;
    /** fixed head (title row) above the scrolling body */
    head?: Snippet;
    children: Snippet;
  } = $props();

  let el: HTMLDivElement | undefined = $state();
  let dragPx = $state<number | null>(null);
  const isModal = $derived(modal ?? !(side === 'bottom' && detent === 'peek'));
  const navPx = () => (aboveNav ? 62 : 0);
  const avail = () => (typeof window === 'undefined' ? 800 : window.innerHeight - navPx());
  const heightOf = (d: Detent) => (d === 'peek' ? peek : d === 'half' ? Math.round(avail() * 0.5) : Math.round(avail() * 0.92));
  const height = $derived(dragPx ?? heightOf(detent));

  function step(dir: 1 | -1) {
    const i = detents.indexOf(detent);
    const n = detents[Math.max(0, Math.min(detents.length - 1, i + dir))];
    if (n) detent = n;
  }

  // handle drag: pointer events, live height, snap to nearest detent on release
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    const startY = e.clientY, startH = heightOf(detent);
    let moved = false;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture?.(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dy = startY - ev.clientY;
      if (Math.abs(dy) > 3) moved = true;
      if (moved) dragPx = Math.max(peek * 0.5, Math.min(heightOf('full'), startH + dy));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      if (moved && dragPx !== null) {
        const h = dragPx;
        if (onclose && h < peek * 0.75 && !detents.includes('peek')) onclose();
        else detent = detents.reduce((best, d) => (Math.abs(heightOf(d) - h) < Math.abs(heightOf(best) - h) ? d : best), detents[0]!);
      } else {
        // a tap on the handle: go up a detent, or back to the lowest from the top
        const i = detents.indexOf(detent);
        detent = i >= detents.length - 1 ? detents[0]! : detents[i + 1]!;
      }
      dragPx = null;
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }
  function handleKey(e: KeyboardEvent) {
    if (e.key === 'ArrowUp') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
  }

  // Esc closes (when closable); a modal sheet takes focus and gives it back on close
  $effect(() => {
    if (!open) return;
    const off = onclose ? labsKeys.register([{ key: 'Escape', allowInInput: true, run: () => onclose?.() }]) : () => {};
    const prev = document.activeElement as HTMLElement | null;
    if (isModal) queueMicrotask(() => el?.querySelector<HTMLElement>('input, button:not([aria-disabled="true"]), [href], [tabindex="0"]')?.focus());
    return () => {
      off();
      if (isModal && prev && el?.contains(document.activeElement)) prev.focus?.();
    };
  });
</script>

{#if open}
  <div class="lb-bs-layer" use:portal>
    {#if isModal}
      <div class="lb-bs-scrim" aria-hidden="true" onpointerdown={() => onclose?.()}></div>
    {:else if side === 'right'}
      <!-- the tablet drawer is not modal (cards drag from it onto the grid): a light veil, no pointer capture -->
      <div class="lb-bs-veil" aria-hidden="true"></div>
    {/if}
    <div
      bind:this={el}
      class="lb-bs lb-bs-{side}"
      class:lb-bs-nav={aboveNav}
      class:lb-bs-drag={dragPx !== null}
      role="dialog"
      aria-modal={isModal || undefined}
      aria-label={label}
      style={side === 'bottom' ? `height:${height}px` : undefined}
    >
      {#if side === 'bottom'}
        <button type="button" class="lb-bs-handle" aria-label="Resize {label}: {detent}" onpointerdown={down} onkeydown={handleKey}><i></i></button>
      {/if}
      {#if head}<div class="lb-bs-head">{@render head()}</div>{/if}
      <div class="lb-bs-body">{@render children()}</div>
    </div>
  </div>
{/if}

<style>
  .lb-bs-layer { position: fixed; inset: 0; z-index: 30; pointer-events: none; }
  .lb-bs-scrim { position: absolute; inset: 0; background: var(--lb-page); opacity: .78; pointer-events: auto; }
  .lb-bs {
    position: absolute; display: flex; flex-direction: column; pointer-events: auto; background: var(--lb-sheet); color: var(--lb-ink);
    font: 400 13px/1.35 var(--lb-f-ui);
  }
  .lb-bs-bottom {
    left: 0; right: 0; bottom: 0; border-top: 1px solid var(--lb-ink);
    animation: lb-bs-up var(--lb-d-panel) var(--lb-ease);
  }
  .lb-bs-bottom.lb-bs-nav { bottom: calc(62px + env(safe-area-inset-bottom)); }
  /* the tablet drawer sits under the app bar (Exit, tabs and the timer stay in reach) and the notice strips */
  .lb-bs-veil { position: absolute; left: 0; right: 304px; top: calc(48px + var(--lb-banner-h, 0px)); bottom: 0; z-index: 12; background: var(--lb-page); opacity: .35; pointer-events: none; }
  .lb-bs-right {
    top: calc(48px + var(--lb-banner-h, 0px)); right: 0; bottom: 0; width: 304px; max-width: 100vw; background: var(--lb-page); border-left: 1px solid var(--lb-ink);
    box-shadow: var(--lb-shadow-float-l); animation: lb-bs-in var(--lb-d-panel) var(--lb-ease);
  }
  .lb-bs-handle {
    display: grid; place-items: center; flex: none; width: 100%; height: 24px; margin: 0; padding: 0; border: 0; border-radius: 0;
    background: none; box-shadow: none; cursor: grab; touch-action: none;
  }
  .lb-bs-handle i { display: block; width: 36px; height: 3px; background: var(--lb-ink-3); }
  .lb-bs-drag .lb-bs-handle { cursor: grabbing; }
  .lb-bs-head { flex: none; border-bottom: 1px solid var(--lb-ink); }
  .lb-bs-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
  @keyframes lb-bs-up { from { transform: translateY(100%); } to { transform: none; } }
  @keyframes lb-bs-in { from { transform: translateX(100%); } to { transform: none; } }
</style>
