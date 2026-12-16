<script lang="ts">
  // Triage (DESIGN §5.15, right column of the Shelf page; a bottom sheet on the phone): one Shelf row at a time.
  //  - the raw line in the voice type, editable with the command-bar parser (live token underlines); Enter saves it
  //  - the parse row: Becomes · Amount · Repeats · Next · Area (same as Ctrl K)
  //  - Area and duration quick-sets (Meridian rows only — a Life OS task is read here, never rewritten)
  //  - Today's / tomorrow's gaps as mini strips: click a gap to place the item there
  //  - Place · Make task (the explicit Life OS write) · Drop
  import { addDays } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { parseLine } from '../logic/parse';
  import { AREA_LABEL } from '../logic/areas';
  import { fmtDayShort, fmtDur } from '../logic/time';
  import { LIFE_AREAS, type Area } from '../types';
  import LbButton from '../ui/LbButton.svelte';
  import LbSegmented from '../ui/LbSegmented.svelte';
  import LbBoundary from '../ui/LbBoundary.svelte';
  import TokenField from '../command/TokenField.svelte';
  import { parseFacts } from '../command/commands';
  import GapStrip from './GapStrip.svelte';
  import { durOf, rowSub, type ShelfRow } from './shelf';
  import { dropRow, fileGoalStep, makeTaskRow, placeFirst, placeShelfId } from './place.svelte';

  let { row, editTick = 0, compact = false }: {
    row: ShelfRow;
    /** bump to focus the edit line ("Edit") */
    editTick?: number;
    /** phone sheet: tighter head */
    compact?: boolean;
  } = $props();

  const editable = $derived(row.kind !== 'task');
  let draft = $state('');
  let editEl: HTMLInputElement | undefined = $state();
  let lastId = '';
  $effect(() => { if (row.id !== lastId) { lastId = row.id; draft = row.raw; } });
  $effect(() => { if (editTick > 0) queueMicrotask(() => editEl?.focus()); });

  const parse = $derived(parseLine(draft || row.raw, { today: meridian.today }));
  const facts = $derived(parseFacts(parse));
  const dirty = $derived(editable && draft.trim() !== row.raw.trim() && !!parse.title);
  const dur = $derived(durOf(row));
  const tomorrow = $derived(addDays(meridian.today, 1));
  const kindLabel = $derived(row.kind === 'task' ? (row.origin === 'carried' ? 'Life OS task · overdue' : 'Life OS task · no date') : row.kind === 'goal' || row.goal ? `Goal step · ${row.goal?.goalTitle ?? ''}` : row.sample ? 'Sample · Meridian Shelf' : 'Meridian Shelf · not in Life OS');

  /** the Meridian Shelf item behind this row (a goal step is filed first) */
  async function mine() {
    if (row.shelf) return row.shelf;
    if (row.kind === 'goal') return fileGoalStep(row);
    return null;
  }
  async function save() {
    if (!dirty) return;
    const s = await mine();
    if (!s) return;
    const p = parse;
    await meridian.updateShelf(s.id, { raw: draft.trim(), title: p.title, durationMin: p.durationMin ?? s.durationMin, priority: p.priority, flexible: p.flexible || s.flexible, ...(p.area ? { area: p.area } : {}) });
  }
  async function setArea(a: Area) { const s = await mine(); if (s) await meridian.updateShelf(s.id, { area: a }); }
  async function setDur(m: number) { const s = await mine(); if (s) await meridian.updateShelf(s.id, { durationMin: m }); }
  const DURS = [15, 30, 45, 60, 90, 120];
  const areaOpts = LIFE_AREAS.map((a) => ({ value: a, label: AREA_LABEL[a] }));

  function key(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); void save(); }
    else if (e.key === 'Escape' && dirty) { e.preventDefault(); e.stopPropagation(); draft = row.raw; }
  }
</script>

