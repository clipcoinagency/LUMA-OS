<script lang="ts">
  // Buttons (GLASS.md §9.2): primary · outline (white glass) · quiet (neutral fill) · link (accent text).
  // A button with a key shows its key cap first ("P Plan"). Disabled uses aria-disabled (stays focusable, no action).
  import type { Snippet } from 'svelte';
  import LbKey from './LbKey.svelte';
  let {
    variant = 'outline', size = 'md', key, disabled = false, href, type = 'button', title, label, pressed, onclick, children,
  }: {
    variant?: 'primary' | 'outline' | 'quiet' | 'link';
    /** sm 26 · md 30 · lg 38 (Close) · touch 44 (phone) */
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
  <a class="lb-btn lb-{variant} lb-{size}" class:lb-sheen={variant !== 'link'} {href} {title} aria-label={label} onclick={click}>
    {#if key}<LbKey keys={key} onInk={variant === 'primary'} />{/if}<span>{@render children()}</span>
  </a>
{:else}
  <button class="lb-btn lb-{variant} lb-{size}" class:lb-sheen={variant !== 'link'} {type} {title} aria-label={label} aria-disabled={disabled || undefined} aria-pressed={pressed} onclick={click}>
    {#if key}<LbKey keys={key} onInk={variant === 'primary'} />{/if}<span>{@render children()}</span>
  </button>
{/if}

<style>
  /* Glass buttons (GLASS.md §9.2). primary = luminous violet→blue gradient with a specular top edge and a coloured
     glow · outline = clear white glass (gloss + L2 fill, bright rim, sh-1) · quiet = translucent neutral fill ·
     link = accent text. Hover lifts (--lb-lift) and a band of light sweeps across (lb-sheen); press scales to
     --lb-press. All motion runs on --lb-d-* (0 under reduced motion). */
  .lb-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 13px; margin: 0; box-sizing: border-box;
    font: 500 12.5px/1 var(--lb-f-ui); letter-spacing: -.005em; color: var(--lb-ink); text-decoration: none; white-space: nowrap; cursor: pointer;
    background: var(--lb-gloss), var(--lb-glass-2); border: 0; border-radius: var(--lb-r-md);
    box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease), filter var(--lb-d-hover) var(--lb-ease);
  }
  .lb-btn:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-btn:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2); }
  .lb-sm { height: 26px; padding: 0 10px; font-size: 12px; border-radius: var(--lb-r-sm); }
  .lb-lg { height: 38px; padding: 0 18px; font-size: 13.5px; border-radius: var(--lb-r-md); }
  .lb-touch { height: 44px; padding: 0 18px; font-size: 15px; border-radius: var(--lb-r-lg); }
  .lb-primary {
    color: var(--lb-on-accent); font-weight: 600; background: var(--lb-gloss), var(--lb-accent-fill);
    box-shadow: inset 0 1px 0 var(--lb-spec), inset 0 0 0 1px var(--lb-spec-2), 0 8px 20px -8px var(--lb-accent-glow);
  }
  .lb-primary:hover { background: var(--lb-gloss), var(--lb-accent-fill); filter: brightness(1.06) saturate(1.08); box-shadow: inset 0 1px 0 var(--lb-spec), inset 0 0 0 1px var(--lb-spec-2), 0 12px 26px -8px var(--lb-accent-glow); }
  .lb-primary:active { box-shadow: inset 0 1px 0 var(--lb-spec-2), inset 0 0 0 1px var(--lb-spec-2), 0 3px 10px -4px var(--lb-accent-glow); }
  .lb-quiet { background: var(--lb-fill-1); box-shadow: none; color: var(--lb-ink-2); }
  .lb-quiet:hover { background: var(--lb-fill-2); color: var(--lb-ink); box-shadow: none; transform: none; }
  .lb-quiet:active { background: var(--lb-fill-3); box-shadow: none; }
  .lb-link {
    height: auto; padding: 0; border-radius: var(--lb-r-xs); background: none; box-shadow: none; color: var(--lb-accent-ink); font-weight: 500;
    text-decoration: underline 1px transparent; text-underline-offset: 3px;
  }
  .lb-link:hover { background: none; box-shadow: none; transform: none; text-decoration-color: currentColor; }
  .lb-link:active { box-shadow: none; }
  .lb-btn[aria-disabled='true'], .lb-btn[aria-disabled='true']:hover, .lb-btn[aria-disabled='true']:active {
    color: var(--lb-ink-3); opacity: .6; background: var(--lb-fill-1); box-shadow: none; transform: none; filter: none; cursor: default;
  }
  .lb-link[aria-disabled='true'] { background: none; }
  .lb-btn[aria-pressed='true'], .lb-btn[aria-pressed='true']:hover {
    background: var(--lb-accent-t); color: var(--lb-accent-ink); font-weight: 600; box-shadow: inset 0 0 0 1px var(--lb-accent-p);
  }
  /* phone: no keyboard, so no key caps on buttons */
  @media (max-width: 767px) { .lb-btn > :global(.lb-keys) { display: none; } }
</style>
