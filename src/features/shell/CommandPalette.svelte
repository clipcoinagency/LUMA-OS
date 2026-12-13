<script lang="ts">
  // "Jump to anything": pages, quick actions and live search across your own tasks, goals, habits and
  // notes. Keyboard first (Ctrl/Cmd+K, arrows, Enter, Esc) but fully tappable. Glass overlay.
  import { tick } from 'svelte';
  import type { Component } from 'svelte';
  import { Search, Home as HomeIcon, Settings as SettingsIcon, Palette, CornerDownLeft } from './paletteIcons';
  import { palette } from '../../lib/palette.svelte';
  import { reset } from '../../lib/reset.svelte';
  import { app } from '../../lib/app.svelte';
  import { router } from '../../lib/router.svelte';
  import { navGroups } from '../../lib/nav';
  import { QUICK_ACTIONS } from '../quick/actions';
  import { listTasks } from '../../lib/domain/tasks';
  import { listGoals } from '../../lib/domain/goals';
  import { listHabits } from '../../lib/domain/habits';
  import { getAll } from '../../lib/db/idb';
  import { CheckSquare, Target, Repeat, NotebookPen, RefreshCcw } from '@lucide/svelte';
  import { themeName, nextTheme } from '../../lib/theme';
  import { shortcuts } from '../../lib/shortcuts.svelte';
  import { Keyboard, CalendarClock } from '@lucide/svelte';
  import { openPlanDay } from '../dashboard/plan.svelte';
  import { openTriage } from '../modules/tasks/triage.svelte';
  import { ListChecks, BellRing } from '@lucide/svelte';
  import { openQuick } from '../quick/quick.svelte';
  import { listReminders } from '../../lib/domain/reminders';
  import { listRoutines } from '../../lib/domain/routines';
  import { openRunner } from '../routines/runner.svelte';
  import { ListOrdered, CalendarRange, Compass } from '@lucide/svelte';
  import { openLabs } from '../labs/entry.svelte';
  import { openWordOfYear } from '../year/yearUi.svelte';
  import { playDialogEnter, playDialogExit } from '../../lib/ui/modalfx';
  import { isGlass } from '../../lib/motion';

  interface Cmd { id: string; label: string; hint: string; icon: Component; color: string; run: () => void }

  let dlg: HTMLDialogElement | undefined = $state();
  let input: HTMLInputElement | undefined = $state();
  let q = $state('');
  let active = $state(0);
  let found = $state<Cmd[]>([]);
  let seq = 0;

  const go = (r: Parameters<typeof router.go>[0]) => () => router.go(r);

  const base = $derived.by((): Cmd[] => {
    const ws = app.workspace;
    if (!ws) return [];
    const out: Cmd[] = [{ id: 'p-home', label: 'Home', hint: 'Page', icon: HomeIcon, color: 'var(--accent)', run: go({ name: 'dashboard' }) }];
    for (const g of navGroups(ws, true)) for (const it of g.items) out.push({ id: `p-${it.id}`, label: it.label, hint: `${g.label} · page`, icon: it.icon, color: it.color, run: go(it.route) });
    out.push({ id: 'p-settings', label: 'Settings', hint: 'Page', icon: SettingsIcon, color: 'var(--text-2)', run: go({ name: 'settings' }) });
    for (const a of QUICK_ACTIONS) if (a.module === null || ws.enabledModules.includes(a.module)) out.push({ id: `a-${a.id}`, label: a.label, hint: 'Create', icon: a.icon, color: a.color, run: a.run });
    out.push({ id: 'a-reset', label: 'Start Weekly Reset', hint: 'Reflect', icon: RefreshCcw, color: 'var(--mod-reset)', run: () => void reset.begin() });
    out.push({
      id: 'a-theme', label: `Switch to ${themeName(nextTheme(app.settings?.theme ?? 'soft'))} theme`, hint: 'Appearance', icon: Palette, color: 'var(--accent-2)',
      run: () => void app.updateSettings({ theme: nextTheme(app.settings?.theme ?? 'soft') }),
    });
    if (ws.enabledModules.includes('tasks')) out.push({ id: 'a-plan', label: 'Plan my day', hint: 'Plan', icon: CalendarClock, color: 'var(--mod-tasks)', run: openPlanDay });
    if (ws.enabledModules.includes('tasks')) out.push({ id: 'a-triage', label: 'Triage tasks', hint: 'Plan', icon: ListChecks, color: 'var(--mod-tasks)', run: openTriage });
    out.push({ id: 'a-word', label: 'Set your word of the year', hint: 'Your year', icon: CalendarRange, color: 'var(--mod-goals)', run: openWordOfYear });
    out.push({ id: 'a-keys', label: 'Keyboard shortcuts', hint: 'Help', icon: Keyboard, color: 'var(--text-2)', run: () => { shortcuts.open = true; } });
    // after a-keys, so the 14 rows shown on an empty search are unchanged; found by typing "meridian" or "labs"
    out.push({ id: 'p-labs', label: 'Meridian · preview (Labs)', hint: 'Preview', icon: Compass, color: 'var(--text-2)', run: openLabs });
    return out;
  });

  const score = (label: string, terms: string[]): number => {
    const l = label.toLowerCase();
    let s = 0;
    for (const t of terms) {
      const i = l.indexOf(t);
      if (i === -1) return -1;
      s += i === 0 ? 3 : l[i - 1] === ' ' ? 2 : 1;
    }
    return s;
  };

  const results = $derived.by((): Cmd[] => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return base.slice(0, 14);
    const ranked = base.map((c) => ({ c, s: score(c.label, terms) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.c);
    return [...ranked, ...found].slice(0, 14);
  });

  // search the user's own data (lazily, only while typing)
  $effect(() => {
    const term = q.trim().toLowerCase();
    const mine = ++seq;
    if (!palette.open || term.length < 2) { found = []; return; }
    void (async () => {
      const ws = app.workspace;
      if (!ws) return;
      const terms = term.split(/\s+/);
      const hit = (s: string) => terms.every((t) => s.toLowerCase().includes(t));
      const out: Cmd[] = [];
      if (ws.enabledModules.includes('tasks')) for (const t of (await listTasks()).filter((x) => hit(x.title)).slice(0, 4)) out.push({ id: `t-${t.id}`, label: t.title, hint: t.done ? 'Task · done' : 'Task', icon: CheckSquare, color: 'var(--mod-tasks)', run: go({ name: 'module', module: 'tasks' }) });
      if (ws.enabledModules.includes('goals')) for (const g of (await listGoals()).filter((x) => hit(x.title)).slice(0, 3)) out.push({ id: `g-${g.id}`, label: g.title, hint: 'Goal', icon: Target, color: 'var(--mod-goals)', run: go({ name: 'module', module: 'goals' }) });
      if (ws.enabledModules.includes('habits')) for (const h of (await listHabits()).filter((x) => hit(x.name)).slice(0, 3)) out.push({ id: `h-${h.id}`, label: h.name, hint: 'Habit', icon: Repeat, color: 'var(--mod-habits)', run: go({ name: 'module', module: 'habits' }) });
      if (ws.enabledModules.includes('notes')) for (const n of (await getAll('notes')).filter((x) => hit(x.title || x.content.slice(0, 60))).slice(0, 3)) out.push({ id: `n-${n.id}`, label: n.title || n.content.slice(0, 60), hint: 'Note', icon: NotebookPen, color: 'var(--mod-notes)', run: go({ name: 'module', module: 'notes' }) });
      for (const r of (await listReminders()).filter((x) => hit(x.title)).slice(0, 3)) out.push({ id: `r-${r.id}`, label: r.title, hint: r.done && r.repeat === 'none' ? 'Reminder · done' : 'Reminder', icon: BellRing, color: 'var(--mod-reset)', run: () => openQuick('reminder', { reminder: r }) });
      for (const r of (await listRoutines()).filter((x) => hit(x.name)).slice(0, 3)) out.push({ id: `rt-${r.id}`, label: r.name, hint: 'Routine · start', icon: ListOrdered, color: 'var(--mod-focus)', run: () => openRunner(r.id) });
      if (mine === seq) found = out;
    })();
  });

  $effect(() => { void q; active = 0; });

  $effect(() => {
    if (!dlg) return;
    if (palette.open && !dlg.open) {
      q = '';
      found = [];
      dlg.showModal();
      playDialogEnter(dlg, ':scope > .panel');   // Glass only: grows out of the search button
      void tick().then(() => input?.focus());
    } else if (!palette.open && dlg.open) {
      if (isGlass()) playDialogExit(dlg, ':scope > .panel');
      dlg.close();
    }
  });

  function choose(c: Cmd | undefined) {
    if (!c) return;
    palette.hide();
    // let the dialog close first so a form opened by the action isn't stacked under it
    queueMicrotask(() => c.run());
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(results.length - 1, active + 1); scrollActive(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); scrollActive(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); }
  }
  function scrollActive() { void tick().then(() => document.getElementById(`cmd-${active}`)?.scrollIntoView({ block: 'nearest' })); }

  function globalKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (app.workspace?.onboarded) palette.toggle(); }
  }
