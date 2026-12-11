<script lang="ts">
  // Brain dump: one calm sheet. Type everything on your mind, one thing per line; each line is understood as you
  // type (dates, times, !priority, #tags, "remind me to …") and lands in a preview where you choose Today / Later /
  // Drop. One press sorts them all (one transaction) and the toast's Undo takes them all back. The draft is kept
  // for this session, so closing the sheet by accident loses nothing.
  import { CalendarDays, Clock, Hash, Flag, BellRing, Inbox, ListChecks, CornerDownLeft } from '@lucide/svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { timeLabel } from '../../lib/domain/home';
  import { REPEAT_LABEL } from '../../lib/domain/reminders';
  import { keptItems, MAX_DUMP_LINES, overflowLines, parseDump, planDump, planItem, saveDump, summarizePlan, undoDump, unsortedRemainder, type DumpChoice, type DumpItem, type SavedDump } from '../../lib/domain/braindump';
  import { enableDefaultNotifications, replanSoon } from '../../lib/notifications.svelte';
  import { notifyPermission, requestNotifyPermission } from '../../lib/notify';
  import { requestNotificationPermission } from '../../lib/reminders.svelte';
  import { addDays, formatDateKey } from '../../lib/util/dates';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  const KEY = 'lifeos.braindump.draft';
  interface Draft { text: string; choices: Record<string, DumpChoice> }
  const readDraft = (): Draft | null => { try { const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Draft | null; return d && typeof d.text === 'string' ? { text: d.text, choices: d.choices ?? {} } : null; } catch { return null; } };
  const writeDraft = (d: Draft) => { try { if (d.text.trim()) sessionStorage.setItem(KEY, JSON.stringify(d)); else sessionStorage.removeItem(KEY); } catch { /* private mode: kept in memory while the app is open */ } };

  let text = $state('');
  let choices = $state<Record<string, DumpChoice>>({});
  let restored = $state(false);
  let saving = $state(false);
  let error = $state('');
  /** shown after a sort that left lines behind in the box */
  let left = $state('');
  /** the last sort, while the sheet stays open (the toast sits behind the sheet, so Undo lives in the sheet too) */
  let last = $state<{ saved: SavedDump; snap: Draft; n: number } | null>(null);
  let ta: HTMLTextAreaElement | undefined = $state();

  // on open: pick up the draft (this session) — or keep what is still in memory
  let wasOpen = false;
  $effect(() => {
    if (open && !wasOpen) {
      const d = readDraft();
      if (d && !text.trim()) { text = d.text; choices = d.choices; }
      restored = !!text.trim();
      error = ''; left = ''; last = null;
      queueMicrotask(() => { ta?.focus(); if (ta) ta.selectionStart = ta.selectionEnd = ta.value.length; });
    }
    wasOpen = open;
  });
  // every keystroke and choice is kept for this session
  $effect(() => { const d = { text, choices: { ...choices } }; if (open) writeDraft(d); });

  const items = $derived(parseDump(text, clock.today, choices));
  const kept = $derived(keptItems(items));
  const counts = $derived({ today: items.filter((i) => i.choice === 'today').length, later: items.filter((i) => i.choice === 'later').length, drop: items.filter((i) => i.choice === 'drop').length });
  const over = $derived(overflowLines(text));
  const nowMin = $derived(clock.hour); // re-plan reminder times as the hour turns
  const sortLabel = $derived(kept.length === 0 ? 'Sort' : `Sort ${kept.length} thing${kept.length === 1 ? '' : 's'}`);

  function choose(it: DumpItem, c: DumpChoice) { choices = { ...choices, [it.key]: c }; }
  function all(c: DumpChoice) { const next = { ...choices }; for (const it of items) next[it.key] = c; choices = next; }

  const dayLabel = (k: string) => (k === clock.today ? 'Today' : k === addDays(clock.today, 1) ? 'Tomorrow' : formatDateKey(k as never, { weekday: 'short', day: 'numeric', month: 'short' }));
  const PRIO = { high: 'High', medium: 'Medium', low: 'Low', none: '' } as const;
  function chipsOf(it: DumpItem) {
    void nowMin;
    const o = planItem(it, clock.today, new Date());
    if (!o) return null;
    if (o.kind === 'reminder') return { reminder: true, date: dayLabel(o.reminder.date), time: timeLabel(o.reminder.time), repeat: o.reminder.repeat !== 'none' ? REPEAT_LABEL[o.reminder.repeat] : '', prio: '', tags: [] as string[] };
    const t = o.task;
    return { reminder: t.reminder, date: t.dueDate ? dayLabel(t.dueDate) : 'No date', time: t.dueTime ? timeLabel(t.dueTime) : '', repeat: '', prio: t.priority !== 'none' ? PRIO[t.priority] : '', tags: t.tags };
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void sort(); }
  }

  async function sort() {
    if (saving || !kept.length) return;
    saving = true;
    error = '';
    const snap: Draft = { text, choices: { ...choices } };
    const list = items;
    try {
      const plan = planDump(list, clock.today, new Date());
      const saved = await saveDump(plan);
      const n = kept.length;
      // anything that was not sorted (lines past the cap, lines with only a date or a #tag) stays in the box
      const rest = unsortedRemainder(snap.text, clock.today);
      left = restLine(rest.overflow, rest.untitled);
      text = rest.text; choices = {};
      restText = rest.text;
      last = rest.text ? { saved, snap, n } : null;
      if (!rest.text) { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } open = false; }
      toast(`Sorted ${n} thing${n === 1 ? '' : 's'} — ${summarizePlan(list)}${rest.text ? '. The rest is still in the box.' : ''}`, { tone: 'success', action: { label: 'Undo', run: () => void undo(saved, snap) } });
      if (plan.reminders.length) {
        if ((await notifyPermission()) === 'default') await requestNotifyPermission();
        if ((await notifyPermission()) === 'granted') await enableDefaultNotifications();
        replanSoon(300);
      } else if (plan.tasks.some((t) => t.reminder)) requestNotificationPermission();
    } catch (err) {
      error = err instanceof Error ? `Could not save: ${err.message}. Your list is still here.` : 'Could not save. Your list is still here.';
    } finally { saving = false; }
  }

  /** what was left in the box by the last sort (so Undo knows whether the box is still untouched) */
  let restText = '';
  const restLine = (overflow: number, untitled: number) => {
    const parts: string[] = [];
    if (overflow) parts.push(`${overflow} more line${overflow === 1 ? ' was' : 's were'} past the ${MAX_DUMP_LINES}-line limit`);
    if (untitled) parts.push(`${untitled} line${untitled === 1 ? ' has' : 's have'} nothing to save yet (only a date or a tag)`);
    return parts.length ? `${parts.join(' and ')}, so ${overflow + untitled === 1 ? 'it stayed' : 'they stayed'} in the box.` : '';
  };

  async function undo(saved: SavedDump, snap: Draft) {
    await undoDump(saved);
    replanSoon(300);
    last = null;
    // the list comes back as the draft, so sorting again is one tap away — unless you have typed since
    if (text.trim() === restText.trim()) {
      text = snap.text; choices = snap.choices; left = '';
      writeDraft(snap);
      toast('Undone — your list is kept as a draft.');
    } else toast('Undone. What you typed since is untouched.');
  }
