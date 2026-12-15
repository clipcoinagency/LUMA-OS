<script lang="ts">
  // Fit row (DESIGN §5.4): the Fit number (split-flap), one bar (lived solid · still planned hatched · free empty;
  // over = a course run past the right edge) and the P Plan / R Reflow actions.
  import type { Capacity } from '../logic/capacity';
  import { fmtDur } from '../logic/time';
  import LbButton from '../ui/LbButton.svelte';
  import FlapNumber from './FlapNumber.svelte';

  let { cap, phone = false, canReflow, actions = true, onplan, onreflow, reflowEl = $bindable() }: {
    cap: Capacity;
    phone?: boolean;
    canReflow: boolean;
    actions?: boolean;
    onplan: () => void;
    onreflow: () => void;
    /** the Reflow button (the Reflow popover anchors to it) */
    reflowEl?: HTMLElement | null;
  } = $props();

  let host: HTMLSpanElement | undefined = $state();
  $effect(() => { reflowEl = host?.querySelector<HTMLElement>('[data-reflow] button') ?? null; });

  const capMin = $derived(Math.max(1, cap.capacityMin));
  const lived = $derived(Math.min(cap.livedMin, cap.capacityMin));
  const ahead = $derived(Math.max(0, Math.min(cap.aheadMin, cap.capacityMin - lived)));
  const livedPct = $derived((lived / capMin) * 100);
  const aheadPct = $derived((ahead / capMin) * 100);
  /** over capacity: the track shrinks and the over run continues past its right edge (shown up to 40% of capacity) */
  const trackPct = $derived(cap.over ? (capMin / (capMin + Math.min(cap.overMin, capMin * 0.4))) * 100 : 100);
  // never past 100: the excess is the course run past the bar and the "Over" label (an over day reads "Over")
  const fit = $derived(cap.capacityMin > 0 ? String(Math.min(100, cap.fitPct)) : '—');
  const label = $derived(cap.capacityMin > 0
    ? `${cap.over ? 'Over capacity' : `${Math.min(100, cap.fitPct)}% fit`}: lived ${fmtDur(cap.livedMin)}, still planned ${fmtDur(cap.aheadMin)}, ${cap.over ? `over by ${fmtDur(cap.overMin)}` : `${fmtDur(cap.freeMin)} free`}, of ${fmtDur(cap.capacityMin)} open`
    : 'No open time today');
</script>

<div class="lb-fit" class:lb-phone={phone}>
  {#if cap.over}
    <!-- course: over capacity (§2.3) -->
    <p class="lb-num lb-num-over">Over</p>
  {:else}
    <p class="lb-num"><FlapNumber value={fit} /><span class="lb-pct">% fit</span></p>
  {/if}
  <div class="lb-barwrap" role="img" aria-label={label}>
    <div class="lb-track">
      <div class="lb-bar" class:lb-over={cap.over} style="width:{trackPct}%">
        <i class="lb-lived" style="width:{livedPct}%"></i>
        <i class="lb-ahead" style="left:{livedPct}%;width:{aheadPct}%"></i>
      </div>
      {#if cap.over}<i class="lb-overrun" style="left:{trackPct}%"></i>{/if}
    </div>
    <div class="lb-labels" aria-hidden="true">
      <span class="lb-l">Lived {fmtDur(cap.livedMin)}</span>
      {#if !phone && cap.aheadMin > 0}<span class="lb-mid" style="--lw:{livedPct}%">Still planned {fmtDur(cap.aheadMin)}</span>{/if}
      <!-- course: over capacity (§2.3) -->
      {#if cap.over}<span class="lb-r lb-c">Over {fmtDur(cap.overMin)}</span>{:else}<span class="lb-r">{fmtDur(cap.freeMin)} free</span>{/if}
    </div>
  </div>
  {#if actions}
    <span class="lb-acts" bind:this={host}>
      <LbButton variant="quiet" key="P" onclick={onplan} title="Freeze the plan (P)">Plan</LbButton>
      <span data-reflow><LbButton variant="quiet" key="R" disabled={!canReflow} onclick={onreflow} title={canReflow ? 'Preview a reflow after now (R)' : 'Nothing needs to move: the rest of the day still fits'}>Reflow</LbButton></span>
    </span>
  {/if}
</div>

<style>
  .lb-fit { display: grid; grid-template-columns: auto 1fr auto; gap: 16px; align-items: start; margin-top: 10px; }
  /* the flap digits are clipped boxes (no usable baseline), so "% fit" sits on the numeral's baseline by padding */
  .lb-num { margin: 0; display: flex; align-items: flex-end; gap: 4px; font: 300 var(--lb-t-fig-l) var(--lb-f-ui); letter-spacing: -0.01em; color: var(--lb-ink); }
  .lb-num-over { color: var(--lb-course); font-weight: 600; }
  .lb-pct { padding-bottom: 6px; font: 400 14px/1 var(--lb-f-ui); letter-spacing: 0; color: var(--lb-ink-2); }
  .lb-phone .lb-pct { padding-bottom: 4px; }
  .lb-barwrap { padding-top: 12px; min-width: 0; margin-right: 0; }
  .lb-bar { position: relative; height: 12px; border: 1px solid var(--lb-ink); background: var(--lb-sheet); box-sizing: border-box; }
  .lb-bar i { position: absolute; top: 0; bottom: 0; display: block; }
  .lb-lived { left: 0; background: var(--lb-ink); }
  .lb-ahead { background: repeating-linear-gradient(135deg, var(--lb-ink) 0 1px, transparent 1px 4px); }
  /* course: the over-capacity run past the right edge (§5.4) */
  .lb-bar.lb-over { border-right-color: var(--lb-course); }
  .lb-track { position: relative; height: 12px; }
  .lb-overrun { position: absolute; top: 0; right: 0; height: 12px; display: block; background: var(--lb-course); }
  .lb-labels { position: relative; height: 16px; margin-top: 4px; font: 400 11px/1.25 var(--lb-f-ui); letter-spacing: .01em; color: var(--lb-ink-2); white-space: nowrap; }
  .lb-labels span { position: absolute; top: 0; }
  .lb-l { left: 0; }
  .lb-mid { left: clamp(84px, var(--lw), calc(100% - 210px)); }
  .lb-r { right: 0; }
  .lb-c { color: var(--lb-course); font-weight: 600; }
  .lb-acts { display: flex; gap: 8px; padding-top: 4px; }
  .lb-phone { grid-template-columns: auto 1fr; gap: 12px; margin-top: 12px; }
  .lb-phone .lb-barwrap { padding-top: 8px; }
  .lb-phone .lb-labels { font-size: 12px; }
  @media (max-width: 1360px) { .lb-mid { display: none; } }
</style>