<section class="lb-tr" class:lb-tr-compact={compact} aria-label="Triage: {row.title}">
  {#if !compact}<p class="lb-tr-cap">Triage</p>{/if}
  <p class="lb-tr-kind">{kindLabel}</p>
  <p class="lb-tr-raw">{row.raw}</p>
  <p class="lb-tr-sub">{rowSub(row, meridian.today)}</p>

  {#if editable}
    <div class="lb-tr-edit">
      <span class="lb-tr-prompt" aria-hidden="true">›</span>
      <TokenField bind:value={draft} bind:inputEl={editEl} today={meridian.today} label="Edit the line" placeholder="Edit the line" onkeydown={key} />
      {#if dirty}<LbButton size="sm" variant="primary" key="Enter" onclick={save}>Save</LbButton>{/if}
    </div>
  {/if}

  <dl class="lb-tr-facts">
    <div><dt>Becomes</dt><dd>{facts.becomes}</dd></div>
    <div class:lb-tr-t-amount={facts.amount !== '—'}><dt>Amount</dt><dd class="lb-tr-amount">{facts.amount}</dd></div>
    <div class:lb-tr-t-repeat={facts.repeats !== '—'}><dt>Repeats</dt><dd class="lb-tr-repeat">{facts.repeats}</dd></div>
    <div class:lb-tr-t-when={facts.next !== '—'}><dt>Next</dt><dd class="lb-tr-when">{facts.next}</dd></div>
    <div class="lb-tr-t-area"><dt>Area</dt><dd class="lb-tr-area">{facts.area === '—' ? AREA_LABEL[row.area] : facts.area}{#if facts.areaGuess || facts.area === '—'}<span class="lb-tr-guess">guessed</span>{/if}</dd></div>
  </dl>

  {#if editable}
    <div class="lb-tr-set">
      <span class="lb-tr-lab">Area</span>
      <LbSegmented options={areaOpts} value={row.area === 'buffer' ? 'work' : row.area} onchange={(a) => setArea(a)} label="Area" size={compact ? 'touch' : 'md'} />
    </div>
    <div class="lb-tr-set">
      <span class="lb-tr-lab">Takes</span>
      <LbSegmented options={DURS.map((m) => ({ value: m, label: fmtDur(m) }))} value={row.durationMin ?? -1} onchange={(m) => setDur(m)} label="Duration" size={compact ? 'touch' : 'md'} />
    </div>
  {/if}

  <div class="lb-tr-gaps">
    <p class="lb-tr-h">Today's gaps <span>· click one to place {fmtDur(dur)}{row.durationMin ? '' : ' (assumed)'}</span></p>
    <GapStrip date={meridian.today} {dur} onpick={(s) => placeShelfId(row.id, meridian.today, s, s + dur)} />
    <p class="lb-tr-h lb-tr-h2">Tomorrow · {fmtDayShort(tomorrow)}</p>
    <GapStrip date={tomorrow} {dur} label="Tomorrow's gaps" onpick={(s) => placeShelfId(row.id, tomorrow, s, s + dur)} />
  </div>

  <div class="lb-tr-acts">
    <LbButton variant="primary" size={compact ? 'touch' : 'md'} onclick={() => placeFirst(row)}>Place at the next free slot</LbButton>
    {#if row.kind === 'task'}
      <LbButton variant="outline" size={compact ? 'touch' : 'md'} href="#/tasks">Open in Life OS Tasks</LbButton>
    {:else}
      {#if !row.sample}<LbButton variant="outline" size={compact ? 'touch' : 'md'} onclick={() => makeTaskRow(row)} title="Creates a task in Life OS Tasks">Make task</LbButton>{/if}
      <LbButton variant="quiet" size={compact ? 'touch' : 'md'} key="Del" onclick={() => dropRow(row)}>{row.kind === 'goal' ? 'Hide' : 'Drop'}</LbButton>
    {/if}
  </div>
  <p class="lb-tr-note">Suggest the best time <LbBoundary reason="needs AI or a server" /></p>
</section>

<style>
  /* glass v2 (GLASS.md §9.5): Triage sits in the hero L2 card (desktop) or the L3 phone sheet. The line is the voice,
     the parse facts are small glass tiles tinted by token type (the same colours as the underlines), the edit line is an
     input well that turns white glass with the glow ring, and the actions are LbButtons. */
  .lb-tr { display: grid; gap: 12px; align-content: start; }
  .lb-tr-cap { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-tr-kind {
    justify-self: start; display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    font: 500 11.5px/1 var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-tr-raw { margin-top: -2px; font: 550 var(--lb-t-voice-s) var(--lb-f-voice); letter-spacing: var(--lb-track-title); color: var(--lb-ink); overflow-wrap: anywhere; }
  .lb-tr-sub { margin-top: -8px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tr-edit {
    display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 4px 0 12px; box-sizing: border-box; border-radius: var(--lb-r-md);
    background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-tr-edit:hover { background: var(--lb-fill-2); }
  .lb-tr-edit:focus-within { background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  .lb-tr-prompt { font: 500 16px/1 var(--lb-f-ui); color: var(--lb-ink-3); transition: color var(--lb-d-hover) var(--lb-ease); }
  .lb-tr-edit:focus-within .lb-tr-prompt { color: var(--lb-accent-ink); }
  /* the parse facts: five small glass tiles; a token's tile carries its soft tint */
  .lb-tr-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 0; padding: 0; }
  .lb-tr-facts div {
    display: grid; gap: 3px; min-width: 0; padding: 8px 10px; border-radius: var(--lb-r-md);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-tr-facts .lb-tr-t-when { background: var(--lb-gloss), var(--lb-a-work-t); }
  .lb-tr-facts .lb-tr-t-repeat { background: var(--lb-gloss), var(--lb-a-body-t); }
  .lb-tr-facts .lb-tr-t-amount { background: var(--lb-gloss), var(--lb-a-money-t); }
  .lb-tr-facts .lb-tr-t-area { grid-column: span 2; background: var(--lb-gloss), var(--lb-a-home-t); }
  .lb-tr-facts dt { font: 500 11px/1.2 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tr-facts dd { margin: 0; font: 600 13px/1.25 var(--lb-f-ui); color: var(--lb-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-tr-when { color: var(--lb-a-work); }
  .lb-tr-repeat { color: var(--lb-a-body); }
  .lb-tr-amount { color: var(--lb-a-money); }
  .lb-tr-area { color: var(--lb-a-home); }
  .lb-tr-guess { margin-left: 4px; font-weight: 400; font-size: 11px; color: var(--lb-ink-3); }
  /* Area / Takes: the label sits above a full-width pill track (the gliding thumb needs one line, so it never wraps) */
  .lb-tr-set { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .lb-tr-set :global(.lb-seg) { display: flex; width: 100%; }
  .lb-tr-set :global(.lb-seg button) { flex: 1 1 0; min-width: 0; justify-content: center; padding: 0 4px; }
  .lb-tr-lab { font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tr-gaps {
    padding: 12px 12px 6px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-tr-h { font: 600 var(--lb-t-h) var(--lb-f-ui); color: var(--lb-ink); margin-bottom: 12px; }
  .lb-tr-h span { font-weight: 400; font-size: 11.5px; color: var(--lb-ink-3); }
  .lb-tr-h2 { margin-top: 10px; }
  .lb-tr-acts { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 4px; }
  .lb-tr-note { display: flex; align-items: center; gap: 8px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tr-compact { padding: 6px 18px 18px; }
  .lb-tr-compact .lb-tr-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media (max-width: 767px) {
    .lb-tr-kind, .lb-tr-sub, .lb-tr-facts dt, .lb-tr-lab, .lb-tr-note, .lb-tr-guess, .lb-tr-h span { font-size: 12px; }
    .lb-tr-facts dd { font-size: 14px; }
    .lb-tr-kind { height: 26px; }
    .lb-tr-edit { min-height: 44px; border-radius: var(--lb-r-lg); }
  }
</style>
