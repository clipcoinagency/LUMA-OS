<script lang="ts">
  // Phone bottom sheet and tablet drawer (GLASS.md §9.3; DESIGN §5.14 Shelf, §5.16 Inspector, §6.2, §6.3). Rendered in #lb-layer
  // (inside .lb-root, so it has the tokens).
  //  side="bottom": a sheet above the phone bottom nav with a 36×3 grab handle and three detents — peek (196 px:
  //    head + 2 items), half (50%), full (92%). Drag the handle (or use ↑/↓ / Enter on it) to change detent; the
  //    height follows the pointer and snaps to the nearest detent on release. A peeking sheet is not modal.
  //  side="right": the tablet overlay drawer (304 wide, L3 glass, floating 8px inside the window).
  // Opening slides with transform only (--lb-d-sheet, ease-out; 0 under reduced motion); detent changes glide on a spring. `onclose` enables Esc and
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
  /* the scrim: a light veil with a soft blur (one blurred layer; GLASS.md §11) that fades in */
  .lb-bs-scrim {
    position: absolute; inset: 0; background: var(--lb-scrim); -webkit-backdrop-filter: var(--lb-blur-scrim); backdrop-filter: var(--lb-blur-scrim);
    pointer-events: auto; animation: lb-bs-fade var(--lb-d-panel) var(--lb-ease) both;
  }
  .lb-bs {
    position: absolute; display: flex; flex-direction: column; pointer-events: auto; color: var(--lb-ink); font: 400 13px/1.4 var(--lb-f-ui);
    background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    box-shadow: var(--lb-sh-glass-3);
  }
  /* the phone sheet: rounded top corners, springs up (a small overshoot on --lb-ease-spring); the height follows the
     finger while dragging */
  .lb-bs-bottom {
    left: 6px; right: 6px; bottom: 0; border-radius: var(--lb-r-2xl) var(--lb-r-2xl) 0 0;
    animation: lb-bs-up var(--lb-d-sheet) var(--lb-ease-spring) both;
    transition: height var(--lb-d-panel) var(--lb-ease-spring);
  }
  .lb-bs-bottom.lb-bs-drag { transition: none; }
  .lb-bs-bottom.lb-bs-nav { bottom: calc(62px + env(safe-area-inset-bottom)); border-radius: var(--lb-r-2xl); }
  /* the tablet drawer floats 8px inside the window, under the app bar and the notice strips (Exit, tabs and the timer
     stay in reach) */
  .lb-bs-veil {
    position: absolute; left: 0; right: 312px; top: calc(48px + var(--lb-banner-h, 0px)); bottom: 0; z-index: 12; background: var(--lb-scrim); opacity: .35; pointer-events: none;
    animation: lb-bs-fade var(--lb-d-panel) var(--lb-ease) both;
  }
  .lb-bs-right {
    top: calc(48px + var(--lb-banner-h, 0px) + 8px); right: 8px; bottom: 8px; width: 304px; max-width: calc(100vw - 16px); border-radius: var(--lb-r-xl); overflow: hidden;
    animation: lb-bs-in var(--lb-d-sheet) var(--lb-ease-spring) both;
  }
  .lb-bs-handle {
    display: grid; place-items: center; flex: none; width: 100%; height: 24px; margin: 0; padding: 0; border: 0; border-radius: var(--lb-r-2xl) var(--lb-r-2xl) 0 0;
    background: none; box-shadow: none; cursor: grab; touch-action: none;
  }
  .lb-bs-handle i { display: block; width: 38px; height: 5px; border-radius: var(--lb-r-pill); background: var(--lb-fill-3); box-shadow: var(--lb-hi-soft); transition: background-color var(--lb-d-hover) var(--lb-ease), width var(--lb-d-snap) var(--lb-ease); }
  .lb-bs-handle:hover i { background: var(--lb-ink-4); }
  .lb-bs-drag .lb-bs-handle { cursor: grabbing; }
  .lb-bs-drag .lb-bs-handle i { width: 46px; background: var(--lb-ink-4); }
  .lb-bs-head { flex: none; box-shadow: inset 0 -1px 0 var(--lb-rule-2); }
  .lb-bs-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
  @keyframes lb-bs-up { from { transform: translateY(105%); } to { transform: none; } }
  @keyframes lb-bs-in { from { transform: translateX(calc(100% + 16px)); opacity: .6; } to { transform: none; opacity: 1; } }
  @keyframes lb-bs-fade { from { opacity: 0; } }
</style>
