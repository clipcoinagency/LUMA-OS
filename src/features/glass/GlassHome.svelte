<script lang="ts">
  // Home in the Glass look ("Light table"). Paper for content, tinted glass for your time, clear glass only for
  // what floats. Top: the date, the greeting, one sentence with the next thing in bold, and the Day crystal that
  // fills as blocks get done. The hero is the ribbon — today bent around now, with the NOW lens (desktop) or the
  // focus river (phone). Below, on paper: Up next, Habits as marbles, and Gently (soft nudges, no red counters).
  // The add bar floats at the bottom. Marking a block done pours it into the crystal.
  // Every fact comes from the person's own data (events, timed tasks, focus sessions, habits — domain/home.ts).
  import { Play, Check, ChevronRight, ArrowRight } from '@lucide/svelte';
  import Crystal from './Crystal.svelte';
  import Ribbon from './Ribbon.svelte';
  import River from './River.svelte';
  import HabitMarbles from './HabitMarbles.svelte';
  import AddBar from './AddBar.svelte';
  import { pour } from './pour';
  import { resolveColor, safeInk } from './icons';
  import { app } from '../../lib/app.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { getRange } from '../../lib/db/idb';
  import { router, href } from '../../lib/router.svelte';
  import { focus } from '../../lib/focus.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { listTasks, setTaskDone, updateTask } from '../../lib/domain/tasks';
  import { sessionsInRange } from '../../lib/domain/focus';
  import { greetingFor, loadHomeSnapshot, timeLabel, type HomeSnapshot } from '../../lib/domain/home';
  import { columnOf, moveChange } from '../../lib/domain/board';
  import { briefing, buildSlabs, countWord, currentSlab, gentleNudges, hm, nextSlab, stateOf, type Nudge, type Slab } from '../../lib/domain/ribbon';
  import { dayCrystal, durLabel } from '../../lib/domain/crystal';
  import { addDays, diffDays, formatDateKey, startOfWeek, type DateKey } from '../../lib/util/dates';
  import { openQuick } from '../quick/quick.svelte';
  import { openTriage } from '../modules/tasks/triage.svelte';
  import type { CalendarEvent, FocusSession, Task } from '../../lib/db/schema';

  let events = $state.raw<CalendarEvent[]>([]);
  let tasks = $state.raw<Task[]>([]);
  let sessions = $state.raw<FocusSession[]>([]);
  let snap = $state.raw<HomeSnapshot | null>(null);
  let loaded = $state(false);                       // nothing is said about the day until it has been read
  let weekRaw = $state.raw<{ events: CalendarEvent[]; sessions: FocusSession[] } | null>(null);
  let view = $state<'day' | 'week'>('day');
  let linear = $state(typeof localStorage !== 'undefined' && localStorage.getItem('lifeos.glass.ribbon') === 'linear');
  $effect(() => { try { localStorage.setItem('lifeos.glass.ribbon', linear ? 'linear' : 'fisheye'); } catch { /* private mode */ } });

  const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  let now = $state(minutesNow());
  $effect(() => { const id = setInterval(() => { now = minutesNow(); }, 20_000); return () => clearInterval(id); });

  let phone = $state(typeof matchMedia !== 'undefined' && matchMedia('(max-width: 719px)').matches);
  $effect(() => { const mq = matchMedia('(max-width: 719px)'); const f = () => (phone = mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); });
  let wide = $state(typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1280px)').matches);
  $effect(() => { const mq = matchMedia('(min-width: 1280px)'); const f = () => (wide = mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); });

  $effect(() => {
    const v = changes.version, day = clock.today;
    const ws = app.workspace, st = app.settings;
    if (!ws || !st) return;
    void Promise.all([
      getRange('events', 'by_date', day, day), listTasks(), sessionsInRange(day, day),
      loadHomeSnapshot({ enabled: ws.enabledModules, name: st.displayName, currency: st.currency, weekStartsOn: st.weekStartsOn, focusTargetMin: st.focusTargetMin }),
    ]).then(([ev, ts, ss, sn]) => {
      if (v !== changes.version) return;                  // a newer write superseded this read
      events = ev; tasks = ts; sessions = ss; snap = sn; loaded = true;
    });
  });
  const weekStart = $derived(startOfWeek(clock.today, app.settings?.weekStartsOn ?? 1));
  $effect(() => {
    if (view !== 'week') return;
    const v = changes.version, from = weekStart, to = addDays(weekStart, 6);
    void Promise.all([getRange('events', 'by_date', from, to), sessionsInRange(from, to)]).then(([ev, ss]) => { if (v === changes.version) weekRaw = { events: ev, sessions: ss }; });
  });

  const day = $derived(clock.today);
  const on = (m: string) => !!app.workspace?.enabledModules.includes(m as never);
  const slabs = $derived(buildSlabs({ events, tasks, sessions, day }));
  const fmt = (min: number) => timeLabel(hm(min));
  const vis = (s: Slab) => (s.done ? 'done' : stateOf(s, now) === 'past' ? (s.kind === 'task' ? 'open' : 'done') : stateOf(s, now));

  // today's untimed tasks: open ones count as "left"; finished ones still pour into the crystal
  const untimedOpen = $derived(tasks.filter((t) => t.dueDate === day && !t.dueTime && !t.done));
  const untimedDone = $derived(tasks.filter((t) => t.dueDate === day && !t.dueTime && t.done));
  const localMin = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

  const crystal = $derived.by(() => {
    const done = slabs.filter((s) => vis(s) === 'done');
    const asBlock = (t: Task) => {
      const len = t.estimateMin && t.estimateMin > 0 ? t.estimateMin : 30;
      const end = t.updatedAt && t.updatedAt.slice(0, 10) === day ? localMin(t.updatedAt) : 12 * 60;
      return { title: t.title, color: 'var(--mod-tasks)', group: 'Tasks', start: end - len, end };
    };
    const remaining = [...slabs.filter((s) => vis(s) !== 'done'), ...untimedOpen.map((t) => ({ start: 0, end: t.estimateMin && t.estimateMin > 0 ? t.estimateMin : 30 }))];
    return dayCrystal([...done, ...untimedDone.map(asBlock)], remaining, now);
  });
  const pct = $derived(Math.round(crystal.poured * 100));

  const brief = $derived(briefing(slabs, now, untimedOpen.length, fmt));
  const greeting = $derived(greetingFor(clock.hour) + '.');
  const dateLine = $derived(formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'long' }));

  // ---- Up next: the block you are in (desktop), else the next one, else an untimed task for any time today
  const later = $derived(tasks.filter((t) => !t.done && columnOf(t, day, app.settings?.weekStartsOn ?? 1) === 'later').length);
  const upNext = $derived.by(() => {
    const cur = currentSlab(slabs, now);
    const curOk = cur && !(cur.kind === 'focus');
    const pick = !phone && curOk ? cur : nextSlab(slabs, now, cur);
    const after = pick ? nextSlab(slabs, now, pick) : null;
    const tail = later > 0 ? ` ${countWord(later)} ${later === 1 ? 'thing is' : 'more things are'} resting in Later.` : '';
    if (pick) {
      const task = pick.kind === 'task' ? tasks.find((t) => t.id === pick.refId) ?? null : null;
      const isNow = pick === cur;
      return {
        title: pick.title, color: pick.color, task, slab: pick,
        eyebrow: `${isNow ? 'Now' : 'Up next'} · ${fmt(pick.start)} – ${fmt(pick.end)}`,
        sub: (after ? `Then ${after.title} at ${fmt(after.start)}.` : 'Nothing else on the clock after it.') + tail,
      };
    }
    const t = untimedOpen[0];
    if (t) return { title: t.title, color: 'var(--mod-tasks)', task: t, slab: null, eyebrow: 'Any time today', sub: (untimedOpen.length > 1 ? `Then ${untimedOpen.length - 1} more for today.` : 'The last one for today.') + tail };
    return null;
  });

  // ---- Gently
  const nudges = $derived.by((): Nudge[] => {
    const s = snap;
    if (!s) return [];
    const behind = s.goals.find((g) => g.pace === 'behind' || g.pace === 'overdue');
    return gentleNudges({
      overdue: on('tasks') ? s.tasks.overdue.length : 0, later: on('tasks') ? later : 0, reset: s.reset,
      upcoming: s.events.filter((e) => e.date > day).map((e) => ({ title: e.title, days: diffDays(day, e.date as DateKey) })).filter((e) => e.days <= 10),
      goalBehind: behind?.title ?? null, cardsDue: s.study?.cardsDue ?? 0,
    });
  });
  function go(n: Nudge) {
    if (n.go === 'triage') openTriage();
    else if (n.go === 'later') router.go({ name: 'module', module: 'tasks' });
    else if (n.go === 'reset') router.go({ name: 'reset' });
    else if (n.go === 'calendar') router.go({ name: 'module', module: 'calendar' });
    else if (n.go === 'goals') router.go({ name: 'module', module: 'goals' });
    else router.go({ name: 'module', module: 'study' });
  }

  // ---- actions
  function open(s: Slab) {
    if (s.kind === 'task') { const task = tasks.find((t) => t.id === s.refId); if (task) openQuick('task', { task }); }
    else if (s.kind === 'event') { const event = events.find((e) => e.id === s.refId); if (event) openQuick('event', { event }); }
    else router.go({ name: 'insights' });
  }
  async function done(task: Task, color: string, el: Element | null) {
    await pour(el, resolveColor(color));
    await setTaskDone(task.id, true, day);
    toast(`“${task.title}” poured into today’s crystal`, { tone: 'success', action: { label: 'Undo', run: () => void setTaskDone(task.id, false) } });
  }
  function slabDone(s: Slab, el: Element) { const t = tasks.find((x) => x.id === s.refId); if (t) void done(t, s.color, el); }
  async function moveLater(task: Task) {
    const before = { dueDate: task.dueDate, dueTime: task.dueTime, reminder: task.reminder, remindedOn: task.remindedOn };
    const change = moveChange('later', day, app.settings?.weekStartsOn ?? 1);
    await updateTask(task.id, change);
    toast(`“${task.title}” moved to Later${change.dueDate ? ` — ${formatDateKey(change.dueDate, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}`, { action: { label: 'Undo', run: () => void updateTask(task.id, before) } });
  }

  const week = $derived.by(() => {
    if (view !== 'week' || !weekRaw) return null;
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekStart, i);
      return { day: d, today: d === day, label: formatDateKey(d, { weekday: 'short', day: 'numeric' }), slabs: buildSlabs({ events: weekRaw!.events, tasks, sessions: weekRaw!.sessions, day: d }) };
    });
  });
  const accent = $derived.by(() => { void app.settings?.theme; return safeInk('var(--accent)', 5.8); });
</script>

<div class="gh" style="--acc:{accent}">
  <header class="head">
    <div class="hello">
      <p class="date">{dateLine}</p>
      <h1 class="greet">{greeting}</h1>
      <p class="brief" aria-busy={!loaded}>{#if loaded}{#each brief as r, i (i)}{#if r.bold}<b>{r.text}</b>{:else}{r.text}{/if}{/each}{:else}&nbsp;{/if}</p>
    </div>
    <figure class="dc" aria-labelledby="dc-cap">
      <span class="cw" data-pour-target>
        <Crystal layers={crystal.layers} size={phone ? 146 : wide ? 226 : 184} label="Today’s crystal, {pct}% poured" />
      </span>
      <figcaption id="dc-cap">
        <span class="pct num">{pct}<small>% poured</small></span>
        {#if !phone}
          <span class="sub">Today’s crystal</span>
          {#if crystal.legend.length}
            <ul class="legend">
              {#each crystal.legend as g (g.key)}<li style="--c:{g.color}"><i aria-hidden="true"></i><span class="lt">{g.label}</span><span class="num">{durLabel(g.minutes)}</span></li>{/each}
            </ul>
          {:else}
            <span class="hint">Finish a block and it pours in.</span>
          {/if}
          <a class="seal" href={href({ name: 'close' })}>Close the day <ArrowRight size={15} aria-hidden="true" /></a>
        {/if}
      </figcaption>
    </figure>
  </header>

  {#if !loaded}
    <div class="loading" aria-hidden="true"></div>
  {:else if phone}
    <River {slabs} {now} {fmt} onopen={open} ondone={slabDone} />
  {:else}
    <Ribbon {slabs} {now} {fmt} {week} bind:view bind:linear onopen={open} ondone={slabDone} />
  {/if}

  <div class="below" class:hide={!loaded}>
    <section class="next" aria-labelledby="nx-h">
      {#if upNext}
        <p class="eyebrow"><span class="dot" style="--c:{upNext.color}" aria-hidden="true"></span><span class="num">{upNext.eyebrow}</span></p>
        <h2 id="nx-h">{upNext.title}</h2>
        <p class="nsub">{upNext.sub}</p>
        <div class="btns">
          <button type="button" class="b primary" onclick={() => focus.openFor(upNext.task ? { id: upNext.task.id, title: upNext.task.title, projectId: upNext.task.projectId ?? null } : undefined)}><Play size={17} aria-hidden="true" />Start focus</button>
          {#if upNext.task}
            {@const t = upNext.task}
            <button type="button" class="b secondary" onclick={(e) => void done(t, upNext.color, e.currentTarget)}><Check size={17} aria-hidden="true" />Done</button>
            <button type="button" class="b tertiary" onclick={() => void moveLater(t)}>Move to later</button>
          {:else if upNext.slab}
            <button type="button" class="b secondary" onclick={() => upNext.slab && open(upNext.slab)}>Open</button>
          {/if}
        </div>
      {:else}
        <p class="eyebrow">Up next</p>
        <h2 id="nx-h">Nothing next.</h2>
        <p class="nsub">The rest of today is yours. Add something below, or close the day when you are ready.</p>
        <div class="btns"><a class="b secondary" href={href({ name: 'close' })}>Close the day</a></div>
      {/if}
    </section>

    {#if on('habits') && snap}
      <HabitMarbles habits={snap.habits} />
    {/if}

    <section class="gently" aria-labelledby="gn-h">
      <h2 id="gn-h">Gently</h2>
      {#if nudges.length}
        <ul>
          {#each nudges as n (n.id)}
            <li><button type="button" onclick={() => go(n)}><span class="pip" style="--c:{n.color}" aria-hidden="true"></span><span class="nt">{#each n.runs as r, i (i)}{#if r.bold}<b>{r.text}</b>{:else}{r.text}{/if}{/each}</span><ChevronRight size={16} aria-hidden="true" /></button></li>
          {/each}
        </ul>
      {:else}
        <p class="none">Nothing is waiting on you. Nothing is late.</p>
      {/if}
    </section>
  </div>

  {#if !phone}<div class="dock"><AddBar /></div>{/if}
</div>

<style>
  .gh { position: relative; padding-top: var(--space-2); }
  .head { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 24px; align-items: start; }
  .date { font-size: 15px; font-weight: 500; color: var(--text-3); }
  /* overrides the old Glass gradient-text h1: the greeting is ink on paper */
  .hello h1.greet { margin: 10px 0 0 -4px; font-family: var(--font-display, inherit); font-size: clamp(56px, 6.1vw, 88px); line-height: .96; font-weight: 700; letter-spacing: -.045em;
    color: var(--text); background: none; -webkit-background-clip: border-box; background-clip: border-box; -webkit-text-fill-color: currentColor; text-wrap: balance; }
  .brief { margin-top: 16px; font-size: 21px; line-height: 1.4; color: var(--text-2); letter-spacing: -.015em; max-width: 40ch; text-wrap: pretty; }
  .brief b { color: var(--text); font-weight: 650; }

  .dc { display: flex; align-items: center; gap: 22px; margin: 0 8px 0 0; padding-top: 4px; }
  .cw { position: relative; display: block; }
  figcaption { display: flex; flex-direction: column; min-width: 190px; max-width: 230px; }
  .pct { font-size: 46px; font-weight: 300; letter-spacing: -.05em; line-height: 1; color: var(--text); }
  .pct small { font-size: 18px; font-weight: 500; letter-spacing: 0; color: var(--text-3); margin-left: 2px; }
  .sub, .hint { font-size: 13px; color: var(--text-3); margin-top: 6px; font-weight: 500; }
  .legend { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 8px; }
  .legend li { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; align-items: center; gap: 10px; font-size: 13.5px; color: var(--text-2); }
  .legend i { width: 12px; height: 12px; border-radius: 4px; background: var(--c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .55), 0 0 0 1px color-mix(in oklab, var(--c) 80%, #000); }
  .legend .lt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .legend .num { font: 500 11.5px var(--font-mono, ui-monospace, monospace); color: var(--text-3); }
  .seal { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; margin-top: 14px; font-weight: 650; font-size: 13.5px; color: var(--text); text-decoration: none; border-bottom: 1.5px solid var(--border-strong); padding-bottom: 2px; }
  .seal:hover { border-bottom-color: var(--text); }

  .below { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, .9fr) minmax(0, 1fr); gap: 48px; margin-top: 18px; }
  .below h2 { font-family: inherit; letter-spacing: 0; }
  .eyebrow { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--text-3); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 18%, transparent); flex: none; }
  .next h2 { font-family: var(--font-display, inherit); font-size: 36px; font-weight: 700; letter-spacing: -.04em; line-height: 1.05; margin-top: 10px; color: var(--text); overflow-wrap: anywhere; }
  .nsub { color: var(--text-2); margin-top: 8px; font-size: 16px; max-width: 46ch; }
  .btns { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; align-items: center; }
  .b { display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 18px 0 15px; border-radius: 22px; border: 0; font: inherit; font-weight: 600; font-size: 15px; cursor: pointer; text-decoration: none; transition: transform var(--t-fast, 160ms) var(--spring, ease); }
  .b:active { transform: scale(.97); }
  .b.primary { color: #fff;
    background: radial-gradient(120% 90% at 30% 0%, rgba(255, 255, 255, .26), rgba(255, 255, 255, 0) 55%), linear-gradient(180deg, color-mix(in srgb, var(--acc) 90%, #fff), var(--acc) 60%, color-mix(in srgb, var(--acc) 88%, #000));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), inset 0 -2px 6px color-mix(in srgb, var(--acc) 60%, #000), 0 0 0 .5px color-mix(in srgb, var(--acc) 70%, #000), 0 10px 22px -8px color-mix(in srgb, var(--acc) 70%, transparent);
    text-shadow: 0 1px 2px rgba(0, 0, 0, .2); }
  .b.secondary { color: var(--text); background: rgba(255, 255, 255, .85); box-shadow: inset 0 1px 0 #fff, inset 0 -1px 1px rgba(255, 255, 255, .55), 0 0 0 .5px rgba(14, 21, 48, .14), 0 6px 16px -10px rgba(14, 21, 48, .3); }
  .b.tertiary { color: var(--text-2); background: none; padding: 0 10px; }
  .b.tertiary:hover { color: var(--text); }

  section.gently h2 { font-size: 13px; font-weight: 600; color: var(--text-3); margin-bottom: 6px; }
  .gently ul { list-style: none; margin: 0; padding: 0; }
  .gently button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 6px 0; border: 0; border-bottom: 1px solid var(--border); background: none; color: var(--text); font: inherit; font-weight: 500; font-size: 15px; text-align: left; cursor: pointer; }
  .gently button :global(svg) { color: var(--text-3); flex: none; }
  .gently button:hover :global(svg) { color: var(--text); transform: translateX(2px); }
  .gently .nt { flex: 1; min-width: 0; }
  .gently b { font-weight: 650; }
  .pip { width: 10px; height: 10px; border-radius: 4px; background: var(--c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .5); flex: none; }
  .none { color: var(--text-2); font-size: 15px; margin-top: 10px; max-width: 30ch; }

  .loading { height: 246px; }
  .below.hide { visibility: hidden; }
  .dock { position: sticky; bottom: 18px; z-index: 6; width: min(760px, calc(100% - 64px)); margin: 32px auto 0; }

  /* tablet */
  @media (max-width: 1099px) {
    .below { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px 40px; }
    .next { grid-column: 1 / -1; }
    figcaption { min-width: 150px; }
  }
  /* phone: greeting 52px, crystal 96px top-right, the river, then the columns stacked */
  @media (max-width: 719px) {
    /* the beam and caustic leave the crystal toward the screen edge, never past it */
    .head { gap: 8px; }
    .hello h1.greet { font-size: 52px; letter-spacing: -.05em; line-height: .98; margin-top: 8px; }
    .brief { font-size: 17px; margin-top: 12px; }
    .dc { flex-direction: column; gap: 10px; margin: 30px 0 0; overflow-x: clip; overflow-clip-margin: 16px; }
    figcaption { min-width: 0; align-items: center; }
    .pct { font-size: 15px; font-weight: 600; letter-spacing: 0; font-family: var(--font-mono, ui-monospace, monospace); }
    .pct small { font-size: 12px; margin: 0 0 0 1px; }
    .below { grid-template-columns: minmax(0, 1fr); gap: 32px; margin-top: 28px; }
    .next h2 { font-size: 30px; }
  }
  @media (max-width: 380px) {
    .hello h1.greet { font-size: 44px; }
  }
  @media print { .dock { display: none; } }
</style>
