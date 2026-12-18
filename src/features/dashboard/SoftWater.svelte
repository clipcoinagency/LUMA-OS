<script lang="ts">
  // Soft (the pink look) only: today's drinking water as a glass that fills up. It reads and writes the very same
  // number as the Water stepper in Wellness (today's row, in your chosen unit), so both always agree.
  import { Plus, Minus, Pencil } from '@lucide/svelte';
  import { app } from '../../lib/app.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { getWellness, updateWellness } from '../../lib/domain/daily';
  import type { WellnessDay } from '../../lib/db/schema';

  let day = $state<WellnessDay | null>(null);
  let editing = $state(false);
  let draft = $state('');
  // same guard as the Wellness widget: only apply a fetch if nothing newer has happened since it started
  $effect(() => { const v = changes.version; const d = clock.today; void getWellness(d).then((w) => { if (changes.version === v) day = w; }); });

  const unit = $derived(app.settings?.units.water ?? 'glasses');
  const step = $derived(unit === 'ml' ? 250 : unit === 'oz' ? 8 : 1);
  const goal = $derived(app.settings?.waterGoal && app.settings.waterGoal > 0 ? app.settings.waterGoal : unit === 'ml' ? 2000 : unit === 'oz' ? 64 : 8);
  const drunk = $derived(day?.water ?? 0);
  const frac = $derived(Math.max(0, Math.min(1, drunk / goal)));
  const full = $derived(drunk >= goal);
  const unitWord = $derived(unit === 'glasses' ? 'glasses' : unit);
  const addLabel = $derived(unit === 'glasses' ? 'Add a glass' : `Add ${step} ${unit}`);
  const line = $derived(day === null ? ' ' : full ? 'Your glass is full — well done!' : drunk === 0 ? 'Start with a sip.' : frac >= 0.5 ? 'More than halfway there.' : 'Nice and steady.');

  // the water surface in the glass: 26 (top, full) … 204 (bottom, empty)
  const Y = $derived(204 - 178 * frac);

  function set(patch: Partial<WellnessDay>) {
    if (day) day = { ...day, ...patch };
    return updateWellness(clock.today, patch);
  }
  const more = () => set({ water: drunk + step });
  const less = () => set({ water: Math.max(0, drunk - step) || null });
  async function saveGoal(e: Event) {
    e.preventDefault();
    const n = Math.round(Number(draft.replace(',', '.')));
    if (Number.isFinite(n) && n >= 1 && n <= 20000) await app.updateSettings({ waterGoal: n });
    editing = false;
  }
  function edit() { draft = String(goal); editing = true; }
</script>

