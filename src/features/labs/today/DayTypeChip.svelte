<script lang="ts">
  // Day type chip + menu (DESIGN §5.3): "Office day ▾" → a menu of day types with each type's capacity. Choosing one
  // sets it for this date only (Meridian rhythm). The four starter types are saved into Meridian the first time one is
  // picked. Nothing here touches Life OS.
  import type { DateKey, DayType } from '../types';
  import { meridian } from '../data/store.svelte';
  import { fmtDur } from '../logic/time';
  import LbPopover from '../ui/LbPopover.svelte';

  let { date, phone = false }: { date: DateKey; phone?: boolean } = $props();
  let open = $state(false);
  let btn: HTMLButtonElement | undefined = $state();

  const STARTERS: Omit<DayType, 'updatedAt'>[] = [
    { id: 'dt_office', name: 'Office day', capacityMin: 485, defaultFor: [], frame: [] },
    { id: 'dt_home', name: 'Home day', capacityMin: 420, defaultFor: [], frame: [] },
    { id: 'dt_light', name: 'Light day', capacityMin: 240, defaultFor: [], frame: [] },
    { id: 'dt_rest', name: 'Rest day', capacityMin: 120, defaultFor: [], frame: [] },
  ];
  const current = $derived(meridian.dayTypeOn(date));
  const options = $derived.by(() => {
    const saved = meridian.dayTypes.map((t) => ({ id: t.id, name: t.name, capacityMin: t.capacityMin, starter: null as Omit<DayType, 'updatedAt'> | null }));
    const extra = STARTERS.filter((s) => !saved.some((t) => t.id === s.id || t.name === s.name)).map((s) => ({ id: s.id, name: s.name, capacityMin: s.capacityMin, starter: s }));
    return [...saved, ...extra];
  });

  async function pick(o: (typeof options)[number] | null) {
    open = false;
    if (o?.starter) await meridian.saveDayType(o.starter);
    await meridian.setDayType(date, o ? o.id : null);
  }
</script>

<button type="button" class="lb-dt" class:lb-phone={phone} bind:this={btn} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>
  {current?.name ?? 'Standard day'}<span class="lb-car" aria-hidden="true">▾</span>
</button>
<LbPopover {open} anchor={btn} onclose={() => (open = false)} label="Day type" role="menu" width={260}>
  <button type="button" class="lb-row" role="menuitemradio" aria-checked={!current} onclick={() => pick(null)}>
    <i class="lb-on" class:lb-sel={!current} aria-hidden="true"></i>Standard day<span class="lb-cap">{fmtDur(meridian.prefs.defaultCapacityMin)}</span>
  </button>
  {#each options as o (o.id)}
    <button type="button" class="lb-row" role="menuitemradio" aria-checked={current?.id === o.id} onclick={() => pick(o)}>
      <i class="lb-on" class:lb-sel={current?.id === o.id} aria-hidden="true"></i>{o.name}<span class="lb-cap">{fmtDur(o.capacityMin)}</span>
    </button>
  {/each}
  <div class="lb-sep"></div>
  <p class="lb-note">Applies to this day only. Capacity is open time for planned work.</p>
</LbPopover>

<style>
  .lb-dt {
    display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; margin: 0; border: 1px solid var(--lb-ink-2); border-radius: 0;
    background: var(--lb-sheet); color: var(--lb-ink); font: 400 12px/1 var(--lb-f-ui); white-space: nowrap; box-shadow: none; cursor: pointer;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-dt:hover { background: var(--lb-page-2); }
  .lb-phone { height: 32px; font-size: 13px; padding: 0 10px; }
  .lb-car { font-size: 11px; line-height: 1; color: var(--lb-ink-2); }
  .lb-on { flex: none; width: 7px; height: 7px; border: 1px solid var(--lb-rule); }
  .lb-on.lb-sel { background: var(--lb-ink); border-color: var(--lb-ink); }
  .lb-cap { margin-left: auto; color: var(--lb-ink-3); }
  .lb-note { margin: 0; padding: 2px 12px 4px; font: 400 11px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
</style>
