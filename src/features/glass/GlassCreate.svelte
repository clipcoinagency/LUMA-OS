<script lang="ts">
  // The Create sheet in the Glass look. Type one line: the words the parser understands light up, chips show what
  // it became (type · when · who · priority · duration), and a mini ribbon of the target day shows a dashed ghost
  // slab where it will land ("Lands in Saturday, between Lunch with Sam and Cook dinner."). The primary button is
  // named after the type. Below, a 4×3 quick-start grid of layered glass icons; it folds to one row while typing.
  import { Bell, Clock, Flag, User, Hourglass, SquareCheckBig, CornerDownLeft } from '@lucide/svelte';
  import CaptureInput from './CaptureInput.svelte';
  import { enabledQuickActions } from '../quick/actions';
  import { openQuick } from '../quick/quick.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { getRange } from '../../lib/db/idb';
  import { listTasks } from '../../lib/domain/tasks';
  import { sessionsInRange } from '../../lib/domain/focus';
  import { timeLabel } from '../../lib/domain/home';
  import { buildSlabs, capturePerson, fisheye, hm, landsBetween, toMin, type Slab } from '../../lib/domain/ribbon';
  import { durLabel } from '../../lib/domain/crystal';
  import { diffDays, formatDateKey, type DateKey } from '../../lib/util/dates';
  import { parseLine, reminderSlot, saveLine } from './submit';
  import { safeInk } from './icons';
  import { app } from '../../lib/app.svelte';

  let { onrun }: { onrun?: () => void } = $props();
  let text = $state('');
  let override = $state<'task' | 'reminder' | null>(null);
  let busy = $state(false);
  const today = $derived(clock.today);
  const parsed = $derived(parseLine(text, today));
  const kind = $derived(override ?? parsed?.kind ?? 'task');
  const person = $derived(capturePerson(text));
  const slot = $derived(parsed && kind === 'reminder' ? reminderSlot(parsed, today) : null);
  const targetDay = $derived((slot?.date ?? parsed?.dueDate ?? today) as DateKey);
  const at = $derived(slot ? toMin(slot.time) : parsed?.dueTime ? toMin(parsed.dueTime) : null);
  const len = $derived(parsed?.estimate ?? (kind === 'reminder' ? 20 : 30));
  const typing = $derived(text.trim().length > 0);
  const PRIO = { high: 'High', medium: 'Medium', low: 'Low', none: '' } as const;

  // the target day's slabs, for the landing preview
  let daySlabs = $state.raw<Slab[]>([]);
  $effect(() => {
    if (!typing) return;
    const d = targetDay, v = changes.version;
    void Promise.all([getRange('events', 'by_date', d, d), listTasks(), sessionsInRange(d, d)]).then(([events, tasks, sessions]) => {
      if (v === changes.version && d === targetDay) daySlabs = buildSlabs({ events, tasks, sessions, day: d });
    });
  });
  const dayName = $derived.by(() => {
    const n = diffDays(today, targetDay);
    if (n === 0) return 'today'; if (n === 1) return 'tomorrow';
    if (n > 1 && n < 7) return formatDateKey(targetDay, { weekday: 'long' });
    return formatDateKey(targetDay, { weekday: 'short', day: 'numeric', month: 'short' });
  });
  const where = $derived(dayName === 'today' || dayName === 'tomorrow' ? dayName : `on ${dayName}`);
  // "Lands **tomorrow** at 6:00 pm, between Lunch with Sam and Cook dinner."
  const lands = $derived({
    day: where, at: at === null ? '' : ` at ${timeLabel(hm(at))}`,
    rest: at === null ? 'any time' : landsBetween(daySlabs, at),
  });

  // mini fisheye of that day, centred on where it lands: the day's slabs, hour ticks, and a dashed ghost slab
  let MW = $state(480);
  const mini = $derived.by(() => {
    const centre = at ?? (targetDay === today ? new Date().getHours() * 60 : 12 * 60);
    const sc = fisheye(centre, MW / 2, MW * 0.2, 60);
    const bars = daySlabs.filter((s) => s.lane === 0).map((s) => ({ id: s.id, x: sc.x(s.start) + 1, w: Math.max(8, sc.x(s.end) - sc.x(s.start) - 2), c: s.color, title: s.title }))
      .filter((b) => b.x + b.w > -10 && b.x < MW + 10);
    let ghost: { x: number; w: number } | null = null;
    if (at !== null) { const x0 = sc.x(at), w = Math.max(44, sc.x(at + len) - x0); ghost = { x: Math.max(4, Math.min(MW - w - 4, x0)), w }; }
    const ticks: { x: number; label: string }[] = [];
    let last = -1e9;
    for (let h = 0; h <= 24; h++) {
      const x = sc.x(h * 60);
      if (x < 10 || x > MW - 10) continue;
      const show = x - last >= 44 && x > 26 && x < MW - 26 && Math.abs(x - (ghost ? ghost.x + ghost.w / 2 : -999)) > 30;
      if (show) last = x;
      ticks.push({ x, label: show ? new Date(2000, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric' }) : '' });
    }
    return { bars, ghost, ticks };
  });
  const whenChip = $derived.by(() => {
    if (!parsed) return null;
    if (slot) return `${formatDateKey(slot.date, { weekday: 'short' })} ${timeLabel(slot.time)}`;
    if (parsed.dueDate || parsed.dueTime) {
      // within the coming week the weekday is enough ("Sun 6:00 pm"); further out it carries the date
      const d = parsed.dueDate, n = d ? diffDays(today, d as DateKey) : 0;
      const dl = !d || n === 0 ? 'Today' : n > 0 && n < 7 ? formatDateKey(d, { weekday: 'short' }) : formatDateKey(d, { weekday: 'short', day: 'numeric' });
      return `${dl}${parsed.dueTime ? ' ' + timeLabel(parsed.dueTime) : ''}`;
    }
    return null;
  });

  async function add() {
    const p = parsed;
    if (!p?.title || busy) return;
    busy = true;
    try { if (await saveLine(p, kind, today)) { text = ''; override = null; onrun?.(); } } finally { busy = false; }
  }
  function edit() {
    const title = parsed?.title ?? text.trim();
    onrun?.();
    openQuick(kind, { draft: { title } });
  }
  const tiles = $derived(enabledQuickActions(true).slice(0, 12));
  // inside "Create" the verb is implied: "New reminder" → "Reminder", "Add task" → "Task", "Log workout" → "Workout"
  // (it also keeps the tile from sharing a name with the primary "Add task" button)
  const short = (l: string) => { const t = l.replace(/^(New|Add|Log) /, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  // the accent, darkened just enough for the white label on the primary button (≥ 4.5:1 on its lighter top)
  const acc = $derived.by(() => { void app.settings?.theme; return safeInk('var(--accent)', 5.8); });
</script>

<div class="gc" style="--acc:{acc}">
  <div class="well" class:typing>
    <CaptureInput bind:value={text} autofocus onsubmit={() => void add()} label="What do you want to add?" placeholder="Try “Call mum 6pm !high”" />
    {#if typing && parsed}
      <div class="chips" aria-live="polite">
        <button type="button" class="chip" style="--c:var(--mod-tasks)" onclick={() => (override = kind === 'task' ? 'reminder' : 'task')} aria-label="Type: {kind === 'task' ? 'Task' : 'Reminder'}. Switch to {kind === 'task' ? 'reminder' : 'task'}">
          {#if kind === 'reminder'}<Bell size={14} aria-hidden="true" />Reminder{:else}<SquareCheckBig size={14} aria-hidden="true" />Task{/if}
        </button>
        {#if whenChip}<span class="chip num" style="--c:var(--mod-tasks)"><Clock size={14} aria-hidden="true" />{whenChip}</span>{/if}
        {#if person}<span class="chip" style="--c:var(--mod-goals)"><User size={14} aria-hidden="true" />{person}</span>{/if}
        {#if parsed.priority}<span class="chip" style="--c:var(--accent)"><Flag size={14} aria-hidden="true" />{PRIO[parsed.priority]}</span>{/if}
        {#if parsed.estimate}<span class="chip num" style="--c:var(--mod-insights)"><Hourglass size={14} aria-hidden="true" />{durLabel(parsed.estimate)}</span>{/if}
      </div>
      <div class="lands">
        <div class="mini" bind:clientWidth={MW} aria-hidden="true">
          <div class="mtrack">
            {#each mini.ticks as t, i (i)}<i class="tk" class:lab={!!t.label} style="left:{t.x}px"></i>{/each}
            {#each mini.bars as b (b.id)}<i class="mb" style="left:{b.x}px;width:{b.w}px;--c:{b.c};--cs:{safeInk(b.c)}"></i>{/each}
            {#if mini.ghost}<i class="mb ghost" style="left:{mini.ghost.x}px;width:{mini.ghost.w}px"></i>{/if}
          </div>
          {#each mini.ticks as t, i (i)}{#if t.label}<span class="hl num" style="left:{t.x}px">{t.label}</span>{/if}{/each}
        </div>
        <p>Lands <b>{lands.day}</b>{lands.at}, {lands.rest}.</p>
        <div class="acts">
          <button type="button" class="edit" onclick={edit}>Edit</button>
          <button type="button" class="add" disabled={!parsed.title || busy} onclick={() => void add()}><CornerDownLeft size={16} aria-hidden="true" />Add {kind}</button>
        </div>
      </div>
    {/if}
  </div>

  <section class="start" class:row={typing} aria-labelledby="gc-start">
    <h3 id="gc-start">{typing ? 'Or start something' : 'Start something'}</h3>
    <div class="tiles">
      {#each tiles as a (a.id)}
        <button type="button" class="tile" style="--c:{a.color}" onclick={() => { onrun?.(); a.run(); }}>
          <span class="gi" aria-hidden="true"><i class="back"></i><i class="front"><a.icon size={22} /></i></span>
          <span class="tl">{short(a.label)}</span>
        </button>
      {/each}
    </div>
  </section>
</div>

<style>
  .gc { display: grid; gap: 18px; }
  .well { border-radius: 24px; padding: 6px 16px; background: rgba(14, 21, 48, .04); box-shadow: inset 0 0 0 .5px var(--border-strong); --ci-size: 20px; --ci-h: 48px; --ci-weight: 500;
    transition: background var(--t-fast, 160ms) ease, box-shadow var(--t-fast, 160ms) ease; }
  /* focused: the well lifts into a white glass card — a neutral ink rim (≥ 3:1 on the sheet), never an accent
     "error" outline */
  .well:focus-within { background: linear-gradient(180deg, #fff, rgba(255, 255, 255, .9));
    box-shadow: inset 0 1px 0 #fff, inset 0 0 0 1.25px rgba(14, 21, 48, .46), 0 0 0 4px rgba(14, 21, 48, .05), 0 14px 30px -18px rgba(14, 21, 48, .32); }
  .well.typing { padding-bottom: 14px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .chip { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 11px 0 9px; border-radius: 15px; font: inherit; font-size: 13px; font-weight: 600; border: 0;
    color: color-mix(in srgb, var(--c) 68%, #000); background: color-mix(in srgb, var(--c) 10%, #fff); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 26%, transparent), inset 0 1px 0 #fff; }
  button.chip { cursor: pointer; }
  button.chip:hover { background: color-mix(in srgb, var(--c) 16%, #fff); }
  .lands { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }
  .mini { grid-column: 1 / -1; position: relative; height: 48px;
    -webkit-mask: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent); mask: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent); }
  .mtrack { position: absolute; left: 0; right: 0; top: 0; height: 30px; border-radius: 15px; background: rgba(14, 21, 48, .045); box-shadow: inset 0 1px 2px rgba(14, 21, 48, .08), inset 0 0 0 .5px var(--border); }
  .tk { position: absolute; top: 11px; bottom: 11px; width: 1px; background: rgba(14, 21, 48, .12); }
  .tk.lab { top: 7px; bottom: 7px; background: rgba(14, 21, 48, .2); }
  .hl { position: absolute; top: 34px; transform: translateX(-50%); font: 500 10.5px/1 var(--font-mono, ui-monospace, monospace); color: var(--text-3); white-space: nowrap; }
  .mb { position: absolute; top: 4px; height: 22px; border-radius: 11px; background: linear-gradient(180deg, color-mix(in srgb, var(--cs) 80%, #fff), var(--cs)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .5), 0 4px 8px -4px var(--c); }
  .mb.ghost { background: color-mix(in srgb, var(--accent) 7%, rgba(255, 255, 255, .9)); box-shadow: none; outline: 1.5px dashed color-mix(in srgb, var(--accent) 80%, #000); outline-offset: -1.5px; animation: breathe 1.6s ease-in-out infinite; }
  .lands p b { color: var(--text); font-weight: 650; }
  @keyframes breathe { 50% { box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 18%, transparent); } }
  .lands p { font-size: 14px; color: var(--text-2); line-height: 1.35; }
  .acts { display: flex; gap: 6px; align-items: center; }
  .edit { height: 40px; padding: 0 12px; border: 0; background: none; color: var(--text-2); font: inherit; font-weight: 600; cursor: pointer; border-radius: 20px; }
  .edit:hover { color: var(--text); }
  .add { display: inline-flex; align-items: center; gap: 6px; height: 44px; padding: 0 18px 0 14px; border-radius: 22px; border: 0; cursor: pointer; font: inherit; font-weight: 650; font-size: 15px; color: #fff; text-transform: none;
    background: radial-gradient(120% 90% at 30% 0%, rgba(255, 255, 255, .26), rgba(255, 255, 255, 0) 55%), linear-gradient(180deg, color-mix(in srgb, var(--acc) 90%, #fff), var(--acc) 60%, color-mix(in srgb, var(--acc) 88%, #000));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), 0 0 0 .5px color-mix(in srgb, var(--acc) 70%, #000), 0 10px 22px -8px color-mix(in srgb, var(--accent) 70%, transparent); text-shadow: 0 1px 2px rgba(0, 0, 0, .2); }
  .add:disabled { opacity: .5; cursor: default; }

  .start h3 { font-size: 13px; font-weight: 600; color: var(--text-3); margin: 0 4px 10px; font-family: inherit; letter-spacing: 0; }
  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 6px; }
  .start.row .tiles { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 84px; overflow-x: auto; scrollbar-width: none; padding-bottom: 4px; scroll-snap-type: x proximity; }
  .start.row .tiles::-webkit-scrollbar { display: none; }
  .start.row .tiles { -webkit-mask: linear-gradient(90deg, #000 calc(100% - 40px), transparent); mask: linear-gradient(90deg, #000 calc(100% - 40px), transparent); padding-right: 32px; }
  .tile { display: flex; flex-direction: column; align-items: center; gap: 8px; border: 0; background: none; padding: 4px 0; cursor: pointer; font: inherit; font-size: 13px; font-weight: 600; color: var(--text-2); text-align: center; border-radius: 16px; scroll-snap-align: start; min-width: 0; }
  .tl { line-height: 1.2; max-width: 100%; overflow-wrap: anywhere; }
  .tile:hover { color: var(--text); }
  /* layered glass icon: a frosted plate floating over a tilted coloured plate */
  .gi { position: relative; width: 62px; height: 60px; flex: none; transition: transform var(--t-fast, 160ms) var(--spring, ease); }
  .tile:hover .gi { transform: translateY(-2px); }
  .tile:active .gi { transform: scale(.94); }
  .gi .back { position: absolute; left: 1px; top: 3px; width: 42px; height: 42px; border-radius: 14px; transform: rotate(-8deg);
    background: linear-gradient(150deg, color-mix(in srgb, var(--c) 62%, #fff), var(--c) 70%); box-shadow: 0 8px 16px -6px color-mix(in srgb, var(--c) 70%, transparent); }
  .gi .front { position: absolute; right: 2px; bottom: 2px; width: 46px; height: 46px; border-radius: 15px; display: grid; place-items: center; color: color-mix(in srgb, var(--c) 72%, #000);
    background: linear-gradient(150deg, rgba(255, 255, 255, .74), rgba(255, 255, 255, .36)); -webkit-backdrop-filter: blur(5px) saturate(1.8); backdrop-filter: blur(5px) saturate(1.8);
    box-shadow: inset 1.2px 1.2px 0 rgba(255, 255, 255, .95), inset -1px -1px 0 rgba(255, 255, 255, .5), 0 0 0 .5px rgba(14, 21, 48, .12), 0 6px 14px -6px rgba(14, 21, 48, .28); }
  @media (max-width: 420px) { .tiles { gap: 12px 2px; } .gi { transform: scale(.92); } }
  /* phone: the landing line gets the full width; Edit + a full-width primary button below it */
  @media (max-width: 519px) {
    .well { padding: 6px 14px; }
    .chips { gap: 4px; }
    .chip { height: 28px; padding: 0 8px 0 6px; gap: 3px; font-size: 12.5px; letter-spacing: -.01em; }
    .lands { grid-template-columns: minmax(0, 1fr); }
    .acts { gap: 8px; }
    .add { flex: 1; justify-content: center; }
  }
  @media (prefers-reduced-motion: reduce) { .mb.ghost { animation: none; } }
  @media (prefers-reduced-transparency: reduce) { .gi .front { background: #fff; -webkit-backdrop-filter: none; backdrop-filter: none; } }
  :global([data-reduce-transparency='true']) .gi .front { background: #fff; -webkit-backdrop-filter: none; backdrop-filter: none; }
</style>
