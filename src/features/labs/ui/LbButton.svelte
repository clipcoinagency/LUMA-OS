<script lang="ts">
  // Buttons (DESIGN §5.31). primary = ink fill · outline = 1px ink · quiet = 1px rule · link = underlined text.
  // A button with a key shows its key cap first ("P Plan"). Disabled uses aria-disabled (stays focusable, no action).
  import type { Snippet } from 'svelte';
  import LbKey from './LbKey.svelte';
  let {
    variant = 'outline', size = 'md', key, disabled = false, href, type = 'button', title, label, pressed, onclick, children,
  }: {
    variant?: 'primary' | 'outline' | 'quiet' | 'link';
    /** sm 24 · md 28 · lg 36 (Close) · touch 44 (phone) */
    size?: 'sm' | 'md' | 'lg' | 'touch';
    key?: string;
    disabled?: boolean;
    href?: string;
    type?: 'button' | 'submit';
    title?: string;
    /** aria-label when the visible text isn't enough */
    label?: string;
    /** toggle buttons: aria-pressed */
    pressed?: boolean;
    onclick?: (e: MouseEvent) => void;
    children: Snippet;
  } = $props();
  const click = (e: MouseEvent) => { if (disabled) { e.preventDefault(); return; } onclick?.(e); };
</script>

{#if href && !disabled}
  <a class="lb-btn lb-{variant} lb-{size}" {href} {title} aria-label={label} onclick={click}>
    {#if key}<LbKey keys={key} onInk={variant === 'primary'} />{/if}<span>{@render children()}</span>
  </a>
{:else}
  <button class="lb-btn lb-{variant} lb-{size}" {type} {title} aria-label={label} aria-disabled={disabled || undefined} aria-pressed={pressed} onclick={click}>
    {#if key}<LbKey keys={key} onInk={variant === 'primary'} />{/if}<span>{@render children()}</span>
  </button>
{/if}

<style>
  .lb-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 12px; margin: 0;
    font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink); background: var(--lb-sheet); border: 1px solid var(--lb-ink);
    border-radius: 0; box-shadow: none; text-decoration: none; cursor: pointer; white-space: nowrap;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-sm { height: 24px; padding: 0 8px; }
  .lb-lg { height: 36px; padding: 0 16px; }
  .lb-touch { height: 44px; padding: 0 16px; font-size: 14px; }
  .lb-primary { background: var(--lb-ink); color: var(--lb-on-ink); font-weight: 600; }
  .lb-primary:hover { background: var(--lb-ink-hover); }
  .lb-outline:hover, .lb-quiet:hover { background: var(--lb-page-2); }
  .lb-quiet { border-color: var(--lb-rule); }
  .lb-link { height: auto; padding: 0; border: 0; background: none; text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 2px; }
  .lb-link:hover { text-decoration-color: var(--lb-ink); }
  .lb-btn[aria-disabled='true'] { color: var(--lb-ink-4); border-color: var(--lb-rule-2); background: var(--lb-sheet); cursor: default; }
  .lb-btn[aria-pressed='true'] { background: var(--lb-ink); color: var(--lb-on-ink); }
  /* phone: no keyboard, so no key caps on buttons */
  @media (max-width: 767px) { .lb-btn > :global(.lb-keys) { display: none; } }
</style>
