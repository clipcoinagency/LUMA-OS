<script lang="ts">
  // App bar + navigation (GLASS.md §9.1). Desktop/tablet: a 48-high clear frosted bar (gloss + bar glass + blur-2)
  // holding floating glass capsules: the iris mark, the four tabs in a capsule whose white thumb (with a prismatic
  // rim) glides to the current tab, the command capsule, the timer pill and Exit. Phone (< 768): a 44-high frosted top
  // bar (title, Search, Exit) and a floating clear capsule dock (in a 62 + safe-area band) whose iris thumb glides the
  // same way.
  import { meridian } from '../data/store.svelte';
  import { exitLabs } from '../entry.svelte';
  import type { LabsPage } from '../types';
  import { hm } from '../logic/time';
  import TimerPill from '../timer/TimerPill.svelte';
  import LbMark from './LbMark.svelte';
  import LbKey from './LbKey.svelte';
  import LbPopover from './LbPopover.svelte';
  import LbAbout from './LbAbout.svelte';
  import { glide } from './glide';
  import { shelfCount as unplacedCount } from '../shelf/place.svelte';

  let previewBtn: HTMLButtonElement | undefined = $state();
  // the same unplaced count the Shelf list shows (placed Shelf items are not on the Shelf)
  const shelfCount = $derived(unplacedCount());
  const closeDue = $derived(meridian.nowMin >= meridian.prefs.closeMin && !meridian.rhythmOn(meridian.today)?.closedAt);
  const tabs = $derived<{ id: LabsPage; label: string; sub: string; phoneSub: string; key: string }[]>([
    { id: 'today', label: 'Today', sub: '', phoneSub: 'Sheet', key: 'T' },
    { id: 'line', label: 'Line', sub: '', phoneSub: 'Day', key: 'L' },
    { id: 'shelf', label: 'Shelf', sub: String(shelfCount), phoneSub: String(shelfCount), key: 'S' },
    { id: 'review', label: 'Review', sub: closeDue ? 'Due' : hm(meridian.prefs.closeMin), phoneSub: closeDue ? 'Close due' : `Close at ${hm(meridian.prefs.closeMin)}`, key: 'R' },
  ]);
  const href = (p: LabsPage) => `#/labs/${p}`;
</script>

