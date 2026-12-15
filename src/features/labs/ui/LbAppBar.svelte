<script lang="ts">
  // App bar + navigation (DESIGN §5.1). Desktop/tablet: 48-high bar with mark, tabs, command field, timer pill, Exit.
  // Phone (< 768): a 44-high top bar (title, Search, Exit) and a 4-item bottom nav (62 + safe area).
  import { meridian } from '../data/store.svelte';
  import { exitLabs } from '../entry.svelte';
  import type { LabsPage } from '../types';
  import { hm } from '../logic/time';
  import TimerPill from '../timer/TimerPill.svelte';
  import LbMark from './LbMark.svelte';
  import LbKey from './LbKey.svelte';
  import LbPopover from './LbPopover.svelte';
  import LbAbout from './LbAbout.svelte';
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
  <nav class="lb-tabs" aria-label="Meridian">
    {#each tabs as t (t.id)}
      <a class="lb-tab" href={href(t.id)} aria-current={meridian.page === t.id ? 'page' : undefined} title="G then {t.key}">
        {t.label}{#if t.sub}<span class="lb-sub" class:lb-due={t.id === 'review' && closeDue}>{t.sub}</span>{/if}
      </a>
    {/each}
  </nav>
  <span class="lb-flex"></span>
  <button type="button" class="lb-cmd" aria-label="Search, add or go to a date (Ctrl K)" onclick={() => meridian.openCommand('any')}>
    <span class="lb-ph">Search, add or go to a date…</span><LbKey keys={['Ctrl', 'K']} />
  </button>
  <TimerPill variant="bar" />
  <button type="button" class="lb-exit" onclick={exitLabs} title="Ctrl Shift L" aria-label="Exit to Life OS">← Exit<span class="lb-exit-long">{' '}to Life OS</span></button>
</header>

<header class="lb-top">
  <span class="lb-name">Meridian</span>
  <button type="button" class="lb-tag" aria-haspopup="dialog" onclick={() => (meridian.aboutOpen = !meridian.aboutOpen)}>preview</button>
  <span class="lb-flex"></span>
  <button type="button" class="lb-ctl" onclick={() => meridian.openCommand('search')}>Search</button>
  <button type="button" class="lb-exit" onclick={exitLabs}>Exit</button>
</header>

<nav class="lb-bottom" aria-label="Meridian">
  {#each tabs as t (t.id)}
    <a class="lb-cell" href={href(t.id)} aria-current={meridian.page === t.id ? 'page' : undefined}>
      <span class="lb-l">{t.label}</span><span class="lb-s" class:lb-due={t.id === 'review' && closeDue}>{t.phoneSub}</span>
    </a>
  {/each}
</nav>

<LbPopover open={meridian.aboutOpen} anchor={previewBtn} onclose={() => (meridian.aboutOpen = false)} label="About Meridian" width={320}>
  <LbAbout />
</LbPopover>

<style>
  .lb-bar {
    display: flex; align-items: stretch; height: 48px; padding: 0 24px; background: var(--lb-page); border-bottom: 1px solid var(--lb-ink);
    position: sticky; top: 0; z-index: 10; gap: 12px;
  }
  .lb-brand { display: flex; align-items: center; gap: 8px; padding-right: 22px; border-right: 1px solid var(--lb-rule); }
  .lb-name { font: 600 16px/1 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-tag { margin: 0; padding: 1px 4px; border: 1px solid var(--lb-rule); border-radius: 0; background: none; color: var(--lb-ink-3); font: 400 11px/1.2 var(--lb-f-ui); cursor: pointer; box-shadow: none; }
  .lb-tag:hover { color: var(--lb-ink); border-color: var(--lb-ink-2); }
  /* phone: 12px, and a 44×44 hit area around the small tag */
  @media (max-width: 767px) {
    .lb-tag { position: relative; font-size: 12px; }
    .lb-tag::after { content: ''; position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; transform: translate(-50%, -50%); }
  }
  .lb-tabs { display: flex; align-items: stretch; }
  .lb-tab {
    position: relative; display: flex; align-items: center; gap: 6px; padding: 0 16px; color: var(--lb-ink-2); font: 400 14px/1 var(--lb-f-ui); text-decoration: none;
  }
  .lb-tab:hover { color: var(--lb-ink); }
  .lb-tab[aria-current='page'] { color: var(--lb-ink); font-weight: 600; }
  .lb-tab[aria-current='page']::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: -1px; height: 3px; background: var(--lb-ink); }
  .lb-sub { font-size: 11px; font-weight: 400; color: var(--lb-ink-3); }
  .lb-due { color: var(--lb-course); font-weight: 600; }
  .lb-flex { flex: 1; }
  .lb-cmd {
    align-self: center; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 340px; height: 30px; margin: 0; padding: 0 6px 0 10px;
    background: var(--lb-sheet); border: 1px solid var(--lb-rule); border-radius: 0; color: var(--lb-ink-3); font: 400 13px/1 var(--lb-f-ui); cursor: text; box-shadow: none;
  }
  .lb-cmd:hover { border-color: var(--lb-ink-2); }
  .lb-ph { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-exit {
    align-self: center; height: 30px; margin: 0; padding: 0 12px; border: 0; border-radius: 0; background: var(--lb-ink); color: var(--lb-on-ink);
    font: 600 13px/1 var(--lb-f-ui); cursor: pointer; box-shadow: none; white-space: nowrap;
  }
  .lb-exit:hover { background: var(--lb-ink-hover); }
  .lb-top, .lb-bottom { display: none; }

  @media (max-width: 1199px) { .lb-bar { padding: 0 16px; } .lb-cmd { width: 220px; } .lb-tab { padding: 0 12px; } }
  /* tablet portrait: the command field folds to its key caps and Exit shortens, so the bar never runs off the edge */
  @media (max-width: 1023px) {
    .lb-brand { padding-right: 12px; }
    .lb-tab { padding: 0 9px; }
    .lb-cmd { width: auto; flex: none; }
    .lb-ph, .lb-exit-long { display: none; }
  }
  @media (max-width: 767px) {
    .lb-bar { display: none; }
    .lb-top {
      display: flex; align-items: center; gap: 8px; height: calc(44px + env(safe-area-inset-top)); padding: env(safe-area-inset-top) 16px 0;
      background: var(--lb-page); border-bottom: 1px solid var(--lb-ink); position: sticky; top: 0; z-index: 10;
    }
    .lb-ctl, .lb-top .lb-exit { height: 44px; min-width: 44px; padding: 0 12px; }
    .lb-ctl { margin: 0; border: 1px solid var(--lb-rule); border-radius: 0; background: var(--lb-sheet); color: var(--lb-ink); font: 400 14px/1 var(--lb-f-ui); box-shadow: none; }
    .lb-top .lb-exit { font-size: 14px; }
    .lb-bottom {
      display: grid; grid-template-columns: repeat(4, 1fr); position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
      height: calc(62px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: var(--lb-page); border-top: 1px solid var(--lb-ink);
    }
    .lb-cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: var(--lb-ink-2); text-decoration: none; }
    .lb-cell .lb-l { font: 400 13px/1 var(--lb-f-ui); }
    .lb-cell .lb-s { font: 400 12px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
    .lb-cell[aria-current='page'] { color: var(--lb-ink); }
    .lb-cell[aria-current='page'] .lb-l { font-weight: 600; }
    .lb-cell[aria-current='page']::before { content: ''; position: absolute; top: -1px; left: 22%; right: 22%; height: 3px; background: var(--lb-ink); }
  }
</style>
