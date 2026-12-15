<script lang="ts">
  // Toast (DESIGN §5.32): bottom-left, sheet fill, 1px ink, no shadow, one at a time. "Z Undo" when it has an action.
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
      if (r.height > 0 && r.top < window.innerHeight && r.bottom > window.innerHeight - 140) b = Math.max(b, window.innerHeight - r.top + 16);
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
  .lb-toast-host { position: fixed; left: 24px; bottom: calc(42px + env(safe-area-inset-bottom)); z-index: 60; pointer-events: none; }
  .lb-toast {
    display: flex; align-items: center; gap: 12px; max-width: min(420px, calc(100vw - 32px)); min-height: 36px; padding: 6px 12px;
    background: var(--lb-sheet); color: var(--lb-ink); border: 1px solid var(--lb-ink); font: 400 13px/1.3 var(--lb-f-ui); pointer-events: auto;
    animation: lb-toast-in var(--lb-d-step) var(--lb-ease);
  }
  .lb-txt { flex: 1; min-width: 0; }
  .lb-act { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 0 6px; height: 24px; border: 0; border-radius: 0; background: none; color: var(--lb-ink); font: 600 12.5px/1 var(--lb-f-ui); cursor: pointer; box-shadow: none; }
  .lb-act:hover { background: var(--lb-page-2); }
  @keyframes lb-toast-in { from { transform: translateY(6px); } to { transform: none; } }
  @media (max-width: 767px) { .lb-toast-host { left: 16px; right: 16px; bottom: calc(62px + 16px + env(safe-area-inset-bottom)); } }
</style>
