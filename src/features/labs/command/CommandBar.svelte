<script lang="ts">
  // The command bar (DESIGN §5.22). Props are FINAL (CONTRACTS.md); LabsApp renders it inside .lb-root and it
  // portals into #lb-layer. Ctrl/⌘ K (any) · N (add) · / (search) · G then a key (go to a date).
  //  - Input row: the line is parsed on every keystroke and its tokens are underlined in place (TokenField).
  //  - Parse row: Becomes · Amount · Repeats · Next · Area. Consequence line: what the day becomes with a timed item.
  //  - Results (commands.ts): Create · Instead (Tab) · Go to · Lens · Open · Run · Not in preview (disabled).
  //    ↑/↓ move, Enter runs, Tab jumps to the "Instead" row, Esc closes. Keyboard only, no pointer needed.
  //  - While a timed line is open on the Line, its landing is previewed in the day column (labsDnd, like a drag).
  // Writes: Create runs the two allowed Life OS writes (meridian.addTask) or Meridian-only writes (Shelf, placement,
  // energy, sleep). Everything else navigates or toggles Meridian UI.
  import { untrack } from 'svelte';
  import { router } from '../../../lib/router.svelte';
  import type { DateKey } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { exitLabs } from '../entry.svelte';
  import { labsDnd } from '../dnd.svelte';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import { portal } from '../ui/portal';
  import LbKey from '../ui/LbKey.svelte';
  import LbReflow from '../ui/LbReflow.svelte';
  import LbLiquid from '../ui/LbLiquid.svelte';
  import { fmtDayShort, fmtDur, fmtRange, hm, weekdayShort } from '../logic/time';
  import type { ParseResult } from '../logic/parse';
  import { toggleTimer } from '../timer/control.svelte';
  import { rowsNow } from '../shelf/place.svelte';
  import { shelfUi } from '../shelf/ui.svelte';
  import TokenField from './TokenField.svelte';
  import { addedMinutes, buildResults, consequence, firstEnabled, parseFacts, type CmdAction, type CmdRow, type CmdMode } from './commands';

  const props: { open: boolean; mode: CmdMode; onclose: () => void } = $props();

  let text = $state('');
  let sel = $state(0);
  let inputEl: HTMLInputElement | undefined = $state();
  let panel: HTMLDivElement | undefined = $state();
  let restore: HTMLElement | null = null;

  // each opening starts empty, focused, with the first row selected; closing gives focus back
  $effect(() => {
    if (!props.open) return;
    untrack(() => { text = ''; sel = 0; restore = document.activeElement as HTMLElement | null; });
    queueMicrotask(() => inputEl?.focus());
    const off = labsKeys.register([{ key: 'Escape', allowInInput: true, run: () => props.onclose() }]);
    return () => {
      off();
      const r = restore; restore = null;
      if (r && r.isConnected && (!document.activeElement || document.activeElement === document.body || panel?.contains(document.activeElement))) queueMicrotask(() => r.focus());
    };
  });
  // Ctrl K / N / / while open switches the mode: keep the text, refocus
  $effect(() => { void props.mode; if (props.open) queueMicrotask(() => inputEl?.focus()); });

  const ctx = $derived({
    today: meridian.today, nowMin: meridian.nowMin, items: meridian.life?.items ?? [],
    shelf: props.open ? rowsNow().map((r) => ({ id: r.id, title: r.title, durationMin: r.durationMin })) : [],
    sampleLoaded: meridian.sampleLoaded, timerRunning: !!meridian.runningTimer, shelfShown: meridian.sidePanel === 'shelf',
  });
  const res = $derived(props.open ? buildResults(text, props.mode, ctx) : { parse: null, rows: [] as CmdRow[], pick: 0, boundary: false });
  const rows = $derived(res.rows);
  const parse = $derived(res.parse);
  const facts = $derived(parse ? parseFacts(parse) : null);
  const cons = $derived(parse?.date ? consequence(parse, meridian.day(parse.date).capacity, meridian.today) : null);
  // the day before this line lands (the liquid) and after it (the faint planned share behind it)
  const consBefore = $derived(cons && parse && cons.capacityMin > 0 ? Math.max(0, cons.plannedMin - addedMinutes(parse)) / cons.capacityMin : 0);
  $effect(() => { void rows; sel = untrack(() => res.pick); });
  // make sure a typed date's day is loaded (so the consequence line is right for next month too)
  $effect(() => { const d = parse?.date; if (d) void meridian.ensureRange(d, d); });

  // preview landing on the Line while a timed line is typed (add / any), like a drag (§5.22)
  $effect(() => {
    const p = parse;
    if (!props.open || meridian.page !== 'line' || !p || !p.date || p.start === null || (props.mode !== 'add' && props.mode !== 'any')) return;
    if (p.becomes === 'energy' || p.becomes === 'sleep' || !p.title) return;
    if (untrack(() => labsDnd.active && labsDnd.active.kind === 'item')) return;
    const end = p.end ?? p.start + addedMinutes(p);
    const over = consequence(p, untrack(() => meridian.day(p.date!).capacity), meridian.today);
    labsDnd.active = { kind: 'shelf', shelfId: '__cmd-preview', title: p.title, area: p.area ?? 'work', durationMin: end - p.start };
    labsDnd.hint = { kind: 'time', date: p.date, start: p.start, end, over: !!over && over.overMin > 0 };
    labsDnd.overId = `day:${p.date}`;
    return () => { if (labsDnd.active?.kind === 'shelf' && labsDnd.active.shelfId === '__cmd-preview') labsDnd.cancel(); };
  });

  const PH: Record<CmdMode, string> = {
    any: 'Search, add or go to a date…',
    add: 'Add · "call Mum sat 6pm 20m", "rent $1250 on the 1st monthly"',
    search: 'Search the Line and the Shelf…',
    go: 'Go to a date · "tue", "20 dec", "next week", "in 3 days"',
  };
  const MODE_TAG: Record<CmdMode, string> = { any: '', add: 'Add', search: 'Search', go: 'Go to' };

  function move(d: 1 | -1) {
    if (!rows.length) return;
    let i = sel;
    for (let k = 0; k < rows.length; k++) {
      i = (i + d + rows.length) % rows.length;
      if (!rows[i]!.disabled) break;
    }
    sel = i;
    queueMicrotask(() => panel?.querySelector(`#lb-cmd-opt-${i}`)?.scrollIntoView({ block: 'nearest' }));
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); move(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void run(rows[sel]); }
    else if (e.key === 'Tab' && !e.shiftKey && rows.some((r) => r.id === 'instead')) {
      e.preventDefault(); e.stopPropagation();
      const i = rows.findIndex((r) => r.id === 'instead');
      sel = sel === i ? firstEnabled(rows) : i;
    } else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Home' && !text) { e.preventDefault(); sel = firstEnabled(rows); }
  }

  // ---------------------------------------------------------------- running a row
  let reflowOpen = $state(false);
  let reflowAnchor: HTMLSpanElement | undefined = $state();
  const close = () => props.onclose();
  const undoLine = (id: string) => ({ label: 'Undo', run: async () => { const it = meridian.item(id); if (it) await meridian.unschedule(it); } });
  const overNote = (d: DateKey) => { const c = meridian.day(d).capacity; return c.over ? ` · ${weekdayShort(d)} is over by ${fmtDur(c.overMin)} · R Reflow` : ''; };

  async function create(a: CmdAction, p: ParseResult | null) {
    if (!p) return;
    if (a.type === 'create-task') {
      await meridian.addTask(p);
      lbToast.show(`Added to Life OS Tasks: ${p.title}${p.date ? ` · ${p.start !== null ? `${weekdayShort(p.date)} ${hm(p.start)}` : `due ${fmtDayShort(p.date)}`}` : ''}${p.repeat ? ' · set the repeat in Life OS' : ''}${p.date ? overNote(p.date) : ''}`);
    } else if (a.type === 'create-shelf') {
      const s = await meridian.addShelf(p.input, { group: 'manual' });
      if (s) lbToast.show(`On the Shelf: ${s.title}${s.durationMin ? ` · ${fmtDur(s.durationMin)}` : ''}`, { label: 'Undo', run: () => meridian.updateShelf(s.id, { dropped: true }) });
    } else if (a.type === 'create-placed' && p.date && p.start !== null) {
      const s = await meridian.addShelf(p.input, { group: 'manual' });
      if (!s) return;
      const end = p.end ?? p.start + addedMinutes(p);
      await meridian.place(s, p.date, p.start, end);
      lbToast.show(`Placed ${s.title} · ${weekdayShort(p.date)} ${fmtRange(p.start, end)}${overNote(p.date)}`, undoLine(`shelf:${s.id}`));
    } else if (a.type === 'create-energy') {
      await meridian.tapEnergy(a.level);
      lbToast.show(`Energy ${a.level} at ${hm(meridian.nowMin)}.`);
    } else if (a.type === 'create-sleep') {
      await meridian.setSleep(meridian.today, a.start, a.end);
      lbToast.show(`Slept ${fmtRange(a.start, a.end, true)}, saved in Meridian.`);
    }
  }

  async function run(r: CmdRow | undefined) {
    if (!r || r.disabled) return;
    const a = r.action;
    const p = parse;
    close();
    switch (a.type) {
      case 'create-task': case 'create-shelf': case 'create-placed': case 'create-energy': case 'create-sleep':
        await create(a, p); break;
      case 'go-date':
        if (a.page === 'line') { meridian.setAnchor(a.date); meridian.go('line', a.date); } else meridian.go('today', a.date);
        break;
      case 'go-item':
        meridian.select(a.id); meridian.setAnchor(a.date); meridian.go('line'); break;
      case 'go-shelf':
        shelfUi.focus = a.id; meridian.go('shelf'); break;
      case 'page': meridian.go(a.page); break;
      case 'zoom': meridian.setZoom(a.zoom); meridian.go('line'); break;
      case 'lens': await meridian.setPrefs({ lens: a.lens }); meridian.go('line'); break;
      case 'run': await runId(a.id); break;
      default: break;
    }
  }
  async function runId(id: Extract<CmdAction, { type: 'run' }>['id']) {
    switch (id) {
      case 'reflow': queueMicrotask(() => (reflowOpen = true)); break;
      case 'timer': if (!toggleTimer()) lbToast.show('Nothing to time: select a block on the Line, or start when one is on.'); break;
      case 'plan': await meridian.commitPlan(); lbToast.show('Plan set. Changes from now on show against it.'); break;
      case 'close': meridian.go('review'); break;
      case 'sample': await meridian.loadSample(); break;
      case 'clear-sample': await meridian.clearSample(); break;
      case 'shelf-panel': meridian.sidePanel = meridian.sidePanel === 'shelf' ? null : 'shelf'; meridian.go('line'); break;
      case 'keys': meridian.cheatOpen = true; break;
      case 'about': meridian.aboutOpen = true; break;
      case 'exit': exitLabs(); break;
      case 'finance': router.go({ name: 'module', module: 'finance' }); break;
    }
  }

  const listId = 'lb-cmd-list';
  const activeId = $derived(rows[sel] ? `lb-cmd-opt-${sel}` : null);