</script>

<svelte:window onkeydown={globalKey} />

<dialog bind:this={dlg} class="pal" aria-label="Command palette" oncancel={(e) => { e.preventDefault(); palette.hide(); }}
  onclick={(e) => { if (e.target === dlg) palette.hide(); }}>
  <div class="panel glass-strong">
    <div class="search">
      <Search size={18} aria-hidden="true" />
      <input bind:this={input} bind:value={q} onkeydown={onkey} placeholder="Search or jump to…" role="combobox" aria-expanded="true"
        aria-controls="cmd-list" aria-activedescendant={results.length ? `cmd-${active}` : undefined} aria-label="Search or jump to" autocomplete="off" spellcheck="false" />
      <kbd>Esc</kbd>
    </div>
    <ul id="cmd-list" role="listbox" aria-label="Results">
      {#each results as c, i (c.id)}
        <li id="cmd-{i}" role="option" aria-selected={i === active} class:on={i === active} style="--c:{c.color}"
          onpointermove={() => (active = i)} onclick={() => choose(c)} onkeydown={() => {}}>
          <span class="ico" aria-hidden="true"><c.icon size={17} /></span>
          <span class="lbl">{c.label}</span>
          <span class="hint">{c.hint}</span>
          {#if i === active}<CornerDownLeft size={14} aria-hidden="true" />{/if}
        </li>
      {:else}
        <li class="none" role="presentation">Nothing found for “{q}”.</li>
      {/each}
    </ul>
  </div>
</dialog>

<style>
  dialog.pal { padding: 0; border: 0; background: transparent; color: var(--text); width: min(620px, calc(100vw - 24px)); max-width: none; margin: 12vh auto auto; overflow: visible; }
  dialog.pal::backdrop { background: var(--scrim); backdrop-filter: blur(5px); animation: fade var(--dur) var(--ease-out); }
  .panel { border-radius: var(--radius-xl); overflow: hidden; animation: pop var(--dur-slow) var(--ease-glide); }
  .search { display: flex; align-items: center; gap: var(--space-3); padding: 0 var(--space-4); height: 56px; border-bottom: 1px solid var(--glass-edge); color: var(--text-2); }
  input { flex: 1; min-width: 0; height: 100%; background: none; border: 0; outline: none; font-size: var(--text-md); color: var(--text); }
  input::placeholder { color: var(--text-3); }
  kbd { font: 600 11px var(--font-body); padding: 3px 7px; border-radius: 6px; border: 1px solid var(--border-strong); color: var(--text-3); }
  ul { list-style: none; margin: 0; padding: var(--space-2); max-height: min(52vh, 440px); overflow: auto; }
  li { display: flex; align-items: center; gap: var(--space-3); min-height: 46px; padding: 0 var(--space-3); border-radius: var(--radius-sm); cursor: pointer; color: var(--text-2); }
  li.on { background: color-mix(in srgb, var(--c) 13%, transparent); color: var(--text); }
  .ico { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); flex: none; }
  .lbl { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hint { font-size: var(--text-xs); color: var(--text-3); white-space: nowrap; }
  .none { color: var(--text-3); justify-content: center; cursor: default; }
  @keyframes pop { from { opacity: 0; transform: translateY(-8px) scale(.975); } }
  @keyframes fade { from { opacity: 0; } }

  /* ---- Glass: a floating Regular-glass panel over a white veil; the current row is a white pill with a rim ---- */
  :global(:root[data-style='glass']) dialog.pal::backdrop { background: rgba(245, 246, 249, .46); -webkit-backdrop-filter: none; backdrop-filter: none; animation: fade 240ms var(--ease-out); }
  :global(:root[data-style='glass'].lens-xl) dialog.pal::backdrop { background: rgba(255, 255, 255, .35); -webkit-backdrop-filter: blur(8px) saturate(1.15); backdrop-filter: blur(8px) saturate(1.15); }
  :global(:root[data-style='glass']) dialog.pal::after {
    content: ''; position: absolute; inset: 0; border-radius: 28px; padding: 1.2px; pointer-events: none;
    background: var(--rim, linear-gradient(135deg, #fff, rgba(255, 255, 255, .25) 22%, rgba(255, 255, 255, .08) 50%, rgba(255, 255, 255, .3) 78%, rgba(255, 255, 255, .95)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask-composite: exclude;
  }
  :global(:root[data-style='glass']) .panel {
    border: 0; border-radius: 28px; padding: 8px; animation: none;
    background: linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .84), rgba(255, 255, 255, .66)) rgba(255, 255, 255, .12);
    box-shadow:
      var(--g-inner, inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff),
      var(--hairline-out, 0 0 0 .5px rgba(14, 21, 48, .1)), 0 30px 80px -24px rgba(14, 21, 48, .3), 0 8px 20px -10px rgba(14, 21, 48, .12);
    -webkit-backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9)); backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9));
  }
  /* the query sits in a paper well (no divider under it) */
  :global(:root[data-style='glass']) .search {
    height: 52px; margin-bottom: 6px; border: 0; border-radius: 20px; color: var(--text-3);
    background: rgba(14, 21, 48, .04); box-shadow: inset 0 0 0 .5px var(--border-strong);
  }
  :global(:root[data-style='glass']) .search:focus-within { background: #fff; }
  :global(:root[data-style='glass']) input { font-size: 17px; letter-spacing: -0.015em; }
  :global(:root[data-style='glass']) input:focus-visible { box-shadow: none; outline: none; }
  :global(:root[data-style='glass']) kbd { font-family: var(--font-mono, ui-monospace, monospace); font-weight: 500; border: 0; background: rgba(14, 21, 48, .05); box-shadow: inset 0 0 0 .5px var(--border-strong); }
  :global(:root[data-style='glass']) ul { padding: 2px; }
  :global(:root[data-style='glass']) li { position: relative; min-height: 44px; border-radius: 22px; color: var(--text-2); font-weight: 500; }
  :global(:root[data-style='glass']) li.on {
    color: var(--text);
    background: linear-gradient(180deg, #fff, rgba(255, 255, 255, .82));
    box-shadow: inset 0 1px 0 #fff, inset 0 -1px 1px rgba(255, 255, 255, .6), 0 0 0 .5px rgba(14, 21, 48, .1), 0 4px 12px -4px rgba(14, 21, 48, .16);
  }
  :global(:root[data-style='glass']) .ico { width: 28px; height: 28px; border-radius: 50%; color: color-mix(in oklab, var(--c) 80%, #000); background: color-mix(in srgb, var(--c) 11%, transparent); }
  :global(:root[data-style='glass']) .lbl { font-weight: 550; }
  :global(:root[data-style='glass']) .hint { color: var(--text-3); }
  @media (prefers-reduced-transparency: reduce) {
    :global(:root[data-style='glass']) .panel { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .panel { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  @media (prefers-contrast: more) {
    :global(:root[data-style='glass']) .panel { box-shadow: 0 0 0 1px var(--border-strong), 0 30px 80px -24px rgba(14, 21, 48, .3); }
    :global(:root[data-style='glass']) dialog.pal::after { display: none; }
  }

  /* ---- Almanac: an index card — ink border, offset shadow, typewriter hints, a vermilion cursor bar ---- */
  :global(:root[data-style='almanac']) dialog.pal::backdrop { backdrop-filter: none; }
  :global(:root[data-style='almanac']) .panel { border: 1px solid var(--text); border-radius: var(--radius-lg); background: var(--surface); box-shadow: 7px 7px 0 color-mix(in srgb, var(--text) 88%, transparent); }
  :global(:root[data-style='almanac']) .search { border-bottom: 1px solid var(--text); }
  :global(:root[data-style='almanac']) input:focus-visible { box-shadow: none; }
  :global(:root[data-style='almanac']) input { font-family: var(--font-display); font-size: 20px; font-style: italic; }
  :global(:root[data-style='almanac']) kbd { font-family: var(--font-mono); font-weight: 500; border-radius: 3px; }
  :global(:root[data-style='almanac']) li { border-radius: 0; }
  :global(:root[data-style='almanac']) li.on { background: var(--surface-2); box-shadow: inset 3px 0 0 var(--accent); }
  :global(:root[data-style='almanac']) .ico { background: none; border-radius: 0; }
  :global(:root[data-style='almanac']) .lbl { font-weight: 500; }
  :global(:root[data-style='almanac']) .hint { font-family: var(--font-mono); font-size: 10px; letter-spacing: .08em; text-transform: uppercase; }
</style>
