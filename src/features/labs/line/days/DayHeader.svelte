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
  import LbLiquid from '../../ui/LbLiquid.svelte';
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
  // a narrow column (5–7 days) keeps the one figure that matters: figures compact below ~150px, Reflow shrinks to a key
  let hw = $state(200);
  const compact = $derived(hw < 150);
  const cmp = (m: number): string => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h === 0 ? `${r}m` : r === 0 ? `${h}h` : `${h}h${String(r).padStart(2, '0')}`; };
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

<div class="lb-dh" class:lb-dh-today={model.isToday} class:lb-dh-over={over} class:lb-dh-act={active} class:lb-dh-closed={model.closed} bind:this={host} bind:clientWidth={hw} data-dh={d} role="group" data-lb-zoom-anchor={model.isToday ? "" : undefined}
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
      <span class="lb-overt" title={compact ? `Over by ${fmtDur(overMin)}` : undefined}>{compact ? `+${cmp(overMin)}` : `Over by ${fmtDur(overMin)}`}</span>
      {#if projected === null}
        <button type="button" class="lb-rf" class:lb-rf-ico={compact} title="Reflow {fmtDayShort(d)}" aria-label="Reflow {fmtDayShort(d)}" onclick={() => host && onreflow(d, host)}><LbKey keys="R" />{#if !compact}Reflow{/if}</button>
      {/if}
    {:else}
      <span title={compact ? `${fmtDur(planned)} planned of ${fmtDur(cap.capacityMin)}` : undefined}>{compact ? `${cmp(planned)} / ${cmp(cap.capacityMin)}` : `${fmtDur(planned)} / ${fmtDur(cap.capacityMin)}`}{#if cap.reason && !compact}<span class="lb-why">{' '}· {STATUS_LABEL[cap.reason]}</span>{/if}</span>
      {#if drift !== null && drift !== 0}<span class="lb-drift">{drift > 0 ? '+' : '−'}{compact ? cmp(Math.abs(drift)) : fmtDur(Math.abs(drift))}</span>
      {:else if skipped}<span class="lb-skip">{skipped} skipped</span>{/if}
    {/if}
  </div>
  <!-- capacity: a liquid glass tube (GLASS.md §10.3), course when over; a closed day keeps a quiet ink bar -->
  <div class="lb-r4" aria-hidden="true">
    {#if model.closed}<i class="lb-r4-c" style="width:{fill * 100}%"></i>{:else}<LbLiquid value={over ? 1 : fill} {over} thick={6} />{/if}
  </div>
</div>

<style>
  /* A day header in the sticky glass bar (GLASS.md §9.7): clear, a hairline between days. Today wears the accent wash
     and its date is an accent pill. The capacity bar is a rounded pill; over capacity turns it course and lights a
     course cap along the top. */
  .lb-dh {
    position: relative; box-sizing: border-box; height: 88px; padding: 9px 8px 0 11px; border-left: 1px solid var(--lb-rule-2);
    display: grid; grid-template-rows: 16px 30px 16px 6px; row-gap: 3px; align-content: start; background: transparent; min-width: 0;
  }
  .lb-dh-today::before { content: ''; position: absolute; inset: 0; background: var(--lb-accent-t); opacity: .7; pointer-events: none; }
  .lb-dh > * { position: relative; }
  .lb-dh-over::after {
    content: ''; position: absolute; left: 10px; right: 10px; top: 0; height: 3px; border-radius: 0 0 var(--lb-r-pill) var(--lb-r-pill);
    background: var(--lb-course); box-shadow: 0 0 8px var(--lb-course-glow);
  }
  .lb-r1, .lb-r2, .lb-r3 { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
  .lb-wd { font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-dh-today .lb-wd { color: var(--lb-accent-ink); font-weight: 650; }
  .lb-type { color: var(--lb-ink-3); font-weight: 400; }
  .lb-money { font: 600 11px/1 var(--lb-f-ui); color: var(--lb-a-money); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-money-2 { flex: 1; text-align: right; }
  .lb-safe { font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-num {
    height: 30px; min-width: 30px; margin: 0 0 0 -7px; padding: 0 7px; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill); background: transparent; box-shadow: none; cursor: pointer;
    font: 500 var(--lb-t-fig-s) var(--lb-f-ui); letter-spacing: -.02em; color: var(--lb-ink); line-height: 30px;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-num:hover { background: var(--lb-fill-2); }
  .lb-num:active { transform: scale(var(--lb-press)); }
  .lb-dh-today .lb-num {
    margin-left: -4px; padding: 0 9px; font-weight: 650; color: var(--lb-on-accent); background: var(--lb-accent-fill);
    box-shadow: inset 0 1px 0 var(--lb-spec), 0 6px 14px -6px var(--lb-accent-glow);
  }
  .lb-dh-today .lb-num:hover { box-shadow: inset 0 1px 0 var(--lb-spec), 0 8px 18px -6px var(--lb-accent-glow); }
  .lb-dial { display: inline-flex; flex: none; width: 28px; height: 28px; }
  .lb-r3 { font: 500 11px/1 var(--lb-f-ui); letter-spacing: -.01em; color: var(--lb-ink); white-space: nowrap; }
  .lb-r3 > span:first-child { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .lb-r3 > .lb-overt:first-child { overflow: visible; }
  .lb-why { color: var(--lb-ink-3); font-weight: 400; }
  .lb-drift { color: var(--lb-course); font-weight: 650; }
  .lb-skip { color: var(--lb-ink-3); }
  .lb-overt { color: var(--lb-course); font-weight: 650; flex: none; }
  .lb-rf {
    display: inline-flex; align-items: center; gap: 4px; height: 20px; margin: 0; padding: 0 7px 0 3px; box-sizing: border-box; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-course-t); box-shadow: none; color: var(--lb-course); font: 600 11.5px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-rf-ico { padding: 0 4px; gap: 0; }
  .lb-rf:hover { background: var(--lb-course-p); }
  .lb-rf:active { transform: scale(var(--lb-press)); }
  .lb-r4 { position: relative; display: flex; align-items: center; height: 6px; margin-right: 2px; }
  .lb-dh-closed .lb-r4 { overflow: hidden; border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  .lb-r4-c {
    position: absolute; left: 0; top: 0; bottom: 0; border-radius: var(--lb-r-pill); background: var(--lb-ink-4);
    transition: width var(--lb-d-tween) var(--lb-ease-out);
  }
</style>
