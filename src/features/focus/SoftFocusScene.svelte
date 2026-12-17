<script lang="ts">
  // Soft (the pink look) only: what Focus Mode shows in place of the glowing ring.
  //  - "tree": a cherry-blossom tree that grows as the session goes — seed, sprout, sapling, blossoming tree.
  //  - "timer": a pink kitchen timer whose wedge of time runs down to twelve o'clock.
  // Purely a picture of `progress`; the real clock, controls and logging stay in FocusMode.
  interface Props { skin: 'tree' | 'timer'; progress: number; running: boolean; paused: boolean; reached: boolean }
  let { skin, progress, running, paused, reached }: Props = $props();

  const p = $derived(Math.max(0, Math.min(1, progress)));
  const ease = (x: number) => 1 - Math.pow(1 - x, 2);

  // ---- tree
  const stage = $derived(reached ? 'bloom' : p < 0.07 ? 'seed' : p < 0.24 ? 'sprout' : 'tree');
  const grow = $derived(0.3 + 0.7 * ease(Math.max(0, Math.min(1, (p - 0.24) / 0.76))));
  const blossoms = $derived(p > 0.62 || reached);
  const PETALS: [number, number, number][] = [[112, 0, 0], [150, 1.4, 1], [188, 0.7, 2], [130, 2.2, 3], [172, 2.9, 4], [100, 3.4, 5]];
  const DOTS: [number, number][] = [[118, 118], [150, 96], [182, 118], [134, 144], [168, 142], [104, 146], [196, 146], [150, 122]];
  const SPARKS: [number, number][] = [[64, 70], [236, 82], [88, 196], [222, 190]];

  // ---- timer
  const R = 84, CX = 150, CY = 164;
  const theta = $derived((1 - p) * 2 * Math.PI);
  const wx = $derived(CX + R * Math.sin(theta));
  const wy = $derived(CY - R * Math.cos(theta));
  const wedge = $derived(theta < 0.01 ? '' : `M${CX} ${CY} L${CX} ${CY - R} A${R} ${R} 0 ${theta > Math.PI ? 1 : 0} 1 ${wx.toFixed(2)} ${wy.toFixed(2)} Z`);
  const full = $derived(theta >= 2 * Math.PI - 0.01);
</script>

