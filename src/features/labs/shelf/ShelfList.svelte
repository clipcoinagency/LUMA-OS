<script lang="ts">
  // The Shelf list (DESIGN §5.14) shared by the docked desktop panel, the tablet drawer and the phone bottom sheet:
  // head ("Shelf · 11 unplaced · 4h 05m" + the four sorts), grouped rows and the add line.
  //  - Rows are drag sources (desktop: `draggable`, phone/tablet touch: a 350 ms long-press), roving focus with ↑/↓.
  //  - Enter on a row starts keyboard placement on the Line (§8.7); Del drops it; a click opens "Place in a gap".
  //  - While a row is lifted it stays as an empty dashed slot ("Lifted · placing on Tue 17:00").
  //  - The add line uses the command-bar parser with live token underlines; Enter files to the Shelf (or places it,
  //    when the text has a time).
  import { meridian } from '../data/store.svelte';
  import { labsDnd } from '../dnd.svelte';
  import { labsKeys } from '../keys.svelte';
  import { fmtDur, hm } from '../logic/time';
  import type { ShelfSort } from '../types';
  import LbSegmented from '../ui/LbSegmented.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbPopover from '../ui/LbPopover.svelte';
  import TokenField from '../command/TokenField.svelte';
  import { arrangeShelf, durOf, gapSlots, rowSub, rowSubShort, shelfSummary, type ShelfRow } from './shelf';
  import { addLine, dropRow, isLifted, keyPlace, liftedLabel, makeTaskRow, payloadFor, placeFirst, placeShelfId, rowsNow, todayGaps } from './place.svelte';
  import { liftable } from './press';
  import { shelfUi } from './ui.svelte';

  let { variant = 'panel', head = true, sorts = true, onclose, onlift }: {
    /** panel = docked desktop · drawer = tablet overlay · phone = bottom sheet */
    variant?: 'panel' | 'drawer' | 'phone';
    /** draw the head here (the phone sheet draws it in its own fixed head) */
    head?: boolean;
    /** show the sort control (the phone sheet hides it while peeking, so the peek shows two rows) */
    sorts?: boolean;
    onclose?: () => void;
    /** a row was lifted by touch (the phone sheet collapses to its peek) */
    onlift?: () => void;
  } = $props();

  const SORTS: { value: ShelfSort; label: string }[] = [
    { value: 'fits', label: 'Fits today' }, { value: 'area', label: 'Area' }, { value: 'oldest', label: 'Oldest' }, { value: 'energy', label: 'Energy' },
  ];
  const rows = $derived(rowsNow());
  const gaps = $derived(todayGaps());
  const view = $derived(arrangeShelf(rows, meridian.prefs.shelfSort, { gaps, curve: meridian.energy.curve, wake: meridian.prefs.wakeMin, sleep: meridian.prefs.sleepMin }));
  const flat = $derived(view.groups.flatMap((g) => g.entries));
  const fitsSort = $derived(meridian.prefs.shelfSort === 'fits');

  // ---------------------------------------------------------------- roving focus
  let focusId = $state<string | null>(null);
  const tabId = $derived(flat.some((e) => e.row.id === focusId) ? focusId : flat[0]?.row.id ?? null);
  let listEl: HTMLDivElement | undefined = $state();
  function focusRow(id: string) {
    focusId = id;
    queueMicrotask(() => listEl?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus());
  }
  function rowKey(e: KeyboardEvent, r: ShelfRow) {
    const i = flat.findIndex((x) => x.row.id === r.id);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (keyPlace.row) return;
      e.preventDefault(); e.stopPropagation();
      const n = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) focusRow(n.row.id);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const n = e.key === 'Home' ? flat[0] : flat[flat.length - 1];
      if (n) focusRow(n.row.id);
    } else if (e.key === 'Enter' && !keyPlace.row) {
      e.preventDefault(); e.stopPropagation();
      // keyboard placement needs the Line's day columns; the phone sheet opens the gap list instead
      if (variant === 'phone') openMenu(r, e.currentTarget as HTMLElement);
      else keyPlace.begin(r);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !keyPlace.row) {
      e.preventDefault(); e.stopPropagation();
      const next = flat[i + 1] ?? flat[i - 1];
      void dropRow(r).then((ok) => { if (ok && next) focusRow(next.row.id); });
    }
  }
  // the placement ends when the row is placed or cancelled: give focus back to the list
  let wasPlacing: string | null = null;
  $effect(() => {
    const id = keyPlace.row?.id ?? null;
    if (wasPlacing && !id) { const back = flat.find((e) => e.row.id === wasPlacing) ?? flat[0]; if (back) focusRow(back.row.id); }
    wasPlacing = id;
  });
  $effect(() => () => keyPlace.cancel());

  // ---------------------------------------------------------------- the row menu ("Place in a gap")
  let menuRow = $state<ShelfRow | null>(null);
  let menuAnchor: HTMLElement | undefined = $state();
  function openMenu(r: ShelfRow, el: HTMLElement) {
    if (labsDnd.active) return;
    menuRow = r; menuAnchor = el;
  }
  const closeMenu = () => { menuRow = null; };
  const slots = $derived(menuRow ? gapSlots(gaps, durOf(menuRow)) : []);
  async function placeAt(start: number) {
    const r = menuRow; closeMenu();
    if (r) await placeShelfId(r.id, meridian.today, start, start + durOf(r));
  }
  async function act(fn: (r: ShelfRow) => Promise<unknown>) {
    const r = menuRow; closeMenu();
    if (r) await fn(r);
  }
  function triage(r: ShelfRow) { closeMenu(); shelfUi.focus = r.id; meridian.go('shelf'); }

  // ---------------------------------------------------------------- add line
  let addText = $state('');
  let addEl: HTMLInputElement | undefined = $state();
  let said = $state('');
  async function submitAdd() {
    const t = addText.trim();
    if (!t) return;
    const msg = await addLine(t);
    if (msg) { addText = ''; said = msg; }
  }
  function addKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); void submitAdd(); }
    else if (e.key === 'Escape' && !addText) { e.preventDefault(); addEl?.blur(); }
  }
  // N focuses the add line while the docked panel is on screen (the bar draws the N key cap)
  $effect(() => {
    if (variant !== 'panel') return;
    return labsKeys.register([{ key: 'n', label: 'Add to the Shelf', run: () => { addEl?.focus(); } }]);
  });

  // ---------------------------------------------------------------- drop target state (a block held over the Shelf)
  const blockOver = $derived(labsDnd.active?.kind === 'item' && labsDnd.overId === 'shelf');
  const tag = (r: ShelfRow) => `lb-a-${r.area}`;
