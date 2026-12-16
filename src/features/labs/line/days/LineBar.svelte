<script lang="ts">
  // The Line toolbar (DESIGN §5.17, GLASS.md §9.7), the top row of the Line's glass frame:
  //  "Line" 20/650 + the range 13 ink-2 · pager ‹ Today › · the zoom scale (a pill well, gliding glass thumb) ·
  //  in Days zoom a ‹ 7 › days stepper · Lens Time/Money/Body/Focus (L) · Show Plan/Lived/Both · on tablet "Shelf N".
  // Phone: "Line" + "December, week 51" and a compact row (‹ Today ›, Lens menu). Zoom keys 1–5 live in ZoomStage.
  import { meridian } from '../../data/store.svelte';
  import type { Lens, Zoom } from '../../types';
  import { isoWeek } from '../../logic/time';
  import LbButton from '../../ui/LbButton.svelte';
  import LbKey from '../../ui/LbKey.svelte';
  import LbSegmented from '../../ui/LbSegmented.svelte';
  import LbPopover from '../../ui/LbPopover.svelte';
  import { shelfCount } from '../../shelf/place.svelte';
  import { MAX_DAYS, MIN_DAYS, phoneSubtitle, rangeTitle, type ShowMode } from './geometry';
  import { daysShown, goToday, lineLive, page, setDaysShown, zoomTo } from './actions.svelte';
  import { viewport } from './viewport.svelte';
  import { glide } from '../../ui/glide';

  const z = $derived(meridian.zoom);
  const n = $derived(daysShown());
  const form = $derived(viewport.form);
  const title = $derived(rangeTitle(z, meridian.anchor, z === 1 ? 1 : n));
  const money = $derived(meridian.life?.money ?? null);
  const moneyHint = $derived(meridian.prefs.lens !== 'money' && !!money?.financeActive && (money.billsDue.length > 0 || money.income.length > 0));
  const NAMES = ['Day', 'Days', 'Month', 'Quarter', 'Year'] as const;
  const lensOpts: { value: Lens; label: string }[] = [
    { value: 'time', label: 'Time' }, { value: 'money', label: 'Money' }, { value: 'body', label: 'Body' }, { value: 'focus', label: 'Focus' },
  ];
  const showOpts: { value: ShowMode; label: string }[] = [{ value: 'plan', label: 'Plan' }, { value: 'lived', label: 'Lived' }, { value: 'both', label: 'Both' }];
  const showAvail = $derived(z <= 2);
  const panelOn = $derived(form === 'tablet' ? lineLive.drawerOpen : meridian.sidePanel !== null);
  const lensName = $derived(lensOpts.find((l) => l.value === meridian.prefs.lens)?.label ?? 'Time');
  let menuBtn: HTMLButtonElement | undefined = $state();
  let menuOpen = $state(false);
  const todayIn = $derived.by(() => {
    const a = meridian.anchor, t = meridian.today;
    if (z === 1 || form === 'phone') return a === t;
    if (z === 2) { const d = (Date.parse(t) - Date.parse(a)) / 86_400_000; return d >= 0 && d < n; }
    return false;
  });
</script>

