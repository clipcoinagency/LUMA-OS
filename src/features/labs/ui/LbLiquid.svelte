<script lang="ts">
  // Liquid meter (GLASS.md §10.3): a glass tube (bar) or a glass bubble (ring) filled with luminous liquid.
  //   bar  — a pill track; the liquid is the --lb-liquid gradient with a glossy top and a slow light ripple; `plan`
  //          draws the planned share as a faint liquid behind it.
  //   ring — a glowing gradient arc round a glass bubble whose liquid level (with a gently rolling wave surface)
  //          is the value; the figure goes in the middle (children).
  // `over` turns the liquid to the course colour (over capacity only). Values are 0..1 (clamped). The level glides
  // on --lb-d-tween and the wave rolls on --lb-d-wave; both are still under reduced motion.
  // No backdrop-filter (it sits inside panels). role="meter" when a label is given.
  import type { Snippet } from 'svelte';
  let { value, plan, kind = 'bar', size = 92, thick = 10, over = false, label, children }: {
    /** lived / done share, 0..1 */
    value: number;
    /** planned share, 0..1 (bar: drawn behind the value) */
    plan?: number;
    kind?: 'bar' | 'ring';
    /** ring diameter in px */
    size?: number;
    /** bar height in px */
    thick?: number;
    /** over capacity: course-coloured liquid */
    over?: boolean;
    /** accessible name (adds role="meter") */
    label?: string;
    /** ring only: the figure in the middle */
    children?: Snippet;
  } = $props();
  const uid = $props.id();
  const clamp = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
  const v = $derived(clamp(value));
  const p = $derived(plan === undefined ? 0 : clamp(plan));
  // ring geometry (viewBox 100): arc on r 45, liquid inside r 37; the surface sits at the value's height
  const level = $derived(87 - v * 74);
  // one wave period is 50 units; two periods per path so a -50 translate loops seamlessly
  const wave = (y: number, amp: number) => {
    let d = `M -50 ${y}`;
    for (let x = -50; x < 100; x += 50) d += ` q 12.5 ${-amp} 25 0 t 25 0`;
    return `${d} L 100 110 L -50 110 Z`;
  };
</script>

