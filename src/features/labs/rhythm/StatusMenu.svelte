<script lang="ts">
  // Life status chip + menu (DESIGN §5.27) for `date`. A status instead of a streak: it lowers capacity, pauses habit
  // marks, hides overdue counts and softens goals. Changing it is instant and reversible (toast with Z Undo).
  // Chip: 24 high, 1px ink-2 border, 12px, 7px shape glyph + label + ▾. Menu: each status with what it does.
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

<button type="button" class="lb-st-chip" bind:this={chip} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}
  title={STATUS_EFFECT[st.status]} aria-label="Life status: {STATUS_LABEL[st.status]}. {STATUS_EFFECT[st.status]}">
  <StatusGlyph status={st.status} /><span>{STATUS_LABEL[st.status]}</span><span class="lb-st-caret" aria-hidden="true">▾</span>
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
    display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; margin: 0; border: 1px solid var(--lb-ink-2); border-radius: 0;
    background: var(--lb-sheet); color: var(--lb-ink); font: 400 12px/1 var(--lb-f-ui); white-space: nowrap; box-shadow: none; cursor: pointer;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-st-chip:hover { background: var(--lb-page-2); }
  .lb-st-caret { font-size: 11px; color: var(--lb-ink-2); }
  .lb-st-head { margin: 0 12px 4px; font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); display: flex; justify-content: space-between; }
  .lb-st-head span { font-weight: 400; text-transform: none; letter-spacing: .01em; color: var(--lb-ink-3); }
  .lb-st-menu .lb-st-row { min-height: 40px; align-items: center; padding-top: 4px; padding-bottom: 4px; }
  .lb-st-row[aria-checked='true'] { background: var(--lb-page-2); }
  .lb-st-g { width: 12px; display: inline-flex; justify-content: center; color: var(--lb-ink); }
  .lb-st-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lb-st-l { font: 600 12.5px/1.2 var(--lb-f-ui); }
  .lb-st-e { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); white-space: normal; }
  .lb-st-on { margin-left: auto; font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-st-foot { margin: 0 12px; font: 400 11px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-st-foot b { color: var(--lb-ink); font-weight: 600; }
  @media (max-width: 767px) {
    .lb-st-chip { height: 32px; font-size: 13px; }
    .lb-st-caret { font-size: 12px; }
    .lb-st-menu .lb-st-row { min-height: 48px; }
    .lb-st-e, .lb-st-head, .lb-st-foot, .lb-st-on { font-size: 12px; }
  }
</style>
