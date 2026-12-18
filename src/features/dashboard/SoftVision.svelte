<script lang="ts">
  // Soft (the pink look) only: a vision board. Every active goal is a polaroid taped to the board — add a photo to
  // make it yours. The photo is shrunk and kept on this device, inside the goal; the number in the corner is the
  // goal's real progress.
  import { Camera, Plus, X, Heart } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { goalFraction, listGoals, saveGoal } from '../../lib/domain/goals';
  import { photoToDataUrl } from '../../lib/util/photo';
  import { router } from '../../lib/router.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import type { Goal } from '../../lib/db/schema';

  let goals = $state<Goal[] | null>(null);
  $effect(() => { void changes.version; void listGoals().then((g) => { goals = g.filter((x) => x.status === 'active' || x.status === 'completed').slice(0, 6); }); });

  // fixed tilt and tape colour per slot, so nothing jumps when a goal changes
  const TILT = [-3, 2.2, -1.4, 3, -2.2, 1.6];
  const TAPE = ['#ffd0e3', '#d9ccff', '#ffe9a8', '#c8f0de', '#ffd9bd', '#cfe4ff'];
  const WASH = [
    'linear-gradient(150deg,#ffc2dc,#ffe5f0 60%,#fff3d6)', 'linear-gradient(150deg,#d9ccff,#f0e9ff 60%,#ffe5f0)', 'linear-gradient(150deg,#ffe0b8,#fff0d6 60%,#ffd0e3)',
    'linear-gradient(150deg,#bdeedb,#e4f9f0 60%,#e8e0ff)', 'linear-gradient(150deg,#ffd0e3,#ffeaf2 60%,#d9ccff)', 'linear-gradient(150deg,#c9e1ff,#e6f1ff 60%,#ffe0ee)',
  ];
  const pct = (g: Goal) => Math.round(goalFraction(g) * 100);

  async function attach(g: Goal, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const photo = await photoToDataUrl(file);
      await saveGoal({ ...g, photo });
      toast('Photo added to your vision board', { tone: 'success' });
    } catch (err) { toast(err instanceof Error ? err.message : 'That picture could not be added.', { tone: 'danger' }); }
  }
  async function detach(g: Goal) {
    const { photo: _drop, ...rest } = g;
    await saveGoal(rest);
    toast('Photo removed');
  }
</script>