{#if kind === 'bar'}
  <span class="lb-liq lb-bar" class:lb-over={over} style="--v:{v};--p:{p};--h:{thick}px"
    role={label ? 'meter' : undefined} aria-label={label} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? 100 : undefined} aria-valuenow={label ? Math.round(v * 100) : undefined}>
    {#if p > 0}<i class="lb-plan" aria-hidden="true"></i>{/if}
    <i class="lb-fill" aria-hidden="true"><i class="lb-ripple"></i></i>
  </span>
{:else}
  <span class="lb-liq lb-ring" class:lb-over={over} style="--sz:{size}px"
    role={label ? 'meter' : undefined} aria-label={label} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? 100 : undefined} aria-valuenow={label ? Math.round(v * 100) : undefined}>
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="{uid}-arc" x1="0" y1="0" x2="1" y2="1"><stop class="lb-s1" offset="0" /><stop class="lb-s2" offset=".5" /><stop class="lb-s3" offset="1" /></linearGradient>
        <linearGradient id="{uid}-liq" x1="0" y1="0" x2="0" y2="1"><stop class="lb-s3" offset="0" /><stop class="lb-s2" offset=".55" /><stop class="lb-s1" offset="1" /></linearGradient>
        <clipPath id="{uid}-in"><circle cx="50" cy="50" r="37" /></clipPath>
      </defs>
      <circle class="lb-bubble" cx="50" cy="50" r="37" />
      <g clip-path="url(#{uid}-in)">
        <g class="lb-lvl" style="transform:translateY({level - 50}px)">
          <path class="lb-wv lb-wv-2" d={wave(50, 3.2)} style="fill:url(#{uid}-liq)" />
          <path class="lb-wv lb-wv-1" d={wave(50, 4.2)} style="fill:url(#{uid}-liq)" />
        </g>
      </g>
      <ellipse class="lb-gloss" cx="40" cy="30" rx="17" ry="8" transform="rotate(-24 40 30)" />
      <circle class="lb-track" cx="50" cy="50" r="45" />
      <circle class="lb-arc" cx="50" cy="50" r="45" pathLength="100" style="stroke:url(#{uid}-arc);stroke-dashoffset:{100 - v * 100}" />
    </svg>
    {#if children}<span class="lb-mid">{@render children()}</span>{/if}
  </span>
{/if}

<style>
  .lb-liq { position: relative; display: inline-block; vertical-align: middle; }

  /* ---- bar: a glass tube */
  .lb-bar {
    display: block; width: 100%; height: var(--h); border-radius: var(--lb-r-pill); overflow: hidden;
    background: var(--lb-liquid-track); box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-plan, .lb-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); }
  .lb-plan {
    width: calc(var(--p) * 100%); background: var(--lb-liquid-plan); box-shadow: inset 0 0 0 1px var(--lb-liquid-plan);
    transition: width var(--lb-d-tween) var(--lb-ease-out);
  }
  .lb-fill {
    width: max(var(--h), calc(var(--v) * 100%)); overflow: hidden; background: var(--lb-liquid);
    box-shadow: inset 0 1px 0 var(--lb-liquid-hi), inset 0 -2px 3px var(--lb-fill-2), 0 0 12px var(--lb-liquid-glow);
    transition: width var(--lb-d-tween) var(--lb-ease-spring);
  }
  .lb-fill::before {
    content: ''; position: absolute; left: 3px; right: 3px; top: 1px; height: 42%; border-radius: var(--lb-r-pill);
    background: linear-gradient(180deg, var(--lb-liquid-hi), transparent);
  }
  /* a slow light ripple travelling along the liquid */
  .lb-ripple {
    position: absolute; inset: 0; background: var(--lb-sheen) no-repeat; background-size: 60% 100%; opacity: .7;
    animation: lb-liq-ripple var(--lb-d-wave) var(--lb-ease-inout) infinite;
  }
  @keyframes lb-liq-ripple { from { background-position: -120% 0; } to { background-position: 220% 0; } }
  .lb-bar.lb-over .lb-fill { background: var(--lb-course); box-shadow: inset 0 1px 0 var(--lb-liquid-hi), 0 0 12px var(--lb-course-glow); }

  /* ---- ring: a glass bubble with a glowing arc */
  .lb-ring { width: var(--sz); height: var(--sz); flex: none; }
  .lb-ring svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .lb-s1 { stop-color: var(--lb-liquid-1); }
  .lb-s2 { stop-color: var(--lb-liquid-2); }
  .lb-s3 { stop-color: var(--lb-liquid-3); }
  .lb-over .lb-s1, .lb-over .lb-s2, .lb-over .lb-s3 { stop-color: var(--lb-course); }
  .lb-bubble { fill: var(--lb-liquid-track); stroke: var(--lb-edge-2); stroke-width: 1; }
  .lb-lvl { transition: transform var(--lb-d-tween) var(--lb-ease-spring); }
  .lb-wv { opacity: var(--lb-liquid-a); animation: lb-liq-roll var(--lb-d-wave) linear infinite; }
  .lb-wv-2 { opacity: calc(var(--lb-liquid-a) * .55); animation-duration: calc(var(--lb-d-wave) * 1.6); animation-direction: reverse; }
  @keyframes lb-liq-roll { from { transform: translateX(0); } to { transform: translateX(50px); } }
  .lb-gloss { fill: var(--lb-liquid-hi); opacity: .55; }
  .lb-track { fill: none; stroke: var(--lb-fill-2); stroke-width: 6; }
  .lb-arc {
    fill: none; stroke-width: 6; stroke-linecap: round; stroke-dasharray: 100 100; transform: rotate(-90deg); transform-origin: 50px 50px;
    filter: drop-shadow(0 0 4px var(--lb-liquid-glow));
    transition: stroke-dashoffset var(--lb-d-tween) var(--lb-ease-out);
  }
  .lb-over .lb-arc { filter: drop-shadow(0 0 4px var(--lb-course-glow)); }
  .lb-mid { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; color: var(--lb-ink); }
</style>
