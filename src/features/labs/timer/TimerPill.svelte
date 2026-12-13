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
    <button type="button" class="lb-tp lb-tp-on" bind:this={btn} onclick={click} aria-haspopup="menu" aria-expanded={menuOpen}
      aria-label="{mirror ? 'Life OS focus' : 'Timer'}: {(run?.title ?? mirror?.label) || 'Untitled'}, {spokenClock(sec)}. Open timer menu">
      <i class="lb-tp-glyph" class:lb-tp-mirror={!!mirror} aria-hidden="true"></i>
      <span class="lb-tp-clock">{fmtClock(sec)}</span>
      <span class="lb-tp-title">{run?.title ?? mirror?.label}</span>
      {#if mirror}<span class="lb-tp-src">Life OS</span>{/if}
    </button>
  {:else}
    <button type="button" class="lb-tp lb-tp-idle" bind:this={btn} onclick={click} aria-disabled={!canStart || undefined} title={idleTitle}>
      <span>Start timer</span><LbKey keys="Space" />
    </button>
  {/if}

  <LbPopover open={menuOpen && !!(run || mirror)} anchor={btn} onclose={closeMenu} label="Timer" role="menu" width={300} align="end">
    {#if run}
      <p class="lb-tp-head"><span class="lb-tp-cap">Timing</span> <b>{run.title}</b> · since {hm(Math.round(minuteOfIsoOn(run.startedAt, run.date)))}</p>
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
      <p class="lb-tp-head"><span class="lb-tp-cap">Life OS focus</span> <b>{mirror.label}</b></p>
      <p class="lb-tp-note">Running in Life OS. Meridian mirrors it here and won't start a second timer; the session is saved by Life OS when it ends.</p>
      <button type="button" role="menuitem" class="lb-row" onclick={() => { closeMenu(); focus.show(); }}>Open the focus session</button>
    {/if}
  </LbPopover>
{:else if run}
  <div class="lb-tp-phone" role="status" aria-label="Timer: {run.title}, {spokenClock(sec)}">
    <i class="lb-tp-glyph" aria-hidden="true"></i>
    <span class="lb-tp-clock">{fmtClock(sec)}</span>
    <span class="lb-tp-title">{run.title}</span>
    <button type="button" class="lb-tp-stop" onclick={() => void stopTimer()}>Stop</button>
  </div>
{/if}

<style>
  .lb-tp {
    align-self: center; display: inline-flex; align-items: center; gap: 8px; height: 30px; margin: 0; padding: 0 10px; border-radius: 0; box-shadow: none;
    background: var(--lb-sheet); color: var(--lb-ink); font: 400 13px/1 var(--lb-f-ui); cursor: pointer; white-space: nowrap;
    transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-tp:hover { background: var(--lb-page-2); }
  .lb-tp-on { border: 1px solid var(--lb-ink); max-width: 280px; }
  .lb-tp-idle { border: 1px solid var(--lb-rule); color: var(--lb-ink-2); }
  .lb-tp-idle[aria-disabled='true'] { color: var(--lb-ink-4); border-color: var(--lb-rule-2); cursor: default; background: var(--lb-sheet); }
  /* course: the timer glyph is "now" (§2.3) */
  .lb-tp-glyph { flex: none; width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--lb-course); background: var(--lb-course); box-shadow: inset 0 0 0 1.5px var(--lb-sheet); }
  .lb-tp-glyph.lb-tp-mirror { background: var(--lb-sheet); box-shadow: none; }
  .lb-tp-clock { font-weight: 600; font-variant-numeric: tabular-nums; }
  .lb-tp-title { min-width: 0; max-width: 160px; overflow: hidden; text-overflow: ellipsis; color: var(--lb-ink-2); }
  .lb-tp-src { font-size: 11px; color: var(--lb-ink-3); padding: 1px 4px; border: 1px dotted var(--lb-ink-4); }
  .lb-tp-head { padding: 2px 12px 6px; font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-tp-head b { color: var(--lb-ink); font-weight: 600; }
  .lb-tp-cap { font: 600 11px/1.2 var(--lb-f-ui); text-transform: uppercase; letter-spacing: .08em; color: var(--lb-ink-2); }
  .lb-tp-pad { padding: 2px 12px 4px; }
  .lb-tp-hint { margin-left: auto; font-size: 11px; color: var(--lb-ink-3); }
  .lb-tp-time { flex: none; width: 38px; color: var(--lb-ink-3); font-variant-numeric: tabular-nums; }
  .lb-tp-t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-tp-none, .lb-tp-note { padding: 2px 12px 6px; font: 400 12px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-tp-phone { display: none; }

  @media (max-width: 1199px) { .lb-tp-on .lb-tp-title, .lb-tp-on .lb-tp-src { display: none; } }
  @media (max-width: 767px) {
    .lb-tp-phone {
      display: flex; align-items: center; gap: 10px; position: fixed; left: 0; right: 0; z-index: 10; bottom: calc(62px + env(safe-area-inset-bottom));
      height: 44px; padding: 0 0 0 16px; background: var(--lb-sheet); border-top: 1px solid var(--lb-ink); color: var(--lb-ink); font: 400 14px/1 var(--lb-f-ui);
    }
    .lb-tp-phone .lb-tp-title { flex: 1; max-width: none; white-space: nowrap; }
    .lb-tp-stop {
      flex: none; align-self: stretch; min-width: 72px; margin: 0; padding: 0 16px; border: 0; border-left: 1px solid var(--lb-rule); border-radius: 0; box-shadow: none;
      background: var(--lb-ink); color: var(--lb-on-ink); font: 600 14px/1 var(--lb-f-ui); cursor: pointer;
    }
  }
</style>
