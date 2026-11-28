<script lang="ts">
  // Triage: clear an overgrown list one decision at a time. Overdue and undated tasks, oldest first; press 1–5 to
  // reschedule, D for done, S to skip. Everything can be undone.
  import { Check, CircleCheckBig, SkipForward, Trash2, Undo2 } from '@lucide/svelte';
  import Modal from '../../../lib/ui/Modal.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import ProgressBar from '../../../lib/ui/ProgressBar.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { deleteTask, listTasks, restoreTask, setTaskDone, updateTask } from '../../../lib/domain/tasks';
  import { moveChange } from '../../../lib/domain/board';
  import { emptyTally, summarize, tally, triageQueue, triageReason, TRIAGE_KEYS, type TriageAction, type TriageTally } from '../../../lib/domain/triage';
  import { triageState } from './triage.svelte';
  import type { Task } from '../../../lib/db/schema';

  let queue = $state.raw<Task[]>([]);
  let i = $state(0);
  let counts = $state<TriageTally>(emptyTally());
  let loaded = $state(false);
  let busy = $state(false);
  const ws = $derived((app.settings?.weekStartsOn ?? 1) as 0 | 1);
  const current = $derived(queue[i] ?? null);
  const finished = $derived(loaded && i >= queue.length);

  $effect(() => {
    if (!triageState.open) { loaded = false; last = null; return; }
    void listTasks().then((all) => { queue = triageQueue(all, clock.today); i = 0; counts = emptyTally(); loaded = true; });
  });

  // the last decision, so it can be taken back (a decision that changed nothing, like Skip, has nothing to reverse)
  let last = $state<{ index: number; before: TriageTally; revert: () => Promise<unknown> } | null>(null);

  async function act(a: TriageAction) {
    const t = current;
    if (!t || busy) return;
    busy = true;
    try {
      const before = counts, index = i;
      let revert: () => Promise<unknown> = async () => {};
      if (a === 'done') { await setTaskDone(t.id, true); revert = () => setTaskDone(t.id, false); }
      else if (a === 'delete') { const old = await deleteTask(t.id); revert = async () => { if (old) await restoreTask(old); }; }
      else if (a !== 'skip') {
        const was = { dueDate: t.dueDate, dueTime: t.dueTime, reminder: t.reminder, remindedOn: t.remindedOn };
        await updateTask(t.id, moveChange(a, clock.today, ws));
        revert = () => updateTask(t.id, was);
      }
      last = { index, before, revert };
      counts = tally(counts, a);
      i += 1;
    } finally { busy = false; }
  }
  async function undoLast() {
    const l = last;
    if (!l || busy) return;
    busy = true;
    try { await l.revert(); i = l.index; counts = l.before; last = null; } finally { busy = false; }
  }

  function onKey(e: KeyboardEvent) {
    if (!triageState.open || !current || e.ctrlKey || e.metaKey || e.altKey) return;
    const hit = TRIAGE_KEYS.find((k) => k.key === e.key.toLowerCase());
    if (hit) { e.preventDefault(); void act(hit.action); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); void act('delete'); }
  }
  const total = $derived(queue.length);
</script>

<svelte:window onkeydown={onKey} />

