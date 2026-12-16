<script lang="ts">
  // Day type chip + menu (DESIGN §5.3): "Office day ▾" → a menu of day types with each type's capacity. Choosing one
  // sets it for this date only (Meridian rhythm). The four starter types are saved into Meridian the first time one is
  // picked. Nothing here touches Life OS.
  import type { DateKey, DayType } from '../types';
  import { DAY_TYPE_STARTERS, STANDARD_DAY, meridian } from '../data/store.svelte';
  import { weekday } from '../../../lib/util/dates';
  import { fmtDur } from '../logic/time';
  import LbPopover from '../ui/LbPopover.svelte';

  let { date, phone = false }: { date: DateKey; phone?: boolean } = $props();
  let open = $state(false);
  let btn: HTMLButtonElement | undefined = $state();

  const STARTERS: Omit<DayType, 'updatedAt'>[] = DAY_TYPE_STARTERS;
  const current = $derived(meridian.dayTypeOn(date));
  const options = $derived.by(() => {
    const saved = meridian.dayTypes.map((t) => ({ id: t.id, name: t.name, capacityMin: t.capacityMin, starter: null as Omit<DayType, 'updatedAt'> | null }));
    const extra = STARTERS.filter((s) => !saved.some((t) => t.id === s.id || t.name === s.name)).map((s) => ({ id: s.id, name: s.name, capacityMin: s.capacityMin, starter: s }));
    return [...saved, ...extra];
  });

  async function pick(o: (typeof options)[number] | null) {
    open = false;
    if (o?.starter) await meridian.saveDayType(o.starter);
    // a weekend is a Rest day by default, so "Standard day" there is an explicit choice
    const wd = weekday(date);
    await meridian.setDayType(date, o ? o.id : wd === 0 || wd === 6 ? STANDARD_DAY : null);
  }
</script>

<button type="button" class="lb-dt lb-sheen" class:lb-phone={phone} bind:this={btn} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>
  {current?.name ?? 'Standard day'}<svg class="lb-car" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 4 5 6.5 7.5 4" /></svg>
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
  /* Day type chip (GLASS.md §9.2 chip recipe): a 26-high glass pill with a chevron; the menu rows carry a round
     radio dot (accent with a tint halo when chosen). */
  .lb-dt {
    position: relative; display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 9px 0 11px; margin: 0; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2); color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); white-space: nowrap; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-hover) var(--lb-ease-spring);
  }
  .lb-dt:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-dt:active { transform: scale(var(--lb-press)); }
  .lb-dt[aria-expanded='true'] { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  .lb-phone { height: 34px; font-size: 13px; padding: 0 11px 0 13px; }
  .lb-car { fill: none; stroke: var(--lb-ink-3); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; transition: transform var(--lb-d-step) var(--lb-ease-spring); }
  .lb-dt[aria-expanded='true'] .lb-car { transform: rotate(180deg); }
  .lb-on { flex: none; width: 8px; height: 8px; box-sizing: border-box; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--lb-edge-3); }
  .lb-on.lb-sel { background: var(--lb-accent-fill); box-shadow: 0 0 0 3px var(--lb-accent-t), 0 0 8px var(--lb-accent-glow); }
  .lb-cap { margin-left: auto; color: var(--lb-ink-3); font-variant-numeric: tabular-nums; }
  .lb-note { margin: 0; padding: 4px 12px 6px; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
</style>
