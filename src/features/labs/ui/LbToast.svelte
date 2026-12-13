<script lang="ts">
  // Toast (DESIGN §5.32): bottom-left, sheet fill, 1px ink, no shadow, one at a time. "Z Undo" when it has an action.
  import { lbToast } from './toast.svelte';
  import { labsKeys } from '../keys.svelte';
  import LbKey from './LbKey.svelte';
  const t = $derived(lbToast.current);
  $effect(() => {
    if (!t?.action) return;
    return labsKeys.register([{ key: 'z', run: () => { void lbToast.act(); } }]);
  });
</script>

<div class="lb-toast-host" aria-live="polite">
  {#if t}
    {#key t.id}
      <div class="lb-toast" role="status" onpointerenter={() => lbToast.hold()} onpointerleave={() => lbToast.resume()} onfocusin={() => lbToast.hold()}>
        <span class="lb-txt">{t.text}</span>
        {#if t.action}<button type="button" class="lb-act" onclick={() => lbToast.act()}><LbKey keys="Z" />{t.action.label}</button>{/if}
        <button type="button" class="lb-x" aria-label="Dismiss" onclick={() => lbToast.dismiss()}>×</button>
      </div>
    {/key}
  {/if}
</div>

<style>
  .lb-toast-host { position: fixed; left: 24px; bottom: calc(42px + env(safe-area-inset-bottom)); z-index: 60; pointer-events: none; }
  .lb-toast {
    display: flex; align-items: center; gap: 12px; max-width: min(420px, calc(100vw - 32px)); min-height: 36px; padding: 6px 8px 6px 12px;
    background: var(--lb-sheet); color: var(--lb-ink); border: 1px solid var(--lb-ink); font: 400 13px/1.3 var(--lb-f-ui); pointer-events: auto;
    animation: lb-toast-in var(--lb-d-step) var(--lb-ease);
  }
  .lb-txt { flex: 1; min-width: 0; }
  .lb-act, .lb-x { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 0 6px; height: 24px; border: 0; border-radius: 0; background: none; color: var(--lb-ink); font: 600 12.5px/1 var(--lb-f-ui); cursor: pointer; box-shadow: none; }
  .lb-x { font-weight: 400; color: var(--lb-ink-3); font-size: 16px; }
  .lb-act:hover, .lb-x:hover { background: var(--lb-page-2); }
  @keyframes lb-toast-in { from { transform: translateY(6px); } to { transform: none; } }
  @media (max-width: 767px) { .lb-toast-host { left: 16px; right: 16px; bottom: calc(62px + 16px + env(safe-area-inset-bottom)); } }
</style>
