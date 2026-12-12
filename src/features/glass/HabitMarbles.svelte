<script lang="ts">
  // Habits as glass marbles: a clear marble until today's check-in, then a marble of the habit's own colour.
  // Tap to check in (or undo). Uses the same logging as the Habits page (domain/habits.setHabitDone).
  import { setHabitDone } from '../../lib/domain/habits';
  import { clock } from '../../lib/clock.svelte';
  import type { HabitSnap } from '../../lib/domain/home';

  let { habits }: { habits: HabitSnap[] } = $props();
  const due = $derived(habits.filter((h) => h.dueToday).slice(0, 6));
  const doneN = $derived(due.filter((h) => h.doneToday).length);
  let local = $state<Record<string, boolean>>({});      // optimistic, until the re-read lands
  let popped = $state<string | null>(null);
  const isDone = (h: HabitSnap) => local[h.id] ?? h.doneToday;
  $effect(() => { void habits; local = {}; });

  async function toggle(h: HabitSnap) {
    const next = !isDone(h);
    local = { ...local, [h.id]: next };
    if (next) { popped = h.id; setTimeout(() => { if (popped === h.id) popped = null; }, 500); }
    await setHabitDone(h.id, clock.today, next);
  }
</script>

<section class="habits" aria-labelledby="hb-h">
  <h2 id="hb-h">Habits{#if due.length}<span class="num">{' · '}{doneN} of {due.length}</span>{/if}</h2>
  {#if due.length}
    <div class="marbles">
      {#each due as h (h.id)}
        <button type="button" class="habit" aria-pressed={isDone(h)} onclick={() => void toggle(h)} aria-label="{h.name}{isDone(h) ? ', done today' : ', not done yet'}">
          <span class="marble" class:done={isDone(h)} class:pop={popped === h.id} style="--c:{h.color}" aria-hidden="true"><i></i></span>
          <span class="nm">{h.name}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="none">{habits.length ? 'Nothing due today. A rest day counts too.' : 'No habits yet. Add one from Habits and it becomes a marble here.'}</p>
  {/if}
</section>

<style>
  .habits h2 { font-size: 13px; font-weight: 600; color: var(--text-3); font-family: inherit; letter-spacing: 0; }
  .marbles { display: flex; flex-wrap: wrap; gap: 14px 16px; margin-top: 16px; }
  .habit { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 72px; border: 0; background: none; padding: 0; cursor: pointer; color: var(--text-2); font: inherit; font-size: 13px; font-weight: 600; border-radius: 16px; }
  .nm { max-width: 80px; text-align: center; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  /* a clear marble with a faint seed of the habit's colour in its core; checking in fills it */
  .marble { width: 56px; height: 56px; border-radius: 50%; position: relative; display: block; isolation: isolate;
    background: radial-gradient(circle at 50% 120%, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 45%), radial-gradient(circle at 52% 64%, color-mix(in srgb, var(--c) 26%, transparent), transparent 40%), radial-gradient(circle at 50% 40%, rgba(255, 255, 255, .55), rgba(225, 231, 241, .55) 70%, rgba(200, 208, 222, .85));
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .8), inset -4px -6px 12px rgba(14, 21, 48, .08), 0 0 0 .5px rgba(14, 21, 48, .2);
    transition: transform var(--t-fast, 160ms) var(--spring, ease); }
  .marble i { position: absolute; left: 22%; top: 14%; width: 30%; height: 20%; border-radius: 50%; background: #fff; filter: blur(1.5px); transform: rotate(-30deg); }
  .marble::after { content: ''; position: absolute; left: 20%; top: 78%; width: 90%; height: 46%; border-radius: 50%; z-index: -1; background: radial-gradient(closest-side, #fff 20%, rgba(14, 21, 48, .10) 60%, transparent); filter: blur(3px); }
  .marble.done {
    background: radial-gradient(circle at 50% 118%, color-mix(in srgb, var(--c) 30%, #fff) 0, rgba(255, 255, 255, 0) 42%), radial-gradient(circle at 40% 35%, color-mix(in srgb, var(--c) 55%, #fff), var(--c) 62%, color-mix(in srgb, var(--c) 65%, #000));
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .35), inset -5px -7px 12px rgba(0, 0, 0, .18), 0 0 0 .5px color-mix(in srgb, var(--c) 60%, #000); }
  .marble.done::after { background: radial-gradient(closest-side, #fff 18%, color-mix(in srgb, var(--c) 45%, transparent) 55%, transparent); }
  .habit:hover .marble { transform: translateY(-2px); }
  .habit:active .marble { transform: scale(.94); }
  .marble.pop { animation: pop .45s var(--spring, cubic-bezier(.34, 1.4, .5, 1)); }
  @keyframes pop { 0% { transform: scale(.86); } 60% { transform: scale(1.08); } 100% { transform: none; } }
  .none { margin-top: 12px; color: var(--text-2); font-size: 15px; max-width: 30ch; }
  @media (prefers-reduced-motion: reduce) { .marble.pop { animation: none; } }
  @media (forced-colors: active) { .marble.done { background: Highlight; } .marble { border: 1px solid CanvasText; } }
</style>