</script>

<div class="lb-sl lb-sl-{variant}" class:lb-sl-over={blockOver}>
  {#if head}
    <div class="lb-sl-head">
      <div class="lb-sl-title">
        <h2 class="lb-sl-h">Shelf</h2>
        <span class="lb-sl-sum">{variant === 'phone' ? `${view.count} unplaced · ${view.fitCount} fit today` : shelfSummary(view)}</span>
        {#if onclose && variant === 'panel'}
          <button type="button" class="lb-sl-hide" onclick={onclose} title="Hide the Shelf (\)" aria-label="Hide the Shelf"><LbKey keys="\" /></button>
        {/if}
        {#if onclose && variant === 'drawer'}
          <span class="lb-sl-close"><LbButton size="touch" variant="outline" onclick={onclose} title="Close the Shelf (\ or Esc)">Close</LbButton></span>
        {/if}
      </div>
      {#if view.count > 0}
        <div class="lb-sl-sort"><LbSegmented options={SORTS} value={meridian.prefs.shelfSort} onchange={(v) => meridian.setPrefs({ shelfSort: v })} label="Sort the Shelf" size={variant === 'phone' ? 'touch' : 'md'} /></div>
      {/if}
    </div>
  {:else if view.count > 0 && sorts}
    <div class="lb-sl-sort lb-sl-sort-pad"><LbSegmented options={SORTS} value={meridian.prefs.shelfSort} onchange={(v) => meridian.setPrefs({ shelfSort: v })} label="Sort the Shelf" size="touch" /></div>
  {/if}

  {#if keyPlace.row}
    <p class="lb-sl-placing" role="status">
      <span class="lb-sl-pl-t">Placing <b>{keyPlace.row.title}</b> · {keyPlace.short}</span>
      <span class="lb-sl-pl-k"><LbKey keys={['←', '→']} /> day <LbKey keys={['↑', '↓']} /> 15m <LbKey keys="Enter" /> place <LbKey keys="Esc" /> cancel</span>
      <span class="lb-sr">{keyPlace.sentence}</span>
    </p>
  {/if}

  <div class="lb-sl-list" bind:this={listEl}>
    {#if view.count === 0}
      <p class="lb-sl-empty">The Shelf is clear.</p>
    {/if}
    {#each view.groups as g (g.id)}
      <div class="lb-sl-group" role="group" aria-label="{g.label}, {g.entries.length}">
        <p class="lb-sl-glabel" aria-hidden="true"><span>{g.label}</span><span>{g.entries.length}</span></p>
        {#each g.entries as e (e.row.id)}
          {@const r = e.row}
          {@const lifted = isLifted(r)}
          <div
            class="lb-sl-row {tag(r)}" class:lb-sl-lifted={lifted} class:lb-sl-pri={r.priority}
            role="button" tabindex={r.id === tabId ? 0 : -1} data-row={r.id}
            aria-label="{r.title}, {durOf(r) === r.durationMin ? fmtDur(durOf(r)) : 'no duration'}, {rowSub(r, meridian.today)}{fitsSort ? (e.fit ? `, fits the ${hm(e.fit.start)} gap` : ', no gap today') : ''}. Enter to place, Delete to drop"
            onfocus={() => (focusId = r.id)}
            onkeydown={(ev) => rowKey(ev, r)}
            onclick={(ev) => openMenu(r, ev.currentTarget as HTMLElement)}
            use:liftable={{ payload: () => payloadFor(r), onlift: (touch) => { if (touch) onlift?.(); if (variant === 'drawer' && touch) queueMicrotask(() => onclose?.()); } }}
          >
            <i class="lb-sl-sq" aria-hidden="true"></i>
            <span class="lb-sl-main">
              <span class="lb-sl-t">{#if r.priority}<b class="lb-sl-bang" aria-hidden="true">!</b>{/if}{r.title}</span>
              <span class="lb-sl-s">{lifted ? liftedLabel() : variant === 'phone' ? rowSubShort(r, e.fit, meridian.today) : rowSub(r, meridian.today)}</span>
            </span>
            <span class="lb-sl-d" class:lb-sl-fit={fitsSort && !!e.fit} class:lb-sl-nofit={fitsSort && !e.fit}>
              {r.durationMin ? fmtDur(r.durationMin) : '—'}
              {#if fitsSort && !e.fit}<span class="lb-sl-nogap">no gap</span>{/if}
            </span>
          </div>
        {/each}
      </div>
    {/each}
  </div>

  <form class="lb-sl-add" onsubmit={(e) => { e.preventDefault(); void submitAdd(); }}>
    <svg class="lb-sl-plus" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
    <TokenField bind:value={addText} bind:inputEl={addEl} today={meridian.today} label="Add to the Shelf" placeholder={'Type to add · "call Mum sat 6pm 20m"'} onkeydown={addKey} />
    {#if variant === 'panel'}<LbKey keys="N" />{/if}
  </form>
  <p class="lb-sr" aria-live="polite">{said}</p>
</div>

<LbPopover open={!!menuRow} anchor={menuAnchor} onclose={closeMenu} label={menuRow ? `Place ${menuRow.title}` : 'Place'} role="menu" width={300} align="start">
  {#if menuRow}
    {@const r = menuRow}
    <p class="lb-sl-mh"><b>{r.title}</b> · {r.durationMin ? fmtDur(r.durationMin) : `${fmtDur(durOf(r))} assumed`}</p>
    <p class="lb-sl-mcap">Place in a gap today</p>
    {#each slots as s (s.start)}
      <button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => placeAt(s.start)}>
        <span class="lb-sl-mt">{hm(s.start)}–{hm(s.end)}</span><span class="lb-sl-mx">{fmtDur(s.gap.min)} free</span>
      </button>
    {:else}
      <p class="lb-sl-mnone">No gap today fits {fmtDur(durOf(r))}.</p>
      <button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => act(placeFirst)}>Place at the next free slot</button>
    {/each}
    <div class="lb-sep" role="separator"></div>
    {#if variant !== 'phone'}
      <button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => { const x = r; closeMenu(); keyPlace.begin(x); }}>Choose a time with the keys<LbKey keys="Enter" /></button>
    {/if}
    <button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => triage(r)}>Open in Triage</button>
    {#if r.kind === 'task'}
      <a role="menuitem" class="lb-row lb-sl-mrow" href="#/tasks">Open in Life OS Tasks</a>
    {:else}
      {#if !r.sample}<button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => act((x) => makeTaskRow(x))}>Make it a Life OS task</button>{/if}
      <button type="button" role="menuitem" class="lb-row lb-sl-mrow" onclick={() => act(dropRow)}>{r.kind === 'goal' ? 'Hide from the Shelf' : 'Drop'}<LbKey keys="Del" /></button>
    {/if}
  {/if}
</LbPopover>

<style>
  /* glass v2 (GLASS.md §9.5): the list sits on whatever glass holds it (the docked L1 panel, the tablet drawer or the
     phone sheet) and draws no page colour of its own. Rows are clear L2 glass cards (gloss over glass-2, no blur) with a
     luminous area dot; they brighten, lift and glow on hover and press in. The add line is an input well. */
  .lb-sl {
    display: flex; flex-direction: column; min-height: 0; height: 100%; color: var(--lb-ink); border-radius: inherit;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sl-phone { height: auto; }
  /* a block held over the Shelf: the whole list lights up in the accent tint */
  .lb-sl-over { background: var(--lb-accent-t); box-shadow: inset 0 0 0 2px var(--lb-accent-glow), inset 0 0 32px var(--lb-accent-glow); }

  .lb-sl-head { flex: none; padding: 16px 16px 12px; }
  .lb-sl-title { display: flex; align-items: center; gap: 10px; min-height: 26px; }
  .lb-sl-h { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-sl-sum { margin-left: auto; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-sl-hide {
    flex: none; display: grid; place-items: center; width: 28px; height: 28px; margin: -2px -4px -2px 0; padding: 0; border: 0; border-radius: var(--lb-r-pill);
    background: none; box-shadow: none; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-sl-hide:hover { background: var(--lb-fill-2); }
  .lb-sl-hide:active { transform: scale(var(--lb-press)); }
  .lb-sl-sort { margin-top: 12px; }
  .lb-sl-close { align-self: center; margin: -8px -8px -8px 4px; }
  .lb-sl-close :global(.lb-btn) { border-radius: var(--lb-r-pill); }
  .lb-sl-sort-pad { margin: 0; padding: 2px 14px 10px; }
  .lb-sl-sort :global(.lb-seg) { display: flex; width: 100%; }
  .lb-sl-sort :global(.lb-seg button) { flex: 1 1 auto; justify-content: center; white-space: nowrap; padding: 0 6px; }

  /* keyboard placement in progress: an accent-tint card that slides in under the head */
  .lb-sl-placing {
    flex: none; display: grid; gap: 6px; margin: 0 10px 8px; padding: 10px 12px; border-radius: var(--lb-r-md);
    background: var(--lb-gloss), var(--lb-accent-t); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-accent-p), 0 6px 18px -8px var(--lb-accent-glow);
    font: 400 12px/1.35 var(--lb-f-ui); color: var(--lb-ink-2);
    animation: lb-sl-in var(--lb-d-panel) var(--lb-ease-out) both;
  }
  .lb-sl-pl-t b { color: var(--lb-ink); font-weight: 650; }
  .lb-sl-pl-k { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 11.5px; color: var(--lb-ink-3); }

  .lb-sl-list { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 0 10px 6px; }
  .lb-sl-phone .lb-sl-list { overflow: visible; padding: 0 12px 8px; }
  .lb-sl-empty {
    margin: 4px 0; padding: 18px 14px; border-radius: var(--lb-r-md); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); text-align: center;
    font: 500 var(--lb-t-body) var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-sl-group { display: grid; gap: 5px; }
  .lb-sl-glabel {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 4px 2px 6px;
    font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-sl-glabel span:last-child {
    display: inline-grid; place-items: center; min-width: 20px; height: 18px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-2); box-shadow: inset 0 0 0 1px var(--lb-edge-2); font: 600 10.5px/1 var(--lb-f-ui); color: var(--lb-ink-2);
  }

  /* a Shelf card: L2 glass, a soft area dot, lifts a pixel under the pointer, presses in */
  .lb-sl-row {
    display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; column-gap: 10px; align-items: start; padding: 9px 12px; box-sizing: border-box;
    border: 1px solid transparent; border-radius: var(--lb-r-md);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    cursor: grab; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-sl-row:hover {
    background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift));
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1), 0 6px 16px -10px var(--ag);
  }
  .lb-sl-row:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); }
  /* the area dot: a small luminous bead in the area colour */
  .lb-sl-sq { display: block; width: 10px; height: 10px; margin-top: 4px; border-radius: 50%; background: var(--ap); box-shadow: inset 0 0 0 1.5px var(--a), 0 0 6px var(--ag); }
  .lb-sl-pri .lb-sl-sq { background: var(--a); box-shadow: 0 0 0 3px var(--at), 0 0 8px var(--ag); }
  .lb-sl-main { display: grid; gap: 1px; min-width: 0; }
  .lb-sl-t { font: 500 13px/1.35 var(--lb-f-ui); color: var(--lb-ink); letter-spacing: -.004em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-sl-bang { font-weight: 700; margin-right: 3px; color: var(--a); }
  .lb-sl-s { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-sl-d { display: grid; justify-items: end; gap: 1px; font: 500 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .lb-sl-fit { color: var(--lb-ink); font-weight: 650; }
  .lb-sl-nofit { color: var(--lb-ink-3); }
  .lb-sl-nogap { font: 500 10.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* the card's place while it is lifted: an empty dashed slot */
  .lb-sl-lifted, .lb-sl-lifted:hover, .lb-sl-lifted:active {
    background: var(--lb-fill-1); border: 1px dashed var(--lb-edge-3); box-shadow: none; transform: none; cursor: grabbing;
  }
  .lb-sl-lifted .lb-sl-t, .lb-sl-lifted .lb-sl-d { color: var(--lb-ink-3); font-weight: 500; }
  .lb-sl-lifted .lb-sl-sq { opacity: .45; }

  /* the add line: an input well; focus turns it into white glass with the accent ring */
  .lb-sl-add {
    flex: none; display: flex; align-items: center; gap: 8px; height: 36px; margin: 6px 10px 12px; padding: 0 6px 0 12px; box-sizing: border-box;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 1px 2px var(--lb-fill-2), inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sl-add:hover { background: var(--lb-fill-2); }
  .lb-sl-add:focus-within { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  .lb-sl-plus { flex: none; display: block; color: var(--lb-ink-3); transition: color var(--lb-d-hover) var(--lb-ease); }
  .lb-sl-add:focus-within .lb-sl-plus { color: var(--lb-accent-ink); }

  /* the "Place in a gap" menu (inside the L3 popover: rows are inset 6 + padded 10, so text lines up at 16) */
  .lb-sl-mh { padding: 4px 16px 8px; font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-sl-mh b { color: var(--lb-ink); font-weight: 650; }
  .lb-sl-mcap { padding: 4px 16px 4px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sl-mrow { text-decoration: none; }
  .lb-sl-mt { font-weight: 600; font-variant-numeric: tabular-nums; }
  .lb-sl-mx { margin-left: auto; font-size: 11.5px; color: var(--lb-ink-3); }
  .lb-sl-mnone { padding: 2px 16px 6px; font: 400 12px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  @keyframes lb-sl-in { from { opacity: 0; transform: translateY(-4px); } }

  /* phone and tablet: 56-high touch cards */
  .lb-sl-phone .lb-sl-head { padding: 4px 16px 10px; }
  .lb-sl-phone .lb-sl-h { font-size: 17px; }
  .lb-sl-phone .lb-sl-sum { font-size: 13px; }
  .lb-sl-phone .lb-sl-row, .lb-sl-drawer .lb-sl-row { min-height: 56px; padding: 9px 14px; align-items: center; border-radius: var(--lb-r-lg); }
  .lb-sl-phone .lb-sl-t { font-size: 15px; }
  .lb-sl-phone .lb-sl-s, .lb-sl-phone .lb-sl-glabel { font-size: 12.5px; }
  .lb-sl-phone .lb-sl-d { font-size: 14px; }
  .lb-sl-phone .lb-sl-sq { width: 12px; height: 12px; margin-top: 0; }
  .lb-sl-drawer .lb-sl-sq { margin-top: 0; }
  .lb-sl-phone .lb-sl-add, .lb-sl-drawer .lb-sl-add { height: 44px; }
  .lb-sl-phone .lb-sl-add { margin: 6px 12px 14px; }
</style>
