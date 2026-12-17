<script lang="ts">
  // Soft (the pink look) only: a little garden at the top of Home. Every habit due today is a flower —
  // a closed bud until you check it in, then it grows and blooms. Tap a flower to check the habit in or out.
  import { Plus } from '@lucide/svelte';
  import { app } from '../../lib/app.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { gentleStreaksOn, habitStats, listHabits, logsByHabit, setHabitDone, type HabitStats } from '../../lib/domain/habits';
  import { greetingFor } from '../../lib/domain/home';
  import { openQuick } from '../quick/quick.svelte';
  import type { Habit } from '../../lib/db/schema';

  let rows = $state<{ habit: Habit; stats: HabitStats }[] | null>(null);
  let justBloomed = $state<string | null>(null);

  $effect(() => {
    void changes.version;
    const day = clock.today;
    const ws = app.settings?.weekStartsOn ?? 1;
    const gentle = gentleStreaksOn(app.settings);
    void (async () => {
      const habits = await listHabits();
      rows = await Promise.all(habits.map(async (h) => ({ habit: h, stats: habitStats(h, await logsByHabit(h.id), day, ws, { gentle }) })));
    })();
  });

  const due = $derived((rows ?? []).filter((r) => r.stats.dueToday));
  const shown = $derived(due.slice(0, 8));
  const done = $derived(due.filter((r) => r.stats.doneToday).length);
  const all = $derived(due.length > 0 && done === due.length);
  const night = $derived(clock.hour >= 19 || clock.hour < 6);
  const name = $derived(app.settings?.displayName ?? '');
  const SPARKS: [number, number][] = [[8, 26], [56, 22], [14, 6], [50, 4]];
  const STARS: [number, number][] = [[60, 30], [150, 70], [240, 24], [330, 58], [430, 30], [520, 76], [610, 20], [690, 62], [760, 34], [380, 98]];
  const COLORS = ['#ff6fa6', '#a47bff', '#ffa45c', '#ffd23f', '#ff7b7b', '#5bb8ff', '#4fd1a0', '#ff8fd0'];

  const line = $derived(
    rows === null ? ' '
      : due.length === 0 ? 'Plant a habit and watch it bloom.'
      : all ? 'Your whole garden is in bloom today.'
      : done === 0 ? `${due.length} ${due.length === 1 ? 'flower is' : 'flowers are'} waiting for you.`
      : `${done} of ${due.length} blooming. Keep going.`,
  );

  async function toggle(r: { habit: Habit; stats: HabitStats }) {
    const next = !r.stats.doneToday;
    if (next) { justBloomed = r.habit.id; setTimeout(() => { if (justBloomed === r.habit.id) justBloomed = null; }, 1600); }
    await setHabitDone(r.habit.id, clock.today, next);
  }
</script>