{#if skin === 'tree'}
  <svg class="scene tree" class:running class:paused class:reached viewBox="0 0 300 300" aria-hidden="true">
    <defs>
      <clipPath id="sfs-clip"><circle cx="150" cy="150" r="138" /></clipPath>
      <linearGradient id="sfs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3f0" /><stop offset="1" stop-color="#fff8ef" /></linearGradient>
      <radialGradient id="sfs-bloom" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#ffd6e8" /><stop offset="1" stop-color="#ff8fbe" /></radialGradient>
    </defs>
    <circle cx="150" cy="150" r="144" fill="#fff" />
    <g clip-path="url(#sfs-clip)">
      <rect width="300" height="300" fill="url(#sfs-sky)" />
      <g class="sun"><circle cx="232" cy="68" r="30" fill="#ffe9a8" opacity=".6" /><circle cx="232" cy="68" r="17" fill="#ffd23f" /></g>
      <g class="cloud c1"><ellipse cx="70" cy="76" rx="26" ry="10" fill="#fff" /><ellipse cx="88" cy="68" rx="16" ry="10" fill="#fff" /><ellipse cx="56" cy="70" rx="14" ry="8" fill="#fff" /></g>
      <g class="cloud c2"><ellipse cx="200" cy="120" rx="20" ry="7" fill="#fff" opacity=".85" /><ellipse cx="212" cy="114" rx="11" ry="7" fill="#fff" opacity=".85" /></g>

      <!-- hills -->
      <ellipse cx="60" cy="268" rx="130" ry="52" fill="#ffc7de" />
      <ellipse cx="250" cy="274" rx="130" ry="50" fill="#ffd9e8" />
      <ellipse cx="150" cy="290" rx="170" ry="56" fill="#ffb3d2" />
      <g class="grass" fill="none" stroke="#3fbf8c" stroke-width="3" stroke-linecap="round">
        <path d="M70 244 q-2 -9 -7 -12 M70 244 q1 -8 6 -11" /><path d="M232 250 q-2 -9 -7 -12 M232 250 q1 -8 6 -11" /><path d="M112 262 q-1 -7 -5 -9 M112 262 q1 -7 5 -8" />
      </g>

      <!-- seed -->
      <g class="stage" class:on={stage === 'seed'}>
        <path d="M128 246 q22 -26 44 0 z" fill="#c98f6c" /><ellipse cx="150" cy="233" rx="5" ry="7" fill="#7a4d36" class="seed" />
      </g>

      <!-- sprout -->
      <g class="stage" class:on={stage === 'sprout'}>
        <path d="M150 246 C150 232 150 220 150 208" stroke="#3fbf8c" stroke-width="5" fill="none" stroke-linecap="round" />
        <g class="sway"><path d="M150 214 q-22 -4 -26 -22 q22 -2 26 22 z" fill="#5ed6a2" /><path d="M150 208 q22 -4 26 -24 q-22 0 -26 24 z" fill="#7be2b3" /></g>
        <path d="M128 246 q22 -14 44 0 z" fill="#c98f6c" />
      </g>

      <!-- tree, grown -->
      <g class="stage" class:on={stage === 'tree' || stage === 'bloom'}>
        <g class="grower" style="transform: scale({grow})">
          <path d="M143 248 C144 214 147 186 150 150 C153 186 156 214 157 248 Z" fill="#b9805f" />
          <path d="M150 190 C138 180 130 176 122 168 M150 176 C162 168 170 162 180 150" stroke="#b9805f" stroke-width="5" fill="none" stroke-linecap="round" />
          <g class="crown">
            <circle cx="118" cy="140" r="34" fill="url(#sfs-bloom)" /><circle cx="184" cy="138" r="35" fill="url(#sfs-bloom)" /><circle cx="150" cy="110" r="42" fill="url(#sfs-bloom)" />
            <circle cx="132" cy="150" r="30" fill="url(#sfs-bloom)" /><circle cx="170" cy="150" r="30" fill="url(#sfs-bloom)" />
            <circle cx="140" cy="96" r="14" fill="#fff" opacity=".35" />
            {#if blossoms}
              <g class="dots">
                {#each DOTS as [x, y], i (i)}<circle cx={x} cy={y} r="4" fill={i % 3 === 0 ? '#fff' : '#ffe3f0'} style="animation-delay:{i * 120}ms" />{/each}
              </g>
            {/if}
          </g>
        </g>
        {#if p > 0.4 || reached}
          <g class="petals">
            {#each PETALS as [x, d, k] (k)}<ellipse cx={x} cy="150" rx="4" ry="2.4" fill="#ffb3d2" style="animation-delay:{d}s" />{/each}
          </g>
        {/if}
      </g>

      {#if reached}
        <g class="spark">{#each SPARKS as [x, y], i (i)}<path d="M{x} {y - 9} L{x + 2.4} {y - 2.4} L{x + 9} {y} L{x + 2.4} {y + 2.4} L{x} {y + 9} L{x - 2.4} {y + 2.4} L{x - 9} {y} L{x - 2.4} {y - 2.4} Z" fill="#ffd23f" style="animation-delay:{i * 220}ms" />{/each}</g>
      {/if}
    </g>
    <circle cx="150" cy="150" r="141" fill="none" stroke="#ffc5dc" stroke-width="6" />
  </svg>
{:else}
  <svg class="scene timer" class:running class:paused class:reached viewBox="0 0 300 300" aria-hidden="true">
    <defs>
      <linearGradient id="sfs-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffa6cb" /><stop offset="1" stop-color="#d63a78" /></linearGradient>
    </defs>
    <ellipse cx="150" cy="282" rx="86" ry="9" fill="#d63a78" opacity=".16" />
    <g class="body">
      <!-- feet and knob -->
      <ellipse cx="96" cy="270" rx="17" ry="9" fill="#b32c63" /><ellipse cx="204" cy="270" rx="17" ry="9" fill="#b32c63" />
      <rect x="132" y="22" width="36" height="22" rx="9" fill="#a47bff" /><rect x="138" y="14" width="24" height="12" rx="6" fill="#c9b3ff" />
      <!-- bells that ring when it is done -->
      <g class="bells"><path d="M52 92 q-22 22 0 52" fill="none" stroke="#ffb347" stroke-width="5" stroke-linecap="round" /><path d="M248 92 q22 22 0 52" fill="none" stroke="#ffb347" stroke-width="5" stroke-linecap="round" /></g>
      <circle cx={CX} cy={CY} r="118" fill="url(#sfs-body)" />
      <path d="M72 106 A100 100 0 0 1 150 66" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".38" />
      <circle cx={CX} cy={CY} r="96" fill="#fffaf5" />
      <!-- ticks -->
      {#each Array(60) as _, i (i)}
        {@const a = (i / 60) * 2 * Math.PI}
        {@const big = i % 5 === 0}
        <line x1={CX + (big ? 80 : 86) * Math.sin(a)} y1={CY - (big ? 80 : 86) * Math.cos(a)} x2={CX + 92 * Math.sin(a)} y2={CY - 92 * Math.cos(a)} stroke={big ? '#d63a78' : '#e9a9c6'} stroke-width={big ? 2.6 : 1.4} stroke-linecap="round" />
      {/each}
      <!-- the time left -->
      {#if full}<circle cx={CX} cy={CY} r={R} fill="#ff9ec7" />{:else if wedge}<path d={wedge} fill="#ff9ec7" />{/if}
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="#fff" stroke-width="3" opacity=".7" />
      <!-- pointer riding the edge of the wedge -->
      <g style="transform: rotate({(theta * 180) / Math.PI}deg); transform-origin: {CX}px {CY}px" class="needle">
        <path d="M{CX} {CY - R - 5} l-8 -14 h16 z" fill="#a47bff" /><line x1={CX} y1={CY} x2={CX} y2={CY - R + 6} stroke="#a47bff" stroke-width="3" stroke-linecap="round" />
      </g>
      <!-- a small face on the cap -->
      <circle cx={CX} cy={CY} r="24" fill="#fff" stroke="#ffc5dc" stroke-width="3" />
      <g class="face">
        <ellipse cx="141" cy="162" rx="3" ry="4" fill="#5a2a50" class="eye" /><ellipse cx="159" cy="162" rx="3" ry="4" fill="#5a2a50" class="eye" />
        <path d="M143 172 q7 7 14 0" fill="none" stroke="#5a2a50" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="134" cy="170" r="4" fill="#ffb3d2" opacity=".8" /><circle cx="166" cy="170" r="4" fill="#ffb3d2" opacity=".8" />
      </g>
    </g>
    {#if reached}<g class="ding" fill="none" stroke="#ffb347" stroke-width="4" stroke-linecap="round"><path d="M30 70 l-14 -8 M34 96 l-18 0 M270 70 l14 -8 M266 96 l18 0" /></g>{/if}
  </svg>
{/if}

<style>
  .scene { width: 100%; height: auto; display: block; overflow: visible; filter: drop-shadow(0 8px 0 rgba(214, 58, 120, .14)) drop-shadow(0 16px 18px rgba(214, 58, 120, .16)); }

  /* tree */
  .stage { opacity: 0; transition: opacity .6s var(--ease-out); }
  .stage.on { opacity: 1; }
  .grower { transform-origin: 150px 248px; transition: transform 1.2s var(--ease-out); }
  .running .cloud.c1 { animation: drift 34s linear infinite; } .running .cloud.c2 { animation: drift 48s linear infinite reverse; }
  @keyframes drift { from { transform: translateX(-30px); } to { transform: translateX(60px); } }
  .running .sun { animation: shine 6s var(--ease-in-out) infinite; transform-origin: 232px 68px; transform-box: view-box; }
  @keyframes shine { 50% { transform: scale(1.08); } }
  .sway { transform-origin: 150px 214px; transform-box: view-box; }
  .running .sway, .running .crown { animation: sway 4.5s var(--ease-in-out) infinite; }
  .crown { transform-origin: 150px 200px; transform-box: view-box; }
  @keyframes sway { 0%, 100% { transform: rotate(-1.4deg); } 50% { transform: rotate(1.4deg); } }
  .dots circle { animation: twinkle 2.4s var(--ease-in-out) infinite alternate; }
  @keyframes twinkle { from { opacity: .55; } to { opacity: 1; } }
  .petals ellipse { opacity: 0; }
  .running .petals ellipse { animation: fall 5.6s linear infinite; }
  @keyframes fall { 0% { transform: translate(0, 0) rotate(0); opacity: 0; } 12% { opacity: .95; } 100% { transform: translate(-26px, 100px) rotate(220deg); opacity: 0; } }
  .seed { animation: wiggle 2.2s var(--ease-in-out) infinite; transform-origin: 150px 240px; transform-box: view-box; }
  .paused:not(.reached) .seed { animation: none; }
  @keyframes wiggle { 50% { transform: rotate(8deg); } }
  .spark path { transform-box: fill-box; transform-origin: center; animation: pop 1.6s var(--ease-in-out) infinite; }
  @keyframes pop { 0%, 100% { transform: scale(.3); opacity: 0; } 50% { transform: scale(1); opacity: 1; } }
  .reached .crown { animation: sway 3s var(--ease-in-out) infinite; }

  /* timer */
  .body { transform-origin: 150px 270px; transform-box: view-box; }
  .running .body { animation: tick 1s steps(1, end) infinite; }
  @keyframes tick { 0% { transform: rotate(-1deg); } 50% { transform: rotate(1deg); } }
  .reached .body { animation: ring .42s linear infinite; }
  @keyframes ring { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
  .needle { transition: transform .3s linear; }
  .eye { transform-origin: center; transform-box: fill-box; animation: blink 4.4s infinite; }
  .paused .eye { animation: none; }
  @keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.1); } }
  .ding { animation: ding .42s linear infinite; }
  @keyframes ding { 50% { opacity: .25; } }

  @media (prefers-reduced-motion: reduce) {
    .scene *, .scene { animation: none !important; transition: none !important; }
  }
  :global(:root[data-reduce-motion='true']) .scene :where(*) { animation: none !important; transition: none !important; }
</style>
