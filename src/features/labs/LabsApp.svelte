<script lang="ts">
  // Meridian (preview): its own shell, mounted by App.svelte for #/labs outside AppShell. See docs/labs and CONTRACTS.md.
  // - Sets <html data-labs> while mounted (never touches data-theme / data-style / class / style on <html>).
  // - Tokens live on .lb-root only; the guarded reset below stops the 7 Life OS looks leaking in.
  // - Its own keyboard (keys.svelte.ts) stops Life OS global shortcuts from firing inside Meridian.
  import { onMount } from 'svelte';
  import { initWidgets } from '../../lib/widgets.svelte';
  import { installLabsFonts } from './fonts';
  import { meridian } from './data/store.svelte';
  import { labsKeys } from './keys.svelte';
  import { exitLabs, forgetLabsReturn } from './entry.svelte';
  import { app } from '../../lib/app.svelte';
  import type { LabsPage, Zoom } from './types';
  import LbAppBar from './ui/LbAppBar.svelte';
  import LbNotice from './ui/LbNotice.svelte';
  import LbToast from './ui/LbToast.svelte';
  import LbButton from './ui/LbButton.svelte';
  import LbPopover from './ui/LbPopover.svelte';
  import LbLegend from './ui/LbLegend.svelte';
  import LbKey from './ui/LbKey.svelte';
  import LbDragGhost from './ui/LbDragGhost.svelte';
  import { lbToast } from './ui/toast.svelte';
  import TodayPage from './today/TodayPage.svelte';
  import LinePage from './line/LinePage.svelte';
  import ShelfPage from './shelf/ShelfPage.svelte';
  import ReviewPage from './review/ReviewPage.svelte';
  import CommandBar from './command/CommandBar.svelte';
  import TimerPill from './timer/TimerPill.svelte';

  let root: HTMLElement | undefined = $state();
  let cheatAnchor: HTMLButtonElement | undefined = $state();
  const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

  onMount(() => {
    const html = document.documentElement;
    html.dataset.labs = '';
    installLabsFonts();
    initWidgets();
    void meridian.init();
    const detach = labsKeys.attach(root!);
    return () => {
      detach();
      meridian.dispose();
      forgetLabsReturn();
      delete html.dataset.labs;
    };
  });

  // The sky stands still when nothing needs it (GLASS.md §2, §12): while a popover / sheet / command bar is open, while the
  // tab is hidden, and after 45 s without input. Idle frames then cost nothing, and blur layers stop re-sampling the drift.
  let skyHold = $state(false);
  $effect(() => {
    const el = root;
    if (!el) return;
    let idle = false, layerOpen = false, hidden = document.hidden, timer = 0;
    const apply = () => { skyHold = idle || layerOpen || hidden; };
    const poke = () => {
      if (idle) { idle = false; apply(); }
      clearTimeout(timer);
      timer = window.setTimeout(() => { idle = true; apply(); }, 45000);
    };
    const onVis = () => { hidden = document.hidden; apply(); };
    const layer = el.querySelector('#lb-layer');
    const mo = layer ? new MutationObserver(() => { layerOpen = layer.childElementCount > 0; apply(); }) : null;
    if (layer) mo!.observe(layer, { childList: true });
    const evs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const e of evs) window.addEventListener(e, poke, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    poke(); apply();
    return () => {
      clearTimeout(timer); mo?.disconnect();
      for (const e of evs) window.removeEventListener(e, poke);
      document.removeEventListener('visibilitychange', onVis);
    };
  });

  // #/labs/line/<date> moves the Line to that date; #/labs/today/<date> is read by TodayPage.
  $effect(() => {
    if (meridian.page === 'line' && isDate(meridian.arg)) meridian.setAnchor(meridian.arg);
  });

  const go = (p: LabsPage) => meridian.go(p);
  // App-level keys (DESIGN §7). Page-level keys (zoom, nudge, timer, reflow…) are registered by the pages.
  $effect(() => labsKeys.register([
    { key: 'k', mod: true, allowInInput: true, label: 'Command bar', run: () => meridian.openCommand('any') },
    { key: 'n', label: 'Add', run: () => meridian.openCommand('add') },
    { key: '/', label: 'Search', run: () => meridian.openCommand('search') },
    { key: 'g t', label: 'Go to Today', run: () => go('today') },
    { key: 'g l', label: 'Go to Line', run: () => go('line') },
    { key: 'g s', label: 'Go to Shelf', run: () => go('shelf') },
    { key: 'g r', label: 'Go to Review', run: () => go('review') },
    { key: 'g *', run: () => meridian.openCommand('go') },
    { key: 'p', label: 'Set the plan', run: () => { void meridian.commitPlan().then(() => lbToast.show('Plan set. Changes from now on show against it.')); } },
    { key: 'c', label: 'Close the day', run: () => go('review') },
    { key: 'l', mod: true, shift: true, allowInInput: true, label: 'Exit to Life OS', run: () => exitLabs() },
    { key: '?', label: 'All keys', run: () => { meridian.cheatOpen = !meridian.cheatOpen; } },
    // Esc on the bare shell does nothing (it closes things; it never exits Meridian)
    { key: 'Escape', run: () => { meridian.select(null); } },
  ]));

  const zoom = $derived<Zoom>(meridian.zoom);
  const sampleOn = $derived(meridian.sampleLoaded);
  // the ? sheet: one row per key (the top layer's label wins), modifiers drawn in the caps ("Ctrl K", "Ctrl Shift L")
  const keyList = $derived.by(() => {
    if (!meridian.cheatOpen) return [];
    const seen = new Set<string>();
    const out: { label: string; caps: string[] }[] = [];
    for (const k of labsKeys.list()) {
      const caps = [...(k.mod ? ['Ctrl'] : []), ...(k.shift ? ['Shift'] : []), ...(k.key === ' ' ? ['Space'] : k.key.split(' ').map((x) => (x.length === 1 ? x.toUpperCase() : x)))];
      const id = caps.join('+');
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ label: k.label!, caps });
    }
    return out;
  });
  // the ? sheet opens from whichever "? All keys" button is on screen (the footer, or the Line's status bar)
  const cheatEl = $derived.by(() => {
    if (!meridian.cheatOpen) return cheatAnchor;
    void meridian.page; void meridian.zoom;
    const all = [...(root?.querySelectorAll<HTMLElement>('[data-lb-cheat]') ?? [])];
    return all.find((e) => e.getBoundingClientRect().width > 0) ?? cheatAnchor;
  });
  // the Line's Day and Days zooms fill the window: no page footer there (the status bar has "? All keys"; the backup
  // note is in About, Close and the exit menu, DESIGN §5.34)
  const footer = $derived(!(meridian.page === 'line' && meridian.zoom <= 2));
  // the notice strips under the app bar (the Line frame and the page height leave room for them)
  const offerBanner = $derived(!sampleOn && meridian.offerSample && !(meridian.page === 'today' && !isDate(meridian.arg)));
  let bannerH = $state(0);
  const noticesOn = $derived(!!app.staleWindow || meridian.stale || sampleOn || offerBanner);

  // a new page (or another Review tab) opens at the top; J/K paging between dates keeps the scroll
  let lastPage: string | null = null;
  $effect(() => {
    const arg = meridian.arg ?? '';
    const view = meridian.page === 'review' ? (arg === 'rhythm' ? 'rhythm' : arg.startsWith('week') ? 'week' : 'day') : '';
    const key = `${meridian.page}|${view}`;
    if (lastPage !== null && key !== lastPage) window.scrollTo(0, 0);
    lastPage = key;
  });