<header class="lb-bar">
  <div class="lb-brand">
    <LbMark />
    <span class="lb-name">Meridian</span>
    <button type="button" class="lb-tag" bind:this={previewBtn} aria-haspopup="dialog" aria-expanded={meridian.aboutOpen} onclick={() => (meridian.aboutOpen = !meridian.aboutOpen)}>Preview</button>
  </div>
  <nav class="lb-tabs" aria-label="Meridian" use:glide={{ sel: '[aria-current="page"]', key: meridian.page }}>
    <i class="lb-thumb lb-iris" aria-hidden="true"></i>
    {#each tabs as t (t.id)}
      <a class="lb-tab" href={href(t.id)} aria-current={meridian.page === t.id ? 'page' : undefined} title="G then {t.key}">
        {t.label}{#if t.sub}<span class="lb-sub" class:lb-due={t.id === 'review' && closeDue}>{t.sub}</span>{/if}
      </a>
    {/each}
  </nav>
  <span class="lb-flex"></span>
  <button type="button" class="lb-cmd lb-sheen" aria-label="Search, add or go to a date (Ctrl K)" onclick={() => meridian.openCommand('any')}>
    <svg class="lb-glass-ico" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M9.5 9.5 13 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
    <span class="lb-ph"><span class="lb-ph-l">Search, add or go to a date…</span><span class="lb-ph-s">Search or add…</span></span><LbKey keys={['Ctrl', 'K']} />
  </button>
  <TimerPill variant="bar" />
  <button type="button" class="lb-exit lb-sheen" onclick={exitLabs} title="Ctrl Shift L" aria-label="Exit to Life OS"><span class="lb-arrow" aria-hidden="true">←</span> Exit<span class="lb-exit-long">{' '}to Life OS</span></button>
</header>

<header class="lb-top">
  <LbMark size={22} />
  <span class="lb-name">Meridian</span>
  <button type="button" class="lb-tag" aria-haspopup="dialog" onclick={() => (meridian.aboutOpen = !meridian.aboutOpen)}>preview</button>
  <span class="lb-flex"></span>
  <button type="button" class="lb-ctl" onclick={() => meridian.openCommand('search')}>
    <svg class="lb-glass-ico" width="15" height="15" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M9.5 9.5 13 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
    Search
  </button>
  <button type="button" class="lb-exit" onclick={exitLabs}>Exit</button>
</header>

<nav class="lb-bottom" aria-label="Meridian">
  <div class="lb-dock" use:glide={{ sel: '[aria-current="page"]', key: meridian.page }}>
    <i class="lb-thumb lb-iris" aria-hidden="true"></i>
    {#each tabs as t (t.id)}
      <a class="lb-cell" href={href(t.id)} aria-current={meridian.page === t.id ? 'page' : undefined}>
        <span class="lb-l">{t.label}</span><span class="lb-s" class:lb-due={t.id === 'review' && closeDue}>{t.phoneSub}</span>
      </a>
    {/each}
  </div>
</nav>

<LbPopover open={meridian.aboutOpen} anchor={previewBtn} onclose={() => (meridian.aboutOpen = false)} label="About Meridian" width={320}>
  <LbAbout />
</LbPopover>

<style>
  .lb-bar {
    display: flex; align-items: center; height: 48px; box-sizing: border-box; padding: 0 20px 0 18px; gap: 14px;
    position: sticky; top: 0; z-index: 10;
    background: var(--lb-gloss), var(--lb-glass-bar); -webkit-backdrop-filter: var(--lb-blur-2); backdrop-filter: var(--lb-blur-2);
    box-shadow: var(--lb-hi-soft), inset 0 -1px 0 var(--lb-edge-2), var(--lb-sh-1);
  }
  .lb-brand { display: flex; align-items: center; gap: 9px; padding-right: 6px; }
  .lb-name { font: 650 15px/1 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-tag {
    margin: 0; height: 20px; padding: 0 9px; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-accent-t); color: var(--lb-accent-ink);
    font: 600 10.5px/1 var(--lb-f-ui); letter-spacing: .02em; cursor: pointer; box-shadow: none;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-tag:hover { background: var(--lb-accent-p); }
  .lb-tag:active { transform: scale(var(--lb-press)); }
  /* phone: 12px, and a 44×44 hit area around the small tag */
  @media (max-width: 767px) {
    .lb-tag { position: relative; font-size: 11px; }
    .lb-tag::after { content: ''; position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; transform: translate(-50%, -50%); }
  }

  /* the tab capsule: clear glass with a white thumb (prismatic rim, soft iris glow) that glides to the current tab
     on a spring (ui/glide.ts sets --gx/--gw) */
  .lb-tabs {
    position: relative; display: flex; align-items: center; height: 36px; padding: 3px; box-sizing: border-box; gap: 2px;
    background: var(--lb-glass-2); border-radius: var(--lb-r-pill); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
  }
  .lb-thumb {
    position: absolute; left: 0; top: 3px; bottom: 3px; width: var(--gw, 0px); transform: translateX(var(--gx, 0px)); border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-sel); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1), 0 4px 16px -4px var(--lb-iris-glow); opacity: var(--go, 0);
    transition: transform var(--lb-d-panel) var(--lb-ease-spring), width var(--lb-d-panel) var(--lb-ease-spring), opacity var(--lb-d-hover) var(--lb-ease);
    pointer-events: none;
  }
  .lb-tab {
    position: relative; z-index: 1; display: flex; align-items: center; gap: 6px; height: 100%; padding: 0 14px; border-radius: var(--lb-r-pill);
    color: var(--lb-ink-2); font: 500 13.5px/1 var(--lb-f-ui); letter-spacing: -.005em; text-decoration: none;
    transition: color var(--lb-d-hover) var(--lb-ease), background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-tab:hover { color: var(--lb-ink); }
  .lb-tab:not([aria-current='page']):hover { background: var(--lb-glass-2); }
  .lb-tab:active { transform: scale(var(--lb-press)); }
  .lb-tab[aria-current='page'] { color: var(--lb-ink); font-weight: 650; }
  .lb-sub { font-size: 11px; font-weight: 500; color: var(--lb-ink-3); }
  .lb-due { color: var(--lb-course); font-weight: 650; }
  .lb-flex { flex: 1; }
  .lb-glass-ico { display: block; flex: none; color: var(--lb-ink-3); }

  .lb-cmd {
    position: relative; display: flex; align-items: center; gap: 8px; width: 340px; height: 34px; margin: 0; padding: 0 5px 0 13px; box-sizing: border-box;
    background: var(--lb-glass-2); border: 0; border-radius: var(--lb-r-pill); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    color: var(--lb-ink-3); font: 400 13px/1 var(--lb-f-ui); cursor: text;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cmd:hover { background: var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); transform: translateY(var(--lb-lift)); }
  .lb-cmd:active { transform: scale(var(--lb-press)); }
  .lb-cmd > :global(.lb-keys) { margin-left: auto; }
  .lb-ph { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-ph-s { display: none; }
  /* under 1100px the placeholder shortens instead of truncating */
  @media (max-width: 1100px) { .lb-ph-l { display: none; } .lb-ph-s { display: inline; } }

  .lb-exit {
    position: relative; display: inline-flex; align-items: center; gap: 5px; height: 34px; margin: 0; padding: 0 15px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); color: var(--lb-ink); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    font: 600 13px/1 var(--lb-f-ui); cursor: pointer; white-space: nowrap;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-exit:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-exit:active { transform: scale(var(--lb-press)); }
  .lb-arrow { color: var(--lb-ink-3); }
  .lb-top, .lb-bottom { display: none; }

  @media (max-width: 1199px) { .lb-bar { padding: 0 14px; gap: 10px; } .lb-cmd { width: 220px; } .lb-tab { padding: 0 11px; } }
  /* tablet portrait: the command field folds to its key caps and Exit shortens, so the bar never runs off the edge */
  @media (max-width: 1023px) {
    .lb-brand .lb-name { display: none; }
    .lb-tab { padding: 0 9px; }
    .lb-cmd { width: auto; flex: none; }
    .lb-ph, .lb-exit-long { display: none; }
  }
  @media (max-width: 767px) {
    .lb-bar { display: none; }
    .lb-top {
      display: flex; align-items: center; gap: 8px; height: calc(44px + env(safe-area-inset-top)); box-sizing: border-box; padding: env(safe-area-inset-top) 12px 0 14px;
      position: sticky; top: 0; z-index: 10;
      background: var(--lb-gloss), var(--lb-glass-bar); -webkit-backdrop-filter: var(--lb-blur-2); backdrop-filter: var(--lb-blur-2);
      box-shadow: var(--lb-hi-soft), inset 0 -1px 0 var(--lb-edge-2);
    }
    .lb-top .lb-name { font-size: 16px; }
    .lb-ctl, .lb-top .lb-exit { height: 36px; min-width: 44px; padding: 0 12px; position: relative; }
    .lb-ctl::after, .lb-top .lb-exit::after { content: ''; position: absolute; inset: -4px 0; }
    .lb-ctl {
      display: inline-flex; align-items: center; gap: 6px; margin: 0; border: 0; border-radius: var(--lb-r-pill); background: var(--lb-glass-2);
      box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink); font: 500 14px/1 var(--lb-f-ui);
    }
    .lb-top .lb-exit { font-size: 14px; }

    /* the floating capsule dock: clear bar glass + gloss + blur-3, 10 px off the sides, inside the reserved 62 px band */
    .lb-bottom {
      display: block; position: fixed; left: 0; right: 0; bottom: 0; z-index: 10; height: calc(62px + env(safe-area-inset-bottom));
      padding: 0 10px calc(6px + env(safe-area-inset-bottom)); box-sizing: border-box; pointer-events: none;
    }
    .lb-dock {
      position: relative; display: grid; grid-template-columns: repeat(4, 1fr); height: 56px; padding: 4px; box-sizing: border-box; pointer-events: auto;
      border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-bar); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
      box-shadow: var(--lb-sh-glass-3);
    }
    .lb-dock .lb-thumb { top: 4px; bottom: 4px; }
    .lb-cell {
      position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-radius: var(--lb-r-pill);
      color: var(--lb-ink-2); text-decoration: none; transition: color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
    }
    .lb-cell:active { transform: scale(var(--lb-press)); }
    .lb-cell .lb-l { font: 500 13.5px/1 var(--lb-f-ui); }
    .lb-cell .lb-s { font: 400 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
    .lb-cell[aria-current='page'] { color: var(--lb-sel-ink); }
    .lb-cell[aria-current='page'] .lb-l { font-weight: 650; }
  }
</style>
