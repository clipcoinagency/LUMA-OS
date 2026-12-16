<script lang="ts">
  // Timer pill (DESIGN §5.21). Props are FINAL (CONTRACTS.md).
  //  bar   — in the desktop/tablet app bar: running = glyph + 0:50:12 + title (menu: Stop · Switch to… · +5 min ·
  //          Open in Line); idle = "Start timer Space" (disabled look when nothing is selected and nothing is on now).
  //  phone — the pinned 44-high bar above the bottom nav, only while a Meridian timer runs (LabsApp reserves its height).
  // If Life OS's own focus session is running, the pill mirrors it read-only and Meridian never starts a second timer.
  // Writes only Meridian timer sessions (= lived time).
  import { focus } from '../../../lib/focus.svelte';
  import { elapsedMs } from '../../../lib/domain/focus';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import LbKey from '../ui/LbKey.svelte';
  import LbPopover from '../ui/LbPopover.svelte';
  import LbGlow from '../ui/LbGlow.svelte';
  import { hm, minuteOfIsoOn } from '../logic/time';
  import { elapsedSec, fmtClock, spokenClock } from './timer';
  import { currentAction, selectedTarget, startOn, stopTimer, toggleTimer } from './control.svelte';

  const props: { variant: 'bar' | 'phone' } = $props();

  let btn: HTMLButtonElement | undefined = $state();
  let menuOpen = $state(false);
  let nowMs = $state(Date.now());

  const run = $derived(meridian.runningTimer);
  const mirror = $derived(!run && focus.active ? focus.active : null);
  // the second hand: a 1 s tick only while something runs (the pill is the one place seconds show)
  $effect(() => {
    if (!run && !mirror) return;
    nowMs = Date.now();
    const t = setInterval(() => { nowMs = Date.now(); }, 1000);
    return () => clearInterval(t);
  });
  const sec = $derived(run ? elapsedSec(run.startedAt, nowMs) : mirror ? elapsedMs(mirror, nowMs) / 1000 : 0);
  const action = $derived(currentAction());
  const idleTarget = $derived(action.kind === 'start' ? action.target : null);
  const canStart = $derived(!mirror && !!idleTarget);

  // Space anywhere in Meridian (pages may bind their own Space on top; theirs wins). Registered once, by the phone
  // instance that LabsApp mounts. Not on buttons/links/radios, where Space means "press".
  const pressable = () => {
    const a = document.activeElement as HTMLElement | null;
    return !!a && (a.tagName === 'BUTTON' || a.tagName === 'A' || a.tagName === 'SUMMARY' || /^(button|radio|menuitem|option|checkbox|switch|tab|link)$/.test(a.getAttribute('role') ?? ''));
  };
  $effect(() => {
    if (props.variant !== 'phone') return;
    return labsKeys.register([{
      key: ' ', label: 'Start / stop timer', when: () => !pressable(),
      run: () => {
        if (!meridian.runningTimer && focus.active) { lbToast.show('Life OS focus is running. Meridian shows it in the timer pill.'); return; }
        return toggleTimer();
      },
    }]);
  });

  // "Switch to…": today's blocks still ahead or on now (not the running one), soonest first
  const switchList = $derived.by(() => {
    if (!menuOpen) return [];
    const d = meridian.day(meridian.today);
    return d.blocks
      .filter((b) => b.item.area !== 'buffer' && b.item.id !== run?.itemId && b.end > meridian.nowMin && (b.state === 'ahead-fixed' || b.state === 'ahead-flexible'))
      .slice(0, 5);
  });

  function click() {
    if (run || mirror) { menuOpen = !menuOpen; return; }
    if (!canStart || !idleTarget) return;
    void startOn(idleTarget);
  }
  const closeMenu = () => { menuOpen = false; };
  function openInLine() {
    closeMenu();
    if (run?.itemId) meridian.select(run.itemId);
    meridian.setAnchor(meridian.today);
    meridian.go('line');
  }
  const idleTitle = $derived(mirror ? '' : idleTarget ? `Start the timer on ${idleTarget.title} (Space)` : 'Select a block to time it (Space)');
  const sel = $derived(selectedTarget());
</script>

