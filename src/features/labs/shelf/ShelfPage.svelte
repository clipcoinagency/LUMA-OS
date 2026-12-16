<script lang="ts">
  // The Shelf tab (DESIGN §5.15, §6.1 "Shelf: sheet frame; 1fr 360", §6.3 phone). No props (CONTRACTS.md).
  //  Left: the brain dump ("One thing per line" → unsorted Shelf rows, nothing goes to Life OS), then the whole Shelf
  //  as rounded glass rows: area dot · title + sub · area · added · duration · actions (Place, Edit, Drop on hover/focus).
  //  Rows are a multi-select listbox: click selects, Ctrl/⌘-click toggles, Shift-click (or Shift+↑/↓) extends,
  //  Space toggles. "Place 3 items" packs the selection into one gap (today or tomorrow). Enter opens Triage (focuses
  //  its edit line); Del drops. Dragging lives on the Line's Shelf panel, where the day columns are.
  //  Right: Triage for the focused row (Triage.svelte). Phone: full-page list (rows 56), Triage in a bottom sheet.
  import { addDays, type DateKey } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { fmtDayShort, fmtDur, hm, sheetInfo } from '../logic/time';
  import { AREA_LABEL } from '../logic/areas';
  import type { ShelfSort } from '../types';
  import LbSheet from '../ui/LbSheet.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import LbSegmented from '../ui/LbSegmented.svelte';
  import LbPopover from '../ui/LbPopover.svelte';
  import LbBottomSheet from '../ui/LbBottomSheet.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import Triage from './Triage.svelte';
  import { addedLabel, arrangeShelf, durOf, gapSlots, rowSub, rowSubShort, shelfSummary, splitDump, type ShelfRow } from './shelf';
  import { addDump, dropRow, placeMany, placeShelfId, rowsNow, todayGaps } from './place.svelte';
  import { shelfUi, viewport } from './ui.svelte';

  let {}: Record<string, never> = $props();
  $effect(() => viewport.use());

  const SORTS: { value: ShelfSort; label: string }[] = [
    { value: 'fits', label: 'Fits today' }, { value: 'area', label: 'Area' }, { value: 'oldest', label: 'Oldest' }, { value: 'energy', label: 'Energy' },
  ];
  const rows = $derived(rowsNow());
  const gaps = $derived(todayGaps());
  const view = $derived(arrangeShelf(rows, meridian.prefs.shelfSort, { gaps, curve: meridian.energy.curve, wake: meridian.prefs.wakeMin, sleep: meridian.prefs.sleepMin }));
  const flat = $derived(view.groups.flatMap((g) => g.entries));
  const fitsSort = $derived(meridian.prefs.shelfSort === 'fits');

  // ---------------------------------------------------------------- focus (Triage) and selection
  let focusId = $state<string | null>(null);
  let selected = $state<string[]>([]);
  let anchorId: string | null = null;
  const current = $derived(flat.find((e) => e.row.id === focusId)?.row ?? null);
  const tabId = $derived(current?.id ?? flat[0]?.row.id ?? null);
  const selRows = $derived(flat.filter((e) => selected.includes(e.row.id)).map((e) => e.row));
  let triageOpen = $state(false);   // phone
  let editTick = $state(0);
  let listEl: HTMLDivElement | undefined = $state();

  // keep the focus on a row that still exists (after a place / drop the next row takes over)
  $effect(() => {
    if (focusId && !flat.some((e) => e.row.id === focusId)) focusId = flat[0]?.row.id ?? null;
    else if (!focusId && flat[0] && !viewport.phone) focusId = flat[0].row.id;
    const live = new Set(flat.map((e) => e.row.id));
    if (selected.some((id) => !live.has(id))) selected = selected.filter((id) => live.has(id));
  });
  // the command bar's "Open · … on the Shelf"
  $effect(() => {
    const f = shelfUi.focus;
    if (!f) return;
    const hit = flat.find((e) => e.row.id === f);
    if (hit) { focusId = f; selected = [f]; if (viewport.phone) triageOpen = true; else focusRow(f); }
    shelfUi.focus = null;
  });

  function focusRow(id: string) {
    focusId = id;
    queueMicrotask(() => {
      const el = listEl?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
      el?.focus(); el?.scrollIntoView({ block: 'nearest' });
    });
  }
  function rangeTo(id: string) {
    const ids = flat.map((e) => e.row.id);
    const a = ids.indexOf(anchorId ?? id), b = ids.indexOf(id);
    if (a < 0 || b < 0) { selected = [id]; return; }
    selected = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  }
  function toggle(id: string) {
    selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    anchorId = id;
  }
  function pick(e: MouseEvent, r: ShelfRow) {
    if (e.shiftKey) { rangeTo(r.id); focusId = r.id; return; }
    if (e.ctrlKey || e.metaKey) { toggle(r.id); focusId = r.id; return; }
    selected = [r.id]; anchorId = r.id; focusId = r.id;
    if (viewport.phone) triageOpen = true;
  }
  function rowKey(e: KeyboardEvent, r: ShelfRow) {
    const i = flat.findIndex((x) => x.row.id === r.id);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      const n = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (!n) return;
      if (e.shiftKey) rangeTo(n.row.id); else { anchorId = n.row.id; }
      focusRow(n.row.id);
    } else if (e.key === ' ') {
      e.preventDefault(); e.stopPropagation();
      toggle(r.id);
    } else if (e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation();
      if (viewport.phone) triageOpen = true; else editTick++;
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); e.stopPropagation();
      const next = flat[i + 1] ?? flat[i - 1];
      void dropRow(r).then((ok) => { if (ok && next) focusRow(next.row.id); });
    } else if (e.key === 'a' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); e.stopPropagation();
      selected = flat.map((x) => x.row.id);
    }
  }

  // ---------------------------------------------------------------- brain dump
  let dump = $state('');
  let dumpEl: HTMLTextAreaElement | undefined = $state();
  const dumpCount = $derived(splitDump(dump).length);
  async function fileDump() {
    if (!dumpCount) return;
    const n = await addDump(dump);
    if (n) dump = '';
  }
  function dumpKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void fileDump(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dumpEl?.blur(); }
  }
  // auto-grow (2–8 lines)
  $effect(() => {
    void dump;
    if (!dumpEl) return;
    dumpEl.style.height = 'auto';
    dumpEl.style.height = `${Math.min(8 * 22, Math.max(2 * 20, dumpEl.scrollHeight))}px`;
  });
  // "b" focuses the brain dump on this page
  $effect(() => labsKeys.register([{ key: 'b', label: 'Brain dump', run: () => { dumpEl?.focus(); } }]));

  // ---------------------------------------------------------------- place (one row, or the selection)
  let placeFor = $state<ShelfRow[] | null>(null);
  let placeAnchor: HTMLElement | undefined = $state();
  const tomorrow = $derived(addDays(meridian.today, 1));
  const tomorrowGaps = $derived(placeFor ? meridian.day(tomorrow).gaps : []);
  const need = $derived(placeFor ? placeFor.reduce((n, r) => n + durOf(r), 0) : 0);
  function openPlace(list: ShelfRow[], el: HTMLElement) { placeFor = list; placeAnchor = el; }
  const closePlace = () => { placeFor = null; };
  async function placeIn(date: DateKey, g: { start: number; end: number }) {
    const list = placeFor; closePlace();
    if (!list) return;
    if (list.length === 1) await placeShelfId(list[0]!.id, date, g.start, g.start + durOf(list[0]!));
    else { await placeMany(list, date, g); selected = []; }
  }
  const fitsIn = (g: { start: number; end: number }) => {
    let cur = g.start, n = 0;
    for (const r of placeFor ?? []) if (cur + durOf(r) <= g.end) { cur += durOf(r); n++; }
    return n;
  };

  const sheet = $derived(sheetInfo(meridian.today));
  const collarTitle = $derived(meridian.sampleLoaded ? 'MERIDIAN · SAMPLE SHEET' : 'MERIDIAN · SHELF');
