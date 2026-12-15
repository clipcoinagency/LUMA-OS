<script lang="ts">
  // Day header (DESIGN §5.13): weekday (+ day type) and the money marker · date numeral and the 28px Day Dial ·
  // capacity "planned / capacity" with drift or skipped count · the capacity bar. Over capacity: a 3px course rule on
  // top, "Over by 1h 10m" + R Reflow, the bar in course. While a card is dragged over the day, the figures are the
  // projected ones (§8.6 step 5).
  import type { DayModel } from '../../logic/day';
  import type { DayType, Lens } from '../../types';
  import type { MoneyFacts } from '../../data/adapter';
  import { fmtDur, fmtMoney, weekdayShort, dayNum, fmtDayShort } from '../../logic/time';
  import { STATUS_LABEL } from '../../logic/status';
  import { meridian } from '../../data/store.svelte';
  import LbKey from '../../ui/LbKey.svelte';
  import DayDial from '../../dial/DayDial.svelte';
  import { focusMinutes } from './geometry';

  let { model, lens, money, type, projected = null, active = false, onreflow, onopen }: {
    model: DayModel;
    lens: Lens;
    money: MoneyFacts | null;
    type: DayType | null;
    /** planned minutes while a card is dragged over this day */
    projected?: number | null;
    /** the day holds the selection / the Day zoom shows it */
    active?: boolean;
    onreflow: (date: string, el: HTMLElement) => void;
    onopen: (date: string) => void;
  } = $props();

  let host: HTMLElement | undefined = $state();
  const d = $derived(model.date);
  const cap = $derived(model.capacity);
  const planned = $derived(projected ?? cap.plannedMin);
  const overMin = $derived(Math.max(0, planned - cap.capacityMin));
  const over = $derived(overMin > 0);
  // a closed day keeps the figure it was closed with (Review); else the live diff
  const kept = $derived(meridian.rhythmOn(model.date)?.keptPct ?? (meridian.snapshotOn(model.date) ? model.diff.keptPct : null));
  const fill = $derived(model.closed ? (kept ?? 100) / 100 : cap.capacityMin > 0 ? Math.min(1, planned / cap.capacityMin) : 0);
  const bills = $derived(money?.billsDue.filter((b) => b.date === d) ?? []);
  const pays = $derived(money?.income.filter((x) => x.date === d) ?? []);
  const safe = $derived(money?.financeActive && money.safeDailyMinor != null && !model.isPast ? `${fmtMoney(money.safeDailyMinor, money.currency)} safe` : null);
  const marker = $derived(bills[0] ? { dir: 'out' as const, text: `▼ ${bills[0].name} ${fmtMoney(bills[0].amountMinor, bills[0].currency)}${bills.length > 1 ? ` +${bills.length - 1}` : ''}` }
    : pays[0] ? { dir: 'in' as const, text: `▲ ${pays[0].note || 'Payday'} ${fmtMoney(pays[0].amountMinor, money?.currency, 'in')}` } : null);
  const drift = $derived.by(() => {
    const lived = model.blocks.filter((b) => b.drift !== null && (b.state === 'lived' || b.state === 'running'));
    const last = lived[lived.length - 1];
    return last?.drift ?? null;
  });
  const skipped = $derived(model.blocks.filter((b) => b.state === 'skipped').length);
  const focus = $derived(lens === 'focus' ? focusMinutes(model.blocks) : 0);
  const dialLabel = $derived(`${weekdayShort(d)}: ${fmtDur(cap.plannedMin)} planned, ${fmtDur(cap.livedMin)} lived`);
</script>

