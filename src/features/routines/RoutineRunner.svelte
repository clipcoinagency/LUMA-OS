<script lang="ts">
  // The guided run: one step at a time with a ring timer. A step that runs out waits for you (it chimes once); finishing the
  // last step records the day and shows how it went. Esc or Close leaves without recording anything.
  import { untrack } from 'svelte';
  import { Check, Pause, Play, SkipForward, Undo2, X, Plus, Flame } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { clock as todayClock } from '../../lib/clock.svelte';
  import { get } from '../../lib/db/idb';
  import { addTime, advance, back, clock, completeRun, startRun, streak, tick, totalMinutes, undoRun, type RunState } from '../../lib/domain/routines';
  import { playChime, playSessionDone } from '../../lib/sound';
  import type { Routine } from '../../lib/db/schema';
  import { closeRunner, runner } from './runner.svelte';

  let dlg: HTMLDialogElement | undefined = $state();
  let routine = $state.raw<Routine | null>(null);
  let run = $state<RunState | null>(null);
  let recorded = $state(false);
  let streakNow = $state(0);
  let chimed = $state(-1);

  // open / close with the shared state
  $effect(() => {
    const id = runner.id;
    if (!dlg) return;
    if (id) {
      void get('routines', id).then((r) => {
        if (!r || !r.steps.length) { closeRunner(); return; }
        routine = r; run = startRun(r.steps); recorded = false; streakNow = 0; chimed = -1;
        if (!dlg!.open) dlg!.showModal();
      });
    } else if (dlg.open) dlg.close();
  });

  // the clock (only while a run is open and moving)
  $effect(() => {
    if (!runner.id || !run) return;
    const id = setInterval(() => { if (run && !run.finished && !run.paused) { run = tick(run, 1); if (run.left === 0 && chimed !== run.index) { chimed = run.index; playChime(); } } }, 1000);
    return () => clearInterval(id);
  });

  // finishing records the day, once
  $effect(() => {
    if (!run?.finished || recorded || !routine) return;
    recorded = true;
    playSessionDone();
    const r = routine;
    void untrack(async () => {
      const saved = await completeRun(r.id, todayClock.today);
      if (saved) streakNow = streak(saved, todayClock.today);
    });
  });

  const step = $derived(routine && run && !run.finished ? routine.steps[run.index] : null);
  const frac = $derived(step && run ? 1 - run.left / (step.minutes * 60) : 1);
  const R = 118, C = 2 * Math.PI * R;
  const paused = $derived(run?.paused ?? false);
  const doneCount = $derived(run ? run.done.filter(Boolean).length : 0);

  function close() { closeRunner(); }
  function undo() { const id = routine?.id; if (id) void undoRun(id, todayClock.today); toast('Run taken back.'); close(); }
  const act = (fn: (s: RunState, steps: Routine['steps']) => RunState) => { if (run && routine) run = fn(run, routine.steps); };
</script>

