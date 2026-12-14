<script lang="ts">
  // The Shelf tab (DESIGN §5.15, §6.1 "Shelf: sheet frame; 1fr 360", §6.3 phone). No props (CONTRACTS.md).
  //  Left: the brain dump ("One thing per line" → unsorted Shelf rows, nothing goes to Life OS), then the whole Shelf
  //  as a ruled table: square · title + sub · area · added · duration · actions (Place, Edit, Drop on hover/focus).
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
      <div class="lb-sp-dump-ta"><textarea bind:this={dumpEl} bind:value={dump} rows="2" aria-label="Brain dump, one thing per line" placeholder={'call Mum about the 25th\npassport photos #home 30m\nrent $1250 on the 1st monthly'} onkeydown={dumpKey}></textarea></div>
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
    <p class="lb-sp-empty">The Shelf is clear.</p>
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
      <div class="lb-sp-grid">
        <div class="lb-sp-left">{@render listbody()}</div>
        <aside class="lb-sp-right" aria-label="Triage">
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
  .lb-sp-wrap { padding: 12px 24px 24px; }
  .lb-sp-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; min-height: calc(100dvh - 48px - 34px - 12px - 24px - 34px - 32px - 40px); }
  .lb-sp-left { min-width: 0; padding-right: 24px; }
  .lb-sp-right { padding-left: 24px; border-left: 1px solid var(--lb-rule); }
  .lb-sp-tr-cap { font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); padding-bottom: 6px; border-bottom: 1px solid var(--lb-ink); }

  .lb-sp-dump { padding-bottom: 16px; border-bottom: 1px solid var(--lb-ink); }
  .lb-sp-dump-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 8px; }
  .lb-sp-h { font: 600 15px/1.25 var(--lb-f-ui); }
  .lb-sp-hint { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); letter-spacing: .01em; }
  .lb-sp-dump-box { border: 1px dashed var(--lb-ink-4); background: var(--lb-page); }
  .lb-sp-dump-box:focus-within { border: 1px solid var(--lb-ink); background: var(--lb-sheet); }
  /* the Meridian input reset zeroes textarea padding at high specificity, so the inset sits on a wrapper */
  .lb-sp-dump-ta { padding: 6px 10px; }
  .lb-sp-dump-box textarea {
    display: block; width: 100%; box-sizing: border-box; resize: none; min-height: 40px;
    font: 400 13px/20px var(--lb-f-ui); color: var(--lb-ink); background: transparent; border: 0; outline: none;
  }
  .lb-sp-dump-box textarea::placeholder { color: var(--lb-ink-3); opacity: 1; }
  .lb-sp-dump-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 4px 4px 10px; border-top: 1px solid var(--lb-rule-2); }

  .lb-sp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 14px 0 10px; }
  .lb-sp-sum { font: 400 12px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-sp-sum b { font: 600 15px/1.25 var(--lb-f-ui); color: var(--lb-ink); margin-right: 8px; }
  .lb-sp-sel { font: 600 12px/1.25 var(--lb-f-ui); color: var(--lb-ink); margin-left: 8px; }
  .lb-sp-sort { margin-left: auto; }

  .lb-sp-cols, .lb-sp-row { display: grid; grid-template-columns: 10px minmax(0, 1fr) 64px 64px 56px 150px; column-gap: 12px; align-items: center; }
  .lb-sp-cols { padding: 0 8px 4px; border-bottom: 1px solid var(--lb-ink); font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); }
  .lb-sp-c-dur { text-align: right; }
  .lb-sp-glabel { display: flex; justify-content: space-between; padding: 10px 8px 4px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); border-bottom: 1px solid var(--lb-rule-2); letter-spacing: .01em; }
  .lb-sp-row {
    min-height: 32px; padding: 2px 8px; border-bottom: 1px solid var(--lb-rule-2); cursor: default; outline-offset: -2px;
    transition: background-color var(--lb-d-step) var(--lb-ease); -webkit-user-select: none; user-select: none;
  }
  .lb-sp-row:hover { background: var(--lb-page-2); }
  .lb-sp-cur { background: var(--lb-page); box-shadow: inset 3px 0 0 var(--lb-ink); }
  .lb-sp-on { background: var(--lb-page-3); }
  .lb-sp-on:hover { background: var(--lb-page-3); }
  .lb-sp-sq { display: block; width: 9px; height: 9px; border: 1.5px solid var(--a); box-sizing: border-box; }
  .lb-sp-pri .lb-sp-sq { background: var(--a); }
  .lb-sp-main { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
  .lb-sp-t { flex: none; max-width: 60%; font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-sp-bang { font-weight: 600; margin-right: 4px; }
  .lb-sp-s { min-width: 0; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: .01em; }
  .lb-sp-area, .lb-sp-added { font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; }
  .lb-sp-dur { text-align: right; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); font-variant-numeric: tabular-nums; }
  .lb-sp-fit { color: var(--lb-ink); font-weight: 600; }
  .lb-sp-nofit { color: var(--lb-ink-3); }
  .lb-sp-acts { display: flex; justify-content: flex-end; gap: 4px; visibility: hidden; }
  .lb-sp-row:hover .lb-sp-acts, .lb-sp-row:focus-within .lb-sp-acts, .lb-sp-cur .lb-sp-acts { visibility: visible; }
  .lb-sp-act {
    height: 22px; margin: 0; padding: 0 7px; display: inline-flex; align-items: center; border: 1px solid var(--lb-rule); border-radius: 0; box-shadow: none;
    background: var(--lb-sheet); color: var(--lb-ink); font: 400 12px/1 var(--lb-f-ui); cursor: pointer; text-decoration: none;
  }
  .lb-sp-act:hover { border-color: var(--lb-ink); }
  .lb-sp-empty { padding: 16px 0; font: 400 13px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-sp-keys { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; padding-top: 10px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }

  .lb-sp-mh { padding: 2px 12px 6px; font: 600 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-sp-mcap { padding: 2px 12px 4px; font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); }
  .lb-sp-mt { font-weight: 600; font-variant-numeric: tabular-nums; }
  .lb-sp-mx { margin-left: auto; font-size: 11px; color: var(--lb-ink-3); }
  .lb-sp-mnone { padding: 2px 12px 6px; font: 400 12px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }

  /* tablet: Triage keeps 320; Area/Added columns drop below 1000 */
  @media (max-width: 1199px) {
    .lb-sp-wrap { padding: 12px 16px 16px; }
    .lb-sp-grid { grid-template-columns: minmax(0, 1fr) 320px; }
    .lb-sp-left { padding-right: 16px; }
    .lb-sp-right { padding-left: 16px; }
    .lb-sp-cols, .lb-sp-row { grid-template-columns: 10px minmax(0, 1fr) 56px 130px; }
    .lb-sp-c-area, .lb-sp-area, .lb-sp-c-added, .lb-sp-added { display: none; }
    .lb-sp-row { min-height: 40px; }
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

  /* phone: one column, rows 56, Triage in a sheet */
  .lb-sp-phone { padding: 0 16px 16px; }
  .lb-sp-ph-head { display: flex; align-items: baseline; gap: 10px; padding: 14px 0 12px; }
  .lb-sp-ph-t { font: 600 16px/1.25 var(--lb-f-ui); }
  .lb-sp-ph-s { margin-left: auto; font: 400 14px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  @media (max-width: 767px) {
    .lb-sp-dump-box textarea { font-size: 16px; line-height: 22px; }
    .lb-sp-hint { font-size: 12px; }
    .lb-sp-dump-foot { padding: 6px; }
    .lb-sp-sort, .lb-sp-sort :global(.lb-seg) { display: flex; width: 100%; }
    .lb-sp-sort :global(.lb-seg button) { flex: 1; justify-content: center; }
    .lb-sp-cols { display: none; }
    .lb-sp-row { grid-template-columns: 11px minmax(0, 1fr) auto; min-height: 56px; padding: 8px 4px; }
    .lb-sp-sq { width: 11px; height: 11px; }
    .lb-sp-t { font-size: 15px; }
    .lb-sp-s, .lb-sp-glabel { font-size: 12px; }
    .lb-sp-dur { font-size: 14px; }
    .lb-sp-glabel { padding: 12px 4px 4px; }
    .lb-sp-sum { display: none; }
    .lb-sp-th { display: flex; align-items: center; justify-content: space-between; padding: 0 16px 10px; }
    .lb-sp-th-t { font: 600 16px/1.25 var(--lb-f-ui); }
  }
</style>
