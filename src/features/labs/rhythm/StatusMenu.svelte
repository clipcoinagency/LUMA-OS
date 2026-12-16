<script lang="ts">
  // Life status chip + menu (DESIGN §5.27) for `date`. A status instead of a streak: it lowers capacity, pauses habit
  // marks, hides overdue counts and softens goals. Changing it is instant and reversible (toast with Z Undo).
  // Chip: a 26-high glass pill (LbChip's recipe), 7px shape glyph + label + chevron. Menu: an L3 popover with each
  // status as a rounded row and what it does; the current one is the accent tint with a "Now" tag.
  import type { DateKey, LifeStatus } from '../types';
  import { LIFE_STATUSES } from '../types';
  import { meridian } from '../data/store.svelte';
  import { STATUS_EFFECT, STATUS_LABEL } from '../logic/status';
  import { fmtDayShort, fmtDur } from '../logic/time';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import LbPopover from '../ui/LbPopover.svelte';
  import StatusGlyph from './StatusGlyph.svelte';

  let { date }: { date: DateKey } = $props();
  let open = $state(false);
  let chip: HTMLButtonElement | undefined = $state();
  let menu: HTMLDivElement | undefined = $state();
  const st = $derived(meridian.statusOn(date));
  const cap = $derived(meridian.day(date).capacity);

  async function pick(s: LifeStatus) {
    const prev = st.status;
    open = false;
    if (s === prev) return;
    await meridian.setStatus(s, date);
    const c = meridian.day(date).capacity;
    lbToast.show(`Status: ${STATUS_LABEL[s]}. Capacity is ${fmtDur(c.capacityMin)}${c.reason ? ` · ${STATUS_LABEL[c.reason]}` : ''}.`, { label: 'Undo', run: () => meridian.setStatus(prev, date) });
  }

  // ↑/↓ move between the menu rows (Esc is handled by the popover)
  function moveFocus(dir: 1 | -1) {
    const rows = [...(menu?.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]') ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[(i + dir + rows.length) % rows.length]?.focus();
  }
  $effect(() => {
    if (!open) return;
    queueMicrotask(() => menu?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus());
    return labsKeys.register([
      { key: 'ArrowDown', run: () => moveFocus(1) },
      { key: 'ArrowUp', run: () => moveFocus(-1) },
    ]);
  });
</script>

<button type="button" class="lb-st-chip lb-sheen" bind:this={chip} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}
  title={STATUS_EFFECT[st.status]} aria-label="Life status: {STATUS_LABEL[st.status]}. {STATUS_EFFECT[st.status]}">
  <StatusGlyph status={st.status} /><span>{STATUS_LABEL[st.status]}</span><svg class="lb-st-caret" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 3 4 5.5 6.5 3" /></svg>
</button>

<LbPopover {open} anchor={chip} onclose={() => (open = false)} label="Life status" role="menu" width={300}>
  <div class="lb-st-menu" bind:this={menu}>
    <p class="lb-st-head">Life status <span>a status, not a streak</span></p>
    {#each LIFE_STATUSES as s (s)}
      <button type="button" class="lb-row lb-st-row" role="menuitemradio" aria-checked={s === st.status} onclick={() => pick(s)}>
        <span class="lb-st-g"><StatusGlyph status={s} size={9} /></span>
        <span class="lb-st-txt"><span class="lb-st-l">{STATUS_LABEL[s]}</span><span class="lb-st-e">{STATUS_EFFECT[s]}</span></span>
        {#if s === st.status}<span class="lb-st-on" aria-hidden="true">Now</span>{/if}
      </button>
    {/each}
    <div class="lb-sep"></div>
    <p class="lb-st-foot">
      Capacity {fmtDayShort(date)}: <b>{fmtDur(cap.capacityMin)}</b>{#if cap.reason}{' '}· {STATUS_LABEL[cap.reason]}{/if}
      {#if st.since && st.status !== 'active'}<br />Since {fmtDayShort(st.since)}{st.status === 'rest' ? ' · ends by itself after 7 days' : ''}{/if}
    </p>
  </div>
</LbPopover>

<style>
  .lb-st-chip {
    position: relative; display: inline-flex; align-items: center; gap: 7px; height: 26px; padding: 0 10px 0 11px; margin: 0; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); white-space: nowrap; cursor: pointer;
    box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-st-chip:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-st-chip:active { transform: scale(var(--lb-press)); }
  .lb-st-chip[aria-expanded='true'] { background: var(--lb-gloss), var(--lb-accent-t); color: var(--lb-accent-ink); box-shadow: inset 0 0 0 1px var(--lb-accent-glow); transform: none; }
  .lb-st-caret { fill: none; stroke: currentColor; stroke-width: 1.5px; stroke-linecap: round; stroke-linejoin: round; color: var(--lb-ink-3); transition: transform var(--lb-d-step) var(--lb-ease); }
  .lb-st-chip[aria-expanded='true'] .lb-st-caret { transform: rotate(180deg); color: var(--lb-accent-ink); }
  .lb-st-head { margin: 4px 14px 8px; font: 600 var(--lb-t-h) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .lb-st-head span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-st-menu .lb-st-row { min-height: 44px; align-items: center; padding-top: 5px; padding-bottom: 5px; gap: 10px; }
  .lb-st-menu .lb-st-row[aria-checked='true'] { background: var(--lb-accent-t); color: var(--lb-accent-ink); }
  .lb-st-g {
    width: 22px; height: 22px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink);
  }
  .lb-st-row[aria-checked='true'] .lb-st-g { color: var(--lb-accent-ink); }
  .lb-st-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lb-st-l { font: 600 12.5px/1.2 var(--lb-f-ui); }
  .lb-st-e { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: normal; }
  .lb-st-row[aria-checked='true'] .lb-st-e { color: var(--lb-ink-2); }
  .lb-st-on {
    margin-left: auto; flex: none; padding: 3px 8px; border-radius: var(--lb-r-pill); background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft);
    font: 600 10.5px/1.2 var(--lb-f-ui); color: var(--lb-accent-ink);
  }
  .lb-st-foot { margin: 0 14px 4px; font: 400 var(--lb-t-meta) var(--lb-f-ui); line-height: 1.45; color: var(--lb-ink-3); }
  .lb-st-foot b { color: var(--lb-ink); font-weight: 600; }
  @media (max-width: 767px) {
    .lb-st-chip { height: 32px; font-size: 13px; padding: 0 12px; }
    .lb-st-menu .lb-st-row { min-height: 52px; }
    .lb-st-e, .lb-st-head span, .lb-st-foot, .lb-st-on { font-size: 12px; }
    .lb-st-head { font-size: 14px; }
  }
</style>
