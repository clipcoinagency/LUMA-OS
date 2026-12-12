<script lang="ts">
  // Native <dialog>: real modal focus trapping, Esc to close, inert background — accessible by default.
  // Bottom sheet on phones, centred card on larger screens.
  // Motion: the sheet springs up from the bottom edge on phones and settles in from .96 on larger screens;
  // closing plays a quick exit (see lib/ui/modalfx.ts) while the real dialog closes at once.
  // Glass: Regular glass r32 that grows out of whatever opened it (modalfx.playDialogEnter), over a white veil;
  // inset 8px on a phone; the open sheet refracts at its edge on the lens tiers (lib/ui/lens.ts).
  import type { Snippet } from 'svelte';
  import { playDialogExit, playDialogEnter } from './modalfx';
  import { lens } from './lens';

  interface Props {
    open?: boolean;
    title: string;
    description?: string;
    size?: 'sm' | 'md' | 'lg';
    dismissible?: boolean;
    /** Glass on a desktop only: 'end' hangs the sheet under the top bar's right-hand actions (a popover), not centred */
    place?: 'center' | 'end';
    onclose?: () => void;
    children?: Snippet;
    footer?: Snippet;
  }
  let { open = $bindable(false), title, description, size = 'md', dismissible = true, place = 'center', onclose, children, footer }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();
  const uid = `m-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) { dialog.showModal(); playDialogEnter(dialog); }
    else if (!open && dialog.open) { playDialogExit(dialog); dialog.close(); }
  });

  function close() {
    open = false;
    onclose?.();
  }
  function oncancel(e: Event) {
    e.preventDefault();
    if (dismissible) close();
  }
  function onbackdrop(e: MouseEvent) {
    if (dismissible && e.target === dialog) close();
  }
</script>

<dialog bind:this={dialog} class={size} class:end={place === 'end'} aria-labelledby="{uid}-t" aria-describedby={description ? `${uid}-d` : undefined}
  {oncancel} onclick={onbackdrop}>
  <div class="sheet" use:lens={{ bezel: 22, disp: 16, radius: 32 }}>
    <header>
      <h2 id="{uid}-t">{title}</h2>
      {#if dismissible}
        <button type="button" class="x press" aria-label="Close" onclick={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      {/if}
    </header>
    {#if description}<p class="desc" id="{uid}-d">{description}</p>{/if}
    <div class="body">{@render children?.()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</dialog>

<style>
  dialog {
    padding: 0; border: 0; background: transparent; color: var(--text); max-width: 100vw; max-height: 100dvh;
    width: 100%; margin: auto auto 0; overflow: visible;
  }
  dialog::backdrop { background: var(--scrim); backdrop-filter: blur(3px); animation: fade var(--dur-slow) var(--ease-out); }
  .sheet {
    background: var(--surface); border: var(--card-border); box-shadow: var(--shadow-3);
    border-radius: var(--radius-xl) var(--radius-xl) 0 0; padding: var(--space-5) var(--space-5) max(var(--space-5), env(safe-area-inset-bottom));
    max-height: 92dvh; overflow: auto; animation: up 480ms var(--spring-smooth);
  }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  h2 { font-size: var(--text-lg); }
  .desc { color: var(--text-2); margin-top: var(--space-2); }
  .body { margin-top: var(--space-4); }
  footer { display: flex; gap: var(--space-2); justify-content: flex-end; flex-wrap: wrap; margin-top: var(--space-6); }
  .x { width: var(--touch); height: var(--touch); display: grid; place-items: center; border: 0; background: none; color: var(--text-2); cursor: pointer; border-radius: var(--radius-sm); margin-right: calc(-1 * var(--space-2)); }
  .x:hover { background: var(--surface-2); color: var(--text); }
  .x svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }

  @media (min-width: 640px) {
    dialog { margin: auto; width: calc(100% - 48px); }
    dialog.sm { max-width: 420px; }
    dialog.md { max-width: 540px; }
    dialog.lg { max-width: 760px; }
    /* transform rides the snappy spring; opacity never bounces, so it has its own short ease */
    .sheet { border-radius: var(--radius-xl); padding: var(--space-6); animation: pop var(--spring-snappy-dur) var(--spring-snappy), fade 180ms var(--ease-out); }
  }
  @keyframes fade { from { opacity: 0; } }
  /* phone: the sheet rises from the bottom edge, like a native sheet */
  @keyframes up { from { transform: translateY(100%); } }
  @keyframes pop { from { transform: translateY(6px) scale(.96); } }

  /* ---- Almanac ---------------------------------------------------------------- */
  :global(:root[data-style='almanac']) dialog::backdrop { backdrop-filter: none; }
  :global(:root[data-style='almanac']) .sheet { border: 1px solid var(--text); box-shadow: none; }
  :global(:root[data-style='almanac']) header { padding-bottom: var(--space-3); border-bottom: 1px solid var(--text); }
  :global(:root[data-style='almanac']) h2 { font-size: 27px; font-weight: 360; font-style: italic; letter-spacing: -0.02em; }
  :global(:root[data-style='almanac']) .x:hover { background: none; box-shadow: inset 0 0 0 1px var(--text); border-radius: 999px; }
  @media (min-width: 640px) { :global(:root[data-style='almanac']) .sheet { box-shadow: 7px 7px 0 color-mix(in srgb, var(--text) 88%, transparent); } }

  /* ---- Glass: Regular glass r32 over a white veil --------------------------------------------------------------
     The page behind gets a .35 white veil (the 8px backdrop blur only on the lens-xl tier, which can afford it; the
     sheet itself blurs what is under it). The sheet's opening motion is WAAPI (modalfx.playDialogEnter), so its CSS
     keyframes are off here. The rim lives on the <dialog> (::after): the sheet scrolls, the dialog does not. */
  :global(:root[data-style='glass']) dialog::backdrop { background: rgba(245, 246, 249, .46); -webkit-backdrop-filter: none; backdrop-filter: none; animation: fade 260ms var(--ease-out); }
  :global(:root[data-style='glass'].lens-xl) dialog::backdrop { background: rgba(255, 255, 255, .35); -webkit-backdrop-filter: blur(8px) saturate(1.15); backdrop-filter: blur(8px) saturate(1.15); }
  :global(:root[data-style='glass']) dialog { --sheet-r: 32px; }
  /* an open sheet is Regular glass + .15 (it turns more opaque as it grows: modalfx animates the base fill up from clear) */
  :global(:root[data-style='glass']) dialog > .sheet {
    border: 0; border-radius: var(--sheet-r); animation: none; margin: 0;
    background: linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .92), rgba(255, 255, 255, .82)) rgba(255, 255, 255, .14);
    box-shadow:
      var(--g-inner, inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff),
      var(--hairline-out, 0 0 0 .5px rgba(14, 21, 48, .1)),
      0 30px 80px -24px rgba(14, 21, 48, .3), 0 8px 20px -10px rgba(14, 21, 48, .12);
    /* a sheet carries a whole form: a wider blur and a milder saturate than the bars, so a slab passing under it
       reads as a soft warm glow, not a coral smear */
    -webkit-backdrop-filter: blur(22px) saturate(1.4);
    backdrop-filter: var(--lens, ) blur(22px) saturate(1.4);
  }
  :global(:root[data-style='glass']) dialog::after {
    content: ''; position: absolute; inset: 0; border-radius: var(--sheet-r); padding: 1.2px; pointer-events: none;
    background: var(--rim, linear-gradient(135deg, #fff, rgba(255, 255, 255, .25) 22%, rgba(255, 255, 255, .08) 50%, rgba(255, 255, 255, .3) 78%, rgba(255, 255, 255, .95)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask-composite: exclude;
  }
  :global(:root[data-style='glass']) h2 { font-size: 26px; font-weight: 700; letter-spacing: -0.04em; line-height: 1.1; }
  :global(:root[data-style='glass']) .desc { color: var(--text-2); }
  :global(:root[data-style='glass']) .x {
    position: relative; width: 44px; height: 44px; margin-right: -6px; border-radius: 50%; color: var(--text);
    background: radial-gradient(80% 60% at 40% 0%, #fff, rgba(255, 255, 255, .72));
    box-shadow: inset 0 1px 0 #fff, inset 0 -6px 12px -8px rgba(14, 21, 48, .14), 0 0 0 .5px rgba(14, 21, 48, .12), 0 6px 14px -8px rgba(14, 21, 48, .24);
  }
  :global(:root[data-style='glass']) .x:hover { background: #fff; color: var(--text); }
  :global(:root[data-style='glass']) .x svg { width: 18px; height: 18px; stroke-width: 2.2; }
  /* phone: the sheet floats 8px in from the screen edges; its bottom corners follow the device's */
  @media (max-width: 639.98px) {
    :global(:root[data-style='glass']) dialog { --sheet-r: 32px 32px 40px 40px; width: calc(100% - 16px); margin: auto 8px max(8px, env(safe-area-inset-bottom)); max-height: calc(100dvh - 16px); }
    :global(:root[data-style='glass']) dialog > .sheet { padding: var(--space-5) var(--space-5) var(--space-6); max-height: calc(100dvh - 24px - env(safe-area-inset-top)); }
  }
  @media (min-width: 640px) {
    :global(:root[data-style='glass']) dialog > .sheet { padding: var(--space-6) var(--space-6) var(--space-6); }
  }
  /* place="end" on a desktop: a popover-sized sheet hanging under the top bar's right-hand actions (Create under New) */
  @media (min-width: 1024px) {
    :global(:root[data-style='glass']) dialog.end { margin: calc(var(--banner-offset, 0px) + 80px) 24px auto auto; max-width: 560px; max-height: calc(100dvh - 104px); }
    :global(:root[data-style='glass']) dialog.end > .sheet { max-height: calc(100dvh - 104px); }
  }
  :global(:root[data-style='glass'][data-clarity='clear']) dialog > .sheet { background: linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .82), rgba(255, 255, 255, .64)) rgba(255, 255, 255, .1); }
  :global(:root[data-style='glass']:is([data-clarity='frosted'], [data-glass-tint='true'])) dialog > .sheet { background: linear-gradient(var(--light, 180deg), rgba(253, 253, 254, .97), rgba(250, 251, 253, .94)) rgba(255, 255, 255, .5); }
  /* reduced motion: no growth, no blur — a 150ms crossfade (modalfx) */
  /* reduced transparency / Frosted: the same shapes, near-opaque, nothing blurred */
  @media (prefers-reduced-transparency: reduce) {
    :global(:root[data-style='glass']) dialog > .sheet { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
    :global(:root[data-style='glass']) dialog::backdrop { background: rgba(14, 21, 48, .18); -webkit-backdrop-filter: none; backdrop-filter: none; }
  }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) dialog > .sheet { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) dialog::backdrop { background: rgba(14, 21, 48, .18); -webkit-backdrop-filter: none; backdrop-filter: none; }
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    :global(:root[data-style='glass']) dialog > .sheet { background: rgba(250, 251, 253, .97); }
  }
  /* more contrast: a solid outline instead of the light rim */
  @media (prefers-contrast: more) {
    :global(:root[data-style='glass']) dialog > .sheet { box-shadow: 0 0 0 1px var(--border-strong), 0 30px 80px -24px rgba(14, 21, 48, .3); }
    :global(:root[data-style='glass']) dialog::after { display: none; }
  }

  /* ---- Nebula (liquid glass) ---------------------------------------------------- */
  :global(:root[data-style='nebula']) .sheet { background: linear-gradient(180deg, rgba(255, 255, 255, .07), rgba(255, 255, 255, 0) 30%), rgba(26, 17, 54, .86); border-color: rgba(214, 190, 255, .22); -webkit-backdrop-filter: blur(30px) saturate(1.8); backdrop-filter: blur(30px) saturate(1.8); box-shadow: var(--shadow-3), 0 0 60px rgba(183, 140, 255, .18); }
</style>
