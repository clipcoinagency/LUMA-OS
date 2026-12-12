<script lang="ts">
  // Brain dump: one calm sheet. Type everything on your mind, one thing per line; each line is understood as you
  // type (dates, times, !priority, #tags, "remind me to …") and lands in a preview where you choose Today / Later /
  // Drop. One press sorts them all (one transaction) and the toast's Undo takes them all back. The draft is kept
  // for this session, so closing the sheet by accident loses nothing.
  import { CalendarDays, Clock, Hash, Flag, BellRing, Inbox, ListChecks, CornerDownLeft, Sun, X, Sparkles } from '@lucide/svelte';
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
  import { dumpLines } from '../../lib/domain/braindump';
  import { getRange } from '../../lib/db/idb';
  import { app } from '../../lib/app.svelte';
  import { styleOf } from '../../lib/theme';
  import { numberWord } from '../year/glassYear';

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

  // ---------------------------------------------------------------- Glass: the lined paper, the trays, tonight
  const glass = $derived(styleOf(app.settings?.theme ?? 'soft') === 'glass');
  type SegKind = '' | 'when' | 'tag' | 'prio' | 'lead';
  /** a line split into plain words and the parts the parser understood (when, #tag, !priority, "remind me to") */
  function segments(raw: string, it: DumpItem | undefined): { t: string; k: SegKind }[] {
    if (!it) return [{ t: raw, k: '' }];
    const words = new Map<string, number>();
    const norm = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    for (const w of it.capture.title.split(/\s+/)) { const n = norm(w); if (n) words.set(n, (words.get(n) ?? 0) + 1); }
    const out: { t: string; k: SegKind }[] = [];
    const lead = /^(\s*(?:[-*•·–—>]+|\d{1,3}[.)]|\[[ xX]?\])?\s*(?:remind me to|reminder:?)?\s*)/i.exec(raw)?.[1] ?? '';
    if (lead.trim()) out.push({ t: lead, k: 'lead' });
    for (const tok of raw.slice(lead.length).split(/(\s+)/)) {
      if (!tok) continue;
      let k: SegKind = '';
      if (/^\s+$/.test(tok)) k = (out[out.length - 1]?.k ?? '');
      else if (/^#[\p{L}\p{N}_-]+/u.test(tok)) k = 'tag';
      else if (/^!/.test(tok)) k = 'prio';
      else { const n = norm(tok); const c = words.get(n) ?? 0; if (n && c > 0) words.set(n, c - 1); else if (n) k = 'when'; }
      const last = out[out.length - 1];
      if (last && last.k === k) last.t += tok; else out.push({ t: tok, k });
    }
    // a space at the edge of a highlight belongs to the plain text around it
    return out;
  }
  /** each typed line with the item it became (in order; untitled or overflowing lines have none) */
  const rows = $derived.by(() => {
    const out: { raw: string; it: DumpItem | undefined }[] = [];
    let p = 0;
    for (const raw of text.split('\n')) {
      const clean = dumpLines(raw)[0];
      let it: DumpItem | undefined;
      if (clean && items[p] && items[p]!.line === clean) { it = items[p]; p++; }
      out.push({ raw, it });
    }
    return out;
  });
  const TONE = (it: DumpItem): string => it.capture.kind === 'reminder' ? 'var(--mod-tasks)' : it.capture.priority === 'high' ? 'var(--accent)' : it.capture.tags.length ? 'var(--mod-focus)' : it.capture.dueDate ? 'var(--mod-finance)' : 'var(--mod-reset)';
  let scrollTop = $state(0);

  // tonight (or the rest of today): what is already planned, and where today's new things would drop in
  interface Blk { s: number; e: number; title: string; c: string; ghost?: boolean }
  let planned = $state.raw<Blk[]>([]);
  $effect(() => {
    if (!open || !glass) return;
    const day = clock.today;
    const hm = (t: string | null | undefined) => { if (!t) return null; const [h = 0, m = 0] = t.split(':').map(Number); return h + m / 60; };
    void Promise.all([getRange('events', 'by_date', day, day), getRange('tasks', 'by_due', day, day)]).then(([ev, ts]) => {
      const out: Blk[] = [];
      for (const e of ev) { const s0 = hm(e.startTime); if (s0 === null || e.allDay) continue; out.push({ s: s0, e: Math.max(s0 + 0.25, hm(e.endTime) ?? s0 + 1), title: e.title, c: 'var(--mod-calendar)' }); }
      for (const t of ts) { const s0 = hm(t.dueTime); if (s0 === null || t.done) continue; out.push({ s: s0, e: s0 + 0.5, title: t.title, c: 'var(--mod-tasks)' }); }
      planned = out.sort((a, b) => a.s - b.s);
    }).catch(() => { planned = []; });
  });
  const win = $derived.by(() => {
    void nowMin;
    const n = new Date(), h = n.getHours() + n.getMinutes() / 60;
    // the rest of today, seen through a fisheye: the next hours wide, the late evening compressed (x ∝ asinh)
    const start = Math.max(0, Math.min(22.5, h - 1.25)), end = 24;
    return { start, end, now: h, tonight: h >= 17 };
  });
  const ghosts = $derived.by(() => {
    const out: Blk[] = [];
    const busy = (s: number, e: number) => [...planned, ...out].some((b) => s < b.e && e > b.s);
    const untimed: DumpItem[] = [];
    for (const it of items) {
      if (it.choice !== 'today') continue;
      const o = planItem(it, clock.today, new Date());
      const t = o?.kind === 'reminder' ? o.reminder.time : o?.kind === 'task' ? o.task.dueTime : null;
      if (t) { const [h = 0, m = 0] = t.split(':').map(Number); out.push({ s: h + m / 60, e: h + m / 60 + 0.5, title: it.capture.title, c: TONE(it), ghost: true }); }
      else untimed.push(it);
    }
    let at = Math.ceil(win.now * 4) / 4;
    for (const it of untimed) {
      let guard = 0;
      while (busy(at, at + 0.5) && guard++ < 40) at += 0.25;
      out.push({ s: at, e: at + 0.5, title: it.capture.title, c: TONE(it), ghost: true });
      at += 0.5;
    }
    return out;
  });
  const FISH = 1.6; // hours of uncompressed time either side of now
  const ux = (h: number) => Math.asinh((h - win.now) / FISH);
  const xOf = (h: number) => Math.max(0, Math.min(100, ((ux(h) - ux(win.start)) / (ux(win.end) - ux(win.start))) * 100));
  const ticks = $derived(Array.from({ length: 24 }, (_, i) => i + 1).filter((t) => t > win.start && t < win.end));
  const hhmm = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:00`;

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

<Modal bind:open title="Brain dump" description={restored ? 'Picked up where you left off.' : glass ? 'Empty your head. Life OS sorts it, and shows where each thing lands.' : 'Get it all out of your head first. Sorting comes after.'} size="lg">
  {#if glass}
  <div class="bd gbd">
    <div class="write">
      <label class="sr-only" for="bd-text">Empty your head — one thing per line</label>
      <div class="paper" style="--st:{scrollTop}px">
        <div class="mirror" aria-hidden="true">
          {#each rows as r, i (i)}
            <div class="ln" class:dropped={r.it?.choice === 'drop'}><span class="n">{i + 1}</span>{#if r.it}<span class="dest" style="--c:{r.it.choice === 'drop' ? '#8d96ad' : TONE(r.it)}">{#if r.it.choice === 'today'}<Sun size={14} />{:else if r.it.choice === 'later'}<Inbox size={14} />{:else}<X size={14} />{/if}</span>{/if}{#if r.raw}{#each segments(r.raw, r.it) as sg, j (j)}{#if sg.k}<mark class={sg.k}>{sg.t}</mark>{:else}{sg.t}{/if}{/each}{:else}&#8203;{/if}</div>
          {/each}
        </div>
        <textarea id="bd-text" bind:this={ta} bind:value={text} {onkeydown} oninput={() => { restored = false; left = ''; }} onscroll={(e) => { scrollTop = e.currentTarget.scrollTop; }}
          spellcheck="false" autocomplete="off" aria-describedby="bd-hint"
          placeholder={'Call mum tonight 9:30\nBook dentist follow-up !high\nremind me to water plants 8:45pm\nIdeas for the trip #travel\n…'}></textarea>
      </div>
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
      <div class="trays">
        <h3 id="bd-prev">{items.length ? `${items.length} thing${items.length === 1 ? '' : 's'}` : 'Nothing yet'}</h3>
        <span class="tally" role="status">
          <span class="tr t-today"><i></i>{counts.today} today</span>
          <span class="tr t-later"><i></i>{counts.later} later</span>
          <span class="tr t-drop"><i></i>{counts.drop} drop</span>
        </span>
        {#if items.length > 1}<button type="button" class="alltoday" onclick={() => all('today')}>All today</button>{/if}
      </div>
      {#if items.length}
        <ul class="list" aria-label="Sorted preview">
          {#each items as it (it.key)}
            {@const c = chipsOf(it)}
            <li class="row {it.choice}" style="--c:{TONE(it)}">
              <span class="bar" aria-hidden="true"></span>
              <div class="rt">
                <span class="title">{it.capture.title}</span>
                {#if c}
                  <span class="meta">
                    {#if it.capture.kind === 'reminder'}<span><BellRing size={13} aria-hidden="true" />Reminder</span>{/if}
                    <span class:soft={c.date === 'No date'}><CalendarDays size={13} aria-hidden="true" />{c.date}</span>
                    {#if c.time}<span><Clock size={13} aria-hidden="true" />{c.time}</span>{/if}
                    {#if c.repeat}<span>{c.repeat}</span>{/if}
                    {#if c.prio}<span class="prio"><Flag size={13} aria-hidden="true" />{c.prio}</span>{/if}
                    {#each c.tags as t (t)}<span><Hash size={13} aria-hidden="true" />{t}</span>{/each}
                  </span>
                {:else}
                  <span class="meta"><span class="soft">Won’t be saved</span></span>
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
          <span class="trio" aria-hidden="true"><i class="m1"></i><i class="m2"></i><i class="m3"></i></span>
          <p>Each line lands here as you type, ready for <b>Today</b>, <b>Later</b> or <b>Drop</b>.</p>
        </div>
      {/if}
    </section>
  </div>
  {:else}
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
  {/if}
  {#if error}<p class="err" role="alert">{error}</p>{/if}

  {#snippet footer()}
    {#if glass}
      <div class="gfoot">
        <div class="tonight" aria-hidden="true">
          <p class="pv-h"><b>{win.tonight ? 'Tonight' : 'Today'}, {counts.today ? `with your ${numberWord(counts.today)}` : 'as it stands'}</b><span>now → midnight</span></p>
          <div class="rib">
            {#each ticks as t (t)}<i class="tick" class:major={t % 3 === 0} style="left:{xOf(t)}%"></i>{/each}
            {#each planned.filter((b) => b.e > win.start && b.s < win.end) as b, i (i)}
              <i class="pb" style="left:{xOf(b.s)}%; width:{xOf(b.e) - xOf(b.s)}%; --c:{b.c}"><span>{b.title}</span></i>
            {/each}
            {#each ghosts.filter((b) => b.e > win.start && b.s < win.end) as b, i (i)}
              <i class="pb ghost" style="{xOf(b.s) > 78 ? `right:${100 - xOf(b.e)}%` : `left:${xOf(b.s)}%`}; width:{xOf(b.e) - xOf(b.s)}%; --c:{b.c}"><span>{b.title}</span></i>
            {/each}
            <i class="nowline" style="left:{xOf(win.now)}%"></i>
          </div>
          <div class="hrs">{#each ticks.filter((t) => t % 3 === 0 && xOf(t) - xOf(Math.max(win.now, t - 3)) > 7) as t (t)}<span style="left:{xOf(t)}%">{hhmm(t)}</span>{/each}</div>
        </div>
        <div class="acts">
          {#if items.length > 1}<button type="button" class="alllater" onclick={() => all('later')}>All later</button>{:else}<button type="button" class="alllater" onclick={() => (open = false)}>Close</button>{/if}
          <Button variant="primary" loading={saving} disabled={!kept.length} onclick={() => void sort()}>{#snippet icon()}<Sparkles />{/snippet}{sortLabel}</Button>
        </div>
      </div>
    {:else}
    <Button variant="ghost" onclick={() => (open = false)}>Close</Button>
    <Button variant="primary" loading={saving} disabled={!kept.length} onclick={() => void sort()}>{#snippet icon()}<ListChecks />{/snippet}{sortLabel}</Button>
    {/if}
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
  /* ---- Glass: a 1120px sheet. Left, lined paper that understands each line as you type; right, the trays ------- */
  @media (min-width: 1000px) { :global(:root[data-style='glass'] dialog.lg:has(.gbd)) { max-width: 1120px; } }
  :global(:root[data-style='glass'] dialog.lg:has(.gbd) h2) { font-size: clamp(30px, 4vw, 40px); letter-spacing: -0.045em; line-height: 1; }
  :global(:root[data-style='glass'] dialog.lg:has(.gbd) .desc) { font-size: 16px; margin-top: 8px; }
  .gbd { gap: 28px; }
  .gbd .paper {
    --lh: 44px;
    position: relative; overflow: hidden; border-radius: 24px; flex: 1; min-height: calc(var(--lh) * 6 + 28px);
    background: rgba(255, 255, 255, .82); box-shadow: inset 0 0 0 .5px var(--border-strong), inset 0 1px 3px rgba(14, 21, 48, .05);
  }
  /* the ruled lines scroll with the text */
  .gbd .paper::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: repeating-linear-gradient(180deg, transparent 0 calc(var(--lh) - 1px), var(--border) calc(var(--lh) - 1px) var(--lh)); background-position: 0 calc(14px - var(--st)); }
  .gbd .mirror, .gbd textarea { font: 450 17px / var(--lh) var(--font-body); letter-spacing: -0.006em; padding: 14px 46px 14px 48px; tab-size: 4; }
  .gbd .mirror { position: absolute; inset: 0; pointer-events: none; transform: translateY(calc(-1 * var(--st))); color: var(--text); }
  .gbd .ln { position: relative; white-space: pre-wrap; overflow-wrap: break-word; word-break: normal; min-height: var(--lh); }
  .gbd .ln .n { position: absolute; left: -48px; top: 0; width: 44px; text-align: center; font: 500 12px / var(--lh) var(--font-mono); color: var(--text-3); }
  .gbd .ln .dest { position: absolute; right: -38px; top: 9px; width: 26px; height: 26px; border-radius: 13px; display: grid; place-items: center; color: #fff;
    background: radial-gradient(80% 60% at 40% 10%, rgba(255, 255, 255, .35), transparent 60%), var(--c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .5), 0 4px 8px -4px var(--c);
    animation: bd-pop 320ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)); }
  .gbd .ln .dest :global(svg) { stroke-width: 2.4; }
  @keyframes bd-pop { from { transform: scale(.6); opacity: 0; } }
  .gbd .ln.dropped { color: var(--text-3); }
  /* highlights never change the width of a word: colour and a wash drawn with box-shadow, no padding, no weight */
  .gbd mark { background: none; color: inherit; border-radius: 5px; }
  .gbd mark.when { color: #1d4ed8; background: rgba(37, 99, 235, .1); box-shadow: 0 0 0 2px rgba(37, 99, 235, .1); }
  .gbd mark.prio { color: var(--accent); background: color-mix(in srgb, var(--accent) 9%, transparent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 9%, transparent); }
  .gbd mark.tag { color: #6d3fd0; background: rgba(123, 79, 224, .1); box-shadow: 0 0 0 2px rgba(123, 79, 224, .1); }
  .gbd mark.lead { color: var(--text-3); }
  .gbd textarea {
    position: relative; display: block; width: 100%; height: 100%; min-height: 0; margin: 0; border: 0; border-radius: 0; background: transparent; resize: none; box-shadow: none;
    color: transparent; caret-color: var(--accent); scrollbar-width: none; overflow-y: auto;
  }
  .gbd textarea::-webkit-scrollbar { display: none; }
  .gbd textarea::placeholder { color: var(--text-3); }
  .gbd textarea::selection { background: color-mix(in srgb, var(--accent) 20%, transparent); color: transparent; }
  .gbd textarea:focus-visible { border: 0; background: transparent; box-shadow: none; }
  .gbd .paper:focus-within { background: #fff; box-shadow: inset 0 0 0 .5px var(--border-strong), 0 0 0 2px #fff, 0 0 0 4px color-mix(in srgb, var(--accent) 55%, transparent); }
  .gbd .hint { font-size: 13px; color: var(--text-3); padding-left: 4px; }

  .gbd .trays { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 0 2px 10px; }
  .gbd h3 { font: 650 15px var(--font-body); color: var(--text); margin-right: auto; }
  .gbd .tally { gap: 14px; font: 500 13px var(--font-body); color: var(--text-2); }
  .gbd .tally .tr { display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0; background: none; color: var(--text-2); }
  .gbd .tr i { width: 12px; height: 12px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 45%), var(--m); box-shadow: inset 0 -1px 2px rgba(14, 21, 48, .25), 0 2px 4px -1px color-mix(in srgb, var(--m) 70%, transparent); }
  .gbd .t-today i { --m: var(--accent-signal, var(--accent)); }
  .gbd .t-later i { --m: var(--text-3); }
  .gbd .t-drop i { --m: #c3c9d6; }
  .gbd .alltoday { height: 30px; padding: 0 10px; border-radius: 999px; border: 0; background: none; color: var(--text-2); font: 600 13px var(--font-body); cursor: pointer; }
  .gbd .alltoday:hover { background: rgba(14, 21, 48, .05); color: var(--text); }
  .gbd .list { gap: 0; margin: 0; }
  .gbd .row { display: flex; align-items: center; gap: 14px; min-height: 62px; padding: 8px 0; border-top: 1px solid var(--border); animation: bd-in 260ms var(--ease-out); }
  .gbd .row .bar { flex: none; width: 6px; height: 34px; border-radius: 3px; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 80%, #fff), var(--c)); }
  .gbd .rt { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .gbd .row .title { font: 600 16px var(--font-body); color: var(--text); display: block; }
  .gbd .meta { display: flex; flex-wrap: wrap; gap: 2px 10px; font: 500 12.5px var(--font-body); color: var(--text-3); }
  .gbd .meta span { display: inline-flex; align-items: center; gap: 4px; }
  .gbd .meta .prio { color: var(--accent); }
  .gbd .row.drop .title { color: var(--text-3); text-decoration: line-through; text-decoration-color: var(--text-4, #8d96ad); }
  .gbd .row.drop .bar { opacity: .3; }
  .gbd .choice { flex: none; width: 222px; }
  .gbd .empty { border: 0; border-radius: 20px; background: rgba(14, 21, 48, .025); }
  .gbd .trio { display: flex; gap: 8px; }
  .gbd .trio i { width: 18px; height: 18px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, .95), rgba(255, 255, 255, 0) 45%), var(--m); box-shadow: inset 0 -2px 3px rgba(14, 21, 48, .2); }
  .gbd .trio .m1 { --m: var(--accent-signal, var(--accent)); } .gbd .trio .m2 { --m: var(--text-3); } .gbd .trio .m3 { --m: #c3c9d6; }

  .gfoot { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 10px 24px; padding-top: 16px; border-top: 1px solid var(--border); }
  .tonight { min-width: 0; display: grid; gap: 8px; }
  .pv-h { margin: 0; display: flex; gap: 12px; align-items: baseline; font-size: 14px; color: var(--text); }
  .pv-h span { font: 500 12px var(--font-mono); color: var(--text-3); }
  .rib { position: relative; height: 40px; border-radius: 20px; background: rgba(14, 21, 48, .04); box-shadow: inset 0 0 0 .5px var(--border); overflow: hidden; }
  .pb { position: absolute; top: 4px; height: 32px; border-radius: 16px; font: 650 12.5px/32px var(--font-body); font-style: normal; color: #fff; padding: 0 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 44px; padding: 0 10px;
    background: linear-gradient(180deg, color-mix(in oklab, var(--c) 88%, #fff), color-mix(in oklab, var(--c) 80%, #000)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .5), 0 6px 12px -6px color-mix(in srgb, var(--c) 80%, transparent); text-shadow: 0 1px 2px rgba(0, 0, 0, .25); }
  .pb span { display: block; overflow: hidden; text-overflow: ellipsis; }
  /* a new thing always shows its name, even where the fisheye squeezes the evening */
  .pb.ghost { min-width: max-content; z-index: 1; }
  .pb.ghost span { max-width: 120px; }
  .pb.ghost { color: color-mix(in oklab, var(--c) 70%, #000); text-shadow: none; background: color-mix(in srgb, var(--c) 10%, #fff); box-shadow: inset 0 0 0 1.5px var(--c); border: 0; outline: 1.5px dashed color-mix(in srgb, var(--c) 0%, transparent);
    animation: bd-drop 520ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)); }
  @keyframes bd-drop { from { transform: translateY(-14px) scale(.9); opacity: 0; } }
  .tick { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(14, 21, 48, .06); }
  .tick.major { background: rgba(14, 21, 48, .1); }
  /* the hours sit under the ribbon, so a slab dropping in never hides one */
  .hrs { position: relative; height: 14px; margin-top: -4px; }
  .hrs span { position: absolute; top: 0; transform: translateX(-50%); font: 500 11px var(--font-mono); color: var(--text-3); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .nowline { position: absolute; top: 3px; bottom: 3px; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--accent-signal, var(--accent)); }
  .acts { display: flex; align-items: center; gap: 12px; }
  .alllater { height: 44px; padding: 0 14px; border: 0; border-radius: 999px; background: none; color: var(--text-2); font: 600 15px var(--font-body); cursor: pointer; }
  .alllater:hover { color: var(--text); background: rgba(14, 21, 48, .05); }
  .alllater:focus-visible, .gbd .alltoday:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  @media (min-width: 760px) {
    .gbd { grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr); }
    .gbd .write, .gbd .preview { height: min(56dvh, 520px); }
    .gbd .paper { min-height: 0; }
  }
  /* phone: one sheet that scrolls; the trays stay pinned while the rows go by */
  @media (max-width: 759px) {
    .gbd .paper { flex: none; height: min(42dvh, calc(var(--lh) * 6 + 28px)); }
    .gbd .list { max-height: none; overflow: visible; }
    .gbd .trays { position: sticky; top: calc(-1 * var(--space-5)); z-index: 2; margin: 0 -8px; padding: 10px 8px; border-radius: 18px;
      background: linear-gradient(180deg, rgba(255, 255, 255, .92), rgba(255, 255, 255, .8)); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); box-shadow: 0 0 0 .5px var(--border); }
    .gbd .trays { row-gap: 4px; }
    .gbd .trays .tally { order: 3; width: 100%; justify-content: space-between; }
    .gfoot { grid-template-columns: minmax(0, 1fr); }
    .tonight { display: none; }
    .acts { justify-content: space-between; }
    .gbd .row { flex-wrap: wrap; }
    .gbd .choice { width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { .gbd .ln .dest, .pb.ghost, .gbd .row { animation: none; } }
  @media (prefers-reduced-transparency: reduce) { .gbd .trays { -webkit-backdrop-filter: none; backdrop-filter: none; background: #fff; } }
</style>
