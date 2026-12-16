<script lang="ts">
  // Fit row (DESIGN §5.4): the Fit number (split-flap) on a soft prismatic halo, one liquid glass tube (lived liquid ·
  // still planned faint liquid · free clear tube; over = course liquid and a course capsule past the right edge) and
  // the P Plan / R Reflow actions.
  import type { Capacity } from '../logic/capacity';
  import { fmtDur } from '../logic/time';
  import LbButton from '../ui/LbButton.svelte';
  import LbLiquid from '../ui/LbLiquid.svelte';
  import LbGlow from '../ui/LbGlow.svelte';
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
  /** over capacity: the tube shrinks and the over run continues past its right edge (shown up to 40% of capacity) */
  const trackPct = $derived(cap.over ? (capMin / (capMin + Math.min(cap.overMin, capMin * 0.4))) * 100 : 100);
  // never past 100: the excess is the course run past the bar and the "Over" label (an over day reads "Over")
  const fit = $derived(cap.capacityMin > 0 ? String(Math.min(100, cap.fitPct)) : '—');
  const label = $derived(cap.capacityMin > 0
    ? `${cap.over ? 'Over capacity' : `${Math.min(100, cap.fitPct)}% fit`}: lived ${fmtDur(cap.livedMin)}, still planned ${fmtDur(cap.aheadMin)}, ${cap.over ? `over by ${fmtDur(cap.overMin)}` : `${fmtDur(cap.freeMin)} free`}, of ${fmtDur(cap.capacityMin)} open`
    : 'No open time today');
  const thick = $derived(phone ? 12 : 14);
</script>

<div class="lb-fit" class:lb-phone={phone}>
  {#if cap.over}
    <!-- course: over capacity (§2.3) -->
    <p class="lb-num lb-num-over"><LbGlow tone="course" spread={.9}><span>Over</span></LbGlow></p>
  {:else}
    <p class="lb-num"><LbGlow tone="iris" spread={.95}><FlapNumber value={fit} /></LbGlow><span class="lb-pct">% fit</span></p>
  {/if}
  <div class="lb-barwrap" role="img" aria-label={label}>
    <div class="lb-track" style="--th:{thick}px">
      <!-- a liquid glass tube: lived is the liquid, still planned the faint liquid behind it, free the clear tube -->
      <div class="lb-tube" style="width:{trackPct}%">
        <LbLiquid value={livedPct / 100} plan={(livedPct + aheadPct) / 100} {thick} over={cap.over} />
      </div>
      <!-- course: the over-capacity run past the tube (§5.4) -->
      {#if cap.over}<i class="lb-overrun" style="left:calc({trackPct}% + 4px)"></i>{/if}
    </div>
    <div class="lb-labels" aria-hidden="true">
      <span class="lb-l"><i class="lb-k lb-k-l"></i>Lived {fmtDur(cap.livedMin)}</span>
      {#if !phone && cap.aheadMin > 0 && !cap.over}<span class="lb-mid"><i class="lb-k lb-k-a"></i>Still planned {fmtDur(cap.aheadMin)}</span>{/if}
      <!-- course: over capacity (§2.3) -->
      {#if cap.over}<span class="lb-r lb-c"><i class="lb-k lb-k-o"></i>Over {fmtDur(cap.overMin)}</span>{:else}<span class="lb-r"><i class="lb-k lb-k-f"></i>{fmtDur(cap.freeMin)} free</span>{/if}
    </div>
  </div>
  {#if actions}
    <span class="lb-acts" bind:this={host}>
      <LbButton variant="outline" key="P" onclick={onplan} title="Freeze the plan (P)">Plan</LbButton>
      <span data-reflow><LbButton variant="outline" key="R" disabled={!canReflow} onclick={onreflow} title={canReflow ? 'Preview a reflow after now (R)' : 'Nothing needs to move: the rest of the day still fits'}>Reflow</LbButton></span>
    </span>
  {/if}
</div>

<style>
  /* Fit (GLASS.md §9.5, §10.3): the figure floats on a soft prismatic halo (LbGlow iris); the bar is a liquid glass
     tube (LbLiquid) — lived is the luminous liquid with its slow ripple, still planned the faint liquid behind it, free
     the clear tube. Over capacity turns the liquid to the course colour and adds a glowing course capsule past the end. */
  .lb-fit { display: grid; grid-template-columns: auto 1fr auto; gap: 20px; align-items: start; margin-top: 16px; }
  /* the flap digits are clipped boxes (no usable baseline), so "% fit" sits on the numeral's baseline by padding */
  .lb-num {
    margin: 0; display: flex; align-items: flex-end; gap: 4px; font: 650 var(--lb-t-fig-l) var(--lb-f-ui);
    letter-spacing: var(--lb-track-display); color: var(--lb-ink); font-variant-numeric: tabular-nums;
  }
  .lb-num-over { color: var(--lb-course); }
  .lb-pct { padding-bottom: 5px; font: 500 13px/1 var(--lb-f-ui); letter-spacing: 0; color: var(--lb-ink-2); }
  .lb-phone .lb-pct { padding-bottom: 4px; }
  .lb-barwrap { padding-top: 12px; min-width: 0; }
  .lb-track { position: relative; height: var(--th); }
  .lb-tube { position: relative; transition: width var(--lb-d-tween) var(--lb-ease-spring); }
  .lb-overrun {
    position: absolute; top: 0; right: 0; height: var(--th); display: block; border-radius: var(--lb-r-pill);
    background: var(--lb-course); box-shadow: inset 0 1px 0 var(--lb-spec-2), 0 0 12px var(--lb-course-glow);
  }
  /* the legend flows (never absolutely placed): its items wrap with a 6/16 gap, so over capacity nothing can touch */
  .lb-labels {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; min-height: 16px; margin-top: 9px; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2);
    white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .lb-labels span { display: inline-flex; align-items: center; gap: 6px; }
  .lb-k { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .lb-k-l { background: var(--lb-liquid); box-shadow: 0 0 6px var(--lb-liquid-glow); }
  .lb-k-a { background: var(--lb-liquid-plan); box-shadow: inset 0 0 0 1px var(--lb-liquid-plan); }
  .lb-k-f { background: var(--lb-liquid-track); box-shadow: inset 0 0 0 1px var(--lb-edge-3); }
  .lb-k-o { background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-r { margin-left: auto; }
  .lb-c { color: var(--lb-course); font-weight: 600; }
  .lb-acts { display: flex; gap: 8px; padding-top: 3px; }
  .lb-phone { grid-template-columns: auto 1fr; gap: 16px; margin-top: 14px; }
  .lb-phone .lb-barwrap { padding-top: 9px; }
  .lb-phone .lb-labels { font-size: 12px; }
  @media (max-width: 1360px) { .lb-labels .lb-mid { display: none; } }
</style>