{#if form === 'phone'}
  <div class="lb-lb lb-lb-ph">
    <h1 class="lb-lb-h">Line</h1>
    <span class="lb-lb-r">{z <= 2 ? phoneSubtitle(meridian.anchor, isoWeek(meridian.anchor)) : title}</span>
    <span class="lb-lb-sp"></span>
    {#if !todayIn}<LbButton size="touch" variant="quiet" onclick={goToday}>Today</LbButton>{/if}
    <button type="button" class="lb-lb-menu" bind:this={menuBtn} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="View: {NAMES[z - 1]}, lens {lensName}" onclick={() => (menuOpen = !menuOpen)}>
      {z <= 2 ? lensName : NAMES[z - 1]} <span aria-hidden="true">▾</span>
    </button>
  </div>
  <LbPopover open={menuOpen} anchor={menuBtn} onclose={() => (menuOpen = false)} label="View" role="menu" width={220} align="end">
    <p class="lb-lb-mh">Zoom</p>
    {#each [1, 3, 4, 5] as v (v)}
      <button type="button" class="lb-row" role="menuitemradio" aria-checked={z === v || (v === 1 && z === 2)} onclick={() => { menuOpen = false; zoomTo(v as Zoom); }}>{NAMES[v - 1]}</button>
    {/each}
    <hr class="lb-sep" />
    <p class="lb-lb-mh">Lens</p>
    {#each lensOpts as l (l.value)}
      <button type="button" class="lb-row" role="menuitemradio" aria-checked={meridian.prefs.lens === l.value} onclick={() => { menuOpen = false; void meridian.setPrefs({ lens: l.value }); }}>{l.label}</button>
    {/each}
  </LbPopover>
{:else}
  <div class="lb-lb" role="toolbar" aria-label="Line">
    <div class="lb-lb-tt">
      <h1 class="lb-lb-h">Line</h1>
      <span class="lb-lb-r" aria-live="polite">{title}</span>
    </div>

    <div class="lb-lb-pg" role="group" aria-label="Page">
      <LbButton size="sm" label="Previous (J)" title="Previous (J)" onclick={() => page(-1)}>‹</LbButton>
      <LbButton size="sm" key="T" pressed={todayIn} onclick={goToday}>Today</LbButton>
      <LbButton size="sm" label="Next (K)" title="Next (K)" onclick={() => page(1)}>›</LbButton>
    </div>

    <!-- zoom scale: five segments in a pill well; a white glass thumb glides to the active one -->
    <div class="lb-sc" role="radiogroup" aria-label="Zoom" use:glide={{ sel: '.lb-sc-on', key: z }}>
      <i class="lb-thumb" aria-hidden="true"></i>
      {#each NAMES as name, i (name)}
        {@const v = (i + 1) as Zoom}
        <button type="button" class="lb-sc-s" class:lb-sc-on={z === v} role="radio" aria-checked={z === v}
          aria-label="{name} (key {v})" tabindex={z === v ? 0 : -1} onclick={() => zoomTo(v)}>
          <span class="lb-sc-l">{name}</span><span class="lb-sc-k" aria-hidden="true">{v}</span>
        </button>
      {/each}
    </div>

    {#if z === 2}
      <div class="lb-lb-st" role="group" aria-label="Days shown">
        <LbButton size="sm" label="Fewer days (−)" title="Fewer days (−)" disabled={n <= MIN_DAYS} onclick={() => setDaysShown(n - 1)}>‹</LbButton>
        <span class="lb-lb-n" aria-live="polite" aria-label="{n} days">{n}</span>
        <LbButton size="sm" label="More days (=)" title="More days (=)" disabled={n >= MAX_DAYS} onclick={() => setDaysShown(n + 1)}>›</LbButton>
      </div>
    {/if}

    <span class="lb-lb-sp"></span>

    <!-- the Year has its own lens (DESIGN §6.1 Line, Year: no lens switcher in the toolbar) -->
    {#if z !== 5}
      <div class="lb-lb-lens" class:lb-lb-hint={moneyHint}>
        <span class="lb-lb-lab">Lens</span>
        <LbSegmented options={lensOpts} value={meridian.prefs.lens} onchange={(v) => meridian.setPrefs({ lens: v })} label="Lens" />
        <LbKey keys="L" />
      </div>
    {/if}
    {#if showAvail && form === 'desktop'}
      <div class="lb-lb-show">
        <span class="lb-lb-lab">Show</span>
        <LbSegmented options={showOpts} value={meridian.prefs.show} onchange={(v) => meridian.setPrefs({ show: v })} label="Show" />
      </div>
    {/if}
    {#if z <= 2}
      <LbButton size="sm" key="\" pressed={panelOn}
        onclick={() => { if (form === 'tablet') lineLive.drawerOpen = !lineLive.drawerOpen; else meridian.sidePanel = meridian.sidePanel ? null : (meridian.selection ? 'inspector' : 'shelf'); }}>
        Shelf {shelfCount()}
      </LbButton>
    {/if}
  </div>
{/if}

<style>
  /* The Line toolbar: the top row of the glass frame (no fill of its own). Title 20/650, the range in ink-2, glass
     buttons, and pill wells with gliding thumbs for the zoom scale, lens and show (GLASS.md §9.2, §9.7). */
  .lb-lb {
    display: flex; align-items: center; gap: 14px; min-height: 54px; padding: 0 12px 0 20px; box-sizing: border-box;
    background: transparent; flex-wrap: nowrap; min-width: 0;
  }
  .lb-lb-tt { display: flex; align-items: baseline; gap: 10px; min-width: 0; flex: 0 1 auto; }
  /* doubled class: the 20/650 title holds against the looks' heading rules (the guarded reset takes weight from --lb-h-weight) */
  .lb-lb-h.lb-lb-h {
    --lb-h-weight: 650; --lb-h-track: var(--lb-track-display); margin: 0; font: 650 20px/1.2 var(--lb-f-ui);
    --lb-h-color: var(--lb-ink); color: var(--lb-ink); letter-spacing: var(--lb-track-display);
  }
  .lb-lb-r { font: 500 13px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-lb-pg, .lb-lb-st { display: inline-flex; align-items: center; gap: 4px; flex: none; }
  .lb-lb-st { padding: 2px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  .lb-lb-n { min-width: 22px; text-align: center; font: 650 13px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-lb-sp { flex: 1; min-width: 0; }
  .lb-lb-lens, .lb-lb-show { display: inline-flex; align-items: center; gap: 8px; flex: none; position: relative; }
  .lb-lb-lab { display: inline-flex; align-items: center; gap: 5px; font: 500 11.5px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* a money dot on the lens when bills or paydays are in range and the lens is not Money (§5.17) */
  .lb-lb-hint::after {
    content: ''; position: absolute; left: 12px; right: 34px; bottom: -6px; height: 3px; border-radius: var(--lb-r-pill);
    background: var(--lb-a-money); box-shadow: 0 0 6px var(--lb-a-money-g);
  }

  /* the zoom scale: a pill well; the glass thumb glides to the active zoom */
  .lb-sc {
    position: relative; display: inline-flex; align-items: stretch; flex: none; height: 30px; padding: 2px; gap: 2px; box-sizing: border-box;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-thumb {
    position: absolute; left: 0; top: 2px; bottom: 2px; width: var(--gw, 0px); transform: translateX(var(--gx, 0px)); opacity: var(--go, 0);
    border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), var(--lb-sh-1), 0 3px 12px -4px var(--lb-iris-glow); pointer-events: none;
    transition: transform var(--lb-d-panel) var(--lb-ease-spring), width var(--lb-d-panel) var(--lb-ease-spring), opacity var(--lb-d-hover) var(--lb-ease);
  }
  .lb-sc-s {
    position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 58px; margin: 0; padding: 0 10px;
    border: 0; border-radius: var(--lb-r-pill); background: transparent; box-shadow: none; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-sc-l { font: 500 12px/1 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; transition: color var(--lb-d-hover) var(--lb-ease); }
  .lb-sc-k { font: 500 10px/1 var(--lb-f-key); color: var(--lb-ink-3); }
  .lb-sc-s:not(.lb-sc-on):hover { background: var(--lb-fill-1); }
  .lb-sc-s:hover .lb-sc-l { color: var(--lb-ink); }
  .lb-sc-s:active { transform: scale(var(--lb-press)); }
  .lb-sc-on .lb-sc-l { color: var(--lb-ink); font-weight: 650; }
  .lb-sc-on .lb-sc-k { color: var(--lb-accent-ink); }

  .lb-lb-h { white-space: nowrap; flex: none; }
  /* a laptop-wide frame: the zoom key figures step out (the status bar keeps "1–5 zoom") so the range stays whole */
  @media (max-width: 1499px) {
    .lb-lb { gap: 10px; }
    .lb-sc-s { min-width: 0; padding: 0 10px; }
    .lb-sc-k { display: none; }
  }
  /* tablet: the toolbar wraps to two rows rather than squeezing */
  @media (max-width: 1023px) {
    .lb-lb:not(.lb-lb-ph) { flex-wrap: wrap; row-gap: 8px; padding-top: 8px; padding-bottom: 8px; }
    .lb-lb:not(.lb-lb-ph) .lb-lb-sp { display: none; }
  }
  @media (max-width: 1199px) {
    .lb-lb { gap: 10px; padding: 0 10px 0 16px; }
    .lb-lb-r { max-width: 180px; }
    .lb-sc-s { min-width: 0; padding: 0 9px; }
    .lb-sc-k { display: none; }
    .lb-lb-lab { display: none; }
  }

  /* phone: one row — title, week, Today (when away), the view menu (zoom + lens) */
  .lb-lb-ph { gap: 8px; min-height: 52px; padding: 4px 6px 4px 14px; }
  .lb-lb-ph .lb-lb-h.lb-lb-h { font-size: 19px; }
  .lb-lb-ph .lb-lb-r { font-size: 13px; min-width: 0; }
  .lb-lb-menu {
    display: inline-flex; align-items: center; gap: 6px; min-height: 44px; margin: 0; padding: 0 14px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    color: var(--lb-ink); font: 600 14px/1 var(--lb-f-ui); cursor: pointer; transition: transform var(--lb-d-snap) var(--lb-ease), background-color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-lb-menu span { color: var(--lb-ink-3); font-size: 11px; }
  .lb-lb-menu:active { transform: scale(var(--lb-press)); background: var(--lb-glass-thumb); }
  .lb-lb-mh { padding: 6px 14px 4px; font: 600 11.5px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
</style>
