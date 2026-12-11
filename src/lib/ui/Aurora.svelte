<script lang="ts">
  // The living background: three soft light fields drifting very slowly, a hint of pointer parallax on
  // desktop, a film-grain layer so gradients never band, and a time-of-day hue shift (atmosphere.ts).
  // Transform/opacity only (compositor-friendly). Static when motion is reduced.
  import { onMount } from 'svelte';
  import { applyAtmosphere } from '../atmosphere';
  import { reducedMotion } from '../motion';

  let host: HTMLDivElement | undefined = $state();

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

<div class="aurora" bind:this={host} aria-hidden="true">
  <i class="b b1"></i><i class="b b2"></i><i class="b b3"></i><i class="b b4"></i>
  <i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i>
  <i class="grain"></i>
  <i class="lamp"></i>
</div>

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

  /* ---- Glass (clear liquid glass) -------------------------------------------------
     A flowing mesh of four soft lights — two analogous cool hues (sky, ice-cyan) with a periwinkle neighbour and
     one restrained warm glow low in the corner (see --aurora-* in tokens.css) — for the clear panels to bend. No time-of-day
     hue shift (it would muddy the mesh), no orbs (the panels are the glass), and a quiet white specular light
     that follows the pointer on desktop. Transform-only; still under reduced motion (base.css). */
  :global(:root[data-style='glass']) .aurora { filter: none; opacity: 1; background: var(--bg); }
  :global(:root[data-style='glass']) .orb { display: none; }
  :global(:root[data-style='glass']) .grain { opacity: .035; }
  :global(:root[data-style='glass']) .b1 { width: 92vmax; height: 92vmax; top: -46vmax; right: -30vmax; animation: g1 46s var(--ease-in-out) infinite alternate; }
  :global(:root[data-style='glass']) .b2 { width: 84vmax; height: 84vmax; bottom: -44vmax; left: -30vmax; animation: g2 58s var(--ease-in-out) infinite alternate; }
  :global(:root[data-style='glass']) .b3 { width: 62vmax; height: 62vmax; top: 30vh; left: 38vw; animation: g3 52s var(--ease-in-out) infinite alternate; }
  :global(:root[data-style='glass']) .b4 {
    display: block; width: 66vmax; height: 66vmax; top: -30vmax; left: -22vmax;
    background: radial-gradient(closest-side, var(--aurora-4), transparent 100%);
    translate: calc(var(--px) * 22px) calc(var(--py) * -20px);
    animation: g4 64s var(--ease-in-out) infinite alternate;
  }
  @keyframes g1 { from { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(-8vw, 10vh, 0) scale(1.1); } to { transform: translate3d(-16vw, 4vh, 0) scale(.96); } }
  @keyframes g2 { from { transform: translate3d(0, 0, 0) scale(1.04); } 50% { transform: translate3d(12vw, -8vh, 0) scale(.94); } to { transform: translate3d(20vw, -2vh, 0) scale(1.08); } }
  @keyframes g3 { from { transform: translate3d(-10vw, 0, 0) scale(.9); } 50% { transform: translate3d(4vw, -12vh, 0) scale(1.08); } to { transform: translate3d(-18vw, -6vh, 0) scale(1.14); } }
  @keyframes g4 { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(14vw, 16vh, 0) scale(1.12); } }
  :global(:root[data-style='glass']) .lamp {
    display: block; position: absolute; width: 40vmax; height: 40vmax; border-radius: 50%; pointer-events: none; left: 0; top: 0;
    translate: calc((var(--px) + .5) * 100vw - 20vmax) calc((var(--py) + .5) * 100vh - 20vmax);   /* compositor-only */
    background: radial-gradient(closest-side, rgba(255, 255, 255, .42), rgba(255, 255, 255, .12) 50%, transparent 100%);
    transition: translate 1.1s var(--ease-glide);
  }
  /* the lamp is a pointer light: no fine pointer (phones, tablets) or still motion → no lamp */
  @media (hover: none), (prefers-reduced-motion: reduce) { :global(:root[data-style='glass']) .lamp { display: none; } }
  :global(:root[data-style='glass'][data-reduce-motion='true']) .lamp { display: none; }
  /* a sheet or dialog is open: nobody is looking at the drift, and the compositor has the sheet's own blur to do */
  :global(:root[data-style='glass']:has(dialog[open])) .b { animation-play-state: paused; }
  /* Calmer visuals (Settings → Calmer visuals, or automatic on a low-power touch device): the field stands
     still and the pointer light is gone — base.css carries the same rule for every other look */
  :global(html[data-calm='true']) .aurora :is(.b, .orb) { animation: none; }
  :global(html[data-calm='true']) .lamp { display: none; }
</style>
