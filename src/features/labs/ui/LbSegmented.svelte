<script lang="ts" generics="T extends string | number">
  // Segmented control (DESIGN §5.31): a radiogroup with roving focus (←/→). Active segment = ink fill.
  import LbKey from './LbKey.svelte';
  let { options, value, onchange, label, size = 'md' }: {
    options: { value: T; label: string; key?: string; disabled?: boolean }[];
    value: T;
    onchange: (v: T) => void;
    /** aria-label of the group */
    label: string;
    /** md 24 · lg 26 · touch 32 */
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

<div class="lb-seg lb-{size}" role="radiogroup" aria-label={label} bind:this={host} tabindex="-1" onkeydown={key}>
  {#each options as o (o.value)}
    <button type="button" role="radio" aria-checked={o.value === value} tabindex={o.value === value ? 0 : -1} aria-disabled={o.disabled || undefined}
      onclick={() => { if (!o.disabled) onchange(o.value); }}>
      {#if o.key}<LbKey keys={o.key} onInk={o.value === value} />{/if}{o.label}
    </button>
  {/each}
</div>

<style>
  .lb-seg { display: inline-flex; border: 1px solid var(--lb-rule); background: var(--lb-sheet); }
  .lb-seg button {
    display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 10px; margin: 0; border: 0; border-radius: 0; box-shadow: none;
    background: transparent; color: var(--lb-ink-2); font: 400 12px/1 var(--lb-f-ui); cursor: pointer;
  }
  .lb-seg button + button { border-left: 1px solid var(--lb-rule); }
  .lb-lg button { height: 24px; }
  .lb-touch button { height: 30px; padding: 0 12px; font-size: 13px; }
  .lb-seg button:hover { background: var(--lb-page-2); }
  .lb-seg button[aria-checked='true'] { background: var(--lb-ink); color: var(--lb-on-ink); font-weight: 600; }
  .lb-seg button[aria-disabled='true'] { color: var(--lb-ink-4); cursor: default; }
</style>
