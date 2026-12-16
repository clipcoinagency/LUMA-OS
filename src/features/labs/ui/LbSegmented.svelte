<script lang="ts" generics="T extends string | number">
  // Segmented control (GLASS.md §9.2): a radiogroup with roving focus (←/→) in a pill well; a white glass thumb glides
  // to the active segment (ui/glide.ts).
  import LbKey from './LbKey.svelte';
  import { glide } from './glide';
  let { options, value, onchange, label, size = 'md' }: {
    options: { value: T; label: string; key?: string; disabled?: boolean; /** a small amber dot after the label */ dot?: boolean; title?: string }[];
    value: T;
    onchange: (v: T) => void;
    /** aria-label of the group */
    label: string;
    /** md 28 · lg 30 · touch 36 */
    size?: 'md' | 'lg' | 'touch';
  } = $props();
  let host: HTMLDivElement | undefined = $state();
  function key(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const live = options.filter((o) => !o.disabled);
    const i = live.findIndex((o) => o.value === value);
    const n = live[(i + (e.key === 'ArrowRight' ? 1 : -1) + live.length) % live.length];
    if (!n) return;
    onchange(n.value);
    queueMicrotask(() => host?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  }
</script>

<div class="lb-seg lb-{size}" role="radiogroup" aria-label={label} bind:this={host} tabindex="-1" onkeydown={key} use:glide={{ sel: '[aria-checked="true"]', key: value }}>
  <i class="lb-thumb" aria-hidden="true"></i>
  {#each options as o (o.value)}
    <button type="button" role="radio" aria-checked={o.value === value} tabindex={o.value === value ? 0 : -1} aria-disabled={o.disabled || undefined} title={o.title}
      onclick={() => { if (!o.disabled) onchange(o.value); }}>
      {#if o.key}<LbKey keys={o.key} />{/if}{o.label}{#if o.dot}<i class="lb-od" aria-hidden="true"></i>{/if}
    </button>
  {/each}
</div>

<style>
  .lb-seg {
    position: relative; display: inline-flex; align-items: stretch; height: 28px; padding: 2px; gap: 2px; box-sizing: border-box;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 1px 2px var(--lb-fill-1), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-thumb {
    position: absolute; left: 0; top: 2px; bottom: 2px; width: var(--gw, 0px); transform: translateX(var(--gx, 0px)); opacity: var(--go, 0);
    border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-sel); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1), 0 3px 12px -4px var(--lb-iris-glow); pointer-events: none;
    transition: transform var(--lb-d-panel) var(--lb-ease-spring), width var(--lb-d-panel) var(--lb-ease-spring), opacity var(--lb-d-hover) var(--lb-ease);
  }
  .lb-seg button {
    position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 5px; padding: 0 11px; margin: 0; border: 0; border-radius: var(--lb-r-pill); box-shadow: none;
    background: transparent; color: var(--lb-ink-2); font: 500 12px/1 var(--lb-f-ui); white-space: nowrap; cursor: pointer;
    transition: color var(--lb-d-hover) var(--lb-ease), background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-od { display: inline-block; flex: none; width: 6px; height: 6px; margin-left: 1px; border-radius: 50%; background: var(--lb-a-money); box-shadow: 0 0 6px var(--lb-a-money-g); }
  .lb-lg { height: 30px; }
  .lb-touch { height: 36px; }
  .lb-touch button { padding: 0 13px; font-size: 13.5px; }
  .lb-seg button:not([aria-checked='true']):hover { color: var(--lb-ink); background: var(--lb-fill-1); }
  .lb-seg button:active { transform: scale(var(--lb-press)); }
  .lb-seg button[aria-checked='true'] { color: var(--lb-ink); font-weight: 650; }
  .lb-seg button[aria-disabled='true'] { color: var(--lb-ink-4); cursor: default; background: transparent; }
</style>
