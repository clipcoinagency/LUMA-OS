<script lang="ts">
  // "Right now": the one thing to look at this minute, with the actions that matter — start focus on it,
  // tick it off, push it to tomorrow. Computed from the user's own records (domain/nowcard.ts).
  import { ArrowRight, CalendarDays, Check, MoonStar, Play, Plus, Sparkles, SunMoon } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { focus } from '../../lib/focus.svelte';
  import { router } from '../../lib/router.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { buildNowCard, loadNowInput, tomorrowOf, type NowCardData } from '../../lib/domain/nowcard';
  import { setTaskDone, updateTask, listTasks } from '../../lib/domain/tasks';

  let data = $state<NowCardData | null>(null);
  let title = $state('');
  let minute = $state(new Date().getHours() * 60 + new Date().getMinutes());
  $effect(() => { const id = setInterval(() => { const d = new Date(); minute = d.getHours() * 60 + d.getMinutes(); }, 30_000); return () => clearInterval(id); });

  $effect(() => {
    void changes.version;
    const day = clock.today, m = minute;
    const mods = app.workspace?.enabledModules ?? [];
    void loadNowInput(day, m, mods.includes('tasks'), mods.includes('calendar')).then((i) => { data = buildNowCard(i); title = data.title; });
  });

  async function done() {
    const id = data?.taskId; if (!id) return;
    await setTaskDone(id, true);
    toast('Done — nice.', { tone: 'success', action: { label: 'Undo', run: () => void setTaskDone(id, false) } });
  }
  async function later() {
    const id = data?.taskId; if (!id) return;
    const before = (await listTasks()).find((t) => t.id === id)?.dueDate ?? null;
    await updateTask(id, { dueDate: tomorrowOf(clock.today) });
    toast('Moved to tomorrow.', { action: { label: 'Undo', run: () => void updateTask(id, { dueDate: before }) } });
  }
  function startFocus() { if (data?.taskId) focus.openFor({ id: data.taskId, title }); else focus.openFor(); }
</script>

{#if data}
  <section class="now {data.tone} {data.kind}" aria-label="Right now">
    <span class="mark" aria-hidden="true">
      {#if data.kind === 'event'}<CalendarDays size={22} />{:else if data.kind === 'closing'}<MoonStar size={22} />{:else if data.kind === 'clear'}<Sparkles size={22} />{:else}<SunMoon size={22} />{/if}
    </span>
    <div class="txt">
      <p class="eye"><span>{data.eyebrow}</span>{#if data.chip}<span class="chip">{data.chip}</span>{/if}</p>
      <h2 class="t">{data.title}</h2>
      <p class="sub">{data.sub}</p>
    </div>
    <div class="acts">
      {#if data.kind === 'task'}
        <Button variant="primary" onclick={startFocus}>{#snippet icon()}<Play />{/snippet}Start focus</Button>
        <Button onclick={done}>{#snippet icon()}<Check />{/snippet}Done</Button>
        <Button variant="ghost" onclick={later}>Tomorrow</Button>
      {:else if data.kind === 'event'}
        <Button onclick={() => router.go({ name: 'module', module: 'calendar' })}>Open calendar{#snippet icon()}<ArrowRight />{/snippet}</Button>
      {:else if data.kind === 'closing'}
        <Button variant="primary" onclick={() => router.go({ name: 'close' })}>{#snippet icon()}<MoonStar />{/snippet}Close the day</Button>
      {:else}
        <Button variant="primary" onclick={() => openQuick('task')}>{#snippet icon()}<Plus />{/snippet}Add a task</Button>
        <Button variant="ghost" onclick={() => focus.openFor()}>Start focus</Button>
      {/if}
    </div>
  </section>
{/if}

<style>
  @property --edge { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
  .now {
    --c: var(--accent);
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-5);
    margin: var(--space-4) 0; padding: var(--space-5) var(--space-6); border-radius: var(--radius-2xl); position: relative; isolation: isolate;
    /* the look's own colours, running slowly around the edge (a still ring when motion is reduced) */
    border: 2px solid transparent;
    background:
      linear-gradient(var(--surface), var(--surface)) padding-box,
      conic-gradient(from var(--edge), var(--accent), var(--accent-2), color-mix(in srgb, var(--accent) 35%, var(--accent-2)), var(--accent)) border-box;
    animation: spin 14s linear infinite;
    box-shadow: var(--shadow-2);
  }
  .now.warn { --c: var(--warning); }
  .now.calm { --c: var(--accent-2); }
  .now::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: radial-gradient(480px 160px at 0% 0%, color-mix(in srgb, var(--c) 14%, transparent), transparent 70%); }
  @keyframes spin { to { --edge: 360deg; } }
  .mark { width: 52px; height: 52px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--on-accent); background: var(--c); }
  .now.warn .mark { color: #fff; }
  .txt { min-width: 0; }
  .eye { display: flex; align-items: center; gap: var(--space-2); margin: 0 0 2px; font: 600 var(--text-xs) var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-2); }
  .chip { text-transform: none; letter-spacing: 0; font: 700 var(--text-xs) var(--font-body); padding: 2px 9px; border-radius: 99px; color: var(--text); background: color-mix(in srgb, var(--c) 20%, transparent); border: 1px solid color-mix(in srgb, var(--c) 45%, transparent); }
  .t { margin: 0; font-size: clamp(var(--text-xl), 2.6vw, var(--text-3xl)); line-height: 1.12; overflow-wrap: anywhere; }
  .sub { margin: 4px 0 0; color: var(--text-2); font-size: var(--text-sm); }
  .acts { display: flex; gap: var(--space-2); flex-wrap: wrap; justify-content: flex-end; }
  @media (max-width: 760px) {
    .now { grid-template-columns: auto minmax(0, 1fr); padding: var(--space-4); gap: var(--space-4); }
    .acts { grid-column: 1 / -1; justify-content: flex-start; }
  }
  @media (prefers-reduced-motion: reduce) { .now { animation: none; } }
  :global([data-reduce-motion='true']) .now { animation: none; }
  :global(:root[data-style='almanac']) .now { border-radius: 0; background: var(--surface); border: 1px solid var(--text); animation: none; box-shadow: none; }
  :global(:root[data-style='almanac']) .mark { border-radius: 0; }
</style>