<div class="lb-dh" class:lb-dh-today={model.isToday} class:lb-dh-over={over} class:lb-dh-act={active} class:lb-dh-closed={model.closed} bind:this={host} data-dh={d} role="group" data-lb-zoom-anchor={model.isToday ? "" : undefined}
  aria-label="{fmtDayShort(d)}{model.isToday ? ', today' : ''}: {fmtDur(planned)} planned of {fmtDur(cap.capacityMin)}{over ? `, over by ${fmtDur(overMin)}` : ''}">
  <div class="lb-r1">
    <span class="lb-wd">{model.isToday ? 'Today' : weekdayShort(d)}{#if type}<span class="lb-type">{' '}· {type.name.replace(/ day$/i, '')}</span>{/if}</span>
    {#if lens === 'money'}
      {#if safe}<span class="lb-safe">{safe}</span>{:else if !money?.financeActive}<span class="lb-safe" aria-label="No Finance data">—</span>{/if}
    {:else if marker}
      <span class="lb-money">{marker.text}</span>
    {:else if safe}
      <span class="lb-safe">{safe}</span>
    {/if}
  </div>
  <div class="lb-r2">
    <button type="button" class="lb-num" onclick={() => onopen(d)} title="Open {fmtDayShort(d)} at Day zoom">{dayNum(d)}</button>
    {#if lens === 'money' && marker}<span class="lb-money lb-money-2">{marker.text}</span>{/if}
    <span class="lb-dial"><DayDial date={d} size={28} label={dialLabel} /></span>
  </div>
  <div class="lb-r3">
    {#if lens === 'focus'}
      <span>Focus {fmtDur(focus)}</span>
    {:else if model.closed}
      <span>Closed{kept !== null ? ` · ${kept}% kept` : ''}</span>
    {:else if over}
      <!-- course: over capacity (§2.3) -->
      <span class="lb-overt">Over by {fmtDur(overMin)}</span>
      {#if projected === null}
        <button type="button" class="lb-rf" onclick={() => host && onreflow(d, host)}><LbKey keys="R" />Reflow</button>
      {/if}
    {:else}
      <span>{fmtDur(planned)} / {fmtDur(cap.capacityMin)}{#if cap.reason}<span class="lb-why">{' '}· {STATUS_LABEL[cap.reason]}</span>{/if}</span>
      {#if drift !== null && drift !== 0}<span class="lb-drift">{drift > 0 ? '+' : '−'}{fmtDur(Math.abs(drift))}</span>
      {:else if skipped}<span class="lb-skip">{skipped} skipped</span>{/if}
    {/if}
  </div>
  <div class="lb-r4" aria-hidden="true"><i style="width:{over ? 100 : fill * 100}%"></i></div>
</div>

<style>
  .lb-dh {
    position: relative; box-sizing: border-box; height: 88px; padding: 8px 10px 0; border-left: 1px solid var(--lb-rule);
    display: grid; grid-template-rows: 16px 30px 16px 4px; row-gap: 3px; align-content: start; background: var(--lb-page); min-width: 0;
  }
  .lb-dh-today { background: var(--lb-sheet); }
  .lb-dh-over { box-shadow: inset 0 3px 0 var(--lb-course); }
  .lb-r1, .lb-r2, .lb-r3 { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
  .lb-wd { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-dh-today .lb-wd { color: var(--lb-ink); font-weight: 600; }
  .lb-type { color: var(--lb-ink-3); font-weight: 400; }
  .lb-money { font: 600 11px/1 var(--lb-f-ui); color: var(--lb-a-money); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-money-2 { flex: 1; text-align: right; }
  .lb-safe { font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-num {
    margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; cursor: pointer;
    font: 300 var(--lb-t-fig-s) var(--lb-f-ui); color: var(--lb-ink); line-height: 30px;
  }
  .lb-num:hover { text-decoration: underline 1px var(--lb-ink-4); text-underline-offset: 3px; }
  .lb-dh-today .lb-num { font-weight: 600; }
  .lb-dial { display: inline-flex; flex: none; width: 28px; height: 28px; }
  .lb-r3 { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; }
  .lb-r3 > span:first-child { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-why { color: var(--lb-ink-3); }
  .lb-drift { color: var(--lb-course); font-weight: 600; }
  .lb-skip { color: var(--lb-ink-3); }
  .lb-overt { color: var(--lb-course); font-weight: 600; }
  .lb-rf {
    display: inline-flex; align-items: center; gap: 3px; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none;
    color: var(--lb-course); font: 400 12px/1 var(--lb-f-ui); cursor: pointer;
  }
  .lb-rf:hover { text-decoration: underline 1px var(--lb-course); text-underline-offset: 2px; }
  .lb-r4 { position: relative; height: 4px; background: var(--lb-rule-2); }
  .lb-r4 i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--lb-ink); transition: width var(--lb-d-snap) var(--lb-ease); }
  .lb-dh-closed .lb-r4 i { background: var(--lb-ink-2); }
  .lb-dh-act { background: var(--lb-sheet); }
  .lb-dh-over .lb-r4 { background: var(--lb-course-t); }
  .lb-dh-over .lb-r4 i { background: var(--lb-course); }
</style>