<section class="garden" class:night class:all aria-label="Your habit garden">
  <svg class="scene" viewBox="0 0 800 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sg-sky-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc6df" /><stop offset=".55" stop-color="#ffe3ee" /><stop offset="1" stop-color="#fff4e0" /></linearGradient>
      <linearGradient id="sg-sky-n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b3b8f" /><stop offset=".6" stop-color="#8b6bc9" /><stop offset="1" stop-color="#f3a6c8" /></linearGradient>
    </defs>
    <rect width="800" height="220" fill={night ? 'url(#sg-sky-n)' : 'url(#sg-sky-d)'} />
    {#if night}
      <g class="stars" fill="#fff">
        {#each STARS as [x, y], i (i)}
          <circle cx={x} cy={y} r={i % 3 === 0 ? 2.2 : 1.5} style="animation-delay:{i * 0.37}s" />
        {/each}
      </g>
      <g class="moon"><circle cx="690" cy="52" r="26" fill="#fff6d6" /><circle cx="702" cy="46" r="23" fill="#8b6bc9" opacity=".55" /></g>
    {:else}
      <g class="sun" style="transform-origin:690px 54px">
        <g class="rays" stroke="#ffd36e" stroke-width="5" stroke-linecap="round">
          {#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
            <line x1="690" y1="54" x2="690" y2="18" transform="rotate({i * 30} 690 54)" opacity=".75" />
          {/each}
        </g>
        <circle cx="690" cy="54" r="24" fill="#ffe08a" /><circle cx="690" cy="54" r="24" fill="none" stroke="#fff6c9" stroke-width="3" opacity=".8" />
        <circle cx="682" cy="52" r="2.2" fill="#d9822b" /><circle cx="698" cy="52" r="2.2" fill="#d9822b" /><path d="M683 61 q7 6 14 0" fill="none" stroke="#d9822b" stroke-width="2" stroke-linecap="round" />
      </g>
    {/if}
    <g class="cloud c1" fill="#fff" opacity=".92"><ellipse cx="470" cy="96" rx="34" ry="13" /><circle cx="454" cy="90" r="15" /><circle cx="480" cy="86" r="19" /></g>
    <g class="cloud c2" fill="#fff" opacity=".8"><ellipse cx="560" cy="34" rx="28" ry="10" /><circle cx="548" cy="29" r="12" /><circle cx="570" cy="26" r="15" /></g>
    <path d="M0 160 C120 118 230 150 340 132 C470 110 560 150 800 118 L800 220 L0 220Z" fill={night ? '#7d6ac0' : '#cdeed7'} />
    <path d="M0 182 C140 152 260 186 400 168 C540 150 660 184 800 160 L800 220 L0 220Z" fill={night ? '#6a58ad' : '#a9e3bd'} />
    <path d="M0 204 C160 190 300 210 460 198 C600 188 700 206 800 196 L800 220 L0 220Z" fill={night ? '#574799' : '#86d4a3'} />
  </svg>

  <div class="words">
    <!-- the page's real <h1> (kept for screen readers) says the same thing; this is the handwritten, visual copy -->
    <p class="hi" aria-hidden="true">{greetingFor(clock.hour)}{#if name}, {name}{/if}</p>
    <p class="sub">{line}</p>
  </div>

  {#if rows !== null && due.length > 0}
    <div class="bed" role="group" aria-label="Habits due today">
      {#each shown as r, i (r.habit.id)}
        {@const on = r.stats.doneToday}
        <button type="button" class="fl" class:on class:pop={justBloomed === r.habit.id} style="--p:{COLORS[i % COLORS.length]};--i:{i}" aria-pressed={on}
          aria-label="{r.habit.name}: {on ? 'done. Tap to undo.' : 'not done. Tap to check in.'}" onclick={() => toggle(r)}>
          <svg viewBox="0 0 64 96" aria-hidden="true">
            <g class="plant">
              <path class="stem" d="M32 96 C32 78 31 62 32 44" />
              <path class="leaf l1" d="M32 78 C20 76 14 68 14 60 C24 60 31 66 32 78Z" />
              <path class="leaf l2" d="M32 68 C44 66 50 58 50 50 C40 50 33 56 32 68Z" />
              {#if on}
                <g transform="translate(32 34)"><g class="head">
                  {#each [0, 60, 120, 180, 240, 300] as a (a)}<ellipse class="petal" cx="0" cy="-13" rx="8.5" ry="12" transform="rotate({a})" />{/each}
                  <circle r="7.5" fill="#ffe27a" /><circle r="7.5" fill="none" stroke="#fff3b0" stroke-width="2" />
                  <circle cx="-2.6" cy="-1" r="1.1" fill="#8a4b1f" /><circle cx="2.6" cy="-1" r="1.1" fill="#8a4b1f" /><path d="M-2.6 2.4 q2.6 2.4 5.2 0" fill="none" stroke="#8a4b1f" stroke-width="1.2" stroke-linecap="round" />
                </g></g>
              {:else}
                <g class="bud" transform="translate(32 40)"><path d="M0 -14 C9 -9 10 3 0 6 C-10 3 -9 -9 0 -14Z" class="budbody" /><path d="M0 -14 C4 -8 4 -2 0 2" class="budline" /></g>
              {/if}
            </g>
            {#if on}<g class="sparks" aria-hidden="true">{#each SPARKS as [x, y], k (k)}<path class="sp" d="M{x} {y - 4} L{x + 1.4} {y - 1.4} L{x + 4} {y} L{x + 1.4} {y + 1.4} L{x} {y + 4} L{x - 1.4} {y + 1.4} L{x - 4} {y} L{x - 1.4} {y - 1.4}Z" style="animation-delay:{k * 0.22}s" />{/each}</g>{/if}
          </svg>
          <span class="nm">{r.habit.name}</span>
        </button>
      {/each}
    </div>
  {:else if rows !== null}
    <button type="button" class="seed" onclick={() => openQuick('habit')}><Plus size={16} aria-hidden="true" /> Plant your first habit</button>
  {/if}

  {#if all}
    <svg class="bfly" viewBox="0 0 40 30" aria-hidden="true"><g class="wings"><path d="M20 15 C10 2 0 6 4 16 C6 22 16 20 20 15Z" fill="#ff8fc4" /><path d="M20 15 C30 2 40 6 36 16 C34 22 24 20 20 15Z" fill="#c9a2ff" /></g><rect x="19" y="8" width="2" height="14" rx="1" fill="#6b3a5a" /></svg>
  {/if}
</section>

<style>
  .garden {
    position: relative; isolation: isolate; overflow: hidden; margin-bottom: var(--space-5);
    border-radius: 34px; min-height: 268px; display: flex; flex-direction: column; justify-content: space-between;
    border: 3px solid #fff; box-shadow: 0 6px 0 #ffc4dc, 0 20px 40px rgba(217, 80, 140, .18);
    animation: g-in 700ms var(--ease-emphasis) both;
  }
  @keyframes g-in { from { opacity: 0; transform: translateY(14px) scale(.97); } }
  .scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
  .words { padding: var(--space-5) var(--space-6) 0; max-width: 62%; }
  .hi { font-family: 'Soft Hand', 'Segoe Script', cursive; font-weight: 700; font-size: clamp(30px, 5vw, 46px); line-height: 1; margin: 0; color: #7a1d4a; letter-spacing: 0; text-shadow: 0 2px 0 rgba(255, 255, 255, .7); }
  .night .hi { color: #fff; text-shadow: 0 2px 10px rgba(60, 30, 120, .5); }
  .sub { margin: 6px 0 0; font-weight: 700; font-size: var(--text-sm); color: #8a3a63; }
  .night .sub { color: #f6e5ff; }

  .bed { display: flex; align-items: flex-end; justify-content: center; gap: clamp(2px, 1.4vw, 14px); padding: 0 var(--space-4) 4px; margin-top: var(--space-3); }
  .fl { all: unset; box-sizing: border-box; cursor: pointer; display: grid; justify-items: center; width: clamp(52px, 10.5vw, 100px); border-radius: 20px; transform-origin: 50% 100%; }
  .fl svg { width: 100%; height: auto; overflow: visible; }
  .fl:focus-visible { outline: 3px solid #7a1d4a; outline-offset: 2px; }
  .nm { max-width: 100%; margin-top: -6px; font-size: 11px; font-weight: 800; color: #5b2646; background: rgba(255, 255, 255, .78); padding: 1px 7px; border-radius: 999px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; position: relative; }
  .fl:hover .plant { animation: sway 1.3s ease-in-out infinite; }
  .fl:active { transform: scale(.94); }

  .stem { fill: none; stroke: #3fae72; stroke-width: 4; stroke-linecap: round; transform-origin: 32px 96px; }
  .leaf { fill: #5cc88a; transform-origin: 32px 78px; }
  .l2 { fill: #74d79c; transform-origin: 32px 68px; }
  .plant { transform-origin: 32px 96px; animation: sway 5s ease-in-out infinite; animation-delay: calc(var(--i) * -0.7s); }
  .on .plant { animation-duration: 3.6s; }
  .petal { fill: var(--p); stroke: color-mix(in srgb, var(--p) 70%, #fff); stroke-width: 1; }
  .budbody { fill: color-mix(in srgb, var(--p) 55%, #fff); stroke: var(--p); stroke-width: 1.4; }
  .budline { fill: none; stroke: var(--p); stroke-width: 1.2; stroke-linecap: round; opacity: .7; }
  @keyframes sway { 0%, 100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg); } }

  .on .stem { animation: grow 650ms var(--ease-out) both; }
  .on .leaf { animation: leaf 500ms var(--ease-emphasis) 260ms both; }
  .on .head { animation: bloom 700ms var(--ease-emphasis) 380ms both; transform-box: fill-box; transform-origin: center; }
  @keyframes grow { from { transform: scaleY(.15); } }
  @keyframes leaf { from { transform: scale(0); } }
  @keyframes bloom { from { opacity: 0; transform: scale(0) rotate(-90deg); } to { opacity: 1; transform: none; } }
  .sp { fill: #fff; stroke: #ffd36e; stroke-width: .8; transform-box: fill-box; transform-origin: center; animation: twinkle 1.6s ease-in-out infinite; opacity: 0; }
  .pop .sp { animation: spark 900ms var(--ease-out) both; }
  @keyframes twinkle { 0%, 100% { opacity: 0; transform: scale(.4); } 50% { opacity: 1; transform: scale(1.1); } }
  @keyframes spark { 0% { opacity: 0; transform: scale(0) rotate(0); } 40% { opacity: 1; transform: scale(1.6) rotate(90deg); } 100% { opacity: 0; transform: scale(.6) rotate(180deg) translateY(-8px); } }

  .rays { animation: spin 60s linear infinite; transform-origin: 690px 54px; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .cloud { animation: drift 46s ease-in-out infinite alternate; }
  .c2 { animation-duration: 64s; animation-delay: -20s; }
  @keyframes drift { from { transform: translateX(-40px); } to { transform: translateX(60px); } }
  .stars circle { animation: twinkle 3s ease-in-out infinite; opacity: .3; }

  .seed { all: unset; cursor: pointer; align-self: center; margin: 0 auto var(--space-5); display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px; border-radius: 999px; font-weight: 800; font-size: var(--text-sm); color: #fff; background: linear-gradient(135deg, #ff6fa6, #b77bff); box-shadow: 0 4px 0 #a8255a; position: relative; }
  .seed::after { content: ''; position: absolute; inset: -5px; border-radius: 999px; border: 3px solid #fff; opacity: 0; pointer-events: none; animation: ring 2.6s ease-out infinite; }
  .seed:focus-visible { outline: 3px solid #7a1d4a; outline-offset: 3px; }
  @keyframes ring { 0% { opacity: .9; transform: scale(.96); } 70%, 100% { opacity: 0; transform: scale(1.18); } }

  .bfly { position: absolute; width: 38px; left: 0; top: 36%; z-index: 2; pointer-events: none; animation: fly 11s ease-in-out infinite; }
  .wings { transform-origin: 20px 15px; animation: flap .35s ease-in-out infinite alternate; }
  @keyframes flap { from { transform: scaleX(1); } to { transform: scaleX(.35); } }
  @keyframes fly { 0% { transform: translate(-8vw, 20px); } 25% { transform: translate(24%, -22px) rotate(8deg); } 50% { transform: translate(52%, 16px) rotate(-6deg); } 75% { transform: translate(80%, -26px) rotate(8deg); } 100% { transform: translate(110%, 12px); } }

  @media (max-width: 560px) { .words { max-width: 100%; padding: var(--space-4) var(--space-4) 0; } .garden { min-height: 236px; border-radius: 28px; } }
  @media (prefers-reduced-motion: reduce) {
    .garden, .plant, .cloud, .rays, .stars circle, .seed, .seed::after, .bfly, .wings, .sp, .on .stem, .on .leaf, .on .head { animation: none !important; }
    .bfly { display: none; }
    .sp { opacity: 1; }
  }
</style>