</script>

<main id="labs-main" class="lb-root" class:lb-timer-on={!!meridian.runningTimer} data-sky={skyHold ? 'hold' : undefined} bind:this={root} tabindex="-1" aria-label="Meridian (preview)" style="--lb-banner-h:{bannerH}px">
  <!-- Meridian's own sky (GLASS.md §2): a pastel aurora of slowly drifting colour blobs behind every glass surface
       (transform-only animation, frozen under reduced motion). -->
  <div class="lb-sky" aria-hidden="true"><i class="lb-blob lb-b1"></i><i class="lb-blob lb-b2"></i><i class="lb-blob lb-b3"></i><i class="lb-blob lb-b4"></i><i class="lb-blob lb-b5"></i></div>
  <LbAppBar />
  <div class="lb-notices" class:lb-notices-on={noticesOn} bind:clientHeight={bannerH}>
  {#if app.staleWindow}
    <!-- Life OS's database was upgraded by a newer window: only a full reload is safe (App.svelte shows the same notice) -->
    <LbNotice kind="stale">
      Life OS was updated in another window.
      {#snippet action()}<LbButton size="sm" onclick={() => location.reload()}>Reload</LbButton>{/snippet}
    </LbNotice>
  {:else if meridian.stale}
    <!-- Life OS or Meridian data changed in another window: re-read it -->
    <LbNotice kind="stale">
      Life OS was updated in another window.
      {#snippet action()}<LbButton size="sm" onclick={() => meridian.reload()}>Reload</LbButton>{/snippet}
    </LbNotice>
  {/if}
  {#if sampleOn}
    <LbNotice kind="sample">
      <b>Sample week.</b> Nothing here is yours, and nothing is written to Life OS.
      {#snippet action()}<LbButton size="sm" onclick={() => meridian.clearSample()}>Clear sample</LbButton>{/snippet}
    </LbNotice>
  {:else if offerBanner}
    <!-- Today offers the same action in its headline, so the strip shows on the other pages only -->
    <LbNotice kind="stale">
      Few dated things in Life OS yet. Try a sample week; it stays in Meridian.
      {#snippet action()}<LbButton size="sm" variant="primary" onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/snippet}
    </LbNotice>
  {/if}

  </div>

  <div class="lb-page" aria-busy={!meridian.ready}>
    {#if meridian.error}
      <p class="lb-error" role="alert">{meridian.error} <LbButton size="sm" variant="link" onclick={() => meridian.reload()}>Try again</LbButton></p>
    {/if}
    {#if meridian.ready}
      <!-- a new page (or zoom) fades up into place (GLASS.md §8); 0 ms under reduced motion -->
      {#key meridian.page}
      <div class="lb-view">
      {#if meridian.page === 'today'}<TodayPage date={isDate(meridian.arg) ? meridian.arg : null} />
      {:else if meridian.page === 'line'}<LinePage {zoom} anchor={meridian.anchor} />
      {:else if meridian.page === 'shelf'}<ShelfPage />
      {:else}<ReviewPage arg={meridian.arg} />
      {/if}
      </div>
      {/key}
    {/if}
  </div>

  {#if footer}
  <footer class="lb-boundary-note">
    <span>Preview — Meridian data is stored separately on this device and is not part of Life OS backups.</span>
    <LbButton size="sm" variant="link" onclick={() => (meridian.aboutOpen = true)}>Export or clear Meridian data</LbButton>
    <button type="button" class="lb-cheat-btn" bind:this={cheatAnchor} data-lb-cheat onclick={() => (meridian.cheatOpen = !meridian.cheatOpen)} aria-haspopup="dialog"><LbKey keys="?" /> All keys</button>
  </footer>
  {/if}

  <TimerPill variant="phone" />
  <CommandBar open={meridian.commandOpen} mode={meridian.commandMode} onclose={() => meridian.closeCommand()} />
  <LbPopover open={meridian.cheatOpen} anchor={cheatEl} onclose={() => (meridian.cheatOpen = false)} label="Keyboard" width={320} align="end">
    <div class="lb-cheat">
      <p class="lb-t">Keys</p>
      <ul>{#each keyList as k, i (i)}<li><span>{k.label}</span><LbKey keys={k.caps} /></li>{/each}</ul>
      <div class="lb-lg"><LbLegend /></div>
    </div>
  </LbPopover>
  <LbDragGhost />
  <LbToast />
  <!-- popovers, menus, sheets and the command bar portal here (inside .lb-root, so they inherit the tokens) -->
  <div id="lb-layer"></div>
</main>

<style>
  /* ================================================================ tokens (docs/labs/GLASS.md) — on .lb-root only
     Light, airy, luminous glass is the primary look: a pastel aurora (peach, lilac, sky, mint, butter) drifting behind
     clear frosted panels. Night (prefers-color-scheme: dark) is the same structure in deep indigo/teal glass. Names
     from the first design are kept (so every component keeps working); the material, edge, iris, liquid, wave, radius,
     shadow, blur and motion tokens are listed in GLASS.md §3 and CONTRACTS.md §7. */
  .lb-root {
    /* -------- backdrop (the sky, GLASS.md §2): a soft base gradient + five drifting colour blobs */
    --lb-bg:#F4F1FB;
    --lb-sky-base:linear-gradient(155deg, #FFE9E1 0%, #F4E9FF 34%, #E6EFFF 64%, #E2F8EF 100%);
    --lb-sky-1:rgba(255,160,130,.86); --lb-sky-2:rgba(180,138,255,.80); --lb-sky-3:rgba(104,178,255,.74);
    --lb-sky-4:rgba(92,220,180,.70); --lb-sky-5:rgba(255,206,110,.62);
    --lb-sky-glint:rgba(255,255,255,.70); --lb-mask:#000;

    /* -------- ink (text). ink-4 is decoration only — never body text */
    --lb-ink:#14152E; --lb-ink-2:#32354F; --lb-ink-3:#4B4F6E; --lb-ink-4:#8E91AB; --lb-ink-hover:#1E2140; --lb-on-ink:#FFFFFF;
    --lb-on-accent:#FFFFFF; --lb-spec:rgba(255,255,255,.78); --lb-spec-2:rgba(255,255,255,.30);

    /* -------- glass materials (fills). Clear by design: the sky must read through every panel.
       L1 page panels · L2 cards/rows inside panels (no blur) · L3 popovers/sheets/command bar (they cover content, so
       they carry more tint) · bar = sticky chrome · thumb = selected/hovered white glass */
    --lb-glass-1:rgba(255,255,255,.22); --lb-glass-2:rgba(255,255,255,.28); --lb-glass-3:rgba(255,255,255,.62);
    --lb-glass-bar:rgba(255,255,255,.34); --lb-glass-thumb:rgba(255,255,255,.86); --lb-glass-solid:#F9F7FE;
    /* the light that catches the top-left of every glass surface: layer it over the fill —
       background: var(--lb-gloss), var(--lb-glass-1) */
    --lb-gloss:linear-gradient(162deg, rgba(255,255,255,.46) 0%, rgba(255,255,255,.10) 34%, rgba(255,255,255,0) 58%, rgba(255,255,255,.16) 100%);
    /* neutral translucent fills (indigo-tinted ink): wells, tracks, hover, pressed */
    --lb-fill-1:rgba(48,40,110,.05); --lb-fill-2:rgba(48,40,110,.085); --lb-fill-3:rgba(48,40,110,.13);
    /* edges: the bright rim on glass (edge, edge-2), a stronger outline for dashed/dotted (edge-3), a dark hairline
       where one is really needed (edge-ink) */
    --lb-edge:rgba(255,255,255,.92); --lb-edge-2:rgba(255,255,255,.62); --lb-edge-3:rgba(48,40,110,.20); --lb-edge-ink:rgba(48,40,110,.09);
    /* the specular: a bright 1px top edge, a faint white ring, a bottom catch-light and a soft inner glow */
    --lb-hi:inset 0 1px 0 rgba(255,255,255,.96), inset 0 0 0 1px rgba(255,255,255,.40), inset 0 -1px 0 rgba(255,255,255,.30), inset 0 0 24px rgba(255,255,255,.10);
    --lb-hi-soft:inset 0 1px 0 rgba(255,255,255,.88);
    --lb-scrim:rgba(70,56,150,.14);
    /* backdrop-filter recipes (the ONLY values backdrop-filter may take; all become none under reduced transparency).
       Strong blur + strong saturate: the aurora turns to luminous colour behind the glass. */
    --lb-blur-1:blur(30px) saturate(190%); --lb-blur-2:blur(24px) saturate(200%); --lb-blur-3:blur(42px) saturate(200%); --lb-blur-scrim:blur(8px) saturate(140%);

    /* -------- legacy surface names, now glass (unrestyled components keep reading these) */
    --lb-page:rgba(252,250,255,.86); --lb-page-2:rgba(48,40,110,.055); --lb-page-3:rgba(48,40,110,.10); --lb-sheet:rgba(255,255,255,.38);
    --lb-rule:rgba(48,40,110,.12); --lb-rule-2:rgba(48,40,110,.07);

    /* -------- accent (Meridian violet-indigo) and the one signal colour (course: over capacity and plan drift only) */
    --lb-accent:#5B54F0; --lb-accent-ink:#4338D8; --lb-accent-2:#8F86FF; --lb-sel-ink:var(--lb-accent-ink); --lb-glass-sel:var(--lb-glass-thumb);
    --lb-accent-t:rgba(98,84,240,.12); --lb-accent-p:rgba(98,84,240,.22); --lb-accent-glow:rgba(98,84,240,.40);
    --lb-accent-fill:linear-gradient(135deg, #7A5CF5 0%, #5B5CF2 50%, #4A6AF0 100%);
    --lb-course:#C8195E; --lb-course-t:rgba(230,40,110,.12); --lb-course-p:rgba(230,40,110,.22); --lb-course-glow:rgba(230,40,110,.38);
    --lb-good:#0A7A56; --lb-good-t:rgba(20,190,140,.15); --lb-good-glow:rgba(20,190,140,.40);
    /* focus is a soft glow: an outline in --lb-focus plus, on wells, the --lb-ring halo */
    --lb-focus:rgba(98,84,240,.62); --lb-ring:0 0 0 3px rgba(98,84,240,.20), 0 0 18px rgba(98,84,240,.28);

    /* -------- creative kit (GLASS.md §10): the prismatic edge, the sheen sweep, liquid meters and the energy wave */
    --lb-iris:linear-gradient(115deg, #FF9EC8 0%, #B79CFF 25%, #7CC4FF 50%, #79E8C6 75%, #FFD27E 100%);
    --lb-iris-conic:conic-gradient(from 210deg, #FF9EC8, #B79CFF, #7CC4FF, #79E8C6, #FFD27E, #FF9EC8);
    --lb-iris-w:1.5px; --lb-iris-glow:rgba(160,140,255,.42);
    --lb-sheen:linear-gradient(105deg, rgba(255,255,255,0) 32%, rgba(255,255,255,.62) 50%, rgba(255,255,255,0) 68%);
    --lb-liquid-1:#8B7BFF; --lb-liquid-2:#6C8CFF; --lb-liquid-3:#49C9D6;
    --lb-liquid:linear-gradient(90deg, var(--lb-liquid-1) 0%, var(--lb-liquid-2) 48%, var(--lb-liquid-3) 100%);
    --lb-liquid-a:.5; --lb-liquid-hi:rgba(255,255,255,.62); --lb-liquid-glow:rgba(108,120,255,.46); --lb-liquid-plan:rgba(108,120,255,.20);
    --lb-liquid-track:rgba(255,255,255,.34);
    --lb-wave-1:rgba(255,160,84,.72); --lb-wave-2:rgba(255,150,150,.38); --lb-wave-3:rgba(255,196,160,0);
    --lb-wave-line:#F0893A; --lb-wave-glow:rgba(255,150,70,.55);

    /* -------- energy relief (warm, translucent: 1 calm → 5 peak) and sleep */
    --lb-relief-1:rgba(255,184,110,.10); --lb-relief-2:rgba(255,176,96,.17); --lb-relief-3:rgba(255,166,86,.25); --lb-relief-4:rgba(255,156,76,.34); --lb-relief-5:rgba(255,146,66,.44);
    --lb-relief-edge:rgba(240,137,58,.62); --lb-relief-ink:#8A4700;
    --lb-sleep:rgba(110,100,200,.10);

    /* -------- life areas: luminous tints. a (text-safe accent ink, ≥ 4.4:1 on glass), at (light tint), ap (lived
       tint), ag (glow, for coloured shadows), ae (edge, for outlined glass) */
    --lb-a-work:#2F5BE0;  --lb-a-work-t:rgba(70,120,255,.14);  --lb-a-work-p:rgba(70,120,255,.28);  --lb-a-work-g:rgba(70,120,255,.44);  --lb-a-work-e:rgba(47,91,224,.50);
    --lb-a-body:#08765A;  --lb-a-body-t:rgba(30,200,150,.15);  --lb-a-body-p:rgba(30,200,150,.30);  --lb-a-body-g:rgba(30,200,150,.44);  --lb-a-body-e:rgba(8,118,90,.48);
    --lb-a-money:#985300; --lb-a-money-t:rgba(255,170,40,.18); --lb-a-money-p:rgba(255,170,40,.34); --lb-a-money-g:rgba(255,160,40,.48); --lb-a-money-e:rgba(170,98,0,.50);
    --lb-a-home:#C23A30;  --lb-a-home-t:rgba(255,110,90,.15);  --lb-a-home-p:rgba(255,110,90,.30);  --lb-a-home-g:rgba(255,100,80,.44);  --lb-a-home-e:rgba(194,58,48,.48);
    --lb-a-mind:#7040DC;  --lb-a-mind-t:rgba(150,100,255,.15); --lb-a-mind-p:rgba(150,100,255,.30); --lb-a-mind-g:rgba(150,100,255,.44); --lb-a-mind-e:rgba(112,64,220,.48);
    --lb-a-buf:#5C6580;   --lb-a-buf-t:rgba(110,120,150,.10);  --lb-a-buf-p:rgba(110,120,150,.18);  --lb-a-buf-g:rgba(110,120,150,.28);  --lb-a-buf-e:rgba(92,101,128,.40);
    --lb-buf-lived:#5C6580; --lb-buf-lived-bg:rgba(110,120,150,.20); --lb-key-on-ink:rgba(255,255,255,.42);

    /* -------- type (GLASS.md §4): one family, Inter with optical sizes. Figures are tabular everywhere */
    --lb-f-ui:"Meridian UI","Inter Glass","Inter Variable",system-ui,-apple-system,"Segoe UI",sans-serif;
    --lb-f-voice:"Meridian UI","Inter Glass","Inter Variable",system-ui,-apple-system,"Segoe UI",sans-serif;
    --lb-f-key:"Almanac Mono",ui-monospace,"Cascadia Mono",Consolas,monospace;
    /* size/line-height pairs: font: 600 var(--lb-t-date) var(--lb-f-ui) */
    --lb-t-date:50px/1.02; --lb-t-fig-l:38px/1.05; --lb-t-fig-m:30px/1.05; --lb-t-fig-s:22px/1.1; --lb-t-voice:21px/1.32; --lb-t-voice-s:17px/1.36;
    --lb-t-echo:14px/1.45; --lb-t-title:15px/1.3; --lb-t-h:13px/1.3; --lb-t-body:13px/1.45; --lb-t-row:12.5px/1.35; --lb-t-meta:11.5px/1.3;
    --lb-t-caps:11px/1.2; --lb-t-key:10.5px/1;
    --lb-track-display:-.032em; --lb-track-title:-.012em; --lb-track-caps:.06em;

    /* -------- shape, space, depth */
    --lb-r-xs:6px; --lb-r-sm:9px; --lb-r-md:13px; --lb-r-lg:18px; --lb-r-xl:24px; --lb-r-2xl:30px; --lb-r-pill:999px;
    --lb-radius:13px;
    --lb-u:4px; --lb-s1:4px; --lb-s2:8px; --lb-s3:12px; --lb-s4:16px; --lb-s5:24px; --lb-s6:32px; --lb-s7:48px;
    --lb-gap:16px;
    /* soft, lilac-tinted shadows (never grey) */
    --lb-sh-1:0 1px 2px rgba(70,56,150,.06), 0 4px 14px -6px rgba(70,56,150,.16);
    --lb-sh-2:0 2px 6px rgba(70,56,150,.05), 0 20px 44px -18px rgba(80,60,170,.28);
    --lb-sh-3:0 4px 14px rgba(70,56,150,.08), 0 34px 80px -24px rgba(80,60,170,.40);
    --lb-sh-lift:0 4px 10px rgba(70,56,150,.10), 0 22px 44px -14px rgba(80,60,170,.38);
    /* the full glass stacks (specular + rim + depth): box-shadow: var(--lb-sh-glass-1) */
    --lb-sh-glass-1:var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2);
    --lb-sh-glass-2:var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
    --lb-sh-glass-3:var(--lb-hi), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-3);
    /* legacy shadow names */
    --lb-shadow-lift:var(--lb-sh-lift); --lb-shadow-float:var(--lb-sh-3); --lb-shadow-float-l:var(--lb-sh-3);

    /* -------- motion (GLASS.md §8). Every duration is 0 under reduced motion: always animate with these */
    --lb-ease:cubic-bezier(.2,.8,.2,1); --lb-ease-out:cubic-bezier(.16,1,.3,1); --lb-ease-in:cubic-bezier(.4,0,1,1); --lb-ease-inout:cubic-bezier(.45,0,.25,1);
    --lb-ease-spring:cubic-bezier(.34,1.42,.64,1); --lb-ease-detent:cubic-bezier(.34,1.32,.64,1);
    --lb-d-flap:90ms; --lb-d-snap:120ms; --lb-d-hover:180ms; --lb-d-step:200ms; --lb-d-needle:260ms; --lb-d-zoom:300ms;
    --lb-d-panel:320ms; --lb-d-sheet:460ms; --lb-d-tween:600ms; --lb-d-print:700ms; --lb-d-sheen:760ms;
    --lb-d-breathe:4800ms; --lb-d-wave:7000ms; --lb-d-drift:46s;
    --lb-press:.97; --lb-lift:-2px;

    --lb-z-grid:1; --lb-z-block:2; --lb-z-rail:3; --lb-z-now:6; --lb-z-fix:7; --lb-z-select:8; --lb-z-sticky:10; --lb-z-panel:12;
    --lb-z-drag:20; --lb-z-pop:30; --lb-z-scrim:50; --lb-z-cmd:51; --lb-z-toast:60;
    /* Life OS hooks neutralised inside Meridian: the Glass press-scale and the theme focus ring */
    --press-scale: 1; --focus: none; --radius-xs: 0;

    display: block; position: relative; isolation: isolate; min-height: 100dvh; margin: 0; padding: 0; outline: none;
    background: var(--lb-bg); color: var(--lb-ink);
    font-family: var(--lb-f-ui); font-size: 13px; font-weight: 400; line-height: 1.45; letter-spacing: -.003em;
    font-variant-numeric: tabular-nums lining-nums; font-feature-settings: "tnum" 1, "cv11" 1; font-optical-sizing: auto;
    -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    /* night: deep indigo/teal glass over a jewel-toned aurora — the same structure, never near-black */
    .lb-root {
      --lb-bg:#171B44;
      --lb-sky-base:linear-gradient(155deg, #221B55 0%, #1A2156 38%, #15305A 70%, #11384A 100%);
      --lb-sky-1:rgba(240,106,170,.42); --lb-sky-2:rgba(140,100,255,.54); --lb-sky-3:rgba(70,130,255,.50);
      --lb-sky-4:rgba(36,190,190,.40); --lb-sky-5:rgba(255,166,86,.22); --lb-sky-glint:rgba(170,160,255,.16);
      --lb-ink:#F2F4FF; --lb-ink-2:#D0D5EE; --lb-ink-3:#B0B7D8; --lb-ink-4:#6E76A0; --lb-ink-hover:#FFFFFF; --lb-on-ink:#10123A;
      --lb-spec:rgba(255,255,255,.40); --lb-spec-2:rgba(255,255,255,.18);
      --lb-glass-1:rgba(30,34,88,.34); --lb-glass-2:rgba(255,255,255,.07); --lb-glass-3:rgba(30,34,86,.72);
      --lb-glass-bar:rgba(26,30,78,.42); --lb-glass-thumb:rgba(255,255,255,.20); --lb-glass-sel:rgba(255,255,255,.28); --lb-glass-solid:#1D2252;
      --lb-gloss:linear-gradient(162deg, rgba(255,255,255,.13) 0%, rgba(255,255,255,.03) 34%, rgba(255,255,255,0) 58%, rgba(255,255,255,.05) 100%);
      --lb-fill-1:rgba(255,255,255,.07); --lb-fill-2:rgba(255,255,255,.11); --lb-fill-3:rgba(255,255,255,.16); --lb-stripe:rgba(255,255,255,.04);
      --lb-edge:rgba(255,255,255,.24); --lb-edge-2:rgba(255,255,255,.14); --lb-edge-3:rgba(255,255,255,.26); --lb-edge-ink:rgba(255,255,255,.10);
      --lb-hi:inset 0 1px 0 rgba(255,255,255,.24), inset 0 0 0 1px rgba(255,255,255,.05), inset 0 -1px 0 rgba(255,255,255,.06), inset 0 0 26px rgba(170,160,255,.07);
      --lb-hi-soft:inset 0 1px 0 rgba(255,255,255,.15);
      --lb-scrim:rgba(8,8,32,.40);
      --lb-page:rgba(28,32,82,.90); --lb-page-2:rgba(255,255,255,.08); --lb-page-3:rgba(255,255,255,.13); --lb-sheet:rgba(40,44,100,.42);
      --lb-rule:rgba(255,255,255,.15); --lb-rule-2:rgba(255,255,255,.09);
      --lb-accent:#9A8CFF; --lb-accent-ink:#BDB4FF; --lb-accent-2:#C6BDFF; --lb-sel-ink:#F2F4FF;
      --lb-accent-t:rgba(154,140,255,.18); --lb-accent-p:rgba(154,140,255,.30); --lb-accent-glow:rgba(154,140,255,.50);
      --lb-accent-fill:linear-gradient(135deg, #8A66FF 0%, #6660F5 50%, #4C70F0 100%);
      --lb-course:#FF7AAE; --lb-course-t:rgba(255,122,174,.16); --lb-course-p:rgba(255,122,174,.28); --lb-course-glow:rgba(255,122,174,.46);
      --lb-good:#6BE3BA; --lb-good-t:rgba(107,227,186,.16); --lb-good-glow:rgba(107,227,186,.42);
      --lb-focus:rgba(190,180,255,.78); --lb-ring:0 0 0 3px rgba(154,140,255,.30), 0 0 20px rgba(154,140,255,.38);
      --lb-iris:linear-gradient(115deg, #FF7EB6 0%, #A88BFF 25%, #63B6FF 50%, #4FE0C0 75%, #FFC86B 100%);
      --lb-iris-conic:conic-gradient(from 210deg, #FF7EB6, #A88BFF, #63B6FF, #4FE0C0, #FFC86B, #FF7EB6);
      --lb-iris-glow:rgba(150,130,255,.50);
      --lb-sheen:linear-gradient(105deg, rgba(255,255,255,0) 32%, rgba(255,255,255,.20) 50%, rgba(255,255,255,0) 68%);
      --lb-liquid-1:#A08CFF; --lb-liquid-2:#6E9BFF; --lb-liquid-3:#4FDCD0;
      --lb-liquid-a:.58; --lb-liquid-hi:rgba(255,255,255,.36); --lb-liquid-glow:rgba(130,140,255,.58); --lb-liquid-plan:rgba(140,150,255,.22);
      --lb-liquid-track:rgba(255,255,255,.08);
      --lb-wave-1:rgba(255,184,100,.72); --lb-wave-2:rgba(255,140,150,.34); --lb-wave-3:rgba(255,150,150,0);
      --lb-wave-line:#FFC675; --lb-wave-glow:rgba(255,184,96,.85);
      --lb-relief-1:rgba(255,190,100,.06); --lb-relief-2:rgba(255,186,96,.11); --lb-relief-3:rgba(255,180,90,.17); --lb-relief-4:rgba(255,174,84,.24); --lb-relief-5:rgba(255,168,78,.32);
      --lb-relief-edge:rgba(255,184,100,.58); --lb-relief-ink:#FFCB7A;
      --lb-sleep:rgba(160,170,255,.09);
      --lb-a-work:#90B0FF;  --lb-a-work-t:rgba(120,160,255,.16); --lb-a-work-p:rgba(120,160,255,.30); --lb-a-work-g:rgba(120,160,255,.48); --lb-a-work-e:rgba(144,176,255,.56);
      --lb-a-body:#66E3BA;  --lb-a-body-t:rgba(90,225,180,.14);  --lb-a-body-p:rgba(90,225,180,.27);  --lb-a-body-g:rgba(90,225,180,.44);  --lb-a-body-e:rgba(102,227,186,.54);
      --lb-a-money:#FFC266; --lb-a-money-t:rgba(255,190,90,.14); --lb-a-money-p:rgba(255,190,90,.27); --lb-a-money-g:rgba(255,190,90,.44); --lb-a-money-e:rgba(255,194,102,.54);
      --lb-a-home:#FF9C8E;  --lb-a-home-t:rgba(255,140,124,.15); --lb-a-home-p:rgba(255,140,124,.28); --lb-a-home-g:rgba(255,140,124,.44); --lb-a-home-e:rgba(255,156,142,.54);
      --lb-a-mind:#C5AEFF;  --lb-a-mind-t:rgba(180,150,255,.16); --lb-a-mind-p:rgba(180,150,255,.30); --lb-a-mind-g:rgba(180,150,255,.46); --lb-a-mind-e:rgba(197,174,255,.54);
      --lb-a-buf:#AEB6D2;   --lb-a-buf-t:rgba(174,182,210,.09);  --lb-a-buf-p:rgba(174,182,210,.17);  --lb-a-buf-g:rgba(174,182,210,.26);  --lb-a-buf-e:rgba(174,182,210,.42);
      --lb-buf-lived:#AEB6D2; --lb-buf-lived-bg:rgba(174,182,210,.18); --lb-key-on-ink:rgba(16,18,58,.35);
      --lb-sh-1:0 1px 2px rgba(6,6,30,.28), 0 4px 14px -6px rgba(6,6,30,.40);
      --lb-sh-2:0 2px 6px rgba(6,6,30,.22), 0 22px 48px -18px rgba(6,6,34,.55);
      --lb-sh-3:0 4px 14px rgba(6,6,30,.28), 0 34px 84px -22px rgba(6,6,34,.66);
      --lb-sh-lift:0 4px 10px rgba(6,6,30,.32), 0 22px 44px -14px rgba(6,6,34,.60);
      color-scheme: dark;
    }
  }
  /* reduced transparency: solid tints, no blur anywhere (GLASS.md §11). Same for browsers without backdrop-filter. */
  @media (prefers-reduced-transparency: reduce) {
    .lb-root {
      --lb-blur-1:none; --lb-blur-2:none; --lb-blur-3:none; --lb-blur-scrim:none;
      --lb-glass-1:rgba(252,251,255,.96); --lb-glass-2:rgba(255,255,255,.97); --lb-glass-3:#FCFBFF; --lb-glass-bar:#F8F6FD;
      --lb-page:#F6F4FC; --lb-sheet:#FCFBFF; --lb-scrim:rgba(40,32,90,.36);
    }
  }
  @media (prefers-reduced-transparency: reduce) and (prefers-color-scheme: dark) {
    .lb-root { --lb-glass-1:#1F2456; --lb-glass-2:#262B60; --lb-glass-3:#242A5E; --lb-glass-bar:#1B2050; --lb-page:#1B2050; --lb-sheet:#1F2456; --lb-scrim:rgba(6,6,26,.62); }
  }
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .lb-root { --lb-glass-1:rgba(252,251,255,.92); --lb-glass-3:rgba(252,251,255,.98); --lb-glass-bar:rgba(248,246,253,.96); }
    @media (prefers-color-scheme: dark) { .lb-root { --lb-glass-1:rgba(31,36,86,.95); --lb-glass-3:rgba(36,42,94,.98); --lb-glass-bar:rgba(27,32,80,.96); } }
  }
  @media (prefers-reduced-motion: reduce) {
    .lb-root { --lb-d-flap:0ms; --lb-d-snap:0ms; --lb-d-hover:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-zoom:0ms; --lb-d-panel:0ms; --lb-d-sheet:0ms; --lb-d-tween:0ms; --lb-d-print:0ms; --lb-d-sheen:0ms; --lb-d-breathe:0ms; --lb-d-wave:0ms; --lb-d-drift:0ms; --lb-press:1; --lb-lift:0px; }
  }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-root { --lb-d-flap:0ms; --lb-d-snap:0ms; --lb-d-hover:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-zoom:0ms; --lb-d-panel:0ms; --lb-d-sheet:0ms; --lb-d-tween:0ms; --lb-d-print:0ms; --lb-d-sheen:0ms; --lb-d-breathe:0ms; --lb-d-wave:0ms; --lb-d-drift:0ms; --lb-press:1; --lb-lift:0px; }
  @media (max-width: 767px) {
    .lb-root { --lb-t-date:34px/1.04; --lb-t-fig-l:28px/1.05; --lb-t-fig-m:22px/1.1; --lb-t-voice:17px/1.36; --lb-t-meta:12px/1.3; --lb-t-row:14px/1.35; --lb-t-body:14px/1.45; --lb-gap:10px; font-size: 14px; }
  }

  /* Area layers: any element with .lb-a-<area> exposes --a (text-safe accent), --at (light tint), --ap (lived tint),
     --ag (glow, for coloured shadows) and --ae (edge, for outlined glass). */
  .lb-root :global(.lb-a-work)   { --a: var(--lb-a-work);  --at: var(--lb-a-work-t);  --ap: var(--lb-a-work-p);  --ag: var(--lb-a-work-g);  --ae: var(--lb-a-work-e); }
  .lb-root :global(.lb-a-body)   { --a: var(--lb-a-body);  --at: var(--lb-a-body-t);  --ap: var(--lb-a-body-p);  --ag: var(--lb-a-body-g);  --ae: var(--lb-a-body-e); }
  .lb-root :global(.lb-a-money)  { --a: var(--lb-a-money); --at: var(--lb-a-money-t); --ap: var(--lb-a-money-p); --ag: var(--lb-a-money-g); --ae: var(--lb-a-money-e); }
  .lb-root :global(.lb-a-home)   { --a: var(--lb-a-home);  --at: var(--lb-a-home-t);  --ap: var(--lb-a-home-p);  --ag: var(--lb-a-home-g);  --ae: var(--lb-a-home-e); }
  .lb-root :global(.lb-a-mind)   { --a: var(--lb-a-mind);  --at: var(--lb-a-mind-t);  --ap: var(--lb-a-mind-p);  --ag: var(--lb-a-mind-g);  --ae: var(--lb-a-mind-e); }
  .lb-root :global(.lb-a-buffer) { --a: var(--lb-a-buf);   --at: var(--lb-a-buf-t);   --ap: var(--lb-a-buf-p);   --ag: var(--lb-a-buf-g);   --ae: var(--lb-a-buf-e); }

  /* ================================================================ guarded reset (architecture §2.3)
     Every rule is guarded by :root[data-labs], which exists only while Meridian is mounted. Doubled attributes and
     .lb-root.lb-root lift these above the looks' own rules (Nebula/Glass `main h1` 0,2,2; Glass `kbd` 0,2,1; Aurora
     inputs 0,3,1; Glass focus ring 0,3,2; body::before/after 0,2,2) without !important.
     Values Meridian components need to change on these elements are exposed as --lb-h-* / --lb-u-* hooks. */
  :global(:root[data-labs][data-labs]) {
    background: #F4F1FB; color-scheme: light; scrollbar-color: rgba(48,40,110,.22) transparent;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root[data-labs][data-labs]) { background: #171B44; color-scheme: dark; scrollbar-color: rgba(255,255,255,.22) transparent; }
  }
  :global(:root[data-labs][data-labs] body::before), :global(:root[data-labs][data-labs] body::after) { display: none; content: none; }
  /* low specificity defaults (any scoped Meridian class beats these) */
  :global(:where(:root[data-labs]) .lb-root :is(h1, h2, h3, h4, h5, h6)) {
    font-family: inherit; font-size: inherit; line-height: inherit; margin: 0; text-wrap: wrap;
  }
  :global(:where(:root[data-labs]) .lb-root svg) { display: inline-block; }
  /* links take the surrounding ink (Life OS base.css colours every <a> with --accent-ink) */
  :global(:where(:root[data-labs]) .lb-root a) { color: inherit; }
  :global(:where(:root[data-labs]) .lb-root :is(button, [role], summary, a)) { --press-scale: 1; }
  /* high specificity: the properties the looks force on headings, links, kbd and inputs */
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(h1, h2, h3, h4, h5, h6)) {
    color: var(--lb-h-color, inherit); -webkit-text-fill-color: currentColor; background: none; -webkit-background-clip: border-box; background-clip: border-box;
    font-weight: var(--lb-h-weight, inherit); letter-spacing: var(--lb-h-track, inherit); text-shadow: none;
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root a) {
    text-decoration-thickness: var(--lb-u-thick, 1px); text-underline-offset: var(--lb-u-offset, 2px);
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root kbd) { all: unset; font: inherit; color: inherit; }
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(input, textarea, select)) {
    border: 0; border-radius: 0; background: transparent; padding: 0; margin: 0; box-shadow: none; outline: none;
    font: inherit; color: inherit; -webkit-text-fill-color: currentColor; appearance: none;
  }
  /* the focus ring: a soft accent outline that follows each control's own radius (GLASS.md §7). Box shadows are left
     alone, so glass depth survives focus; base.css's box-shadow ring is off (--focus: none on .lb-root). */
  :global(:root[data-labs][data-labs] .lb-root.lb-root :is(a[href], button, [tabindex]:not([tabindex='-1']), [role]):focus-visible) {
    outline: 2px solid var(--lb-focus); outline-offset: 2px;
  }
  :global(:root[data-labs][data-labs] .lb-root.lb-root),
  :global(:root[data-labs][data-labs] .lb-root.lb-root *) { scrollbar-color: var(--lb-fill-3) transparent; }
  :global(:root[data-labs][data-labs] .lb-root.lb-root ::selection) { background: var(--lb-accent-p); color: var(--lb-ink); }

  /* ================================================================ the sky (GLASS.md §2)
     A pastel aurora: a soft base gradient with a top glint, and five colour blobs (radial gradients, no filter) that
     drift and breathe on transform only — composited, slow (--lb-d-drift ≈ 46 s per leg) and frozen under reduced
     motion. This is the only colour field: every glass surface reads it through its blur. */
  .lb-sky {
    position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; contain: strict;
    background: radial-gradient(70% 42% at 50% -6%, var(--lb-sky-glint), transparent 70%), var(--lb-sky-base), var(--lb-bg);
  }
  .lb-blob {
    position: absolute; width: var(--sz); height: var(--sz); border-radius: 50%;
    background: radial-gradient(closest-side, var(--c) 0%, var(--c) 26%, transparent 100%);
    will-change: transform; transform: translate3d(0, 0, 0);
    animation: var(--k) var(--lb-d-drift) var(--lb-ease-inout) infinite alternate;
  }
  .lb-b1 { --c: var(--lb-sky-1); --sz: 66vmax; --k: lb-sky-drift-a; left: -22vmax; top: -30vmax; }
  .lb-b2 { --c: var(--lb-sky-2); --sz: 62vmax; --k: lb-sky-drift-b; right: -22vmax; top: -26vmax; animation-duration: calc(var(--lb-d-drift) * 1.24); }
  .lb-b3 { --c: var(--lb-sky-3); --sz: 58vmax; --k: lb-sky-drift-c; left: 22vw; top: 14vh; animation-duration: calc(var(--lb-d-drift) * 1.12); }
  .lb-b4 { --c: var(--lb-sky-4); --sz: 64vmax; --k: lb-sky-drift-b; right: -24vmax; bottom: -32vmax; animation-duration: calc(var(--lb-d-drift) * .92); animation-direction: alternate-reverse; }
  .lb-b5 { --c: var(--lb-sky-5); --sz: 44vmax; --k: lb-sky-drift-a; left: -14vmax; bottom: -20vmax; animation-duration: calc(var(--lb-d-drift) * 1.36); animation-direction: alternate-reverse; }
  @keyframes -global-lb-sky-drift-a { 0% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(9vmax, 6vmax, 0) scale(1.12); } 100% { transform: translate3d(4vmax, 13vmax, 0) scale(.94); } }
  @keyframes -global-lb-sky-drift-b { 0% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(-10vmax, 7vmax, 0) scale(.92); } 100% { transform: translate3d(-5vmax, 14vmax, 0) scale(1.1); } }
  @keyframes -global-lb-sky-drift-c { 0% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(-12vmax, -6vmax, 0) scale(1.14); } 100% { transform: translate3d(10vmax, -3vmax, 0) scale(.96); } }
  .lb-root[data-sky='hold'] .lb-blob { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) { .lb-blob { animation: none; } }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-blob { animation: none; }

  /* ================================================================ the creative kit (GLASS.md §10)
     Opt-in classes any Meridian component can put on an element. They paint with ::before (lb-iris) and ::after
     (lb-sheen), so the host must be positioned (relative / absolute / sticky / fixed), carry its own border-radius,
     and not use that pseudo-element itself. Never on per-item elements in long lists (blocks, rows). */
  /* lb-iris — a prismatic 1.5 px rim (a mask cut-out of --lb-iris). For key surfaces only: the Fit meter, the now
     pill, the active tab thumb, a hero panel. --lb-iris-o sets the strength (default .9). */
  .lb-root :global(.lb-iris::before) {
    content: ''; position: absolute; inset: 0; border-radius: inherit; padding: var(--lb-iris-w); box-sizing: border-box; pointer-events: none;
    background: var(--lb-iris); opacity: var(--lb-iris-o, .9);
    -webkit-mask: linear-gradient(var(--lb-mask) 0 0) content-box, linear-gradient(var(--lb-mask) 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(var(--lb-mask) 0 0) content-box, linear-gradient(var(--lb-mask) 0 0); mask-composite: exclude;
  }
  /* lb-sheen — a band of light sweeps across on hover (in only; it never sweeps back). Instant and invisible under
     reduced motion. Buttons, chips, cards that open something. */
  .lb-root :global(.lb-sheen::after) {
    content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    background: var(--lb-sheen) no-repeat; background-size: 240% 100%; background-position: 170% 0; opacity: 0;
  }
  .lb-root :global(.lb-sheen:hover::after) {
    background-position: -70% 0; opacity: 1;
    transition: background-position var(--lb-d-sheen) var(--lb-ease-out), opacity var(--lb-d-hover) var(--lb-ease);
  }
  /* lb-breathe — a slow opacity pulse (.55 ↔ 1) for glows and live dots (running timer, now dot, lived halo).
     Static at full strength under reduced motion. */
  .lb-root :global(.lb-breathe) { animation: lb-breathe var(--lb-d-breathe) var(--lb-ease-inout) infinite alternate; }
  @keyframes -global-lb-breathe { from { opacity: 1; } to { opacity: .55; } }
  /* lb-float — a gentle 3 px bob for one hero element at a time (the now pill, an empty-state orb) */
  .lb-root :global(.lb-float) { animation: lb-float var(--lb-d-breathe) var(--lb-ease-inout) infinite alternate; }
  @keyframes -global-lb-float { from { transform: translateY(0); } to { transform: translateY(-3px); } }

  /* ================================================================ shell layout */
  .lb-page { min-height: calc(100dvh - 48px - 34px - var(--lb-banner-h, 0px)); }
  .lb-view { animation: lb-view-in var(--lb-d-panel) var(--lb-ease-out) both; }
  @keyframes lb-view-in { from { opacity: 0; transform: translateY(10px) scale(.996); } to { opacity: 1; transform: none; } }
  .lb-notices-on { padding: 10px 24px 0; }
  .lb-error {
    margin: 12px 24px 0; padding: 10px 14px; color: var(--lb-ink); border-radius: var(--lb-r-md);
    background: var(--lb-course-t); box-shadow: var(--lb-hi-soft);
  }
  .lb-boundary-note {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; min-height: 34px; padding: 8px 24px;
    font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-cheat-btn {
    margin: 0 0 0 auto; padding: 0 10px 0 4px; height: 26px; display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-fill-1); box-shadow: none; color: var(--lb-ink-2); font: 500 var(--lb-t-meta) var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cheat-btn:hover { background: var(--lb-fill-2); color: var(--lb-ink); }
  .lb-cheat-btn:active { transform: scale(var(--lb-press)); }
  .lb-cheat { display: flex; flex-direction: column; max-height: calc(100dvh - 96px); padding: 6px 14px 8px; box-sizing: border-box; }
  .lb-cheat .lb-t { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-cheat ul { list-style: none; margin: 8px 0 0; padding: 0; min-height: 0; flex: 1 1 auto; overflow: auto; }
  .lb-cheat li { display: flex; justify-content: space-between; gap: 12px; min-height: 28px; align-items: center; color: var(--lb-ink-2); border-bottom: 1px solid var(--lb-rule-2); }
  .lb-cheat li:last-child { border-bottom: 0; }
  .lb-cheat .lb-lg { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--lb-rule-2); }
  #lb-layer { position: relative; z-index: 30; }
  @media (max-width: 1199px) { .lb-boundary-note { padding: 8px 16px; } .lb-notices-on { padding: 8px 16px 0; } }
  @media (max-width: 767px) {
    .lb-page { min-height: auto; }
    .lb-notices-on { padding: 8px 12px 0; }
    .lb-boundary-note { padding: 10px 16px calc(62px + 20px + env(safe-area-inset-bottom)); font-size: 12px; }
    .lb-root.lb-timer-on .lb-boundary-note { padding-bottom: calc(62px + 44px + 20px + env(safe-area-inset-bottom)); }
    .lb-cheat-btn { display: none; }
  }
</style>
