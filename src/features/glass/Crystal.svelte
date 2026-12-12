<script lang="ts" module>
  let uid = 0;
</script>

<script lang="ts">
  // The "Day crystal": a clear hexagonal glass prism (a quartz point) that fills with coloured layers as the day's
  // blocks get done. Used by Home (180px / 96px), Close the day (sealed) and the Year page (month shelf).
  //   layers: bottom-up coloured layers, each a fraction of the full prism (sum ≤ 1)
  //   size:   px height (the prism is 150:268, so it is ~0.56 × size wide; the caustic and beam overflow it)
  //   sealed: the cap is closed (after "Seal the crystal")   label: accessible description
  // Optics, cheaply (one SVG, no WebGL): six facets each show the liquid shifted a little (refraction), thick walls
  // (an inner cavity inset from the cut), a mirrored internal reflection in the point, rim highlights on the edges
  // that face the light, a coloured caustic pool with a spectral ring on the paper underneath, and — on big crystals
  // that are at least half full (or sealed) — a faint rainbow beam. The top surface wobbles (a periodic sine shifted
  // by one period, so it is a transform only); it is still under reduced motion and on touch devices.
  // When the layers grow the liquid rises with a spring and the caustic brightens one step; reaching 100% runs one
  // spectral sweep around the rim. Becoming sealed flashes the rim once.
  import { untrack } from 'svelte';
  import { dur, springOut } from '../../lib/motion';
  import { stack, wavePath, waveLine } from '../../lib/domain/crystal';

  let { layers = [], size = 180, sealed = false, label = '' }: { layers?: { color: string; frac: number }[]; size?: number; sealed?: boolean; label?: string } = $props();

  const id = `cx${++uid}`;
  const W = 150, H = 268;
  const Y_BASE = 242, Y_FULL = 84;                       // the liquid fills the body, up to the shoulders
  const F: Record<string, [number, number][]> = {        // outer facets
    l: [[12, 74], [44, 86], [44, 258], [12, 248]],
    f: [[44, 86], [106, 86], [106, 258], [44, 258]],
    r: [[106, 86], [138, 74], [138, 248], [106, 258]],
    tl: [[12, 74], [75, 4], [44, 86]],
    tf: [[44, 86], [75, 4], [106, 86]],
    tr: [[106, 86], [75, 4], [138, 74]],
  };
  const KEYS = ['l', 'f', 'r', 'tl', 'tf', 'tr'] as const;
  const OUT = '12,74 75,4 138,74 138,248 106,258 44,258 12,248';
  const CAV = '20,79 75,18 130,79 130,234 104,242 46,242 20,234';
  const INSIDE: Record<string, string> = { l: 'translate(-1.5,-3)', f: '', r: 'translate(1.5,3)', tl: 'translate(0,-4)', tf: '', tr: 'translate(0,4)' };
  const SHADE: Record<string, [number, number]> = { l: [0.2, 0.03], f: [0.08, 0], r: [0, 0], tl: [0.3, 0.05], tf: [0.12, 0], tr: [0.06, 0] };
  const DARK: Record<string, number> = { l: 0, f: 0, r: 0.1, tl: 0, tf: 0, tr: 0.12 };
  const pts = (a: [number, number][]) => a.map((p) => p.join(',')).join(' ');

  // ---- the liquid level springs to new layers
  let shown = $state<{ color: string; frac: number }[]>(untrack(() => layers.map((l) => ({ ...l }))));
  let pulse = $state(0);          // bumps when the crystal grows (caustic brightens)
  let sweep = $state(false);      // one spectral sweep at 100%
  let flash = $state(false);      // the rim flashes when sealed
  let raf = 0;
  const total = (ls: { frac: number }[]) => ls.reduce((n, l) => n + Math.max(0, l.frac), 0);

  $effect(() => {
    const target = layers.map((l) => ({ color: l.color, frac: Math.max(0, l.frac) }));
    const from = untrack(() => shown.map((l) => ({ ...l })));
    const grew = total(target) > total(from) + 0.002;
    const full = total(target) >= 0.999 && total(from) < 0.999;
    const d = dur(900);
    cancelAnimationFrame(raf);
    if (grew) untrack(() => { pulse += 1; });
    if (full && d) { sweep = false; requestAnimationFrame(() => { sweep = true; }); }
    if (!d) { shown = target; return; }
    const t0 = performance.now();
    // one clock for start and frames (performance.now), so a frame timestamp on another timeline can't stall it
    const step = () => {
      const k = springOut(Math.max(0, Math.min(1, (performance.now() - t0) / d)));
      shown = target.map((l, i) => ({ color: l.color, frac: (from[i]?.frac ?? 0) + (l.frac - (from[i]?.frac ?? 0)) * k }));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });

  let wasSealed = untrack(() => sealed);
  $effect(() => {
    if (sealed && !wasSealed && dur(1)) { flash = false; requestAnimationFrame(() => { flash = true; }); }
    wasSealed = sealed;
  });

  const strata = $derived(stack(shown));
  const fill = $derived(Math.min(1, total(shown)));
  const yOf = (f: number) => Y_BASE - (Y_BASE - Y_FULL) * f;
  const yLevel = $derived(yOf(fill));
  const PERIOD = 75;
  // the top layer fills everything below its (wobbling) surface; lower boundaries are drawn over it, still
  const top = $derived(strata.length ? strata[strata.length - 1]! : null);
  const lower = $derived(strata.slice(0, -1).reverse());
  const autoLabel = $derived(label || `Day crystal, ${Math.round(fill * 100)}% poured${sealed ? ', sealed' : ''}`);
  const beam = $derived(size >= 90 && (fill >= 0.5 || sealed));
  const cols = $derived(strata.map((s) => s.color));
</script>

{#snippet liquid()}
  {#if top}
    <g class="surf"><path d={wavePath(yLevel, 1.8, PERIOD, 0, -PERIOD, W + PERIOD, H + 4)} fill={top.color} /></g>
    {#each lower as s, i (i)}
      <path d={wavePath(yOf(s.to), 2.2, 58 + i * 7, i * 1.9, -10, W + 10, H + 4)} fill={s.color} />
      <path d={waveLine(yOf(s.to), 2.2, 58 + i * 7, i * 1.9, -10, W + 10)} fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="1" />
    {/each}
    <g class="surf"><path d={waveLine(yLevel, 1.8, PERIOD, 0, -PERIOD, W + PERIOD)} fill="none" stroke="#fff" stroke-width="2.4" stroke-opacity=".92" /></g>
    <rect x="0" y="0" width={W} height={H} fill="url(#{id}-lit)" /><rect x="0" y="0" width={W} height={H} fill="url(#{id}-depth)" />
  {/if}
{/snippet}

<span class="crystal" class:sealed class:full={fill >= 0.999} style="--h:{size}px;--w:{(size * W) / H}px;--fill:{fill}" data-sealed={sealed} data-layers={layers.length}>
  <span class="pool" aria-hidden="true" style="--p:{0.35 + fill * 0.45}">
    {#key pulse}<span class="lit" class:go={pulse > 0}></span>{/key}
    <i class="shadow"></i>
    {#each cols.slice(0, 5) as c, i (i)}<i class="tint" style="--c:{c};left:{30 + i * 8}%;top:{34 + (i % 2) * 10}%"></i>{/each}
    <i class="core"></i><i class="ring"></i>
  </span>
  {#if beam}<span class="beam" aria-hidden="true" style="--b:{sealed ? 0.5 : 0.3}"></span>{/if}
  <svg viewBox="0 0 {W} {H}" width={(size * W) / H} height={size} role="img" aria-label={autoLabel}>
    <defs>
      {#each KEYS as k (k)}<clipPath id="{id}-{k}"><polygon points={pts(F[k]!)} /></clipPath>{/each}
      <clipPath id="{id}-cav"><polygon points={CAV} /></clipPath>
      <linearGradient id="{id}-lit" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".42" /><stop offset=".3" stop-color="#fff" stop-opacity=".06" /><stop offset=".72" stop-color="#0d1430" stop-opacity="0" /><stop offset="1" stop-color="#0d1430" stop-opacity=".22" /></linearGradient>
      <linearGradient id="{id}-depth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18" /><stop offset=".5" stop-color="#fff" stop-opacity="0" /><stop offset="1" stop-color="#0d1430" stop-opacity=".14" /></linearGradient>
      {#each KEYS as k (k)}<linearGradient id="{id}-s{k}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity={SHADE[k]![0]} /><stop offset="1" stop-color="#fff" stop-opacity={SHADE[k]![1]} /></linearGradient>{/each}
      <linearGradient id="{id}-spec" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".2" stop-color="#fff" /><stop offset=".75" stop-color="#fff" stop-opacity=".55" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
      <radialGradient id="{id}-glint"><stop offset="0" stop-color="#fff" /><stop offset=".25" stop-color="#fff" stop-opacity=".7" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
      <linearGradient id="{id}-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f8fb" /><stop offset=".55" stop-color="#f6f8fb" stop-opacity=".55" /><stop offset="1" stop-color="#f6f8fb" stop-opacity="0" /></linearGradient>
      <linearGradient id="{id}-base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset=".6" stop-color="#fff" stop-opacity=".55" /><stop offset="1" stop-color="#fff" stop-opacity=".95" /></linearGradient>
      <linearGradient id="{id}-cap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".96" /><stop offset=".6" stop-color="#eef2fa" stop-opacity=".82" /><stop offset="1" stop-color="#dfe5f2" stop-opacity=".9" /></linearGradient>
      <linearGradient id="{id}-spectrum" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2={H}><stop offset="0" stop-color="#ff5a7a" /><stop offset=".2" stop-color="#ffb347" /><stop offset=".4" stop-color="#ffe45c" /><stop offset=".6" stop-color="#5fe08f" /><stop offset=".8" stop-color="#4fb4ff" /><stop offset="1" stop-color="#9b7bff" /></linearGradient>
      <filter id="{id}-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.5" /></filter>
    </defs>

    <!-- facets: each shows the liquid shifted a little, then its own shade -->
    {#each KEYS as k (k)}
      <g clip-path="url(#{id}-{k})">
        <polygon points={pts(F[k]!)} fill="url(#{id}-s{k})" />
        {#if DARK[k]}<polygon points={pts(F[k]!)} fill="#1a2456" opacity={DARK[k]} />{/if}
        <g transform={INSIDE[k]} opacity=".92"><g clip-path="url(#{id}-cav)">{@render liquid()}</g></g>
      </g>
    {/each}

    <!-- internal reflection: the colour bounces up into the point, mirrored and softened -->
    {#if top && !sealed}
      <g clip-path="url(#{id}-cav)" opacity=".34">
        <g transform="translate(0 {(2 * yLevel - 6).toFixed(1)}) scale(1 -1)" filter="url(#{id}-blur)">{@render liquid()}</g>
        <rect x="0" y="0" width={W} height={Math.max(0, yLevel - 2).toFixed(1)} fill="url(#{id}-fade)" />
      </g>
    {/if}

    <!-- the cap: frosted and closed once the day is sealed -->
    {#if sealed}
      <polygon points="12,74 75,4 138,74 106,86 44,86" fill="url(#{id}-cap)" />
      <polyline points="12,74 44,86 106,86 138,74" fill="none" stroke="#fff" stroke-width="2" />
      <polyline points="13,77 44,89 106,89 137,77" fill="none" stroke="#0d1430" stroke-opacity=".14" stroke-width=".8" />
    {/if}

    <!-- thick base: solid glass gathers light along its lower edge -->
    <polygon points="20,234 46,242 104,242 130,234 138,248 106,258 44,258 12,248" fill="url(#{id}-base)" opacity=".75" />
    <!-- inner wall -->
    <polygon points={CAV} fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1" />
    <polyline points="46,242 46,92 75,18 104,92 104,242" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".8" />
    <polyline points="130,79 130,234 104,242 46,242" fill="none" stroke="#0d1430" stroke-opacity=".12" stroke-width=".8" transform="translate(-1,0)" />
    <!-- outer edges: bright where they face the light, a fine dark line where they turn away -->
    <g fill="none" stroke-linejoin="round">
      <polygon points={OUT} stroke="rgba(13,20,48,.26)" stroke-width=".8" />
      <polyline points="12,248 12,74 75,4" stroke="#fff" stroke-width="1.8" />
      <polyline points="44,258 44,86 75,4 106,86 106,258" stroke="#fff" stroke-width="1.1" stroke-opacity=".95" />
      <polyline points="12,74 44,86 106,86 138,74" stroke="#fff" stroke-width="1" stroke-opacity=".85" />
      <polyline points="138,74 138,248 106,258 44,258 12,248" stroke="rgba(13,20,48,.2)" stroke-width="1" />
      <polyline points="13.5,246 43,256.4 107,256.4 136.5,246.5" stroke="#fff" stroke-width="1.4" stroke-opacity=".95" />
    </g>
    <rect x="15" y="96" width="3.6" height="138" rx="1.8" fill="url(#{id}-spec)" />
    <rect x="48.5" y="104" width="2.2" height="116" rx="1.1" fill="url(#{id}-spec)" opacity=".85" />
    <rect x="133" y="120" width="1.6" height="80" rx=".8" fill="url(#{id}-spec)" opacity=".7" />
    <polygon points="75,10 50,82 57,82" fill="#fff" opacity=".5" />
    <circle cx="44" cy="86" r="8" fill="url(#{id}-glint)" />
    <circle cx="75" cy="5" r="7" fill="url(#{id}-glint)" />
    <circle cx="12.5" cy="74" r="5" fill="url(#{id}-glint)" opacity=".9" />
    {#if sweep}<polygon class="sweep" points={OUT} pathLength="1000" fill="none" stroke="url(#{id}-spectrum)" stroke-width="3" stroke-linejoin="round" />{/if}
    {#if flash}<polygon class="flash" points={OUT} fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" />{/if}
  </svg>
</span>

<style>
  .crystal { position: relative; display: inline-block; width: var(--w); height: var(--h); flex: none; vertical-align: bottom; isolation: isolate; }
  svg { position: relative; z-index: 2; display: block; overflow: visible;
    filter: drop-shadow(0 1px 0 rgba(255, 255, 255, .9)) drop-shadow(0 calc(var(--h) * .06) calc(var(--h) * .08) rgba(14, 21, 48, .12)); }
  .surf { animation: wob 6.5s linear infinite; }
  @keyframes wob { to { transform: translateX(-75px); } }

  /* the caustic on the paper: the layers' colours focused into a pool, a white core and a spectral ring */
  .pool { position: absolute; z-index: 0; left: -26%; right: -60%; bottom: -14%; height: 28%; pointer-events: none; opacity: var(--p); transition: opacity .6s var(--ease-out, ease); }
  .pool i { position: absolute; border-radius: 50%; }
  .pool .shadow { left: 12%; right: 40%; top: 40%; height: 28%; background: radial-gradient(closest-side, rgba(20, 28, 70, .22), transparent); filter: blur(5px); }
  .pool .tint { width: 26%; height: 30%; background: radial-gradient(closest-side, var(--c), transparent); opacity: .42; filter: blur(9px); }
  .pool .core { left: 44%; width: 20%; top: 44%; height: 15%; background: radial-gradient(closest-side, #fff, rgba(255, 255, 255, 0)); filter: blur(2px); }
  .pool .ring { left: 32%; width: 46%; top: 26%; height: 52%;
    background: conic-gradient(from 200deg, transparent, rgba(255, 60, 110, .45), rgba(255, 200, 60, .45), rgba(60, 220, 140, .45), rgba(50, 160, 255, .45), rgba(130, 90, 255, .45), transparent 70%);
    -webkit-mask: radial-gradient(closest-side, transparent 55%, #000 70%, transparent 90%); mask: radial-gradient(closest-side, transparent 55%, #000 70%, transparent 90%); filter: blur(3px); }
  .pool .lit { position: absolute; left: 30%; width: 50%; top: 20%; height: 60%; border-radius: 50%; opacity: 0;
    background: radial-gradient(closest-side, rgba(255, 255, 255, .95), rgba(255, 255, 255, 0)); }
  .pool .lit.go { animation: lit 1.1s var(--ease-out, ease) .45s both; }
  @keyframes lit { 0% { opacity: 0; transform: scale(.6); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.3); } }

  /* a faint rainbow beam leaving the right facet (half full or sealed, big crystals only) */
  .beam { position: absolute; z-index: 1; left: 78%; top: 34%; width: calc(var(--h) * 2.2); height: calc(var(--h) * .2); pointer-events: none; opacity: var(--b);
    transform-origin: 0 50%; transform: rotate(16deg);
    background: linear-gradient(180deg, rgba(255, 70, 110, .9), rgba(255, 170, 60, .9) 20%, rgba(255, 230, 80, .9) 38%, rgba(80, 220, 140, .9) 56%, rgba(60, 160, 255, .9) 76%, rgba(140, 100, 255, .9));
    -webkit-mask: linear-gradient(90deg, transparent, #000 8%, rgba(0, 0, 0, .6) 55%, transparent); mask: linear-gradient(90deg, transparent, #000 8%, rgba(0, 0, 0, .6) 55%, transparent);
    filter: blur(calc(var(--h) * .035)); mix-blend-mode: multiply; }

  .sweep { stroke-dasharray: 140 1000; stroke-dashoffset: 1140; animation: sweep 1.6s cubic-bezier(.5, 0, .3, 1) forwards; filter: drop-shadow(0 0 2px rgba(255, 255, 255, .9)); }
  @keyframes sweep { to { stroke-dashoffset: 0; opacity: 0; } }
  .flash { opacity: 0; animation: flash .9s ease-out both; }
  @keyframes flash { 20% { opacity: 1; } 100% { opacity: 0; } }

  /* touch devices and reduced motion: a still crystal */
  @media (hover: none), (prefers-reduced-motion: reduce) { .surf { animation: none; } }
  :global([data-reduce-motion='true']) .surf { animation: none; }
  @media (forced-colors: active) { .pool, .beam { display: none; } }
</style>
