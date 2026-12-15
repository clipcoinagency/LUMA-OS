<script lang="ts">
  // The Line toolbar (DESIGN §5.17), 46 high on the page fill with a rule under it:
  //  "Line" 20/600 + the range 13 ink-2 · pager ‹ Today › · the zoom scale (five 64px segments over a 6px bar) ·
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

    <!-- zoom scale: five 64px segments over a 6px bar; the active one is ink -->
    <div class="lb-sc" role="radiogroup" aria-label="Zoom">
      {#each NAMES as name, i (name)}
        {@const v = (i + 1) as Zoom}
        <button type="button" class="lb-sc-s" class:lb-sc-on={z === v} class:lb-sc-alt={i % 2 === 1} role="radio" aria-checked={z === v}
          aria-label="{name} (key {v})" tabindex={z === v ? 0 : -1} onclick={() => zoomTo(v)}>
          <span class="lb-sc-l"><b>{name}</b> {v}</span>
          <i class="lb-sc-b" aria-hidden="true"></i>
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
  .lb-lb {
    display: flex; align-items: center; gap: 16px; min-height: 46px; padding: 0 16px 0 24px; box-sizing: border-box;
    border-bottom: 1px solid var(--lb-ink); background: var(--lb-page); flex-wrap: nowrap; min-width: 0;
  }
  .lb-lb-tt { display: flex; align-items: baseline; gap: 12px; min-width: 0; flex: 0 1 auto; }
  /* doubled class: the 20/600 title holds against the looks' heading rules (the guarded reset takes weight from --lb-h-weight) */
  .lb-lb-h.lb-lb-h { --lb-h-weight: 600; margin: 0; font: 600 20px/1.2 var(--lb-f-ui); --lb-h-color: var(--lb-ink); color: var(--lb-ink); letter-spacing: -.005em; }
  .lb-lb-r { font: 400 13px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-lb-pg, .lb-lb-st { display: inline-flex; align-items: center; gap: 4px; flex: none; }
  .lb-lb-n { min-width: 22px; text-align: center; font: 600 13px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-lb-sp { flex: 1; min-width: 0; }
  .lb-lb-lens, .lb-lb-show { display: inline-flex; align-items: center; gap: 8px; flex: none; position: relative; }
  .lb-lb-lab { display: inline-flex; align-items: center; gap: 5px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* a money underline hint under the lens when bills or paydays are in range and the lens is not Money (§5.17) */
  .lb-lb-hint::after { content: ''; position: absolute; left: 0; right: 0; bottom: -7px; height: 2px; background: var(--lb-a-money); }

  .lb-sc { display: inline-flex; flex: none; }
  .lb-sc-s {
    display: grid; grid-template-rows: 14px 6px; gap: 3px; width: 64px; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none;
    cursor: pointer; text-align: center;
  }
  .lb-sc-l { font: 400 11px/14px var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-sc-l b { font-weight: 400; }
  .lb-sc-b { display: block; height: 6px; background: var(--lb-sheet); border: 1px solid var(--lb-rule); box-sizing: border-box; transition: background-color var(--lb-d-step) var(--lb-ease); }
  .lb-sc-alt .lb-sc-b { background: var(--lb-page-3); }
  .lb-sc-s:hover .lb-sc-l { color: var(--lb-ink); }
  .lb-sc-on .lb-sc-l { color: var(--lb-ink); }
  .lb-sc-on .lb-sc-l b { font-weight: 600; }
  .lb-sc-on .lb-sc-b { background: var(--lb-ink); border-color: var(--lb-ink); }

  .lb-lb-h { white-space: nowrap; flex: none; }
  /* tablet: the toolbar wraps to two rows rather than squeezing */
  @media (max-width: 1023px) {
    .lb-lb:not(.lb-lb-ph) { flex-wrap: wrap; row-gap: 6px; padding-top: 6px; padding-bottom: 6px; }
    .lb-lb:not(.lb-lb-ph) .lb-lb-sp { display: none; }
  }
  @media (max-width: 1199px) {
    .lb-lb { gap: 10px; padding: 0 12px 0 16px; }
    .lb-lb-r { max-width: 180px; }
    .lb-sc-s { width: 52px; }
    .lb-lb-lab { display: none; }
  }

  /* phone: one 48px row — title, week, Today (when away), the view menu (zoom + lens) */
  .lb-lb-ph { gap: 10px; min-height: 48px; padding: 2px 16px; border-bottom: 1px solid var(--lb-ink); }
  .lb-lb-ph .lb-lb-h.lb-lb-h { font-size: 18px; }
  .lb-lb-ph .lb-lb-r { font-size: 13px; min-width: 0; }
  .lb-lb-menu {
    min-height: 44px; margin: 0; padding: 0 10px; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); box-shadow: none;
    color: var(--lb-ink); font: 400 14px/1 var(--lb-f-ui); cursor: pointer;
  }
  .lb-lb-mh { padding: 4px 12px 2px; font: 600 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); text-transform: uppercase; letter-spacing: .08em; }
</style>
