<script lang="ts">
  // The living background: three soft light fields drifting very slowly, a hint of pointer parallax on
  // desktop, a film-grain layer so gradients never band, and a time-of-day hue shift (atmosphere.ts).
  // Transform/opacity only (compositor-friendly). Static when motion is reduced.
  import { onMount } from 'svelte';
  import { applyAtmosphere } from '../atmosphere';
  import { reducedMotion } from '../motion';
  import GlassTable from './GlassTable.svelte';

  let host: HTMLDivElement | undefined = $state();
  // Glass draws no aurora at all: its field is the light table (GlassTable — one per page, even if App renders one too)
  let glass = $state(typeof document !== 'undefined' && document.documentElement.dataset.style === 'glass');
  onMount(() => {
    const root = document.documentElement;
    const sync = () => { glass = root.dataset.style === 'glass'; };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ['data-style'] });
    return () => mo.disconnect();
  });

  onMount(() => {
    applyAtmosphere();
    const tick = setInterval(() => applyAtmosphere(), 5 * 60_000);
    let raf = 0;
    let px = 0, py = 0;
    const move = (e: PointerEvent) => {
      if (reducedMotion() || e.pointerType === 'touch' || document.documentElement.dataset.calm === 'true') return;
      px = e.clientX / window.innerWidth - 0.5;
      py = e.clientY / window.innerHeight - 0.5;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        host?.style.setProperty('--px', px.toFixed(3));
        host?.style.setProperty('--py', py.toFixed(3));
      });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { clearInterval(tick); window.removeEventListener('pointermove', move); if (raf) cancelAnimationFrame(raf); };
  });
</script>

{#if glass}
  <GlassTable />
{:else}
  <div class="aurora" bind:this={host} aria-hidden="true">
    <i class="b b1"></i><i class="b b2"></i><i class="b b3"></i><i class="b b4"></i>
    <i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i>
    <i class="grain"></i>
    <i class="lamp"></i>
  </div>
{/if}

<style>
  .aurora {
    --px: 0; --py: 0;
    position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none;
    filter: hue-rotate(var(--tod-hue)); opacity: var(--tod-strength);
    transition: filter 6s linear, opacity 6s linear;
  }
  .b { position: absolute; display: block; border-radius: 50%; will-change: transform; }
  .b4 { display: none; }
  /* Almanac draws its own paper (grain + vignette in almanac.css): no light fields, no orbs. */
  :global([data-style='almanac']) .aurora { display: none; }
  .b1 {
    width: 78vmax; height: 78vmax; top: -34vmax; right: -26vmax;
    background: radial-gradient(closest-side, var(--aurora-1), transparent 100%);
    translate: calc(var(--px) * -26px) calc(var(--py) * -18px);
    animation: a1 90s var(--ease-in-out) infinite alternate;
  }
  .b2 {
    width: 70vmax; height: 70vmax; bottom: -36vmax; left: -24vmax;
    background: radial-gradient(closest-side, var(--aurora-2), transparent 100%);
    translate: calc(var(--px) * 30px) calc(var(--py) * 22px);
    animation: a2 110s var(--ease-in-out) infinite alternate;
  }
  .b3 {
    width: 54vmax; height: 54vmax; top: 22vh; left: 34vw;
    background: radial-gradient(closest-side, var(--aurora-3), transparent 100%);
    translate: calc(var(--px) * -16px) calc(var(--py) * 28px);
    animation: a3 130s var(--ease-in-out) infinite alternate;
  }
  @keyframes a1 { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(-9vw, 8vh, 0) scale(1.14); } }
  @keyframes a2 { from { transform: translate3d(0, 0, 0) scale(1.08); } to { transform: translate3d(10vw, -9vh, 0) scale(.94); } }
  @keyframes a3 { from { transform: translate3d(-6vw, 0, 0) scale(.92); } to { transform: translate3d(8vw, -6vh, 0) scale(1.12); } }
  /* glass spheres: slow drifting accents (a nod to the product banner) — decorative, behind everything */
  .orb {
    position: absolute; display: block; border-radius: 50%; opacity: var(--orb-o, .5); will-change: transform;
    background:
      radial-gradient(circle at 30% 26%, rgba(255, 255, 255, .7), rgba(255, 255, 255, .12) 24%, transparent 34%),
      radial-gradient(circle at 62% 72%, var(--orb-a), var(--orb-b) 74%);
    box-shadow: inset -6px -8px 22px color-mix(in srgb, var(--orb-a) 40%, transparent), 0 0 46px var(--orb-glow);
  }
  .o1 { width: 84px; height: 84px; top: 21%; left: 5%; translate: calc(var(--px) * 40px) calc(var(--py) * 30px); animation: float1 18s var(--ease-in-out) infinite alternate; }
  .o2 { width: 48px; height: 48px; top: 11%; right: 6%; translate: calc(var(--px) * -52px) calc(var(--py) * 36px); animation: float2 14s var(--ease-in-out) infinite alternate; }
  .o3 { width: 30px; height: 30px; bottom: 16%; right: 17%; translate: calc(var(--px) * 60px) calc(var(--py) * -40px); animation: float1 11s var(--ease-in-out) infinite alternate-reverse; }
  @keyframes float1 { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(10px, -22px, 0); } }
  @keyframes float2 { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(-14px, 18px, 0) scale(1.06); } }
  :global([data-theme='dark']) .aurora { --orb-a: #7b6cff; --orb-b: #14164f; --orb-glow: rgba(120, 100, 255, .38); --orb-o: .6; }
  :global([data-theme='light']) .aurora { --orb-a: #8ea0ff; --orb-b: #dde3ff; --orb-glow: rgba(110, 130, 255, .26); --orb-o: .62; }
  :global([data-theme='soft']) .aurora { --orb-a: #eaa3bd; --orb-b: #fbe4dc; --orb-glow: rgba(222, 150, 172, .3); --orb-o: .62; }
  @media (max-width: 720px) { .o1 { width: 56px; height: 56px; left: -10px; } .o3 { display: none; } }
  .grain {
    position: absolute; inset: 0; opacity: .05; mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  }
  :global([data-theme='dark']) .grain { opacity: .07; }

  /* ---- Nebula (liquid glass) ---------------------------------------------------- */
  .lamp { display: none; }
  :global([data-theme='nebula']) .aurora { --orb-a: #b78cff; --orb-b: #2a0f5c; --orb-glow: rgba(183, 140, 255, .45); --orb-o: .72; }
  :global(:root[data-style='nebula']) .lamp {
  display: block; position: absolute; width: 46vmax; height: 46vmax; border-radius: 50%; pointer-events: none;
  left: calc((var(--px) + .5) * 100vw - 23vmax); top: calc((var(--py) + .5) * 100vh - 23vmax);
  background: radial-gradient(closest-side, rgba(170, 120, 255, .16), rgba(255, 110, 200, .06) 55%, transparent 100%);
  transition: left .9s var(--ease-glide), top .9s var(--ease-glide);
  }

  /* Glass: no aurora is rendered (see the markup) — GlassTable draws the light table instead. */
  /* Calmer visuals (Settings → Calmer visuals, or automatic on a low-power touch device): the field stands
     still and the pointer light is gone — base.css carries the same rule for every other look */
  :global(html[data-calm='true']) .aurora :is(.b, .orb) { animation: none; }
  :global(html[data-calm='true']) .lamp { display: none; }
</style>