<section class="wg" aria-label="Water glass">
  <header><h3>Water</h3>
    {#if editing}
      <form class="gf" onsubmit={saveGoal}>
        <label class="sr" for="wg-goal">Daily goal in {unitWord}</label>
        <input id="wg-goal" inputmode="numeric" bind:value={draft} onkeydown={(e) => { if (e.key === 'Escape') editing = false; }} />
        <button type="submit" class="ok">Set</button>
      </form>
    {:else}
      <button type="button" class="goal" onclick={edit} aria-label="Daily goal: {goal} {unitWord}. Change it"><Pencil size={12} aria-hidden="true" />Goal {goal}</button>
    {/if}
  </header>

  <div class="stage" class:full>
    <svg viewBox="0 0 160 232" class="cup" aria-hidden="true">
      <defs>
        <clipPath id="swg-in"><path d="M36 26 H124 L111 204 Q110 209 105 209 H55 Q50 209 49 204 Z" /></clipPath>
        <linearGradient id="swg-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd3ff" /><stop offset="1" stop-color="#4aa8f0" /></linearGradient>
      </defs>
      <!-- straw -->
      <g class="straw"><path d="M104 6 L96 120" stroke="#fff" stroke-width="9" stroke-linecap="round" /><path d="M104 6 L96 120" stroke="#ff8fbe" stroke-width="9" stroke-linecap="round" stroke-dasharray="7 7" /></g>
      <path d="M30 20 H130 L116 206 Q115 214 106 214 H54 Q45 214 44 206 Z" fill="rgba(255,255,255,.55)" stroke="#fff" stroke-width="5" stroke-linejoin="round" />
      <g clip-path="url(#swg-in)">
        <g class="level" style="transform: translateY({Y}px)">
          <g class="waves"><path d="M-80 8 Q-60 0 -40 8 T0 8 T40 8 T80 8 T120 8 T160 8 T200 8 T240 8 V220 H-80 Z" fill="url(#swg-water)" /></g>
          <g class="waves back"><path d="M-80 4 Q-60 -4 -40 4 T0 4 T40 4 T80 4 T120 4 T160 4 T200 4 T240 4 V220 H-80 Z" fill="#9fe0ff" opacity=".55" /></g>
          <g class="bubbles" fill="#fff" opacity=".8"><circle cx="64" cy="170" r="3.5" /><circle cx="94" cy="186" r="2.5" /><circle cx="80" cy="196" r="3" /><circle cx="106" cy="160" r="2" /></g>
        </g>
      </g>
      <!-- the face -->
      <g class="face">
        <ellipse cx="66" cy="118" rx="4" ry="5" fill="#5a2a50" class="eye" /><ellipse cx="94" cy="118" rx="4" ry="5" fill="#5a2a50" class="eye" />
        <path d={full ? 'M68 128 q12 16 24 0 z' : 'M69 129 q11 9 22 0'} fill={full ? '#ff6f9f' : 'none'} stroke="#5a2a50" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="55" cy="130" r="5" fill="#ff9ec7" opacity=".7" /><circle cx="105" cy="130" r="5" fill="#ff9ec7" opacity=".7" />
      </g>
      <path d="M44 40 L52 190" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6" />
      {#if full}<g class="spark"><path d="M20 40 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 z" fill="#ffd23f" /><path d="M138 70 l2.4 -7 l2.4 7 l7 2.4 l-7 2.4 l-2.4 7 l-2.4 -7 l-7 -2.4 z" fill="#ffd23f" /></g>{/if}
    </svg>
    <div class="read">
      <strong class="num" aria-live="polite">{drunk}<small> / {goal} {unitWord}</small></strong>
      <span class="hint">{line}</span>
    </div>
  </div>

  <div class="btns">
    <button type="button" class="more" onclick={more}><Plus size={15} aria-hidden="true" />{addLabel}</button>
    <button type="button" class="less" onclick={less} disabled={drunk === 0} aria-label="Take one away"><Minus size={15} aria-hidden="true" /></button>
  </div>
</section>

<style>
  .wg { position: relative; min-width: 0; padding: var(--space-4); border-radius: 26px; border: 5px solid #fff; background: linear-gradient(170deg, #e4f4ff, #fff0f6); box-shadow: 0 5px 0 var(--pop), 0 16px 26px rgba(214, 58, 120, .16); display: grid; gap: var(--space-2); justify-items: center; text-align: center; }
  header { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
  h3 { font-family: var(--font-hand); font-size: 1.75rem; font-weight: 700; line-height: 1; color: var(--accent-ink); margin: 0; }
  .goal { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 10px; border: 2px solid #fff; border-radius: 999px; background: rgba(255, 255, 255, .75); color: var(--accent-ink); font: inherit; font-weight: 800; font-size: var(--text-xs); cursor: pointer; }
  .goal:hover { background: #fff; }
  .gf { display: inline-flex; gap: 4px; align-items: center; }
  .gf input { width: 64px; height: 28px; padding: 0 8px; text-align: center; font: inherit; font-weight: 800; border-radius: 999px !important; border-width: 2px; }
  .ok { height: 28px; padding: 0 10px; border: 0; border-radius: 999px; background: var(--accent-grad); color: #fff; font: inherit; font-weight: 800; font-size: var(--text-xs); cursor: pointer; }
  .goal:focus-visible, .ok:focus-visible, .gf input:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

  .stage { display: grid; justify-items: center; gap: 2px; }
  .cup { width: min(150px, 46vw); height: auto; overflow: visible; filter: drop-shadow(0 7px 0 rgba(74, 168, 240, .16)) drop-shadow(0 14px 14px rgba(74, 168, 240, .18)); }
  .level { transition: transform 1s var(--ease-out); }
  .waves { animation: slosh 3.2s linear infinite; }
  .waves.back { animation-duration: 5.4s; animation-direction: reverse; }
  @keyframes slosh { to { transform: translateX(80px); } }
  .bubbles circle { animation: rise 4.6s ease-in infinite; transform-box: fill-box; }
  .bubbles circle:nth-child(2) { animation-delay: -1.4s; } .bubbles circle:nth-child(3) { animation-delay: -2.6s; } .bubbles circle:nth-child(4) { animation-delay: -3.6s; }
  @keyframes rise { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: .9; } 100% { transform: translateY(-70px); opacity: 0; } }
  .eye { transform-origin: center; transform-box: fill-box; animation: blink 4.6s infinite; }
  @keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.1); } }
  .full .cup { animation: hop 1.8s var(--ease-emphasis) infinite; transform-origin: 50% 100%; }
  @keyframes hop { 0%, 70%, 100% { transform: translateY(0); } 80% { transform: translateY(-6px) rotate(-2deg); } 90% { transform: translateY(0) rotate(2deg); } }
  .spark path { transform-box: fill-box; transform-origin: center; animation: twinkle 1.6s var(--ease-in-out) infinite; }
  .spark path:nth-child(2) { animation-delay: -.8s; }
  @keyframes twinkle { 0%, 100% { transform: scale(.3); opacity: 0; } 50% { transform: scale(1); opacity: 1; } }

  .read { display: grid; gap: 2px; }
  .read strong { font-family: var(--font-display); font-size: 1.6rem; line-height: 1.1; color: var(--accent-ink); }
  .read small { font-size: var(--text-sm); font-weight: 800; color: var(--text-2); }
  .hint { font-size: var(--text-xs); font-weight: 700; color: var(--text-2); min-height: 1.3em; }
  .btns { display: flex; gap: 8px; justify-content: center; }
  .btns button { height: 40px; border-radius: 999px; font: inherit; font-weight: 800; font-size: var(--text-sm); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
  .more { padding: 0 18px; border: 0; color: #fff; background: linear-gradient(135deg, #4aa8f0, #7a5cf0); box-shadow: 0 3px 0 #2c6ab0, 0 8px 14px rgba(74, 168, 240, .3); transition: transform .12s var(--ease-out), box-shadow .12s var(--ease-out); }
  .more:active { transform: translateY(3px); box-shadow: 0 0 0 #2c6ab0; }
  .less { width: 40px; border: 2px solid #bfe3ff; background: #fff; color: #2c6ab0; }
  .less:disabled { opacity: .45; cursor: default; }
  .btns button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  @media (prefers-reduced-motion: reduce) { .waves, .bubbles circle, .eye, .full .cup, .spark path { animation: none; } .level { transition: none; } }
  :global(:root[data-reduce-motion='true']) .waves, :global(:root[data-reduce-motion='true']) .bubbles circle, :global(:root[data-reduce-motion='true']) .eye, :global(:root[data-reduce-motion='true']) .full .cup, :global(:root[data-reduce-motion='true']) .spark path { animation: none; }
  :global(:root[data-reduce-motion='true']) .level { transition: none; }
</style>