</script>

{#snippet listbody()}
  <section class="lb-sp-dump" aria-labelledby="lb-sp-dump-h">
    <div class="lb-sp-dump-head">
      <h2 id="lb-sp-dump-h" class="lb-sp-h">Brain dump</h2>
      <span class="lb-sp-hint">One thing per line. Nothing goes to Life OS until you Place it or press Make task.</span>
    </div>
    <div class="lb-sp-dump-box">
      <div class="lb-sp-dump-ta"><textarea bind:this={dumpEl} bind:value={dump} rows="2" aria-label="Brain dump, one thing per line" placeholder={'e.g. call Mum about the 25th\npassport photos #home 30m\nrent $1250 on the 1st monthly'} onkeydown={dumpKey}></textarea></div>
      <div class="lb-sp-dump-foot">
        <span class="lb-sp-hint">{dumpCount ? `${dumpCount} ${dumpCount === 1 ? 'line' : 'lines'} ready` : 'Times, #areas and durations are read as you type them'}</span>
        <LbButton variant="primary" size={viewport.phone ? 'touch' : 'sm'} disabled={!dumpCount} onclick={fileDump}>
          {#if !viewport.phone && dumpCount}<LbKey keys={['Ctrl', 'Enter']} onInk />{/if}Add {dumpCount || ''} to the Shelf
        </LbButton>
      </div>
    </div>
  </section>

  <div class="lb-sp-bar">
    <p class="lb-sp-sum"><b>Shelf</b> {shelfSummary(view)}{view.count ? ` · ${view.fitCount} fit today` : ''}</p>
    {#if selected.length > 1}
      <span class="lb-sp-sel" role="status">{selected.length} selected</span>
      <LbButton size="sm" variant="primary" onclick={(e) => openPlace(selRows, e.currentTarget as HTMLElement)}>Place {selected.length} items</LbButton>
      <LbButton size="sm" variant="quiet" onclick={() => (selected = [])}>Clear</LbButton>
    {/if}
    {#if view.count > 0}
      <span class="lb-sp-sort"><LbSegmented options={SORTS} value={meridian.prefs.shelfSort} onchange={(v) => meridian.setPrefs({ shelfSort: v })} label="Sort the Shelf" size={viewport.phone ? 'touch' : 'md'} /></span>
    {/if}
  </div>

  {#if view.count === 0}
    <p class="lb-sp-empty lb-sp-clear">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" focusable="false"><path class="lb-sp-ill-t" d="M5 20 9.5 8.5h15L29 20v5.5a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 5 25.5Z" /><path class="lb-sp-ill-l" d="M5 20h7.2a2 2 0 0 1 1.8 1.1l.6 1.2a2 2 0 0 0 1.8 1.1h2.2a2 2 0 0 0 1.8-1.1l.6-1.2a2 2 0 0 1 1.8-1.1H29" /><circle class="lb-sp-ill-d" cx="25.5" cy="7" r="2.4" /></svg>
      <span><b>The Shelf is clear.</b> Type or paste a few lines above and they land here, ready to place.</span>
    </p>
  {:else}
    <div class="lb-sp-cols" aria-hidden="true">
      <span></span><span>Item</span><span class="lb-sp-c-area">Area</span><span class="lb-sp-c-added">Added</span><span class="lb-sp-c-dur">Takes</span><span class="lb-sp-c-acts"></span>
    </div>
    <div class="lb-sp-list" bind:this={listEl} role="listbox" aria-multiselectable="true" aria-label="Shelf, {view.count} items">
      {#each view.groups as g (g.id)}
        <div role="group" aria-label="{g.label}, {g.entries.length}">
          <p class="lb-sp-glabel" aria-hidden="true"><span>{g.label}</span><span>{g.entries.length}</span></p>
          {#each g.entries as e (e.row.id)}
            {@const r = e.row}
            <div
              class="lb-sp-row lb-a-{r.area}" class:lb-sp-on={selected.includes(r.id)} class:lb-sp-cur={r.id === focusId} class:lb-sp-pri={r.priority}
              role="option" aria-selected={selected.includes(r.id)} tabindex={r.id === tabId ? 0 : -1} data-row={r.id}
              aria-label="{r.title}, {r.durationMin ? fmtDur(r.durationMin) : 'no duration'}, {rowSub(r, meridian.today)}{fitsSort ? (e.fit ? `, fits the ${hm(e.fit.start)} gap` : ', no gap today') : ''}"
              onclick={(ev) => pick(ev, r)} onkeydown={(ev) => rowKey(ev, r)} onfocus={() => (focusId = r.id)}
            >
              <i class="lb-sp-sq" aria-hidden="true"></i>
              <span class="lb-sp-main">
                <span class="lb-sp-t">{#if r.priority}<b class="lb-sp-bang" aria-hidden="true">!</b>{/if}{r.title}</span>
                <span class="lb-sp-s">{viewport.phone ? rowSubShort(r, e.fit, meridian.today) : rowSub(r, meridian.today)}</span>
              </span>
              <span class="lb-sp-area">{AREA_LABEL[r.area]}</span>
              <span class="lb-sp-added">{addedLabel(r, meridian.today)}</span>
              <span class="lb-sp-dur" class:lb-sp-fit={fitsSort && !!e.fit} class:lb-sp-nofit={fitsSort && !e.fit}>{r.durationMin ? fmtDur(r.durationMin) : '—'}</span>
              {#if !viewport.phone}
                <span class="lb-sp-acts">
                  <button type="button" class="lb-sp-act" tabindex="-1" onclick={(ev) => { ev.stopPropagation(); focusId = r.id; openPlace(selected.length > 1 && selected.includes(r.id) ? selRows : [r], ev.currentTarget as HTMLElement); }}>Place</button>
                  {#if r.kind !== 'task'}
                    <button type="button" class="lb-sp-act" tabindex="-1" onclick={(ev) => { ev.stopPropagation(); focusId = r.id; selected = [r.id]; editTick++; }}>Edit</button>
                    <button type="button" class="lb-sp-act" tabindex="-1" onclick={(ev) => { ev.stopPropagation(); void dropRow(r); }}>{r.kind === 'goal' ? 'Hide' : 'Drop'}</button>
                  {:else}
                    <a class="lb-sp-act" tabindex="-1" href="#/tasks" onclick={(ev) => ev.stopPropagation()}>Tasks</a>
                  {/if}
                </span>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
    {#if !viewport.phone}
      <p class="lb-sp-keys"><LbKey keys={['↑', '↓']} /> move <LbKey keys="Space" /> select <LbKey keys={['Shift', '↑']} /> extend <LbKey keys="Enter" /> edit <LbKey keys="Del" /> drop <LbKey keys="B" /> brain dump</p>
    {/if}
  {/if}
{/snippet}

{#if viewport.phone}
  <div class="lb-sp-phone">
    <header class="lb-sp-ph-head"><h1 class="lb-sp-ph-t">Shelf</h1><span class="lb-sp-ph-s">{shelfSummary(view)}{view.count ? ` · ${view.fitCount} fit today` : ""}</span></header>
    {@render listbody()}
  </div>
  <LbBottomSheet open={triageOpen && !!current} label="Triage" detents={['half', 'full']} detent="half" onclose={() => (triageOpen = false)}>
    {#snippet head()}<div class="lb-sp-th"><span class="lb-sp-th-t">Triage</span><LbButton size="sm" variant="quiet" onclick={() => (triageOpen = false)}>Done</LbButton></div>{/snippet}
    {#if current}<Triage row={current} compact />{/if}
  </LbBottomSheet>
{:else}
  <div class="lb-sp-wrap">
    <LbSheet title={collarTitle} meta="Sheet {sheet.sheet} · {fmtDayShort(meridian.today)}" label="Shelf">
      <div class="lb-sp-grid" class:lb-sp-grid-empty={view.count === 0}>
        <div class="lb-sp-left">{@render listbody()}</div>
        <aside class="lb-sp-right lb-iris" aria-label="Triage">
          {#if current}
            <Triage row={current} {editTick} />
          {:else}
            <p class="lb-sp-tr-cap">Triage</p>
            <p class="lb-sp-empty">Pick a line on the left to sort it: place it in a gap, make it a task, or drop it.</p>
          {/if}
        </aside>
      </div>
      {#snippet right()}<span>{view.count} unplaced{view.totalMin ? ` · ${fmtDur(view.totalMin)}` : ''}</span>{/snippet}
    </LbSheet>
  </div>
{/if}

<LbPopover open={!!placeFor} anchor={placeAnchor} onclose={closePlace} label="Place" role="menu" width={300} align="start">
  {#if placeFor}
    <p class="lb-sp-mh">{placeFor.length === 1 ? placeFor[0]!.title : `Place ${placeFor.length} items`} · {fmtDur(need)}</p>
    <p class="lb-sp-mcap">Today</p>
    {#each placeFor.length === 1 ? gapSlots(gaps, need).map((s) => s.gap) : gaps as g (g.start)}
      {@const n = fitsIn(g)}
      <button type="button" role="menuitem" class="lb-row" aria-disabled={n === 0 || undefined} onclick={() => { if (n) void placeIn(meridian.today, g); }}>
        <b class="lb-sp-mt">{hm(g.start)}–{hm(g.end)}</b><span class="lb-sp-mx">{fmtDur(g.min)} free{placeFor.length > 1 ? ` · fits ${n} of ${placeFor.length}` : ''}</span>
      </button>
    {:else}
      <p class="lb-sp-mnone">No gap left today fits {fmtDur(placeFor.length === 1 ? need : Math.min(...placeFor.map(durOf)))}.</p>
    {/each}
    <div class="lb-sep" role="separator"></div>
    <p class="lb-sp-mcap">Tomorrow · {fmtDayShort(tomorrow)}</p>
    {#each tomorrowGaps.slice(0, 4) as g (g.start)}
      {@const n = fitsIn(g)}
      <button type="button" role="menuitem" class="lb-row" aria-disabled={n === 0 || undefined} onclick={() => { if (n) void placeIn(tomorrow, g); }}>
        <b class="lb-sp-mt">{hm(g.start)}–{hm(g.end)}</b><span class="lb-sp-mx">{fmtDur(g.min)} free{placeFor.length > 1 ? ` · fits ${n} of ${placeFor.length}` : ''}</span>
      </button>
    {/each}
  {/if}
</LbPopover>

<style>
  /* glass v2 (GLASS.md §9.5): one L1 panel (LbSheet) holding the list on the left and Triage as the hero L2 card on the
     right (gloss over glass-2 with a faint iris rim). Rows are inset rounded rows
     that brighten to clear glass on hover; selection is the accent tint; the current row is a white glass card with an
     area glow. */
  .lb-sp-wrap { padding: 12px 24px 24px; }
  .lb-sp-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 22px; min-height: calc(100dvh - 48px - 34px - 12px - 24px - 34px - 32px - 40px); }
  /* an empty Shelf is a short panel (the sheet shrinks to its content), not a window-high blank slab */
  .lb-sp-grid-empty { min-height: 0; align-items: start; }
  .lb-sp-left { min-width: 0; }
  .lb-sp-right {
    position: relative; align-self: start; padding: 18px 18px 16px; border-radius: var(--lb-r-xl); --lb-iris-o: .45;
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2), 0 18px 40px -26px var(--lb-iris-glow);
  }
  .lb-sp-tr-cap { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); padding-bottom: 4px; }

  /* brain dump: a well that turns into white glass with the accent ring while you type */
  .lb-sp-dump { padding-bottom: 4px; }
  .lb-sp-dump-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 10px; }
  .lb-sp-h { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); }
  .lb-sp-hint { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sp-dump-box {
    border-radius: var(--lb-r-lg); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sp-dump-box:hover { background: var(--lb-gloss), var(--lb-glass-thumb); }
  .lb-sp-dump-box:focus-within { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  /* the Meridian input reset zeroes textarea padding at high specificity, so the inset sits on a wrapper */
  .lb-sp-dump-ta { padding: 10px 14px 6px; }
  .lb-sp-dump-box textarea {
    display: block; width: 100%; box-sizing: border-box; resize: none; min-height: 40px;
    font: 400 13.5px/20px var(--lb-f-ui); color: var(--lb-ink); background: transparent; border: 0; outline: none;
  }
  /* a placeholder is an example, not content: lighter than typed text so an empty Shelf never looks filled */
  .lb-sp-dump-box textarea::placeholder { color: var(--lb-ink-3); opacity: .6; }
  .lb-sp-dump-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 6px; padding: 6px 0 6px 8px; border-top: 1px solid var(--lb-rule-2); }

  .lb-sp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 18px 0 10px; }
  .lb-sp-sum { font: 400 12.5px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sp-sum b { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); margin-right: 8px; }
  .lb-sp-sel {
    display: inline-flex; align-items: center; height: 26px; padding: 0 10px; margin-left: 4px; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p); color: var(--lb-accent-ink); font: 600 12px/1 var(--lb-f-ui);
    animation: lb-sp-pop var(--lb-d-panel) var(--lb-ease-spring) both;
  }
  .lb-sp-sort { margin-left: auto; }

  .lb-sp-cols, .lb-sp-row { display: grid; grid-template-columns: 10px minmax(0, 1fr) 72px 64px 56px 168px; column-gap: 12px; align-items: center; }
  .lb-sp-cols { padding: 2px 12px 6px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sp-c-dur { text-align: right; }
  .lb-sp-glabel {
    display: flex; align-items: center; justify-content: space-between; padding: 12px 8px 4px 12px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-sp-glabel span:last-child {
    display: inline-grid; place-items: center; min-width: 20px; height: 18px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-2); box-shadow: inset 0 0 0 1px var(--lb-edge-2); font: 600 10.5px/1 var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-sp-row {
    min-height: 38px; margin-bottom: 2px; padding: 3px 8px 3px 12px; box-sizing: border-box; border-radius: var(--lb-r-md); cursor: default; outline-offset: 0;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
    -webkit-user-select: none; user-select: none;
  }
  .lb-sp-row:hover { background: var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); }
  /* the row Triage is showing: a white glass card with a soft glow in its area colour */
  .lb-sp-cur, .lb-sp-cur:hover {
    background: var(--lb-gloss), var(--lb-glass-thumb);
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1), 0 6px 18px -10px var(--ag);
  }
  /* multi-select: the accent tint */
  .lb-sp-on, .lb-sp-on:hover { background: var(--lb-gloss), var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p); }
  .lb-sp-on.lb-sp-cur { box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-sh-1), 0 6px 18px -8px var(--lb-accent-glow); }
  /* the area dot: a small luminous bead */
  .lb-sp-sq { display: block; width: 10px; height: 10px; border-radius: 50%; background: var(--ap); box-shadow: inset 0 0 0 1.5px var(--a), 0 0 6px var(--ag); }
  .lb-sp-pri .lb-sp-sq { background: var(--a); box-shadow: 0 0 0 3px var(--at), 0 0 8px var(--ag); }
  .lb-sp-main { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
  .lb-sp-t { flex: none; max-width: 60%; font: 500 13px/1.35 var(--lb-f-ui); color: var(--lb-ink); letter-spacing: -.004em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-sp-bang { font-weight: 700; margin-right: 4px; color: var(--a); }
  .lb-sp-s { min-width: 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* the area as a soft tinted pill */
  .lb-sp-area {
    justify-self: start; max-width: 100%; box-sizing: border-box; padding: 3px 8px; border-radius: var(--lb-r-pill); background: var(--at); box-shadow: inset 0 0 0 1px var(--ae);
    font: 500 11.5px/1.2 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .lb-sp-added { font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-sp-dur { text-align: right; font: 500 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); font-variant-numeric: tabular-nums; }
  .lb-sp-fit { color: var(--lb-ink); font-weight: 650; }
  .lb-sp-nofit { color: var(--lb-ink-3); }
  /* row actions: small glass pills that fade in on hover / focus / the current row */
  .lb-sp-acts {
    display: flex; justify-content: flex-end; gap: 4px; visibility: hidden; opacity: 0;
    transition: opacity var(--lb-d-hover) var(--lb-ease), visibility var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sp-row:hover .lb-sp-acts, .lb-sp-row:focus-within .lb-sp-acts, .lb-sp-cur .lb-sp-acts { visibility: visible; opacity: 1; }
  .lb-sp-act {
    height: 26px; margin: 0; padding: 0 10px; display: inline-flex; align-items: center; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); cursor: pointer; text-decoration: none;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sp-act:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-sp-act:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); }
  .lb-sp-clear { display: flex; align-items: center; gap: 14px; }
  .lb-sp-clear b { font-weight: 650; color: var(--lb-ink); }
  .lb-sp-clear svg { flex: none; }
  .lb-sp-ill-t { fill: var(--lb-accent-t); stroke: var(--lb-accent-ink); stroke-width: 1.4px; stroke-linejoin: round; }
  .lb-sp-ill-l { fill: none; stroke: var(--lb-accent-ink); stroke-width: 1.4px; stroke-linecap: round; stroke-linejoin: round; }
  .lb-sp-ill-d { fill: var(--lb-a-money); }
  .lb-sp-empty {
    margin: 6px 0; padding: 18px 16px; border-radius: var(--lb-r-md); background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    font: 500 var(--lb-t-body) var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-sp-keys { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; padding: 12px 12px 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }

  /* the Place menu (inside the L3 popover: rows are inset 6 + padded 10, so text lines up at 16) */
  .lb-sp-mh { padding: 4px 16px 8px; font: 650 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-sp-mcap { padding: 4px 16px 4px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-sp-mt { font-weight: 600; font-variant-numeric: tabular-nums; }
  .lb-sp-mx { margin-left: auto; font-size: 11.5px; color: var(--lb-ink-3); }
  .lb-sp-mnone { padding: 2px 16px 6px; font: 400 12px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }

  @keyframes lb-sp-pop { from { opacity: 0; transform: scale(.92); } }

  /* tablet: Triage keeps 320; Area/Added columns drop below 1200 */
  @media (max-width: 1199px) {
    .lb-sp-wrap { padding: 12px 16px 16px; }
    .lb-sp-grid { grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; }
    .lb-sp-right { padding: 16px 14px 14px; }
    .lb-sp-cols, .lb-sp-row { grid-template-columns: 10px minmax(0, 1fr) 56px 150px; }
    .lb-sp-c-area, .lb-sp-area, .lb-sp-c-added, .lb-sp-added { display: none; }
    .lb-sp-row { min-height: 44px; }
    .lb-sp-main { flex-direction: column; align-items: stretch; gap: 0; }
    .lb-sp-t { max-width: none; }
    .lb-sp-sort { margin-left: 0; }
  }
  /* portrait tablet: the row actions give way to the title (Triage carries Place / Drop) */
  @media (min-width: 768px) and (max-width: 999px) {
    .lb-sp-grid { grid-template-columns: minmax(0, 1fr) 300px; }
    .lb-sp-cols, .lb-sp-row { grid-template-columns: 10px minmax(0, 1fr) 56px; }
    .lb-sp-acts, .lb-sp-c-acts { display: none; }
  }

  /* phone: one column on the sky — the dump and every row are L2 glass cards; Triage opens in a bottom sheet */
  .lb-sp-phone { padding: 4px 14px 20px; }
  .lb-sp-ph-head { display: flex; align-items: baseline; gap: 10px; padding: 12px 4px 14px; }
  .lb-sp-ph-t { font: 650 var(--lb-t-fig-s) var(--lb-f-ui); letter-spacing: var(--lb-track-display); }
  .lb-sp-ph-s { margin-left: auto; font: 500 13px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) {
    .lb-sp-dump {
      padding: 14px; border-radius: var(--lb-r-lg);
      background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    }
    .lb-sp-dump-box { border-radius: var(--lb-r-md); }
    .lb-sp-dump-box textarea { font-size: 16px; line-height: 22px; }
    .lb-sp-hint { font-size: 12px; }
    .lb-sp-dump-foot { padding: 6px 0 6px 6px; }
    .lb-sp-bar { padding: 16px 0 8px; }
    .lb-sp-sort, .lb-sp-sort :global(.lb-seg) { display: flex; width: 100%; }
    .lb-sp-sort :global(.lb-seg button) { flex: 1; justify-content: center; }
    .lb-sp-cols { display: none; }
    .lb-sp-row {
      grid-template-columns: 12px minmax(0, 1fr) auto; min-height: 60px; margin-bottom: 6px; padding: 9px 14px; border-radius: var(--lb-r-lg);
      background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
      transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
    }
    .lb-sp-row:hover { background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); }
    .lb-sp-row:active { transform: scale(var(--lb-press)); }
    .lb-sp-cur, .lb-sp-cur:hover { background: var(--lb-gloss), var(--lb-glass-thumb); }
    .lb-sp-on, .lb-sp-on:hover { background: var(--lb-gloss), var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p), var(--lb-sh-1); }
    .lb-sp-sq { width: 12px; height: 12px; }
    .lb-sp-t { font-size: 15px; }
    .lb-sp-s, .lb-sp-glabel { font-size: 12.5px; }
    .lb-sp-dur { font-size: 14px; }
    .lb-sp-glabel { padding: 12px 4px 6px; }
    .lb-sp-sum { display: none; }
    .lb-sp-empty { text-align: center; }
    .lb-sp-th { display: flex; align-items: center; justify-content: space-between; padding: 2px 18px 10px; }
    .lb-sp-th-t { font: 650 var(--lb-t-voice-s) var(--lb-f-ui); letter-spacing: var(--lb-track-title); }
  }
</style>
