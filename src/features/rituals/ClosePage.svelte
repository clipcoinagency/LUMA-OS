<script lang="ts">
  // New looks: Close the day — an evening ritual. 1 what you finished, 2 loose ends (tomorrow / next
  // week / someday / done), 3 one line about today with a mood, 4 tomorrow at a glance. Closing saves
  // the line as a journal note; nothing else changes unless you move a loose end yourself.
  import { MoonStar, CheckCircle2, ArrowRight, CalendarClock, Sparkles, Gem, Moon, Share2, Check } from '@lucide/svelte';
  import PageKicker from '../modules/PageKicker.svelte';
  import Card from '../../lib/ui/Card.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import PromptSuggestion from '../quick/PromptSuggestion.svelte';
  import { app } from '../../lib/app.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { router } from '../../lib/router.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { MOODS } from '../../lib/moods';
  import { timeLabel } from '../../lib/domain/home';
  import { formatMinutes } from '../../lib/domain/focus';
  import { CLOSED_TAG, closeTheDay, loadDaySummary, moveLooseEnd, type DaySummary, type LooseMove } from '../../lib/domain/rituals';
  import { addDays, formatDateKey } from '../../lib/util/dates';
  import type { CalendarEvent, FocusSession, Task } from '../../lib/db/schema';
  import Crystal from '../glass/Crystal.svelte';
  import { styleOf } from '../../lib/theme';
  import { getRange } from '../../lib/db/idb';
  import { listTasks } from '../../lib/domain/tasks';
  import { sessionsInRange } from '../../lib/domain/focus';
  import { buildSlabs, countWord, stateOf, type Slab } from '../../lib/domain/ribbon';
  import { dayCrystal, durLabel } from '../../lib/domain/crystal';
  import { startOfWeek, type DateKey } from '../../lib/util/dates';
  import { animateEl, GLASS_SPRING, reducedMotion } from '../../lib/motion';
  import { cssColor } from '../year/glassYear';
  import { drawSealCard, sharePng } from '../year/shareYear';

  let s = $state.raw<DaySummary | null>(null);
  let line = $state('');
  let mood = $state<1 | 2 | 3 | 4 | 5 | null>(null);
  let seeded = false;
  let saving = $state(false);
  let lineEl: HTMLTextAreaElement | undefined = $state();
  let usedPrompt = $state('');
  // tonight's prompt starts the line; you finish the sentence
  function usePrompt(text: string) {
    const rest = usedPrompt && line.startsWith(usedPrompt) ? line.slice(usedPrompt.length).trimStart() : line.trim();
    line = `${text} ${rest}`.slice(0, 280);
    usedPrompt = text;
    queueMicrotask(() => { lineEl?.focus(); if (lineEl) lineEl.selectionStart = lineEl.selectionEnd = lineEl.value.length; });
  }
  $effect(() => {
    const v = changes.version, day = clock.today;
    void loadDaySummary(day).then((r) => {
      if (v !== changes.version) return;
      s = r;
      if (!seeded && r.closing) { seeded = true; line = r.closing.content.split('\n\n— ')[0]!.replace(/^— .*/, ''); mood = r.closing.mood ?? null; }
    });
  });

  const lateBy = (t: Task) => {
    if (!s || !t.dueDate || t.dueDate === s.day) return 'Today';
    const d = Math.round((Date.parse(s.day) - Date.parse(t.dueDate)) / 86_400_000);
    return `${d} day${d === 1 ? '' : 's'} late`;
  };
  async function move(t: Task, m: LooseMove) {
    await moveLooseEnd(t, m, clock.today, app.settings?.weekStartsOn ?? 1);
    toast(m === 'done' ? `Done: ${t.title}` : m === 'tomorrow' ? `“${t.title}” → tomorrow` : m === 'next-week' ? `“${t.title}” → next week` : `“${t.title}” → someday`);
  }
  async function close() {
    if (!s || saving) return;
    saving = true;
    try {
      await closeTheDay(s, line, mood);
      toast(s.closing ? 'Your closing note is updated.' : 'Day closed. Tomorrow is ready — rest well.');
      router.go({ name: 'dashboard' });
    } finally { saving = false; }
  }

  // ================================================================ Glass: "Seal the day"
  // Today's crystal (poured the same way as Home's), the day in a sentence, one line, a mood marble and one button.
  // Sealing saves the closing note (as above), closes the crystal's cap, flashes its rim and sends one rainbow beam
  // across the screen (1.2s, transform and opacity only); the crystal then drops into this week's shelf.
  const glass = $derived(styleOf(app.settings?.theme ?? 'soft') === 'glass');
  let events = $state.raw<CalendarEvent[]>([]);
  let tasks = $state.raw<Task[]>([]);
  let sessions = $state.raw<FocusSession[]>([]);
  let closedDays = $state.raw<Set<DateKey>>(new Set());
  const weekFrom = $derived(startOfWeek(clock.today, app.settings?.weekStartsOn ?? 1));
  $effect(() => {
    if (!glass) return;
    const v = changes.version, day = clock.today, from = weekFrom;
    void Promise.all([getRange('events', 'by_date', from, day), listTasks(), sessionsInRange(from, day), getRange('notes', 'by_date', from, day)]).then(([ev, ts, ss, ns]) => {
      if (v !== changes.version) return;
      events = ev; tasks = ts; sessions = ss;
      closedDays = new Set(ns.filter((n) => n.tags.includes(CLOSED_TAG)).map((n) => n.date));
    });
  });
  const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  let now = $state(minutesNow());
  $effect(() => { if (!glass) return; const id = setInterval(() => { now = minutesNow(); }, 30_000); return () => clearInterval(id); });
  let phone = $state(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 719px)').matches);
  $effect(() => { const mq = matchMedia('(max-width: 719px)'); const f = () => (phone = mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); });

  // a day's crystal, poured exactly like Home's: finished blocks by colour, over what was done + still planned.
  // Untimed tasks finished that day pour in as 30-minute (or estimated) blocks.
  function crystalFor(day: DateKey, at: number) {
    const sl = buildSlabs({ events: events.filter((e) => e.date === day), tasks, sessions: sessions.filter((x) => x.date === day), day });
    const isDone = (x: Slab) => x.done || (x.kind !== 'task' && stateOf(x, at) === 'past');
    const done = sl.filter(isDone);
    const untimed = (t: Task) => !(t.dueDate === day && t.dueTime);
    const untimedDone = tasks.filter((t) => t.done && untimed(t) && (t.completedOn ? t.completedOn === day : t.dueDate === day));
    const untimedOpen = day === clock.today ? tasks.filter((t) => t.dueDate === day && !t.dueTime && !t.done) : [];
    const lm = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
    const len = (t: Task) => (t.estimateMin && t.estimateMin > 0 ? t.estimateMin : 30);
    const asBlock = (t: Task) => {
      const end = t.updatedAt && t.updatedAt.slice(0, 10) === day ? lm(t.updatedAt) : 12 * 60;
      return { title: t.title, color: 'var(--mod-tasks)', group: 'Tasks', start: end - len(t), end };
    };
    const remaining = [...sl.filter((x) => !isDone(x)), ...untimedOpen.map((t) => ({ start: 0, end: len(t) }))];
    const c = dayCrystal([...done, ...untimedDone.map(asBlock)], remaining, at);
    return { ...c, blocks: done.length + untimedDone.length };
  }
  const crystal = $derived(crystalFor(clock.today, now));
  // CSS variables do not reach every SVG paint server and never reach a canvas: resolve them once per change
  const real = (c: string) => (c.startsWith('var(') ? cssColor(c) : c);
  const layers = $derived(crystal.layers.map((l) => ({ color: real(l.color), frac: l.frac })));

  let sealedNow = $state(false);
  let savedLine = $state<string | null>(null);
  let savedMood = $state<number | null>(null);
  $effect(() => { if (s?.closing && savedLine === null) { savedLine = line; savedMood = mood; } });
  const sealed = $derived(!!s?.closing || sealedNow);
  const dirty = $derived(sealed && (line.trim() !== (savedLine ?? '').trim() || mood !== savedMood));
  const dateLine = $derived(formatDateKey(clock.today, { weekday: 'long', day: 'numeric', month: 'long' }));

  // the day in a sentence: what was poured, what is still open, and that nothing is late
  const runs = $derived.by(() => {
    const out: { text: string; b?: boolean }[] = [];
    if (!s) return out;
    const n = crystal.blocks;
    if (n) out.push({ text: `${countWord(n)} block${n === 1 ? '' : 's'}${crystal.doneMin >= 5 ? `, ${durLabel(crystal.doneMin)}` : ''}`, b: true }, { text: ' poured into today’s crystal.' });
    else out.push({ text: 'A quiet day — rest days count too.' });
    if (s.habitsDone.length) out.push({ text: ` ${countWord(s.habitsDone.length)} habit${s.habitsDone.length === 1 ? '' : 's'} kept.` });
    const k = s.loose.length;
    out.push({ text: k ? ` ${countWord(k)} small thing${k === 1 ? ' is' : 's are'} still open — give ${k === 1 ? 'it' : 'each'} a home below.` : ' Nothing is left hanging.' });
    out.push({ text: ' Nothing is late.' });
    return out;
  });
  const legend = $derived(crystal.legend.slice(0, 4));

  // ---- this week's shelf: one crystal a day, poured by what was done; closed days are sealed
  let shelfSealed = $state(false);   // today joins the shelf sealed a moment after the beam
  const shelf = $derived.by(() => {
    const from = weekFrom;
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(from, i), today = d === clock.today, future = d > clock.today;
      const ls = today ? layers : future ? [] : crystalFor(d, 24 * 60).layers.map((l) => ({ color: real(l.color), frac: l.frac }));
      const closed = today ? (!!s?.closing && !sealedNow) || shelfSealed : closedDays.has(d);
      return { d, today, future, layers: ls, closed, name: formatDateKey(d, { weekday: 'short' }) };
    });
  });
  const setDays = $derived(shelf.filter((x) => x.closed).length);

  // ---- mood marbles: one radio group, arrow keys move (and choose), the chosen marble grows a ring
  let marbleEls: HTMLButtonElement[] = $state([]);
  function marbleKey(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + MOODS.length) % MOODS.length;
    mood = MOODS[j]!.value as 1 | 2 | 3 | 4 | 5;
    marbleEls[j]?.focus();
  }
  const moodStop = $derived(mood ? mood - 1 : 0);

  let fieldEl: HTMLTextAreaElement | undefined = $state();
  function fitField() { if (!fieldEl) return; fieldEl.style.height = 'auto'; fieldEl.style.height = `${fieldEl.scrollHeight}px`; }
  $effect(() => { void line; void glass; fitField(); });

  // ---- the seal
  let bigEl: HTMLDivElement | undefined = $state();
  let beamEl: HTMLDivElement | undefined = $state();
  let flashEl: HTMLSpanElement | undefined = $state();
  let status = $state('');
  async function seal() {
    if (!s || saving) return;
    saving = true;
    const again = sealed;
    try {
      await closeTheDay(s, line, mood);
      savedLine = line; savedMood = mood;
      status = again ? 'Your seal is updated. Nothing is late.' : 'Sealed. Nothing is late.';
      if (!again) { sealedNow = true; playSeal(); } else toast('Your closing note is updated.');
    } catch {
      toast('Couldn’t seal the day — your device storage may be full.', { tone: 'danger' });
    } finally { saving = false; }
  }
  function playSeal() {
    if (reducedMotion() || !beamEl || !bigEl) { shelfSealed = true; return; }
    const r = bigEl.querySelector('svg')?.getBoundingClientRect() ?? bigEl.getBoundingClientRect();
    const x = r.left + r.width * 0.78, y = r.top + r.height * 0.42;
    const b = beamEl;
    b.style.willChange = 'transform, opacity';
    const a = animateEl(b, [
      { transform: `translate(${x}px, ${y}px) rotate(-26deg) scaleX(.15)`, opacity: 0 },
      { transform: `translate(${x}px, ${y}px) rotate(-12deg) scaleX(.9)`, opacity: 0.72, offset: 0.3 },
      { transform: `translate(${x}px, ${y}px) rotate(10deg) scaleX(1)`, opacity: 0.5, offset: 0.72 },
      { transform: `translate(${x}px, ${y}px) rotate(18deg) scaleX(1)`, opacity: 0 },
    ], { duration: 1200, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    animateEl(bigEl, [{ transform: 'none' }, { transform: 'translateY(6px) scale(.985)', offset: 0.75 }, { transform: 'none' }], { duration: 1500, easing: 'ease-in-out' });
    // the rim flash: a white edge-light laid exactly over the prism, there and gone as the cap closes
    if (flashEl) {
      const o = bigEl.getBoundingClientRect();
      Object.assign(flashEl.style, { left: `${r.left - o.left}px`, top: `${r.top - o.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      animateEl(flashEl, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'scale(1.02)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 620, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    const done = () => {
      b.style.willChange = '';
      shelfSealed = true;
      animateEl(document.querySelector('.gs .shelf li.today'), [{ transform: 'translateY(-56px) scale(1.35)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: GLASS_SPRING });
    };
    if (a) void a.finished.then(done, done); else done();
  }
  let sharing = $state(false);
  async function shareSeal() {
    if (sharing || !s) return;
    sharing = true;
    try {
      const m = mood ? MOODS[mood - 1]! : null;
      const r = await sharePng(drawSealCard({
        date: dateLine, title: 'Today is set.', summary: runs.map((x) => x.text).join('').trim(), line: line.trim(),
        mood: m ? { label: m.label, color: m.color } : null, layers,
      }), `life-os-${clock.today}-sealed.png`, 'Today is set.');
      if (r === 'saved') toast('Saved today’s crystal as a picture.');
    } catch { toast('Couldn’t make the picture on this device.', { tone: 'danger' }); } finally { sharing = false; }
  }
  const fromLabel = (t: Task) => (!t.dueDate || t.dueDate === clock.today ? 'From today' : `From ${formatDateKey(t.dueDate, { weekday: 'long' })}`);
</script>

{#if glass}
{#if s}
<div class="gs" class:phone>
  <section class="hero" aria-labelledby="seal-h">
    <div class="big" bind:this={bigEl} style="--sz:{phone ? 228 : 420}px">
      <Crystal {layers} size={phone ? 228 : 420} {sealed}
        label={`Today’s crystal, ${Math.round(crystal.poured * 100)}% poured${sealed ? ', sealed' : ''}`} />
      <span class="flash" bind:this={flashEl} aria-hidden="true"></span>
      {#if sealed}<span class="seal-mark" class:fresh={sealedNow} aria-hidden="true"><Check size={phone ? 13 : 17} strokeWidth={3} /></span>{/if}
    </div>
    <div class="copy">
      <p class="ek"><span>Close the day</span> · {dateLine}</p>
      <h1 id="seal-h">Today is set.</h1>
      <p class="sub">{#each runs as r, i (i)}{#if r.b}<b>{r.text}</b>{:else}{r.text}{/if}{/each}</p>
      {#if legend.length}
        <ul class="legend" aria-label="Poured today">
          {#each legend as g (g.key)}<li style="--c:{real(g.color)}"><i aria-hidden="true"></i>{g.label}<span>{durLabel(g.minutes)}</span></li>{/each}
        </ul>
      {/if}
      <label class="well">
        <span class="wl">One line for today</span>
        <textarea bind:this={fieldEl} bind:value={line} rows="1" maxlength="280" oninput={fitField}
          placeholder="What mattered today? A win, a thought, a thank-you…"
          onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void seal(); } }}></textarea>
      </label>
      <div class="marbles" role="radiogroup" aria-label="How was today?">
        {#each MOODS as m, i (m.value)}
          <button type="button" role="radio" bind:this={marbleEls[i]} aria-checked={mood === m.value} class:on={mood === m.value} style="--m:{m.color}"
            tabindex={i === moodStop ? 0 : -1} onkeydown={(e) => marbleKey(e, i)}
            onclick={() => (mood = mood === m.value ? null : (m.value as 1 | 2 | 3 | 4 | 5))}><i aria-hidden="true"></i><span>{m.label}</span></button>
        {/each}
      </div>
      <div class="acts">
        {#if !sealed || dirty}
          <Button variant="primary" size="lg" loading={saving} onclick={() => void seal()}>{#snippet icon()}<Gem />{/snippet}{sealed ? 'Seal it again' : 'Seal the crystal'}</Button>
          <button type="button" class="tert" onclick={() => router.go({ name: 'dashboard' })}>Not yet</button>
        {:else}
          <Button variant="primary" size="lg" onclick={() => router.go({ name: 'dashboard' })}>{#snippet icon()}<Moon />{/snippet}Good night</Button>
          <Button variant="secondary" size="lg" loading={sharing} onclick={() => void shareSeal()}>{#snippet icon()}<Share2 />{/snippet}Share</Button>
        {/if}
      </div>
      <p class="sealed-line" role="status">{#if sealed && !dirty}<CheckCircle2 size={16} aria-hidden="true" />{status || 'Sealed. Nothing is late.'}{/if}</p>
    </div>
  </section>

  {#if s.loose.length || s.tomorrowEvents.length || s.tomorrowTasks.length}
    <section class="before">
      {#if s.loose.length}
        <div class="col">
          <h2>Still open</h2>
          <ul class="open">
            {#each s.loose as t (t.id)}
              <li>
                <span class="ot"><b>{t.title}</b><small>{fromLabel(t)}</small></span>
                <span class="home" role="group" aria-label="Move “{t.title}”">
                  <button type="button" onclick={() => void move(t, 'tomorrow')}>Tomorrow</button>
                  <button type="button" onclick={() => void move(t, 'next-week')}>Next week</button>
                  <button type="button" onclick={() => void move(t, 'someday')}>Someday</button>
                  <button type="button" class="ok" onclick={() => void move(t, 'done')}>Done</button>
                </span>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
      <div class="col">
        <h2>Tomorrow <span>· {formatDateKey(addDays(s.day, 1), { weekday: 'long', day: 'numeric', month: 'long' })}</span></h2>
        {#if s.tomorrowEvents.length || s.tomorrowTasks.length}
          <ul class="tmw">
            {#each s.tomorrowEvents as e (e.id)}<li><span class="tw">{e.allDay || !e.startTime ? 'All day' : timeLabel(e.startTime)}</span>{e.title}</li>{/each}
            {#each s.tomorrowTasks as t (t.id)}<li><span class="tw">{t.dueTime ? timeLabel(t.dueTime) : 'Any time'}</span>{t.title}</li>{/each}
          </ul>
        {:else}<p class="quiet">Nothing planned yet — a blank page.</p>{/if}
      </div>
    </section>
  {/if}

  <section class="week" aria-labelledby="wk-h">
    <div class="wk"><h2 id="wk-h">This week</h2><p>{setDays ? `${countWord(setDays)} day${setDays === 1 ? '' : 's'} set.` : 'Seal tonight to start the shelf.'}</p></div>
    <ol class="shelf">
      {#each shelf as x (x.d)}
        <li class:today={x.today} class:future={x.future}>
          {#if x.future}<span class="empty-c" aria-hidden="true"></span><span class="sr-only">{x.name}: still to come</span>
          {:else}<Crystal layers={x.layers} size={phone ? 50 : 84} sealed={x.closed} label={`${x.name}${x.today ? ', today' : ''}: ${x.closed ? 'sealed' : x.layers.length ? 'not sealed' : 'nothing poured'}`} />{/if}
          <span class="dn" aria-hidden="true">{x.name}{x.today ? ' · today' : ''}</span>
        </li>
      {/each}
    </ol>
    <span class="ledge" aria-hidden="true"></span>
  </section>
  <div class="beamfx" bind:this={beamEl} aria-hidden="true"></div>
</div>
{/if}
{:else}
<header class="ph">
  <span class="ico" aria-hidden="true"><MoonStar size={24} /></span>
  <div class="t"><PageKicker id="close" /><h1>Close the day</h1><p class="muted">Five quiet minutes: see what you did, tidy the loose ends, and leave tomorrow ready.</p></div>
</header>

{#if s}
  {#if s.closing}<p class="closed"><CheckCircle2 size={16} aria-hidden="true" />You closed today already. Change anything below and close again to update it.</p>{/if}

  <div class="steps">
    <Card title="1 · What you finished" subtitle={formatDateKey(s.day, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <div class="facts">
        <div><b class="num">{s.done.length}</b><span>task{s.done.length === 1 ? '' : 's'} done</span></div>
        <div><b class="num">{s.habitsDone.length}<small>/{s.habitsDone.length + s.habitsOpen.length}</small></b><span>habits checked</span></div>
        <div><b class="num">{formatMinutes(s.focusMin)}</b><span>focus</span></div>
      </div>
      {#if s.done.length}
        <ul class="done">{#each s.done.slice(0, 8) as t (t.id)}<li><CheckCircle2 size={15} aria-hidden="true" />{t.title}</li>{/each}</ul>
        {#if s.done.length > 8}<p class="more">and {s.done.length - 8} more.</p>{/if}
      {:else}
        <p class="soft">No tasks ticked off today — rest days count too.</p>
      {/if}
    </Card>

    <Card title="2 · Loose ends" subtitle={s.loose.length ? 'Give each one a home, so nothing follows you to bed.' : ''}>
      {#if s.loose.length}
        <ul class="loose">
          {#each s.loose as t (t.id)}
            <li>
              <div class="lt"><b>{t.title}</b><span class:late={lateBy(t) !== 'Today'}>{lateBy(t)}</span></div>
              <div class="la" role="group" aria-label="Move “{t.title}”">
                <button type="button" onclick={() => void move(t, 'tomorrow')}>Tomorrow</button>
                <button type="button" onclick={() => void move(t, 'next-week')}>Next week</button>
                <button type="button" onclick={() => void move(t, 'someday')}>Someday</button>
                <button type="button" class="ok" onclick={() => void move(t, 'done')}>Done</button>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="clear"><Sparkles size={16} aria-hidden="true" />Nothing left hanging. A clean slate.</p>
      {/if}
    </Card>

    <Card title="3 · One line about today">
      {#if !s.closing}<div class="cprompt"><PromptSuggestion place="evening" onuse={usePrompt} used={!!usedPrompt && line.startsWith(usedPrompt)} /></div>{/if}
      <label class="line"><span class="sr-only">One line about today</span>
        <textarea bind:this={lineEl} bind:value={line} rows="2" maxlength="280" placeholder="What mattered today? A win, a thought, a thank-you…"></textarea>
      </label>
      <div class="moods" role="radiogroup" aria-label="How was today?">
        {#each MOODS as m (m.value)}
          <button type="button" role="radio" aria-checked={mood === m.value} class:on={mood === m.value} style="--m:{m.color}" onclick={() => (mood = mood === m.value ? null : (m.value as 1 | 2 | 3 | 4 | 5))}>
            <m.icon size={18} aria-hidden="true" /><span>{m.label}</span>
          </button>
        {/each}
      </div>
    </Card>

    <Card title="4 · Tomorrow" subtitle={formatDateKey(addDays(s.day, 1), { weekday: 'long', day: 'numeric', month: 'long' })}>
      {#if s.tomorrowEvents.length || s.tomorrowTasks.length}
        <ul class="tom">
          {#each s.tomorrowEvents as e (e.id)}<li><CalendarClock size={15} aria-hidden="true" /><span class="when">{e.allDay || !e.startTime ? 'All day' : timeLabel(e.startTime)}</span>{e.title}</li>{/each}
          {#each s.tomorrowTasks as t (t.id)}<li><ArrowRight size={15} aria-hidden="true" /><span class="when">{t.dueTime ? timeLabel(t.dueTime) : 'Task'}</span>{t.title}</li>{/each}
        </ul>
      {:else}
        <p class="soft">Nothing planned yet — a blank page to start fresh.</p>
      {/if}
    </Card>
  </div>

  <div class="go"><Button variant="primary" size="lg" loading={saving} onclick={() => void close()}>{#snippet icon()}<MoonStar />{/snippet}{s.closing ? 'Update & close the day' : 'Close the day'}</Button></div>
{/if}
{/if}

<style>
  .ph { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-5); flex-wrap: wrap; }
  .ico { width: 52px; height: 52px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--mod-focus); background: color-mix(in srgb, var(--mod-focus) 14%, transparent); box-shadow: var(--glow); flex: none; }
  .t { flex: 1; min-width: 200px; }
  .closed { display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-4); font-size: var(--text-sm); color: var(--success); }
  .steps { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); align-items: start; }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-3); margin-bottom: var(--space-4); }
  .facts div { display: grid; gap: 2px; }
  .facts b { font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-2xl); letter-spacing: var(--display-tracking); line-height: 1; }
  .facts small { font-size: .5em; color: var(--text-3); }
  .facts span { font-size: var(--text-xs); color: var(--text-2); }
  ul { list-style: none; margin: 0; padding: 0; }
  .done { display: grid; gap: 6px; }
  .done li { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); }
  .done :global(svg) { color: var(--success); flex: none; }
  .more, .soft { font-size: var(--text-sm); color: var(--text-2); margin-top: var(--space-2); }
  .loose { display: grid; gap: var(--space-2); }
  .loose li { display: grid; gap: var(--space-2); padding: var(--space-3); border-radius: var(--radius-md); background: color-mix(in srgb, var(--text) 4%, transparent); border: 1px solid var(--border); }
  .lt { display: flex; justify-content: space-between; gap: var(--space-2); align-items: baseline; }
  .lt b { font-weight: 600; font-size: var(--text-sm); }
  .lt span { font-size: var(--text-xs); color: var(--text-3); flex: none; }
  .lt span.late { color: var(--warning); font-weight: 650; }
  .la { display: flex; flex-wrap: wrap; gap: 6px; }
  .la button { height: 30px; padding: 0 12px; border-radius: 999px; font-size: var(--text-xs); font-weight: 650; cursor: pointer; color: var(--text-2); background: none; border: 1px solid var(--border-strong); }
  .la button:hover { color: var(--text); border-color: var(--accent); }
  .la button.ok { color: var(--success); border-color: color-mix(in srgb, var(--success) 50%, transparent); }
  .clear { display: flex; align-items: center; gap: var(--space-2); color: var(--text-2); font-size: var(--text-sm); }
  .clear :global(svg) { color: var(--accent); }
  .cprompt { margin-bottom: var(--space-3); }
  .line textarea { width: 100%; resize: vertical; padding: 12px 14px; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: inherit; line-height: 1.5; }
  .line textarea:focus-visible { border-color: var(--accent); box-shadow: var(--focus); }
  .moods { display: flex; flex-wrap: wrap; gap: 6px; margin-top: var(--space-3); }
  .moods button { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 999px; cursor: pointer; font-size: var(--text-xs); font-weight: 650; color: var(--text-2); background: none; border: 1px solid var(--border); }
  .moods button :global(svg) { color: var(--m); }
  .moods button.on { color: var(--text); border-color: var(--m); background: color-mix(in srgb, var(--m) 16%, transparent); }
  .tom { display: grid; gap: 8px; }
  .tom li { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); }
  .tom :global(svg) { color: var(--accent-ink); flex: none; }
  .when { min-width: 64px; font-size: var(--text-xs); color: var(--text-3); }
  .go { display: flex; justify-content: center; margin: var(--space-7) 0 var(--space-4); }

  :global(:root[data-style='almanac']) .loose li { border-radius: 0; background: none; border: 0; border-bottom: 1px solid var(--border-strong); padding: var(--space-2) 0; }
  :global(:root[data-style='almanac']) .la button { border-color: var(--text); color: var(--text); font-weight: 500; }
  :global(:root[data-style='almanac']) .la button:hover { background: var(--text); color: var(--bg); }
  :global(:root[data-style='almanac']) .line textarea { font-family: var(--font-display); font-style: italic; font-size: 19px; border-radius: 0; border: 0; border-bottom: 1px solid var(--text); background: transparent; padding-left: 0; }
  :global(:root[data-style='almanac']) .line textarea:focus-visible { box-shadow: none; border-bottom-color: var(--accent); }
  :global(:root[data-style='almanac']) .facts b { font-weight: 320; font-size: 44px; }

  /* ---- Glass: Seal the day — paper, one crystal, one sentence, one line, one button ------------------------------ */
  .gs { position: relative; padding-bottom: var(--space-6); }
  .hero { display: grid; grid-template-columns: minmax(280px, .8fr) minmax(0, 1.2fr); gap: 32px 56px; align-items: center; min-height: min(640px, calc(100dvh - 180px)); padding-top: 12px; }
  .big { position: relative; display: grid; place-items: center; padding: 24px 0 64px; }
  .flash {
    position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; pointer-events: none; mix-blend-mode: plus-lighter;
    clip-path: polygon(8% 27.6%, 50% 1.5%, 92% 27.6%, 92% 92.5%, 70.6% 96.3%, 29.4% 96.3%, 8% 92.5%);
    background: radial-gradient(60% 55% at 50% 45%, transparent 62%, rgba(255, 255, 255, .85) 92%), linear-gradient(160deg, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 38%);
  }
  /* sealed: a small white seal set on the point's front facet, like a wax mark on glass (pops in as the cap closes) */
  .seal-mark {
    position: absolute; left: 50%; top: calc(24px + var(--sz) * .17); z-index: 3; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
    display: grid; place-items: center; color: var(--text); pointer-events: none;
    background: radial-gradient(circle at 35% 28%, #fff, rgba(255, 255, 255, .9) 60%, rgba(238, 241, 248, .92));
    box-shadow: inset 0 1px 0 #fff, inset 0 -2px 4px rgba(14, 21, 48, .08), 0 0 0 .5px rgba(14, 21, 48, .18), 0 6px 14px -6px rgba(14, 21, 48, .35);
  }
  .seal-mark.fresh { animation: seal-in 520ms 380ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)) both; }
  @keyframes seal-in { from { opacity: 0; transform: scale(.4); } }
  .gs.phone .seal-mark { top: calc(8px + var(--sz) * .17); width: 26px; height: 26px; margin: -13px 0 0 -13px; }
  .copy { position: relative; z-index: 2; min-width: 0; max-width: 640px; }
  .ek { margin: 0; font: 600 13px/1.3 var(--font-body); color: var(--text-3); }
  .ek span { color: var(--text); }
  .gs h1 { margin: 14px 0 0; font: 700 clamp(52px, 6.2vw, 88px) / .94 var(--font-display); letter-spacing: -0.055em; color: var(--text); }
  .sub { margin: 18px 0 0; font-size: 19px; line-height: 1.5; letter-spacing: -0.01em; color: var(--text-2); max-width: 34em; }
  .sub b { color: var(--text); font-weight: 650; }
  .legend { list-style: none; margin: 16px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; }
  .legend li { display: inline-flex; align-items: center; gap: 8px; font: 600 14px var(--font-body); color: var(--text); }
  .legend i { width: 11px; height: 11px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, .85), rgba(255, 255, 255, 0) 45%), var(--c); box-shadow: inset 0 -1px 2px rgba(14, 21, 48, .25); }
  .legend span { font: 500 12.5px var(--font-mono); color: var(--text-3); font-variant-numeric: tabular-nums; }
  .well { display: block; margin-top: 26px; border-radius: 20px; padding: 14px 18px 12px; cursor: text; }
  .wl { display: block; margin-bottom: 4px; font: 600 13px var(--font-body); color: var(--text-3); }
  .well textarea { display: block; width: 100%; padding: 0; margin: 0; border: 0; background: none; resize: none; overflow: hidden; outline: none; box-shadow: none; color: var(--text); font: 450 17px/1.45 var(--font-body); }
  .well textarea::placeholder { color: var(--text-3); }
  .marbles { display: flex; gap: 10px; margin-top: 20px; align-items: flex-start; flex-wrap: wrap; }
  .marbles button {
    display: grid; justify-items: center; align-content: start; gap: 8px; min-width: 52px; min-height: 64px; padding: 6px 2px 2px; border: 0; border-radius: 14px; background: none; cursor: pointer;
    font: 600 12.5px var(--font-body); color: var(--text-3);
  }
  .marbles i {
    width: 34px; height: 34px; border-radius: 50%;
    background: radial-gradient(circle at 34% 28%, rgba(255, 255, 255, .95), rgba(255, 255, 255, 0) 36%), var(--m);
    box-shadow: inset 0 -3px 5px rgba(14, 21, 48, .25), 0 6px 10px -4px color-mix(in oklab, var(--m) 70%, transparent);
    transition: transform 260ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)), box-shadow 200ms var(--ease-out);
  }
  .marbles button:hover i { transform: scale(1.08); }
  .marbles button.on { color: var(--text); }
  .marbles button.on i { transform: scale(1.28); box-shadow: inset 0 -3px 5px rgba(14, 21, 48, .25), 0 0 0 2.5px #fff, 0 0 0 3.6px var(--text), 0 10px 16px -6px color-mix(in oklab, var(--m) 70%, transparent); }
  .marbles button.on span { transform: translateY(4px); }
  .marbles span { transition: transform 260ms var(--spring, ease); }
  .marbles button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .acts { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 26px; }
  .tert { height: 52px; padding: 0 18px; border: 0; border-radius: 999px; background: none; color: var(--text-2); font: 600 16px var(--font-body); cursor: pointer; }
  .tert:hover { color: var(--text); background: rgba(14, 21, 48, .05); }
  .tert:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sealed-line { min-height: 1.5em; margin: 14px 0 0; display: flex; align-items: center; gap: 8px; font: 600 14px var(--font-body); color: var(--text-2); }

  .before { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 28px 56px; margin-top: 8px; }
  .before h2, .wk h2 { margin: 0 0 6px; font: 600 13px var(--font-body); color: var(--text-3); letter-spacing: 0; }
  .before h2 span { font-weight: 500; }
  .open li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; padding: 12px 0; border-top: 1px solid var(--border); }
  .ot { display: grid; gap: 1px; min-width: 0; }
  .ot b { font: 600 15px var(--font-body); color: var(--text); overflow-wrap: anywhere; }
  .ot small { font-size: 12.5px; color: var(--text-3); }
  .home { display: inline-flex; padding: 3px; border-radius: 999px; background: rgba(255, 255, 255, .72); box-shadow: inset 0 0 0 .5px var(--border-strong), inset 0 1px 0 #fff; }
  .home button { height: 34px; padding: 0 12px; border: 0; border-radius: 999px; background: none; color: var(--text-2); font: 600 13px var(--font-body); cursor: pointer; white-space: nowrap;
    transition: background-color var(--t-fast, 160ms) var(--ease-out), color var(--t-fast, 160ms) var(--ease-out), transform 140ms var(--ease-out); }
  .home button:hover { color: var(--text); background: #fff; box-shadow: 0 1px 3px rgba(14, 21, 48, .12), inset 0 0 0 .5px var(--border); }
  .home button:active { transform: scale(.96); }
  .home button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .tmw li { display: flex; align-items: baseline; gap: 14px; padding: 11px 0; border-top: 1px solid var(--border); font-size: 15px; color: var(--text); }
  .tw { flex: none; min-width: 72px; font: 500 12.5px var(--font-mono); color: var(--text-3); font-variant-numeric: tabular-nums; }
  .quiet { margin: 6px 0 0; font-size: 14px; color: var(--text-3); }

  .week { position: relative; display: grid; grid-template-columns: 180px minmax(0, 1fr); align-items: end; gap: 12px 24px; margin-top: 64px; }
  .wk h2 { color: var(--text); }
  .wk p { margin: 0 0 34px; font-size: 14px; line-height: 1.4; color: var(--text-3); }
  .shelf { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); align-items: end; position: relative; z-index: 1; }
  .shelf li { display: grid; justify-items: center; gap: 14px; min-width: 0; }
  .dn { font: 600 12px var(--font-body); color: var(--text-3); white-space: nowrap; }
  .shelf li.today .dn { color: var(--text); }
  .empty-c { display: block; width: 47px; height: 84px; clip-path: polygon(8% 27.6%, 50% 1.5%, 92% 27.6%, 92% 92.5%, 70.6% 96.3%, 29.4% 96.3%, 8% 92.5%);
    background: repeating-linear-gradient(135deg, rgba(14, 21, 48, .1) 0 1px, transparent 1px 5px); }
  .ledge { position: absolute; left: 204px; right: 0; bottom: 30px; height: 12px; border-radius: 999px; pointer-events: none;
    background: linear-gradient(180deg, rgba(255, 255, 255, .95), rgba(255, 255, 255, .55));
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .12), 0 10px 18px -10px rgba(14, 21, 48, .3); }

  /* the seal's one rainbow sweep: a soft spectrum band that leaves the crystal and crosses the screen (WAAPI moves it) */
  .beamfx {
    position: fixed; left: 0; top: 0; z-index: 1; width: 150vmax; height: 24vmax; margin-top: -12vmax; transform-origin: 0 50%; opacity: 0; pointer-events: none;
    background: linear-gradient(180deg, transparent, rgba(255, 70, 110, .8) 16%, rgba(255, 170, 60, .8) 31%, rgba(255, 228, 80, .8) 45%, rgba(80, 220, 140, .8) 60%, rgba(60, 160, 255, .8) 75%, rgba(140, 100, 255, .8) 87%, transparent);
    -webkit-mask: linear-gradient(90deg, transparent, #000 5%, rgba(0, 0, 0, .55) 45%, transparent 90%); mask: linear-gradient(90deg, transparent, #000 5%, rgba(0, 0, 0, .55) 45%, transparent 90%);
  }

  /* phone: one column, the crystal on top; the week rides in a glass capsule */
  .gs.phone .hero { grid-template-columns: minmax(0, 1fr); gap: 0; min-height: 0; padding-top: 0; }
  .gs.phone .big { padding: 8px 0 40px; }
  .gs.phone .copy { text-align: center; justify-self: center; width: 100%; }
  .gs.phone h1 { font-size: clamp(40px, 12vw, 52px); }
  .gs.phone .sub { font-size: 16.5px; margin-inline: auto; }
  .gs.phone .legend { justify-content: center; }
  .gs.phone .well { text-align: left; }
  .gs.phone .marbles { justify-content: space-between; gap: 0; }
  .gs.phone .acts { flex-direction: column; align-items: stretch; }
  .gs.phone .acts > :global(*) { width: 100%; justify-content: center; }
  .gs.phone .sealed-line { justify-content: center; }
  .gs.phone .open li { flex-direction: column; align-items: stretch; }
  .gs.phone .home { width: 100%; }
  .gs.phone .home button { flex: 1; padding: 0 4px; min-width: 0; }
  .gs.phone .before { margin-top: 32px; }
  .gs.phone .week { grid-template-columns: minmax(0, 1fr); margin-top: 40px; }
  .gs.phone .wk p { margin-bottom: 4px; }
  .gs.phone .shelf { padding: 16px 6px 12px; border-radius: 28px; background: rgba(255, 255, 255, .74);
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px var(--border-strong), 0 14px 30px -18px rgba(14, 21, 48, .3); }
  .gs.phone .shelf li { gap: 8px; }
  .gs.phone .empty-c { width: 28px; height: 50px; }
  .gs.phone .dn { font-size: 11px; }
  .gs.phone .shelf li.today { background: #fff; border-radius: 18px; padding: 6px 0; box-shadow: inset 0 0 0 .5px var(--border-strong); }
  .gs.phone .ledge { display: none; }
  @media (prefers-reduced-motion: reduce) { .marbles i, .marbles span { transition: none; } .beamfx { display: none; } }
  :global([data-reduce-motion='true']) .beamfx { display: none; }
  @media (prefers-reduced-transparency: reduce) { .well, .home, .gs.phone .shelf { background: #fff; } }
  @media (forced-colors: active) { .beamfx { display: none; } .marbles button.on i { outline: 2px solid CanvasText; } }
</style>