<section class="vb" aria-label="Vision board">
  <header>
    <h3>Vision board</h3>
    <button type="button" class="add" onclick={() => openQuick('goal')}><Plus size={14} aria-hidden="true" />Add a dream</button>
  </header>

  {#if goals === null}
    <div class="row" aria-hidden="true">{#each Array(3) as _, i (i)}<div class="pol ghost" style="--r:{TILT[i]}deg"><div class="ph" style="background:{WASH[i]}"></div></div>{/each}</div>
  {:else if goals.length === 0}
    <div class="row">
      <button type="button" class="pol blank" style="--r:-2deg" onclick={() => openQuick('goal')}>
        <span class="ph" style="background:{WASH[0]}"><Heart size={34} aria-hidden="true" /></span>
        <b>Pin your first dream</b>
      </button>
    </div>
  {:else}
    <ul class="row">
      {#each goals as g, i (g.id)}
        <li style="--i:{i}">
          <div class="pol" style="--r:{TILT[i % TILT.length]}deg;--tape:{TAPE[i % TAPE.length]}">
            <button type="button" class="open" onclick={() => router.go({ name: 'module', module: 'goals' })} aria-label="{g.title}, {pct(g)}% done">
              <span class="ph" style="background:{WASH[i % WASH.length]}">
                {#if g.photo}<img src={g.photo} alt="" loading="lazy" />{:else}<span class="glyph" aria-hidden="true">{g.title.trim().charAt(0).toUpperCase() || '♥'}</span>{/if}
                <span class="stamp" aria-hidden="true">{pct(g)}%</span>
              </span>
              <span class="cap">{g.title}</span>
            </button>
            <label class="cam" title={g.photo ? 'Change photo' : 'Add a photo'}>
              <Camera size={14} aria-hidden="true" /><span class="sr">{g.photo ? `Change photo for ${g.title}` : `Add a photo for ${g.title}`}</span>
              <input type="file" accept="image/*" onchange={(e) => attach(g, e)} />
            </label>
            {#if g.photo}<button type="button" class="rm" onclick={() => detach(g)} aria-label="Remove photo from {g.title}"><X size={13} aria-hidden="true" /></button>{/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .vb {
    position: relative; min-width: 0; padding: var(--space-4) var(--space-4) var(--space-5); border-radius: 26px; border: 5px solid #fff;
    background:
      radial-gradient(circle at 15% 20%, rgba(255, 255, 255, .6) 0 2px, transparent 2.5px) 0 0 / 24px 24px,
      linear-gradient(160deg, #f3e9ff, #ffe6f1 55%, #fff1dd);
    box-shadow: 0 5px 0 var(--pop), 0 16px 26px rgba(214, 58, 120, .16);
  }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin: 0 4px var(--space-3); }
  h3 { font-family: var(--font-hand); font-size: 1.75rem; font-weight: 700; line-height: 1; color: var(--accent-ink); margin: 0; }
  .add { height: 34px; padding: 0 14px; border-radius: 999px; border: 2px solid #fff; background: rgba(255, 255, 255, .75); color: var(--accent-ink); font: inherit; font-weight: 800; font-size: var(--text-sm); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; transition: transform .15s var(--ease-emphasis), background-color .15s; }
  .add:hover { background: #fff; transform: translateY(-2px) rotate(1.5deg); }
  .add:focus-visible, .open:focus-visible, .cam:focus-within, .rm:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }

  .row { list-style: none; margin: 0; padding: 14px 4px 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 132px), 1fr)); gap: var(--space-5) var(--space-4); }
  .row li { min-width: 0; animation: stick .55s var(--ease-emphasis) both; animation-delay: calc(var(--i) * 90ms); }
  @keyframes stick { from { opacity: 0; transform: translateY(-16px) scale(1.1) rotate(4deg); } }

  .pol { position: relative; margin: 0; padding: 9px 9px 0; background: #fff; border-radius: 4px; transform: rotate(var(--r, 0deg)); box-shadow: 0 2px 0 rgba(141, 31, 85, .1), 0 12px 18px rgba(141, 31, 85, .16); transition: transform .3s var(--ease-emphasis), box-shadow .3s var(--ease-out); }
  .pol:hover, .pol:focus-within { transform: translateY(-5px) rotate(0deg) scale(1.04); box-shadow: 0 6px 0 rgba(141, 31, 85, .1), 0 22px 26px rgba(141, 31, 85, .2); z-index: 2; }
  .pol::before { content: ''; position: absolute; top: -9px; left: 50%; width: 54px; height: 18px; margin-left: -27px; background: var(--tape, #ffd0e3); opacity: .92; transform: rotate(-3deg); box-shadow: 0 1px 2px rgba(0, 0, 0, .12); clip-path: polygon(0 12%, 6% 0, 12% 12%, 18% 0, 24% 12%, 30% 0, 36% 12%, 42% 0, 48% 12%, 54% 0, 60% 12%, 66% 0, 72% 12%, 78% 0, 84% 12%, 90% 0, 96% 12%, 100% 0, 100% 88%, 94% 100%, 88% 88%, 82% 100%, 76% 88%, 70% 100%, 64% 88%, 58% 100%, 52% 88%, 46% 100%, 40% 88%, 34% 100%, 28% 88%, 22% 100%, 16% 88%, 10% 100%, 4% 88%, 0 100%); }
  .open { display: block; width: 100%; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; text-align: center; }
  .ph { position: relative; display: grid; place-items: center; aspect-ratio: 1; overflow: hidden; border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .06); }
  .ph img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .glyph { font-family: var(--font-hand); font-weight: 700; font-size: 3.6rem; line-height: 1; color: rgba(194, 48, 107, .55); text-shadow: 0 2px 0 rgba(255, 255, 255, .7); }
  .stamp { position: absolute; right: 6px; bottom: 6px; padding: 2px 8px; border-radius: 99px; background: rgba(255, 255, 255, .92); color: var(--accent-ink); font-weight: 800; font-size: var(--text-xs); box-shadow: 0 1px 3px rgba(0, 0, 0, .2); }
  .cap { display: flex; align-items: center; justify-content: center; min-height: 44px; padding: 4px 2px 6px; font-family: var(--font-hand); font-size: 1.2rem; line-height: 1.05; font-weight: 700; color: #5a2a50; overflow-wrap: anywhere; text-wrap: balance; }
  .cam { position: absolute; top: 14px; left: 14px; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: rgba(255, 255, 255, .92); color: var(--accent-ink); cursor: pointer; box-shadow: 0 1px 4px rgba(0, 0, 0, .25); opacity: .85; transition: transform .15s var(--ease-emphasis), opacity .15s; }
  .cam:hover { transform: scale(1.12); opacity: 1; }
  .cam input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 0; }
  .rm { position: absolute; top: 14px; right: 14px; width: 24px; height: 24px; display: grid; place-items: center; border: 0; border-radius: 50%; background: rgba(255, 255, 255, .92); color: var(--text-2); cursor: pointer; box-shadow: 0 1px 4px rgba(0, 0, 0, .25); opacity: 0; transition: opacity .15s; }
  .pol:hover .rm, .pol:focus-within .rm { opacity: 1; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .pol.blank { display: block; width: 100%; max-width: 170px; border: 0; padding: 9px; cursor: pointer; font: inherit; }
  .pol.blank b { display: block; padding: 10px 2px 6px; font-family: var(--font-hand); font-size: 1.2rem; color: #5a2a50; }
  .pol.blank .ph { color: rgba(194, 48, 107, .55); }
  .pol.ghost { opacity: .5; }

  @media (prefers-reduced-motion: reduce) { .row li { animation: none; } .pol, .add, .cam { transition: none; } .pol:hover, .pol:focus-within { transform: rotate(var(--r, 0deg)); } }
  :global(:root[data-reduce-motion='true']) .row li { animation: none; }
</style>
