<script lang="ts">
  // Toast (GLASS.md §9.6; DESIGN §5.32): bottom-centre, an L3 glass capsule, one at a time. "Z Undo" when it has an action.
  // No close button: every toast expires (5 s, 8 s with Undo). It sits 16px above whatever is at the bottom of the
  // window (the page footer, a sheet's collar, the Line status bar), so it never covers them.
  import { lbToast } from './toast.svelte';
  import { labsKeys } from '../keys.svelte';
  import LbKey from './LbKey.svelte';
  const t = $derived(lbToast.current);
  let bottom = $state<number | null>(null);
  function measure() {
    if (typeof window === 'undefined' || window.innerWidth < 768) { bottom = null; return; }
    let b = 24;
    for (const el of document.querySelectorAll<HTMLElement>('.lb-root .lb-boundary-note, .lb-root .lb-collar, .lb-root .lb-stb')) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top < window.innerHeight && r.bottom > window.innerHeight - 140) b = Math.max(b, window.innerHeight - r.top + 12);
    }
    bottom = Math.round(b);
  }
  $effect(() => {
    if (!t) return;
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('scroll', measure, true); window.removeEventListener('resize', measure); };
  });
  $effect(() => {
    if (!t?.action) return;
    return labsKeys.register([{ key: 'z', run: () => { void lbToast.act(); } }]);
  });
</script>

<div class="lb-toast-host" aria-live="polite" style:bottom={bottom !== null ? `${bottom}px` : null}>
  {#if t}
    {#key t.id}
      <div class="lb-toast" role="status" onpointerenter={() => lbToast.hold()} onpointerleave={() => lbToast.resume()} onfocusin={() => lbToast.hold()}>
        <span class="lb-txt">{t.text}</span>
        {#if t.action}<button type="button" class="lb-act" onclick={() => lbToast.act()}><LbKey keys="Z" />{t.action.label}</button>{/if}
      </div>
    {/key}
  {/if}
</div>

<style>
  /* centred, 12px above the footer / dock / status bar: Undo is the action that most needs to be reachable and visible */
  .lb-toast-host { position: fixed; left: 0; right: 0; bottom: calc(42px + env(safe-area-inset-bottom)); z-index: 60; display: flex; justify-content: center; pointer-events: none; }
  /* L3 glass capsule that springs up from below */
  .lb-toast {
    display: flex; align-items: center; gap: 12px; max-width: min(520px, calc(100vw - 32px)); min-height: 42px; padding: 6px 6px 6px 16px; box-sizing: border-box;
    border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    color: var(--lb-ink); box-shadow: var(--lb-sh-glass-3);
    font: 500 13px/1.35 var(--lb-f-ui); pointer-events: auto;
    animation: lb-toast-in var(--lb-d-panel) var(--lb-ease-spring) both;
  }
  .lb-txt { flex: 1; min-width: 0; }
  .lb-act {
    display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 0 12px 0 6px; height: 30px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-accent-t); color: var(--lb-accent-ink); font: 600 12.5px/1 var(--lb-f-ui); cursor: pointer; box-shadow: none;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-act:hover { background: var(--lb-accent-p); }
  .lb-act:active { transform: scale(var(--lb-press)); }
  /* a modal bottom sheet (Reflow preview, Inspector, Command) owns the screen: the toast waits, then returns when it closes */
  :global(:root[data-labs] .lb-root:has(#lb-layer .lb-bs-scrim)) .lb-toast-host { opacity: 0; visibility: hidden; transition: none; }
  .lb-toast-host { transition: opacity var(--lb-d-panel) var(--lb-ease) var(--lb-d-panel), visibility var(--lb-d-flap) linear var(--lb-d-panel); }
  @keyframes lb-toast-in { from { opacity: 0; transform: translateY(16px) scale(.94); } to { opacity: 1; transform: none; } }
  @media (max-width: 767px) { .lb-toast-host { left: 12px; right: 12px; bottom: calc(62px + 12px + env(safe-area-inset-bottom)); } }
</style>
