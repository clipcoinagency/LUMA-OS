<script lang="ts">
  // The small "Today" window: what is next, the tasks to tick off, a one-line add, and Start focus.
  // It opens as an always-on-top mini window on desktop (see popOut in widgets.svelte.ts) or a plain small
  // window elsewhere, and reads the same records as the app — nothing is copied or sent anywhere.
  import { ArrowUpRight, Check, Play, Plus } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { app } from '../../lib/app.svelte';
  import { focus } from '../../lib/focus.svelte';
  import { loadWidgetView } from '../../lib/widgets.svelte';
  import { createTask, setTaskDone } from '../../lib/domain/tasks';
  import { summaryLine, isStale, type WidgetSnapshot } from '../../lib/domain/widgetData';
  import type { Task } from '../../lib/db/schema';

  let { inline = false }: { inline?: boolean } = $props();   // true when mounted inside the Picture-in-Picture window
  let snap = $state<WidgetSnapshot | null>(null);
  let tasks = $state<Task[]>([]);
  let draft = $state('');
  let busy = $state(false);
  const tasksOn = $derived(app.workspace?.enabledModules.includes('tasks') ?? false);

  async function refresh() {
    const v = await loadWidgetView();
    if (v) { snap = v.snap; tasks = v.tasks; }
  }
  $effect(() => { void changes.version; void refresh(); });
  $effect(() => { const id = setInterval(() => void refresh(), 60_000); return () => clearInterval(id); });

  async function tick(t: Task) {
    tasks = tasks.filter((x) => x.id !== t.id);
    await setTaskDone(t.id, true);
  }
  async function add(e: Event) {
    e.preventDefault();
    const title = draft.trim();
    if (!title || busy) return;
    busy = true;
    try { await createTask({ title }); draft = ''; } finally { busy = false; }
  }
  const whenOf = (t: Task) => (t.dueDate && snap && t.dueDate < snap.day ? 'Overdue' : t.dueTime ? t.dueTime : '');
  function openApp() {
    const opener = window.opener as Window | null;
    if (opener && !opener.closed) { try { opener.focus(); return; } catch { /* focusing another window is the browser's call */ } }
    window.open(location.href.replace(/#.*$/, '') + '#/dashboard', '_blank');
  }
</script>

<main class="w" class:inline aria-label="Today">
  {#if snap}
    <header>
      <p class="eye">{snap.next.eyebrow}{#if snap.next.chip}<span class="chip">{snap.next.chip}</span>{/if}</p>
      <h1>{snap.next.title}</h1>
      <p class="sub">{snap.next.sub}</p>
      <p class="sum">{summaryLine(snap)}</p>
    </header>

    {#if tasksOn}
      {#if tasks.length}
        <ul class="list" aria-label="Tasks for today">
          {#each tasks as t (t.id)}
            <li>
              <button class="box" aria-label={`Mark done: ${t.title}`} onclick={() => tick(t)}><Check size={14} /></button>
              <span class="ttl">{t.title}</span>
              {#if whenOf(t)}<span class="when" class:late={whenOf(t) === 'Overdue'}>{whenOf(t)}</span>{/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="clear">Nothing left on your list.</p>
      {/if}
      <form class="add" onsubmit={add}>
        <input bind:value={draft} placeholder="Add a task…" aria-label="Add a task" maxlength="160" />
        <button type="submit" class="go" aria-label="Add" disabled={!draft.trim() || busy}><Plus size={16} /></button>
      </form>
    {/if}

    {#if snap.reminders.length}
      <ul class="rem" aria-label="Reminders">
        {#each snap.reminders.slice(0, 3) as r}<li class:late={r.late}><span class="rw">{r.when}</span> {r.title}</li>{/each}
      </ul>
    {/if}

    {#if snap.events.length}
      <ul class="ev" aria-label="Next events">
        {#each snap.events as e}<li><span>{e.at}</span> {e.title}</li>{/each}
      </ul>
    {/if}

    <footer>
      <span class="meta">
        {#if snap.habits}Habits {snap.habits.done}/{snap.habits.total}{/if}
        {#if snap.focus.minutes}{snap.habits ? ' · ' : ''}Focus {snap.focus.minutes}m{/if}
        {#if snap.safe}{snap.habits || snap.focus.minutes ? ' · ' : ''}{snap.safe}{/if}
      </span>
      <span class="btns">
        <button class="pill" onclick={() => focus.openFor()}><Play size={13} /> Focus</button>
        <button class="pill ghost" onclick={openApp}>Open <ArrowUpRight size={13} /></button>
      </span>
    </footer>
    {#if isStale(snap)}<p class="stale">Open Life OS to refresh.</p>{/if}
  {:else}
    <p class="clear">Loading your day…</p>
  {/if}
</main>

<style>
  .w { box-sizing: border-box; min-height: 100dvh; padding: var(--space-4); display: flex; flex-direction: column; gap: var(--space-3); background: var(--bg); color: var(--text); font-family: var(--font-body); }
  .w.inline { min-height: 100%; }
  .eye { margin: 0; display: flex; align-items: center; gap: var(--space-2); font: 600 var(--text-xs) var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-2); }
  .chip { text-transform: none; letter-spacing: 0; font: 700 var(--text-xs) var(--font-body); padding: 1px 8px; border-radius: 99px; background: var(--accent-soft); color: var(--accent-ink); }
  h1 { margin: 2px 0 0; font-size: var(--text-lg); line-height: 1.15; overflow-wrap: anywhere; }
  .sub { margin: 2px 0 0; font-size: var(--text-sm); color: var(--text-2); }
  .sum { margin: var(--space-2) 0 0; font-size: var(--text-xs); font-weight: 650; color: var(--text-2); }
  .rem { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .rem li { font-size: var(--text-xs); color: var(--text-2); overflow-wrap: anywhere; }
  .rem .rw { font-weight: 700; color: var(--text); }
  .rem li.late .rw { color: var(--danger); }
  .list, .ev { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .list li { display: grid; grid-template-columns: auto 1fr auto; gap: var(--space-2); align-items: center; padding: 6px 8px; border-radius: var(--radius-sm); background: var(--surface); border: 1px solid var(--border); }
  .box { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--border-strong); background: transparent; color: transparent; display: grid; place-items: center; cursor: pointer; padding: 0; }
  .box:hover, .box:focus-visible { border-color: var(--accent); color: var(--accent); outline: none; box-shadow: var(--focus); }
  .ttl { min-width: 0; overflow-wrap: anywhere; font-size: var(--text-sm); }
  .when { font-size: var(--text-xs); color: var(--text-2); white-space: nowrap; }
  .when.late { color: var(--danger); font-weight: 700; }
  .ev li { font-size: var(--text-xs); color: var(--text-2); }
  .ev span { font-weight: 700; color: var(--text); }
  .clear { margin: 0; color: var(--text-2); font-size: var(--text-sm); }
  .add { display: flex; gap: 6px; }
  .add input { flex: 1; min-width: 0; padding: 8px 12px; border-radius: var(--radius-btn); border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: inherit; font-size: var(--text-sm); }
  .add input:focus-visible { outline: none; box-shadow: var(--focus); border-color: var(--accent); }
  .go { width: 36px; border-radius: 50%; border: 0; background: var(--accent); color: var(--on-accent); display: grid; place-items: center; cursor: pointer; }
  .go:disabled { opacity: .45; cursor: default; }
  footer { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; }
  .meta { font-size: var(--text-xs); color: var(--text-2); }
  .btns { display: flex; gap: 6px; }
  .pill { display: inline-flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: var(--radius-btn); border: 1px solid transparent; background: var(--accent); color: var(--on-accent); font: 650 var(--text-xs) var(--font-body); cursor: pointer; }
  .pill.ghost { background: transparent; color: var(--text); border-color: var(--border-strong); }
  .pill:focus-visible { outline: none; box-shadow: var(--focus); }
  .stale { margin: 0; font-size: var(--text-xs); color: var(--warning); }
  :global(:root[data-style='almanac']) .list li, :global(:root[data-style='almanac']) .add input { border-radius: 0; }
</style>
