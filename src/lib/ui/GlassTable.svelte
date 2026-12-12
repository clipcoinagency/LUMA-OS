<script lang="ts" module>
  // one field per page, whoever renders it (App.svelte and/or Aurora.svelte both may)
  let live = 0;
  let grainUrl = '';
  /** a 160px paper-grain tile, rendered once to a PNG (no runtime feTurbulence) */
  function grain(): string {
    if (grainUrl) return grainUrl;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const ctx = c.getContext('2d');
      if (!ctx) return '';
      const img = ctx.createImageData(160, 160), d = img.data;
      // deterministic noise (a tiny LCG) so the tile is the same on every load and in screenshots
      let s = 0x2f6b1d;
      const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < d.length; i += 4) {
        const v = rnd();
        const fleck = rnd() > 0.985 ? 0.5 : 0;   // the odd darker fibre fleck
        d[i] = 15; d[i + 1] = 21; d[i + 2] = 48;
        d[i + 3] = Math.round((v * v * 0.09 + fleck * 0.12) * 255);
      }
      ctx.putImageData(img, 0, 0);
      grainUrl = c.toDataURL('image/png');
    } catch { grainUrl = ''; }
    return grainUrl;
  }
</script>

<script lang="ts">
  // The Glass theme's field: a light table. Paper #f5f6f9, a white sun bloom that travels with the clock (--lx), a
  // pre-rendered paper-grain tile (multiply) and a golden-hour window wash — warm diagonal bands masked to the top-right
  // corner, as strong as --warm (both set every minute by app.svelte.ts). No grid, no dial. Static: nothing here
  // animates per frame, so it is free to sit under every backdrop-filter. On desktop the rim light leans toward the
  // pointer (--lean, ±20°) — throttled, never on touch, never with reduced motion or Calmer visuals.
  import { onMount } from 'svelte';
  import { reducedMotion } from '../motion';

  let primary = $state(false);
  let tile = $state('');

  onMount(() => {
    if (live > 0) return;
    live++;
    primary = true;
    tile = grain();
    const root = document.documentElement;
    let fine = false;
    try { fine = matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches; } catch { /* no matchMedia */ }
    let last = 0, lastLean = 0, raf = 0, nx = 0;
    const apply = () => {
      raf = 0;
      // the bright corner leans toward the pointer: ±20° across the width of the window
      const lean = Math.round((nx - 0.5) * 40);
      if (Math.abs(lean - lastLean) >= 2) { lastLean = lean; root.style.setProperty('--lean', `${lean}deg`); }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reducedMotion() || root.dataset.calm === 'true' || root.dataset.style !== 'glass') return;
      const now = performance.now();
      if (now - last < 120) return;   // ~8 Hz: the light drifts, it does not chase
      last = now;
      nx = e.clientX / (window.innerWidth || 1);
      if (!raf) raf = requestAnimationFrame(apply);
    };
    if (fine) window.addEventListener('pointermove', move, { passive: true });
    return () => {
      live--;
      if (fine) window.removeEventListener('pointermove', move);
      if (raf) cancelAnimationFrame(raf);
      root.style.removeProperty('--lean');
    };
  });
</script>

{#if primary}
  <div class="table" aria-hidden="true" style={tile ? `--grain:url(${tile})` : undefined}>
    <i class="bloom"></i>
    <i class="wash"></i>
    <i class="grain"></i>
  </div>
{/if}

<style>
  .table {
    position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; contain: strict;
    background: var(--bg, #f5f6f9);
  }
  .table > i { position: absolute; display: block; }
  /* the sun: one wide white bloom near the top edge, travelling left → right through the day; a second, softer
     pool low on the opposite side keeps big white areas from reading as a blank render */
  .bloom {
    inset: 0;
    background:
      radial-gradient(1200px 700px at var(--lx, 70%) -10%, #fff 0%, rgba(255, 255, 255, .7) 38%, rgba(255, 255, 255, 0) 70%),
      radial-gradient(900px 600px at calc(100% - var(--lx, 70%)) 115%, rgba(255, 255, 255, .55), rgba(255, 255, 255, 0) 70%),
      linear-gradient(180deg, rgba(255, 255, 255, .35), rgba(238, 240, 245, .35));
  }
  :global(:root:not([data-style='glass'])) .table { display: none; }
  /* golden hour: warm window light falling in from the top-right, banded by the glazing bars */
  .wash {
    inset: -20%;
    opacity: calc(var(--warm, 0) * .9);
    background: repeating-linear-gradient(calc(var(--light, 180deg) - 60deg), rgba(255, 214, 170, 0) 0 120px, rgba(255, 210, 160, .34) 170px, rgba(255, 214, 170, 0) 230px 330px);
    -webkit-mask: radial-gradient(70% 60% at 85% 20%, #000, transparent 75%);
    mask: radial-gradient(70% 60% at 85% 20%, #000, transparent 75%);
    transition: opacity 30s linear;
  }
  .grain {
    inset: 0; opacity: .5; mix-blend-mode: multiply;
    background-image: var(--grain, none); background-size: 160px 160px;
  }
  /* reduced transparency / more contrast: a flat sheet (the grain and wash are decoration) */
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .wash, .grain { display: none; }
  }
  :global(:root[data-reduce-transparency='true']) .wash, :global(:root[data-reduce-transparency='true']) .grain { display: none; }
  @media print { .table { display: none; } }
</style>