</script>

<Modal bind:open title="Brain dump" description={restored ? 'Picked up where you left off.' : 'Get it all out of your head first. Sorting comes after.'} size="lg">
  <div class="bd">
    <div class="write">
      <label class="lbl" for="bd-text">Empty your head — one thing per line</label>
      <textarea id="bd-text" bind:this={ta} bind:value={text} {onkeydown} oninput={() => { restored = false; left = ''; }} spellcheck="true" autocomplete="off" aria-describedby="bd-hint"
        placeholder={'Call mom tomorrow 6pm\nBook dentist !high\nremind me to water plants 5pm\nIdeas for the trip #travel\n…'}></textarea>
      <p class="hint" id="bd-hint">
        Dates, times, <b>!high</b> and <b>#tags</b> are understood. Start a line with “remind me to” for a reminder.
        <span class="kbd"><CornerDownLeft size={12} aria-hidden="true" />Ctrl + Enter sorts</span>
      </p>
      {#if over}<p class="warn" role="status">Only the first {MAX_DUMP_LINES} lines are sorted — {over} more stay in the box for the next round.</p>{/if}
      {#if left}<p class="note" role="status">{left}</p>{/if}
      {#if last}
        <p class="note undone" role="status">
          Sorted {last.n} thing{last.n === 1 ? '' : 's'}.
          <button type="button" class="undo-btn" onclick={() => { if (last) void undo(last.saved, last.snap); }}>Undo</button>
        </p>
      {/if}
    </div>

    <section class="preview" aria-labelledby="bd-prev">
      <div class="phead">
        <h3 id="bd-prev">{items.length ? `${items.length} thing${items.length === 1 ? '' : 's'}` : 'Preview'}</h3>
        {#if items.length}
          <span class="tally" role="status">
            <span class="t-today">{counts.today} today</span>{' '}<span class="t-later">{counts.later} later</span>{#if counts.drop}{' '}<span class="t-drop">{counts.drop} dropped</span>{/if}
          </span>
        {/if}
      </div>
      {#if items.length > 1}
        <div class="bulk" role="group" aria-label="Choose for every line">
          <button type="button" onclick={() => all('today')}>All today</button>
          <button type="button" onclick={() => all('later')}>All later</button>
        </div>
      {/if}
      {#if items.length}
        <ul class="list" aria-label="Sorted preview">
          {#each items as it (it.key)}
            {@const c = chipsOf(it)}
            <li class="item {it.choice}">
              <div class="what">
                <span class="title">{#if it.capture.kind === 'reminder'}<BellRing size={14} aria-label="Reminder" />{/if}{it.capture.title}</span>
                {#if c}
                  <span class="chips">
                    <span class="chip" class:soft={c.date === 'No date'}><CalendarDays size={12} aria-hidden="true" />{c.date}</span>
                    {#if c.time}<span class="chip"><Clock size={12} aria-hidden="true" />{c.time}</span>{/if}
                    {#if c.reminder && !it.capture.kind.startsWith('rem')}<span class="chip"><BellRing size={12} aria-hidden="true" />Alert</span>{/if}
                    {#if c.repeat}<span class="chip">{c.repeat}</span>{/if}
                    {#if c.prio}<span class="chip prio"><Flag size={12} aria-hidden="true" />{c.prio}</span>{/if}
                    {#each c.tags as t (t)}<span class="chip"><Hash size={12} aria-hidden="true" />{t}</span>{/each}
                  </span>
                {:else}
                  <span class="chips"><span class="chip soft">Won’t be saved</span></span>
                {/if}
              </div>
              <div class="choice">
                <Segmented size="sm" label="Where does “{it.capture.title}” go?" value={it.choice} onchange={(v) => choose(it, v as DumpChoice)}
                  options={[{ value: 'today', label: 'Today' }, { value: 'later', label: 'Later' }, { value: 'drop', label: 'Drop' }]} />
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <div class="empty">
          <span class="eico" aria-hidden="true"><Inbox size={22} /></span>
          <p>Each line shows up here as you type, with a choice: <b>Today</b>, <b>Later</b> or <b>Drop</b>.</p>
        </div>
      {/if}
    </section>
  </div>
  {#if error}<p class="err" role="alert">{error}</p>{/if}

  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>Close</Button>
    <Button variant="primary" loading={saving} disabled={!kept.length} onclick={() => void sort()}>{#snippet icon()}<ListChecks />{/snippet}{sortLabel}</Button>
  {/snippet}
</Modal>

<style>
  .bd { display: grid; gap: var(--space-5); }
  .write { display: grid; gap: var(--space-2); align-content: start; }
  .lbl { font-weight: 650; font-size: var(--text-sm); color: var(--text-2); }
  textarea {
    width: 100%; min-height: max(168px, calc(5.5 * 1.75em + 2 * var(--space-4))); resize: none; padding: var(--space-4); border-radius: var(--radius-lg);
    border: 1px solid var(--border); background: color-mix(in srgb, var(--surface-2) 70%, transparent); color: var(--text);
    font: 450 var(--text-md)/1.75 var(--font-body); outline: none; scrollbar-width: thin;
    transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out), background-color var(--dur) var(--ease-out);
  }
  textarea::placeholder { color: var(--text-3); }
  textarea:focus-visible { border-color: var(--accent); background: var(--surface); box-shadow: var(--focus); }
  .hint { font-size: var(--text-xs); color: var(--text-3); line-height: 1.5; }
  .hint b { color: var(--text-2); font-weight: 650; }
  .kbd { display: inline-flex; align-items: center; gap: 4px; margin-left: 4px; padding: 0 6px; border-radius: var(--radius-xs); border: 1px solid var(--border); color: var(--text-2); white-space: nowrap; }
  .warn { font-size: var(--text-xs); color: var(--warning); font-weight: 600; }
  .note { font-size: var(--text-xs); color: var(--text-2); font-weight: 600; }
  .undo-btn { margin-left: var(--space-1); min-height: 32px; padding: 0 var(--space-2); border-radius: 999px; border: 1px solid var(--border); background: none; color: var(--accent-ink); font: 650 var(--text-xs) var(--font-body); cursor: pointer; }
  .undo-btn:hover { border-color: var(--accent); }
  .undo-btn:focus-visible { outline: none; box-shadow: var(--focus); }

  .phead { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; }
  h3 { font-size: var(--text-sm); font-weight: 700; letter-spacing: .01em; }
  .tally { display: inline-flex; gap: 6px; font-size: var(--text-xs); font-weight: 650; }
  .tally span { padding: 1px 8px; border-radius: 999px; }
  .t-today { color: var(--accent-ink); background: var(--accent-soft); }
  .t-later { color: var(--text-2); background: var(--surface-2); }
  .t-drop { color: var(--text-3); border: 1px dashed var(--border-strong); }
  .bulk { display: flex; gap: 6px; margin: var(--space-2) 0; }
  .bulk button { height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border); background: none; color: var(--text-2); font: 650 var(--text-xs) var(--font-body); cursor: pointer; }
  .bulk button:hover { color: var(--text); border-color: var(--accent); }

  .list { list-style: none; margin: var(--space-2) 0 0; padding: 0 2px 2px 0; display: grid; gap: 6px; align-content: start; scrollbar-width: thin; }
  .item { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title choice" "chips chips"; align-items: center; gap: 6px var(--space-3); padding: 10px 10px 10px var(--space-3);
    border-radius: var(--radius-md); background: color-mix(in srgb, var(--surface-2) 55%, transparent); border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
    animation: bd-in var(--dur) var(--ease-out); transition: opacity var(--dur) var(--ease-out), background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out); }
  .item.today { background: color-mix(in srgb, var(--accent) 7%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 30%, var(--border)); box-shadow: inset 3px 0 0 var(--accent); }
  .item.drop { opacity: .55; box-shadow: none; background: transparent; border-style: dashed; }
  .item.drop .title { text-decoration: line-through; text-decoration-color: var(--text-3); }
  @keyframes bd-in { from { opacity: 0; transform: translateY(4px); } }
  .what { display: contents; }
  .what > .title { grid-area: title; }
  .what > .chips { grid-area: chips; }
  .title { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: var(--text-sm); min-width: 0; overflow-wrap: anywhere; }
  .title :global(svg) { color: var(--mod-reset); flex: none; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 650; color: var(--accent-ink); background: var(--accent-soft); }
  .chip.soft { color: var(--text-3); background: var(--surface-2); }
  .chip.prio { color: var(--danger); background: color-mix(in srgb, var(--danger) 12%, transparent); }
  .choice { grid-area: choice; width: 192px; }
  .choice :global(.seg button) { padding: 0 6px; white-space: nowrap; overflow-wrap: normal; }
  @media (max-width: 520px) {
    .item { grid-template-columns: 1fr; grid-template-areas: "title" "chips" "choice"; }
    .choice { width: 100%; }
    .choice :global(.seg button) { min-height: 40px; } /* a finger-sized target on phones */
  }
  /* phones and narrow sheets: the list scrolls on its own, so Sort is never more than a short scroll away */
  @media (max-width: 759px) {
    .list { max-height: 52dvh; overflow: auto; overscroll-behavior: contain; }
    textarea { min-height: calc(5.5 * 1.75em + 2 * var(--space-4)); max-height: 34dvh; } /* five full lines always fit */
  }
  .empty { display: grid; place-content: center; justify-items: center; gap: var(--space-3); text-align: center; padding: var(--space-6) var(--space-4); margin-top: var(--space-2);
    border-radius: var(--radius-lg); border: 1px dashed var(--border-strong); color: var(--text-2); font-size: var(--text-sm); }
  .empty p { max-width: 30ch; line-height: 1.55; }
  .eico { width: 44px; height: 44px; display: grid; place-items: center; border-radius: var(--radius-md); color: var(--accent-ink); background: var(--accent-soft); }
  .err { margin-top: var(--space-3); color: var(--danger); font-size: var(--text-sm); font-weight: 600; }

  /* a little more room on big screens (engines without :has() keep the standard large sheet) */
  @media (min-width: 1000px) { :global(dialog.lg:has(.bd)) { max-width: 940px; } }
  @media (min-width: 760px) {
    .bd { grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); align-items: stretch; }
    .write, .preview { height: min(58dvh, 480px); }
    .write { display: flex; flex-direction: column; }
    .write textarea { flex: 1; min-height: 0; }
    .preview { display: flex; flex-direction: column; min-height: 0; }
    .list, .empty { flex: 1; min-height: 0; overflow: auto; }
  }

  /* ---- Almanac ---------------------------------------------------------------- */
  :global(:root[data-style='almanac']) textarea { border-radius: 0; border: 0; border-bottom: 1px solid var(--text); background: repeating-linear-gradient(transparent 0 calc(1.75em - 1px), var(--border) calc(1.75em - 1px) 1.75em); background-attachment: local; font-family: var(--font-display); font-style: italic; padding-left: 0; }
  :global(:root[data-style='almanac']) textarea:focus-visible { box-shadow: none; border-bottom-color: var(--accent); }
  :global(:root[data-style='almanac']) .item { border-radius: 0; box-shadow: none; background: transparent; border: 0; border-bottom: 1px solid var(--border); padding-left: 0; }
  :global(:root[data-style='almanac']) .item.today { box-shadow: inset 3px 0 0 var(--accent); padding-left: var(--space-3); }
  :global(:root[data-style='almanac']) .chip, :global(:root[data-style='almanac']) .tally span, :global(:root[data-style='almanac']) .bulk button { border-radius: 0; }
  :global(:root[data-style='almanac']) .empty { border-radius: 0; }
  /* ---- Nebula ----------------------------------------------------------------- */
  :global(:root[data-style='nebula']) textarea { background: rgba(255, 255, 255, .04); border-color: rgba(214, 190, 255, .18); }
  :global(:root[data-style='nebula']) .item { background: rgba(255, 255, 255, .05); border-color: rgba(214, 190, 255, .16); }
</style>