<dialog bind:this={dlg} class="rr" aria-label={routine ? `Routine: ${routine.name}` : 'Routine'} onclose={() => { if (runner.id) closeRunner(); }}>
  {#if routine && run}
    <div class="room">
      <header>
        <span class="tag">{routine.name}</span>
        <button type="button" class="x" onclick={close} aria-label="Close routine"><X size={18} /></button>
      </header>

      {#if !run.finished && step}
        <main>
          <p class="count">Step {run.index + 1} of {routine.steps.length}</p>
          <div class="ringwrap" aria-live="off">
            <svg viewBox="0 0 260 260" aria-hidden="true">
              <circle cx="130" cy="130" r={R} class="track" />
              <circle cx="130" cy="130" r={R} class="arc" style="stroke-dasharray:{C};stroke-dashoffset:{C * (1 - Math.min(1, frac))}" />
            </svg>
            <div class="mid"><span class="t num" aria-label="Time left">{clock(run.left)}</span><span class="of">{run.left === 0 ? 'time is up' : run.paused ? 'paused' : `of ${step.minutes} min`}</span></div>
          </div>
          <h2>{step.title}</h2>
          <div class="acts">
            <Button variant="primary" size="lg" onclick={() => act((s, st) => advance(s, st, 'done'))}>{#snippet icon()}<Check />{/snippet}{run.index === routine.steps.length - 1 ? 'Finish' : 'Done'}</Button>
            <Button onclick={() => act((s) => ({ ...s, paused: !s.paused }))}>{#snippet icon()}{#if paused}<Play />{:else}<Pause />{/if}{/snippet}{paused ? 'Resume' : 'Pause'}</Button>
            <Button variant="ghost" onclick={() => act((s) => addTime(s, 60))}>{#snippet icon()}<Plus />{/snippet}1 min</Button>
            <Button variant="ghost" onclick={() => act((s, st) => advance(s, st, 'skip'))}>{#snippet icon()}<SkipForward />{/snippet}Skip</Button>
            {#if run.index > 0}<Button variant="ghost" onclick={() => act(back)}>{#snippet icon()}<Undo2 />{/snippet}Back</Button>{/if}
          </div>
        </main>
      {:else}
        <main class="fin">
          <span class="medal" aria-hidden="true"><Check size={46} /></span>
          <h2>Routine complete</h2>
          <p class="sum">{doneCount} of {routine.steps.length} steps · {Math.max(1, Math.round(run.elapsed / 60))} min · planned {totalMinutes(routine)} min</p>
          {#if streakNow > 1}<p class="streak"><Flame size={18} aria-hidden="true" /> {streakNow}-day streak</p>{/if}
          <div class="acts"><Button variant="primary" size="lg" onclick={close}>Done</Button><Button variant="ghost" onclick={undo}>Undo this run</Button></div>
        </main>
      {/if}

      <ol class="steps" aria-label="Steps">
        {#each routine.steps as s, i (s.id)}
          <li class:cur={!run.finished && i === run.index} class:ok={run.done[i]} class:skip={run.skipped[i]}>
            <span class="dot" aria-hidden="true">{#if run.done[i]}<Check size={12} />{:else}{i + 1}{/if}</span>
            <span class="n">{s.title}</span><span class="m">{s.minutes} min</span>
          </li>
        {/each}
      </ol>
    </div>
  {/if}
</dialog>

<style>
  dialog.rr { padding: 0; border: 0; margin: 0; width: 100vw; max-width: none; height: 100dvh; max-height: none; background: var(--bg); color: var(--text); overflow: hidden; }
  dialog.rr::backdrop { background: var(--bg); }
  .room {
    position: relative; height: 100%; box-sizing: border-box; display: grid; grid-template-rows: auto 1fr auto; justify-items: center; gap: var(--space-4);
    padding: max(var(--space-4), env(safe-area-inset-top)) var(--space-5) max(var(--space-5), env(safe-area-inset-bottom)); overflow-y: auto;
    background: radial-gradient(70vmax 60vmax at 80% -10%, var(--aurora-1), transparent 70%), radial-gradient(60vmax 60vmax at 0% 105%, var(--aurora-2), transparent 70%), var(--bg);
  }
  header { width: 100%; max-width: 720px; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .tag { font: 700 var(--text-xs) var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--accent-ink); overflow-wrap: anywhere; }
  .x { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--glass-border); background: var(--glass-bg); color: var(--text-2); display: grid; place-items: center; cursor: pointer; flex: none; }
  main { align-self: center; display: grid; justify-items: center; gap: var(--space-4); text-align: center; width: min(560px, 100%); }
  .count { margin: 0; font: 600 var(--text-sm) var(--font-mono); letter-spacing: .08em; color: var(--text-2); text-transform: uppercase; }
  .ringwrap { position: relative; width: min(66vw, 300px); aspect-ratio: 1; }
  .ringwrap svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  .track { fill: none; stroke: color-mix(in srgb, var(--accent) 16%, transparent); stroke-width: 12; }
  .arc { fill: none; stroke: var(--accent); stroke-width: 12; stroke-linecap: round; transition: stroke-dashoffset 1s linear; filter: drop-shadow(0 0 10px color-mix(in srgb, var(--accent) 55%, transparent)); }
  .mid { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .t { font-size: clamp(2.4rem, 12vw, 3.6rem); font-weight: 700; letter-spacing: -.02em; line-height: 1; }
  .of { margin-top: 6px; font-size: var(--text-sm); color: var(--text-2); }
  h2 { margin: 0; font-size: clamp(1.4rem, 5vw, 2rem); line-height: 1.15; overflow-wrap: anywhere; }
  .acts { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: center; }
  .fin .medal { width: 92px; height: 92px; border-radius: 50%; display: grid; place-items: center; color: var(--on-accent); background: var(--accent-grad); box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent) 16%, transparent), 0 18px 46px color-mix(in srgb, var(--accent) 40%, transparent); }
  .sum { margin: 0; color: var(--text-2); }
  .streak { margin: 0; display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 999px; font-weight: 700; color: var(--accent-ink); background: var(--accent-soft); }
  .steps { list-style: none; margin: 0; padding: 0; width: min(560px, 100%); display: grid; gap: 6px; max-height: 30dvh; overflow: auto; }
  .steps li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; padding: 8px var(--space-3); border-radius: var(--radius-md); background: var(--surface); border: 1px solid var(--border); color: var(--text-2); font-size: var(--text-sm); }
  .steps li.cur { border-color: var(--accent); color: var(--text); box-shadow: var(--focus); }
  .steps li.ok { opacity: .75; } .steps li.skip { opacity: .5; text-decoration: line-through; }
  .dot { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font: 700 11px var(--font-mono); background: var(--surface-2); color: var(--text-2); }
  li.ok .dot { background: var(--accent); color: var(--on-accent); }
  .n { overflow-wrap: anywhere; } .m { font: 600 var(--text-xs) var(--font-mono); }
  @media (prefers-reduced-motion: reduce) { .arc { transition: none; } }
  :global([data-reduce-motion='true']) .arc { transition: none; }
</style>