{#if props.variant === 'bar'}
  {#if run || mirror}
    <button type="button" class="lb-tp lb-tp-on lb-sheen" bind:this={btn} onclick={click} aria-haspopup="menu" aria-expanded={menuOpen}
      aria-label="{mirror ? 'Life OS focus' : 'Timer'}: {(run?.title ?? mirror?.label) || 'Untitled'}, {spokenClock(sec)}. Open timer menu">
      {#if mirror}<i class="lb-tp-glyph lb-tp-mirror" aria-hidden="true"></i>{:else}<LbGlow tone="course" breathe spread={.6}><i class="lb-tp-glyph" aria-hidden="true"></i></LbGlow>{/if}
      <span class="lb-tp-clock">{fmtClock(sec)}</span>
      <span class="lb-tp-title">{run?.title ?? mirror?.label}</span>
      {#if mirror}<span class="lb-tp-src">Life OS</span>{/if}
    </button>
  {:else}
    <button type="button" class="lb-tp lb-tp-idle" class:lb-sheen={canStart} bind:this={btn} onclick={click} aria-disabled={!canStart || undefined} title={idleTitle}>
      <span>Start timer</span><LbKey keys="Space" />
    </button>
  {/if}

  <LbPopover open={menuOpen && !!(run || mirror)} anchor={btn} onclose={closeMenu} label="Timer" role="menu" width={300} align="end">
    {#if run}
      <div class="lb-tp-hero">
        <span class="lb-tp-live"><i class="lb-tp-glyph" aria-hidden="true"></i>Timing</span>
        <span class="lb-tp-big">{fmtClock(sec)}</span>
        <p class="lb-tp-head"><b>{run.title}</b> · since {hm(Math.round(minuteOfIsoOn(run.startedAt, run.date)))}</p>
      </div>
      <button type="button" role="menuitem" class="lb-row" onclick={() => { closeMenu(); void stopTimer(); }}>Stop<LbKey keys="Space" /></button>
      <button type="button" role="menuitem" class="lb-row" onclick={() => { void meridian.nudgeTimer(5); }}>+5 min<span class="lb-tp-hint">count 5 more minutes</span></button>
      <button type="button" role="menuitem" class="lb-row" onclick={openInLine}>Open in Line<LbKey keys={['G', 'L']} /></button>
      <div class="lb-sep" role="separator"></div>
      <p class="lb-tp-cap lb-tp-pad">Switch to…</p>
      {#if sel && sel.itemId !== run.itemId}
        <button type="button" role="menuitem" class="lb-row" onclick={() => { closeMenu(); void startOn(sel); }}><span class="lb-tp-t">{sel.title}</span><span class="lb-tp-hint">selected</span></button>
      {/if}
      {#each switchList as b (b.item.id)}
        <button type="button" role="menuitem" class="lb-row" onclick={() => { closeMenu(); void startOn({ itemId: b.item.id, title: b.item.title, area: b.item.area, sample: b.item.sample }); }}>
          <span class="lb-tp-time">{hm(b.start)}</span><span class="lb-tp-t">{b.item.title}</span>
        </button>
      {:else}
        {#if !sel || sel.itemId === run.itemId}<p class="lb-tp-none">Nothing else ahead today.</p>{/if}
      {/each}
    {:else if mirror}
      <div class="lb-tp-hero">
        <span class="lb-tp-live"><i class="lb-tp-glyph lb-tp-mirror" aria-hidden="true"></i>Life OS focus</span>
        <span class="lb-tp-big">{fmtClock(sec)}</span>
        <p class="lb-tp-head"><b>{mirror.label}</b></p>
      </div>
      <p class="lb-tp-note">Running in Life OS. Meridian mirrors it here and won't start a second timer; the session is saved by Life OS when it ends.</p>
      <button type="button" role="menuitem" class="lb-row" onclick={() => { closeMenu(); focus.show(); }}>Open the focus session</button>
    {/if}
  </LbPopover>
{:else if run}
  <div class="lb-tp-phone lb-iris" role="status" aria-label="Timer: {run.title}, {spokenClock(sec)}">
    <LbGlow tone="course" breathe spread={.6}><i class="lb-tp-glyph" aria-hidden="true"></i></LbGlow>
    <span class="lb-tp-clock">{fmtClock(sec)}</span>
    <span class="lb-tp-title">{run.title}</span>
    <button type="button" class="lb-tp-stop lb-sheen" onclick={() => void stopTimer()}>Stop</button>
  </div>
{/if}

<style>
  /* glass (GLASS.md §9.1, §9.7): a glass pill in the app bar (no blur: the bar already blurs). Running, it is white glass
     with a soft course rim and a course dot that gently pulses; idle, it is the same L2 pill as Exit. On the phone the
     running timer is a floating L3 capsule above the dock. */
  .lb-tp {
    position: relative; align-self: center; display: inline-flex; align-items: center; gap: 8px; height: 32px; margin: 0; padding: 0 8px 0 14px; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-sh-glass-2);
    color: var(--lb-ink); font: 500 13px/1 var(--lb-f-ui); cursor: pointer; white-space: nowrap;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease);
  }
  .lb-tp:hover { background: var(--lb-gloss), var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-tp:active { transform: scale(var(--lb-press)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2); }
  .lb-tp-on {
    max-width: 280px; padding: 0 14px 0 12px; background: var(--lb-gloss), var(--lb-glass-thumb);
    box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-course-p), 0 4px 14px -6px var(--lb-course-glow), var(--lb-sh-1);
  }
  .lb-tp-on:hover { background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi), inset 0 0 0 1px var(--lb-course-p), 0 6px 18px -6px var(--lb-course-glow), var(--lb-sh-2); }
  .lb-tp-idle { color: var(--lb-ink-2); }
  .lb-tp-idle[aria-disabled='true'], .lb-tp-idle[aria-disabled='true']:hover, .lb-tp-idle[aria-disabled='true']:active {
    background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); color: var(--lb-ink-3); transform: none; cursor: default;
  }
  /* course: the timer glyph is "now" (§6). A solid dot with a soft halo that breathes outwards (static under reduced motion) */
  .lb-tp-glyph {
    position: relative; flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow);
  }
  .lb-tp-glyph::after {
    content: ''; position: absolute; inset: -4px; border-radius: 50%; background: var(--lb-course-p); opacity: 0;
    animation: lb-tp-pulse calc(var(--lb-d-print) * 3) var(--lb-ease-out) infinite;
  }
  .lb-tp-glyph.lb-tp-mirror { background: transparent; box-shadow: inset 0 0 0 2px var(--lb-course); }
  .lb-tp-glyph.lb-tp-mirror::after { display: none; }
  .lb-tp-clock { font-weight: 650; font-size: 13.5px; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
  .lb-tp-title { min-width: 0; max-width: 160px; overflow: hidden; text-overflow: ellipsis; color: var(--lb-ink-2); }
  .lb-tp-src { display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: var(--lb-r-pill); background: var(--lb-fill-1); font-size: 10.5px; font-weight: 600; color: var(--lb-ink-3); }

  /* the timer menu (inside the L3 popover: rows are inset 6 + padded 10, so text lines up at 16) */
  /* the menu's hero: an L2 glass card with the big clock (inset 6, so it lines up with the rows) */
  .lb-tp-hero {
    display: grid; gap: 2px; margin: 0 6px 6px; padding: 12px 12px 4px; border-radius: var(--lb-r-lg);
    background: var(--lb-gloss), var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-tp-live { display: inline-flex; align-items: center; gap: 7px; font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-tp-big { font: 650 var(--lb-t-fig-m) var(--lb-f-ui); letter-spacing: var(--lb-track-display); font-variant-numeric: tabular-nums; color: var(--lb-ink); }
  .lb-tp-hero .lb-tp-head { padding: 0 0 8px; }
  .lb-tp-head { padding: 4px 16px 8px; font: 400 12.5px/1.4 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-tp-head b { color: var(--lb-ink); font-weight: 650; }
  .lb-tp-cap { font: 600 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tp-pad { padding: 4px 16px 4px; }
  .lb-tp-hint { margin-left: auto; font-size: 11.5px; color: var(--lb-ink-3); }
  .lb-tp-time { flex: none; width: 40px; color: var(--lb-ink-3); font-variant-numeric: tabular-nums; }
  .lb-tp-t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-tp-none, .lb-tp-note { padding: 2px 16px 8px; font: 400 12px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tp-phone { display: none; }

  @keyframes lb-tp-pulse { 0% { opacity: .9; transform: scale(.5); } 70%, 100% { opacity: 0; transform: scale(1.6); } }
  @keyframes lb-tp-rise { from { opacity: 0; transform: translateY(12px) scale(.98); } }

  @media (max-width: 1199px) { .lb-tp-on .lb-tp-title, .lb-tp-on .lb-tp-src { display: none; } }
  @media (max-width: 767px) {
    .lb-tp-phone {
      display: flex; align-items: center; gap: 10px; position: fixed; left: 10px; right: 10px; z-index: 10; bottom: calc(62px + env(safe-area-inset-bottom));
      height: 44px; padding: 0 4px 0 16px; box-sizing: border-box; border-radius: var(--lb-r-pill);
      background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
      box-shadow: var(--lb-sh-glass-3), 0 8px 24px -10px var(--lb-course-glow);
      --lb-iris-o: .55; color: var(--lb-ink); font: 500 14px/1 var(--lb-f-ui);
      animation: lb-tp-rise var(--lb-d-panel) var(--lb-ease-spring) both;
    }
    .lb-tp-phone .lb-tp-clock { font: 650 17px/1 var(--lb-f-ui); letter-spacing: -.015em; }
    .lb-tp-phone .lb-tp-title { flex: 1; max-width: none; white-space: nowrap; }
    .lb-tp-stop {
      position: relative; flex: none; height: 36px; min-width: 72px; margin: 0; padding: 0 18px; border: 0; border-radius: var(--lb-r-pill);
      background: var(--lb-accent-fill); color: var(--lb-on-accent); font: 600 14px/1 var(--lb-f-ui); cursor: pointer;
      box-shadow: inset 0 1px 0 var(--lb-spec), 0 4px 12px -4px var(--lb-accent-glow);
      transition: transform var(--lb-d-snap) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
    }
    .lb-tp-stop:active { transform: scale(var(--lb-press)); box-shadow: inset 0 1px 0 var(--lb-spec); }
  }
</style>