</script>

<!-- the Reflow popover opened from here sits where the bar was -->
<span class="lb-cmd-anchor" bind:this={reflowAnchor} aria-hidden="true"></span>
<LbReflow open={reflowOpen} date={meridian.today} anchor={reflowAnchor} onclose={() => (reflowOpen = false)} />

{#if props.open}
  <div class="lb-cmd-layer" use:portal>
    <div class="lb-cmd-scrim" aria-hidden="true" onpointerdown={close}></div>
    <div class="lb-cmd lb-iris" bind:this={panel} role="dialog" aria-modal="true" aria-label="Command bar">
      <div class="lb-cmd-in">
        <svg class="lb-cmd-prompt" width="18" height="18" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.5" /><path d="M9.5 9.5 13 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
        {#if MODE_TAG[props.mode]}<span class="lb-cmd-mode">{MODE_TAG[props.mode]}</span>{/if}
        <TokenField bind:value={text} bind:inputEl size="lg" today={meridian.today} label="Command: search, add or go to a date" placeholder={PH[props.mode]}
          onkeydown={key} combobox={{ controls: listId, active: activeId, expanded: rows.length > 0 }} />
        <button type="button" class="lb-cmd-esc" onclick={close} aria-label="Close the command bar"><span class="lb-cmd-esc-k"><LbKey keys="Esc" /></span><svg class="lb-cmd-x" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="m3 3 8 8M11 3l-8 8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" /></svg></button>
      </div>

      {#if res.boundary}
        <dl class="lb-cmd-facts" aria-label="Parsed">
          <div><dt>Becomes</dt><dd>Not in this preview</dd></div>
          <div><dt>Amount</dt><dd>—</dd></div><div><dt>Repeats</dt><dd>—</dd></div><div><dt>Next</dt><dd>—</dd></div><div class="lb-cmd-area"><dt>Area</dt><dd>—</dd></div>
        </dl>
      {:else if facts}
        <dl class="lb-cmd-facts" aria-label="Parsed">
          <div><dt>Becomes</dt><dd>{facts.becomes}</dd></div>
          <div class:lb-cmd-t-amount={facts.amount !== '—'}><dt>Amount</dt><dd class="lb-v-amount">{facts.amount}</dd></div>
          <div class:lb-cmd-t-repeat={facts.repeats !== '—'}><dt>Repeats</dt><dd class="lb-v-repeat">{facts.repeats}</dd></div>
          <div class="lb-cmd-next" class:lb-cmd-t-when={facts.next !== '—'}><dt>Next</dt><dd class="lb-v-when">{facts.next}</dd></div>
          <div class="lb-cmd-area" class:lb-cmd-t-area={facts.area !== '—'}><dt>Area</dt><dd class="lb-v-area">{facts.area}{#if facts.areaGuess}<span class="lb-cmd-guess">guessed</span>{/if}</dd></div>
        </dl>
      {/if}
      {#if cons}
        <p class="lb-cmd-cons" class:lb-cmd-over={cons.overMin > 0}>
          <span class="lb-cmd-cons-t">{cons.text}</span>
          <span class="lb-cmd-bar" aria-hidden="true"><LbLiquid value={cons.overMin > 0 ? 1 : consBefore} plan={cons.overMin > 0 ? undefined : cons.pct} over={cons.overMin > 0} thick={8} /></span>
          {#if cons.overMin > 0}<b class="lb-cmd-overby">over {fmtDur(cons.overMin)}</b>{:else}<span class="lb-cmd-left">fits · {fmtDur(cons.leftMin)} left</span>{/if}
        </p>
      {/if}

      <ul class="lb-cmd-list" id={listId} role="listbox" aria-label="Results">
        {#each rows as r, i (r.id)}
          <!-- svelte-ignore a11y_click_events_have_key_events (keys go to the combobox input: ↑/↓ + Enter via aria-activedescendant) -->
          <li id="lb-cmd-opt-{i}" role="option" aria-selected={i === sel} aria-disabled={r.disabled || undefined} class="lb-cmd-row" class:lb-cmd-on={i === sel} class:lb-cmd-off={r.disabled}
            onpointerdown={(e) => e.preventDefault()} onclick={() => { if (!r.disabled) { sel = i; void run(r); } }} onpointermove={() => { if (!r.disabled && sel !== i) sel = i; }}>
            <span class="lb-cmd-kind">{r.kind}</span>
            <span class="lb-cmd-text">{r.text}{#if r.sub}<span class="lb-cmd-sub">· {r.sub}</span>{/if}{#if r.reason}<span class="lb-cmd-why">Not in this preview · {r.reason}</span>{/if}</span>
            <span class="lb-cmd-key">{#if i === sel && !r.disabled}<LbKey keys="Enter" />{:else if r.key}<LbKey keys={r.key.split(' ')} />{/if}</span>
          </li>
        {:else}
          {#if text.trim()}<li class="lb-cmd-none" role="presentation">Nothing matches “{text.trim()}”. Try a date like “fri”, or add it with N.</li>{/if}
        {/each}
      </ul>

      <footer class="lb-cmd-foot">
        <span class="lb-cmd-legend" aria-label="What the parser reads">
          <span><u class="lb-v-when">at 7</u> time</span><span><u class="lb-v-when">tue</u> date</span><span><u class="lb-v-repeat">every mon</u> repeat</span>
          <span><u class="lb-v-area">#work</u> area</span><span><b>~</b> flexible</span><span><b>!</b> priority</span><span><u class="lb-v-amount">$</u> bill</span>
        </span>
        <span class="lb-cmd-dev">Parsed on this device</span>
      </footer>
    </div>
  </div>
{/if}

<style>
  /* glass v2 (GLASS.md §9.3, §9.5): an L3 panel (gloss + glass-3 + blur-3, radius xl, the L3 stack) with a faint iris rim,
     over a soft lilac scrim. It springs in (scale .96 → 1 with a fade) and closes instantly. The parse facts are five
     small glass tiles tinted by token type; the consequence is a liquid meter; results are inset rounded rows and the
     selected one is a white glass pill with an accent rim and glow. */
  .lb-cmd-anchor { position: fixed; top: 84px; left: 50%; width: 1px; height: 1px; pointer-events: none; }
  .lb-cmd-layer { position: fixed; inset: 0; z-index: 51; }
  .lb-cmd-scrim {
    position: absolute; inset: 0; background: var(--lb-scrim); -webkit-backdrop-filter: var(--lb-blur-scrim); backdrop-filter: var(--lb-blur-scrim);
    animation: lb-cmd-fade var(--lb-d-panel) var(--lb-ease) both;
  }
  .lb-cmd {
    position: absolute; top: 84px; left: 0; right: 0; margin: 0 auto; width: min(680px, calc(100vw - 32px));
    display: flex; flex-direction: column; max-height: calc(100dvh - 84px - 24px); overflow: hidden;
    border-radius: var(--lb-r-xl); color: var(--lb-ink); --lb-iris-o: .5;
    background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    box-shadow: var(--lb-sh-glass-3), 0 18px 48px -24px var(--lb-iris-glow);
    font: 400 13px/1.3 var(--lb-f-ui); transform-origin: 50% 0;
    animation: lb-cmd-in var(--lb-d-panel) var(--lb-ease-spring) both;
  }
  .lb-cmd-in { flex: none; display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 14px 0 20px; box-shadow: inset 0 -1px 0 var(--lb-rule-2); }
  .lb-cmd-prompt { flex: none; display: block; color: var(--lb-accent-ink); filter: drop-shadow(0 0 6px var(--lb-accent-glow)); }
  .lb-cmd-mode {
    flex: none; display: inline-flex; align-items: center; height: 26px; padding: 0 11px; border-radius: var(--lb-r-pill);
    background: var(--lb-accent-fill); color: var(--lb-on-accent); font: 600 12px/1 var(--lb-f-ui);
    box-shadow: inset 0 1px 0 var(--lb-spec), 0 4px 12px -4px var(--lb-accent-glow);
    animation: lb-cmd-pop var(--lb-d-panel) var(--lb-ease-spring) both;
  }
  .lb-cmd-esc {
    flex: none; display: grid; place-items: center; min-width: 36px; height: 30px; margin: 0; padding: 0 3px; border: 0; border-radius: var(--lb-r-pill);
    background: none; box-shadow: none; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cmd-x { display: none; color: var(--lb-ink-2); }
  .lb-cmd-esc:hover { background: var(--lb-fill-2); }
  .lb-cmd-esc:active { transform: scale(var(--lb-press)); }

  /* the parse row: five small L2 glass tiles; a tile whose value is a token carries that token's soft tint */
  .lb-cmd-facts {
    flex: none; display: grid; grid-template-columns: repeat(3, minmax(0, .8fr)) minmax(0, 1.6fr) minmax(0, .9fr); gap: 6px; margin: 12px 12px 0; padding: 0;
    animation: lb-cmd-rise var(--lb-d-panel) var(--lb-ease-out) both;
  }
  .lb-cmd-facts div {
    display: grid; gap: 3px; min-width: 0; padding: 8px 12px; border-radius: var(--lb-r-md);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-cmd-facts .lb-cmd-t-when { background: var(--lb-gloss), var(--lb-a-work-t); }
  .lb-cmd-facts .lb-cmd-t-repeat { background: var(--lb-gloss), var(--lb-a-body-t); }
  .lb-cmd-facts .lb-cmd-t-amount { background: var(--lb-gloss), var(--lb-a-money-t); }
  .lb-cmd-facts .lb-cmd-t-area { background: var(--lb-gloss), var(--lb-a-home-t); }
  .lb-cmd-facts dt { font: 500 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cmd-facts dd { margin: 0; font: 600 13px/1.25 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cmd-guess { margin-left: 4px; font-weight: 400; font-size: 11px; color: var(--lb-ink-3); }
  /* token colours (paired with the legend in the footer, §5.22) */
  .lb-v-when { color: var(--lb-a-work); text-decoration-color: var(--lb-a-work); }
  .lb-v-repeat { color: var(--lb-a-body); text-decoration-color: var(--lb-a-body); }
  .lb-v-amount { color: var(--lb-a-money); text-decoration-color: var(--lb-a-money); }
  .lb-v-area { color: var(--lb-a-home); text-decoration-color: var(--lb-a-home); }

  /* the consequence: what the day becomes, on a liquid meter (the faint liquid is the day with this line added) */
  .lb-cmd-cons { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 20px 2px; font: 500 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-cmd-cons-t { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .lb-cmd-bar { flex: 1; min-width: 60px; display: block; }
  /* course: over capacity (§1.5) — the liquid turns course (LbLiquid over) and the pill says by how much */
  .lb-cmd-overby { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: var(--lb-r-pill); background: var(--lb-course-t); color: var(--lb-course); font-weight: 650; white-space: nowrap; }
  .lb-cmd-left { color: var(--lb-ink-3); white-space: nowrap; }

  .lb-cmd-list { flex: 1 1 auto; min-height: 0; overflow: auto; margin: 0; padding: 8px; list-style: none; overscroll-behavior: contain; }
  .lb-cmd-row {
    display: grid; grid-template-columns: 88px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 42px; padding: 0 10px 0 12px;
    border-radius: var(--lb-r-md); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cmd-row:active:not(.lb-cmd-off) { transform: scale(.99); }
  .lb-cmd-kind { font: 500 11.5px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); transition: color var(--lb-d-hover) var(--lb-ease); }
  .lb-cmd-text { font: 500 14px/1.3 var(--lb-f-ui); color: var(--lb-ink); letter-spacing: -.006em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-cmd-sub { margin-left: 4px; color: var(--lb-ink-3); font-size: 12.5px; font-weight: 400; }
  .lb-cmd-why {
    display: inline-block; margin-left: 10px; padding: 2px 8px; border-radius: var(--lb-r-pill); background: var(--lb-fill-1);
    color: var(--lb-ink-3); font-size: 11px; font-weight: 500;
  }
  /* the selected row: a white glass pill with an accent rim, an accent edge and a soft accent glow */
  .lb-cmd-on {
    background: var(--lb-gloss), var(--lb-glass-thumb);
    box-shadow: var(--lb-hi-soft), inset 3px 0 0 var(--lb-accent), inset 0 0 0 1px var(--lb-accent-p), 0 6px 18px -8px var(--lb-accent-glow);
  }
  .lb-cmd-on .lb-cmd-kind { color: var(--lb-accent-ink); }
  .lb-cmd-on .lb-cmd-text { font-weight: 600; }
  .lb-cmd-off { cursor: default; }
  .lb-cmd-off .lb-cmd-text { color: var(--lb-ink-3); }
  /* a selected boundary row: not an action (Enter does nothing), so a neutral fill */
  .lb-cmd-on.lb-cmd-off { background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  .lb-cmd-key { transition: opacity var(--lb-d-hover) var(--lb-ease); }
  .lb-cmd-on.lb-cmd-off .lb-cmd-kind { color: var(--lb-ink-2); }
  .lb-cmd-on.lb-cmd-off .lb-cmd-text { color: var(--lb-ink); }
  .lb-cmd-none { padding: 14px 12px; font: 400 12.5px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-cmd-foot {
    flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; padding: 10px 20px;
    background: var(--lb-fill-1); box-shadow: inset 0 1px 0 var(--lb-rule-2); font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-cmd-dev { display: inline-flex; align-items: center; gap: 6px; }
  .lb-cmd-dev::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--lb-good); box-shadow: 0 0 6px var(--lb-good-glow); }
  .lb-cmd-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; }
  .lb-cmd-legend u { text-decoration-line: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
  .lb-cmd-legend b { color: var(--lb-ink); font-weight: 650; }

  @keyframes lb-cmd-in { from { opacity: 0; transform: translateY(-10px) scale(.96); } }
  @keyframes lb-cmd-pop { from { opacity: 0; transform: scale(.85); } }
  @keyframes lb-cmd-rise { from { opacity: 0; transform: translateY(-3px); } }
  @keyframes lb-cmd-fade { from { opacity: 0; } }

  /* phone: a full-screen glass sheet from the top; rows 48; the parse row wraps */
  @media (max-width: 767px) {
    /* a floating glass card sized to its content (not a half-empty full-screen sheet) */
    .lb-cmd {
      top: calc(8px + env(safe-area-inset-top)); width: calc(100% - 16px); height: auto; max-height: calc(100dvh - 16px - env(safe-area-inset-top)); border-radius: var(--lb-r-2xl); box-sizing: border-box;
      box-shadow: var(--lb-sh-glass-3); animation-name: lb-cmd-drop; --lb-iris-o: 0;
    }
    .lb-cmd-esc { background: var(--lb-fill-1); }
    .lb-cmd-esc-k { display: none; }
    .lb-cmd-x { display: block; }
    .lb-cmd-in { padding: 0 6px 0 16px; }
    .lb-cmd-esc { min-width: 44px; min-height: 44px; }
    .lb-cmd-facts { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 10px 10px 0; }
    .lb-cmd-facts .lb-cmd-next { grid-column: span 2; }
    .lb-cmd-facts dt { font-size: 12px; } .lb-cmd-facts dd { font-size: 14px; }
    .lb-cmd-mode, .lb-cmd-guess, .lb-cmd-why { font-size: 12px; }
    .lb-cmd-cons { flex-wrap: wrap; font-size: 13.5px; padding: 12px 16px 2px; }
    .lb-cmd-list { padding: 8px 6px; }
    .lb-cmd-row { grid-template-columns: 68px minmax(0, 1fr) auto; min-height: 48px; }
    .lb-cmd-kind { font-size: 12px; } .lb-cmd-text { font-size: 15px; white-space: normal; }
    .lb-cmd-foot { font-size: 12px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); }
    .lb-cmd-legend { display: none; }
  }
  @keyframes lb-cmd-drop { from { opacity: 0; transform: translateY(-16px); } }
</style>