<Modal bind:open={triageState.open} title="Triage" size="md" description={finished || !loaded ? undefined : 'Decide where each one belongs. Keys: 1–5 reschedule · D done · S skip · Delete removes.'}>
  {#if !loaded}
    <p class="meta">Looking at your tasks…</p>
  {:else if total === 0}
    <div class="clear"><CircleCheckBig size={34} aria-hidden="true" /><h3>Nothing needs deciding</h3><p>You have no overdue or undated tasks. Your list is in good shape.</p></div>
  {:else if finished}
    <div class="clear"><CircleCheckBig size={34} aria-hidden="true" /><h3>All triaged</h3><p>{summarize(counts)}.</p>{#if last}<Button variant="ghost" onclick={undoLast} disabled={busy}>{#snippet icon()}<Undo2 />{/snippet}Undo last</Button>{/if}</div>
  {:else if current}
    <div class="prog"><span class="num">{i + 1} of {total}</span><ProgressBar value={i} max={total} label="Triage progress" height={6} /></div>
    <article class="card" aria-live="polite">
      <p class="why" class:late={!!current.dueDate}>{triageReason(current, clock.today)}</p>
      <h3 class="t">{current.title}</h3>
      {#if current.notes}<p class="n">{current.notes}</p>{/if}
      <p class="m">{#if current.priority !== 'none'}<span class="pri {current.priority}">{current.priority}</span>{/if}{#each current.tags as g (g)}<span class="tag">#{g}</span>{/each}</p>
    </article>
    <div class="keys" role="group" aria-label="Where should it go?">
      {#each TRIAGE_KEYS.filter((k) => k.action !== 'done' && k.action !== 'skip') as k (k.key)}
        <button type="button" class="k" disabled={busy} onclick={() => act(k.action)}><kbd>{k.key}</kbd>{k.label}</button>
      {/each}
    </div>
    <div class="more">
      <Button onclick={() => act('done')} disabled={busy}>{#snippet icon()}<Check />{/snippet}Done <kbd>D</kbd></Button>
      <Button variant="ghost" onclick={() => act('skip')} disabled={busy}>{#snippet icon()}<SkipForward />{/snippet}Skip <kbd>S</kbd></Button>
      <span class="sp"></span>
      {#if last}<Button variant="ghost" onclick={undoLast} disabled={busy}>{#snippet icon()}<Undo2 />{/snippet}Undo last</Button>{/if}
      <Button variant="ghost" onclick={() => act('delete')} disabled={busy}>{#snippet icon()}<Trash2 />{/snippet}Delete</Button>
    </div>
  {/if}
  {#snippet footer()}<Button variant={finished || total === 0 ? 'primary' : 'ghost'} onclick={() => (triageState.open = false)}>{finished || total === 0 ? 'Close' : 'Stop here'}</Button>{/snippet}
</Modal>

<style>
  .prog { display: grid; gap: 6px; margin-bottom: var(--space-4); font-size: var(--text-xs); color: var(--text-3); font-weight: 650; }
  .card { background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--space-5); margin-bottom: var(--space-4); }
  .why { margin: 0 0 6px; font: 600 var(--text-xs) var(--font-mono); letter-spacing: .08em; text-transform: uppercase; color: var(--text-3); }
  .why.late { color: var(--danger); }
  .t { margin: 0; font-size: var(--text-xl); line-height: 1.2; overflow-wrap: anywhere; }
  .n { margin: var(--space-2) 0 0; color: var(--text-2); font-size: var(--text-sm); white-space: pre-wrap; }
  .m { display: flex; gap: 6px; flex-wrap: wrap; margin: var(--space-3) 0 0; } .m:empty { display: none; }
  .pri { font-size: 11px; font-weight: 700; text-transform: capitalize; border-radius: 99px; padding: 1px 9px; background: var(--surface-3); color: var(--text-2); }
  .pri.high { background: var(--danger-soft); color: var(--danger); } .pri.medium { background: var(--warning-soft); color: var(--warning); } .pri.low { background: var(--info-soft); color: var(--info); }
  .tag { font-size: var(--text-xs); font-weight: 650; color: var(--accent-ink); }
  .keys { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: var(--space-2); margin-bottom: var(--space-3); }
  .k { min-height: 46px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--border-strong); border-radius: var(--radius-md); background: var(--surface); color: var(--text); font: 650 var(--text-sm) var(--font-body); cursor: pointer; transition: transform var(--dur-fast) var(--ease-out), background-color var(--dur) var(--ease-out); }
  .k:hover:not(:disabled) { background: var(--accent-soft); transform: translateY(-1px); } .k:active:not(:disabled) { transform: scale(.97); } .k:disabled { opacity: .6; }
  kbd { font: 700 11px var(--font-mono); padding: 1px 6px; border-radius: 5px; border: 1px solid var(--border-strong); background: var(--surface-2); color: var(--text-2); }
  .more { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; } .sp { flex: 1; }
  .clear { display: grid; justify-items: center; text-align: center; gap: var(--space-2); padding: var(--space-6) 0; color: var(--success); }
  .clear h3 { margin: 0; color: var(--text); } .clear p { margin: 0; color: var(--text-2); }
</style>
