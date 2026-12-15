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

<main id="labs-main" class="lb-root" class:lb-timer-on={!!meridian.runningTimer} bind:this={root} tabindex="-1" aria-label="Meridian (preview)" style="--lb-banner-h:{bannerH}px">
  <!-- Meridian's own sky (GLASS.md §2): a soft mesh of colour fields behind every glass surface. Static (never
       animated) so it is free to sit under the backdrop-filters. -->
  <div class="lb-sky" aria-hidden="true"></div>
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
     Glass, day. Names from the first design are kept (so every component keeps working) with glass values; the new
     material, radius, shadow, blur and motion tokens are listed in GLASS.md §3 and CONTRACTS.md §7. */
  .lb-root {
    /* -------- backdrop (the sky) */
    --lb-bg:#E8ECF6;
    --lb-sky-1:rgba(108,140,255,.62); --lb-sky-2:rgba(255,164,132,.56); --lb-sky-3:rgba(92,206,176,.48); --lb-sky-4:rgba(184,144,255,.50);

    /* -------- ink (text). ink-4 is decoration only (2.6:1) — never body text */
    --lb-ink:#0F172A; --lb-ink-2:#334155; --lb-ink-3:#4E5A70; --lb-ink-4:#8994A8; --lb-ink-hover:#1E293B; --lb-on-ink:#FFFFFF;
    --lb-on-accent:#FFFFFF; --lb-spec:rgba(255,255,255,.55); --lb-spec-2:rgba(255,255,255,.22);

    /* -------- glass materials (fills). L1 page panels · L2 cards/rows inside panels · L3 popovers/sheets/command bar */
    --lb-glass-1:rgba(255,255,255,.52); --lb-glass-2:rgba(255,255,255,.58); --lb-glass-3:rgba(248,250,255,.80);
    --lb-glass-bar:rgba(250,251,255,.64); --lb-glass-thumb:rgba(255,255,255,.94); --lb-glass-solid:#F7F8FC;
    /* neutral translucent fills: wells, tracks, hover, pressed */
    --lb-fill-1:rgba(15,23,42,.045); --lb-fill-2:rgba(15,23,42,.075); --lb-fill-3:rgba(15,23,42,.12);
    /* edges: the light rim on glass, and a dark hairline where two glass layers meet */
    --lb-edge:rgba(255,255,255,.78); --lb-edge-2:rgba(15,23,42,.09); --lb-edge-3:rgba(15,23,42,.16);
    --lb-hi:inset 0 1px 0 rgba(255,255,255,.92), inset 0 0 0 1px rgba(255,255,255,.38);
    --lb-hi-soft:inset 0 1px 0 rgba(255,255,255,.7);
    --lb-scrim:rgba(17,24,46,.24);
    /* backdrop-filter recipes (the ONLY values backdrop-filter may take; all become none under reduced transparency) */
    --lb-blur-1:blur(26px) saturate(170%); --lb-blur-2:blur(20px) saturate(180%); --lb-blur-3:blur(34px) saturate(190%); --lb-blur-scrim:blur(6px);

    /* -------- legacy surface names, now glass (unrestyled components keep reading these) */
    --lb-page:rgba(246,248,253,.84); --lb-page-2:rgba(15,23,42,.055); --lb-page-3:rgba(15,23,42,.10); --lb-sheet:rgba(255,255,255,.60);
    --lb-rule:rgba(15,23,42,.13); --lb-rule-2:rgba(15,23,42,.075);

    /* -------- accent (brand: Meridian indigo) and the one signal colour (course: over capacity and plan drift only) */
    --lb-accent:#4351E8; --lb-accent-ink:#3B47D6; --lb-accent-2:#7B86FF;
    --lb-accent-t:rgba(67,81,232,.12); --lb-accent-p:rgba(67,81,232,.20); --lb-accent-glow:rgba(67,81,232,.38);
    --lb-accent-fill:linear-gradient(180deg, #6D78FF 0%, #4A57EE 55%, #3F4BE0 100%);
    --lb-course:#BF1F5C; --lb-course-t:rgba(214,40,104,.12); --lb-course-p:rgba(214,40,104,.22); --lb-course-glow:rgba(214,40,104,.35);
    --lb-good:#0A7353; --lb-good-t:rgba(16,150,110,.13);
    --lb-focus:rgba(67,81,232,.62); --lb-ring:0 0 0 3px rgba(67,81,232,.22);

    /* -------- energy relief (amber, translucent: 1 calm → 5 peak) and sleep */
    --lb-relief-1:rgba(245,158,11,.07); --lb-relief-2:rgba(245,158,11,.13); --lb-relief-3:rgba(245,158,11,.20); --lb-relief-4:rgba(245,158,11,.28); --lb-relief-5:rgba(245,158,11,.37);
    --lb-relief-edge:rgba(217,119,6,.55); --lb-relief-ink:#8F4E00;
    --lb-sleep:rgba(71,85,135,.10);

    /* -------- life areas: a (text-safe accent ink, ≥ 4.4:1 on glass), at (light tint), ap (lived tint), ag (glow), ae (edge) */
    --lb-a-work:#2A5BDB;  --lb-a-work-t:rgba(42,91,219,.11);  --lb-a-work-p:rgba(42,91,219,.22);  --lb-a-work-g:rgba(42,91,219,.34);  --lb-a-work-e:rgba(42,91,219,.48);
    --lb-a-body:#0A7353;  --lb-a-body-t:rgba(16,150,110,.12); --lb-a-body-p:rgba(16,150,110,.24); --lb-a-body-g:rgba(16,150,110,.34); --lb-a-body-e:rgba(10,115,83,.48);
    --lb-a-money:#9A5800; --lb-a-money-t:rgba(232,140,20,.13); --lb-a-money-p:rgba(232,140,20,.26); --lb-a-money-g:rgba(232,140,20,.36); --lb-a-money-e:rgba(170,98,0,.50);
    --lb-a-home:#BE3A2F;  --lb-a-home-t:rgba(228,80,64,.11);  --lb-a-home-p:rgba(228,80,64,.22);  --lb-a-home-g:rgba(228,80,64,.34);  --lb-a-home-e:rgba(190,58,47,.48);
    --lb-a-mind:#6E45D6;  --lb-a-mind-t:rgba(124,82,232,.11); --lb-a-mind-p:rgba(124,82,232,.22); --lb-a-mind-g:rgba(124,82,232,.34); --lb-a-mind-e:rgba(110,69,214,.48);
    --lb-a-buf:#5E6A80;   --lb-a-buf-t:rgba(94,106,128,.09);  --lb-a-buf-p:rgba(94,106,128,.17);  --lb-a-buf-g:rgba(94,106,128,.26);  --lb-a-buf-e:rgba(94,106,128,.40);
    --lb-buf-lived:#5E6A80; --lb-buf-lived-bg:rgba(94,106,128,.20); --lb-key-on-ink:rgba(255,255,255,.42);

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
    --lb-r-xs:5px; --lb-r-sm:8px; --lb-r-md:12px; --lb-r-lg:16px; --lb-r-xl:22px; --lb-r-2xl:28px; --lb-r-pill:999px;
    --lb-radius:12px;
    --lb-u:4px; --lb-s1:4px; --lb-s2:8px; --lb-s3:12px; --lb-s4:16px; --lb-s5:24px; --lb-s6:32px; --lb-s7:48px;
    --lb-gap:14px;
    --lb-sh-1:0 1px 2px rgba(15,23,42,.06), 0 3px 10px -4px rgba(15,23,42,.10);
    --lb-sh-2:0 1px 2px rgba(15,23,42,.04), 0 14px 34px -14px rgba(30,41,80,.22);
    --lb-sh-3:0 2px 8px rgba(15,23,42,.06), 0 28px 70px -18px rgba(30,41,80,.36);
    --lb-sh-lift:0 2px 6px rgba(15,23,42,.08), 0 16px 34px -10px rgba(30,41,80,.32);
    /* legacy shadow names */
    --lb-shadow-lift:var(--lb-sh-lift); --lb-shadow-float:var(--lb-sh-3); --lb-shadow-float-l:var(--lb-sh-3);

    /* -------- motion (GLASS.md §8). Every duration is 0 under reduced motion: always animate with these */
    --lb-ease:cubic-bezier(.2,.8,.2,1); --lb-ease-out:cubic-bezier(.16,1,.3,1); --lb-ease-in:cubic-bezier(.4,0,1,1);
    --lb-ease-spring:cubic-bezier(.34,1.32,.64,1); --lb-ease-detent:cubic-bezier(.34,1.32,.64,1);
    --lb-d-flap:90ms; --lb-d-snap:120ms; --lb-d-hover:160ms; --lb-d-step:180ms; --lb-d-needle:260ms; --lb-d-zoom:280ms;
    --lb-d-panel:300ms; --lb-d-sheet:420ms; --lb-d-tween:520ms; --lb-d-print:600ms;
    --lb-press:.97; --lb-lift:-1px;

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
    /* night: smoked glass over a deep sky — same structure, lighter inks, brighter area colours */
    .lb-root {
      --lb-bg:#070B16;
      --lb-sky-1:rgba(64,84,230,.46); --lb-sky-2:rgba(190,60,150,.30); --lb-sky-3:rgba(16,140,150,.32); --lb-sky-4:rgba(112,72,220,.34);
      --lb-ink:#EEF2FA; --lb-ink-2:#C2CADB; --lb-ink-3:#9AA4BA; --lb-ink-4:#626C82; --lb-ink-hover:#FFFFFF; --lb-on-ink:#0B1020;
      --lb-glass-1:rgba(30,38,62,.56); --lb-glass-2:rgba(255,255,255,.06); --lb-glass-3:rgba(26,32,52,.80);
      --lb-glass-bar:rgba(18,24,42,.62); --lb-glass-thumb:rgba(255,255,255,.17); --lb-glass-solid:#161C2E;
      --lb-fill-1:rgba(255,255,255,.06); --lb-fill-2:rgba(255,255,255,.10); --lb-fill-3:rgba(255,255,255,.15);
      --lb-edge:rgba(255,255,255,.13); --lb-edge-2:rgba(255,255,255,.08); --lb-edge-3:rgba(255,255,255,.18);
      --lb-hi:inset 0 1px 0 rgba(255,255,255,.12), inset 0 0 0 1px rgba(255,255,255,.04);
      --lb-hi-soft:inset 0 1px 0 rgba(255,255,255,.08);
      --lb-scrim:rgba(2,4,12,.46);
      --lb-page:rgba(20,26,44,.86); --lb-page-2:rgba(255,255,255,.07); --lb-page-3:rgba(255,255,255,.12); --lb-sheet:rgba(30,38,62,.58);
      --lb-rule:rgba(255,255,255,.14); --lb-rule-2:rgba(255,255,255,.08);
      --lb-accent:#7F8AFF; --lb-accent-ink:#A3ABFF; --lb-accent-2:#A9B1FF;
      --lb-accent-t:rgba(127,138,255,.16); --lb-accent-p:rgba(127,138,255,.26); --lb-accent-glow:rgba(127,138,255,.42);
      --lb-accent-fill:linear-gradient(180deg, #7C87FF 0%, #5A66F2 55%, #4C58E6 100%);
      --lb-course:#FF6FA3; --lb-course-t:rgba(255,111,163,.15); --lb-course-p:rgba(255,111,163,.26); --lb-course-glow:rgba(255,111,163,.40);
      --lb-good:#5BD8AE; --lb-good-t:rgba(91,216,174,.15);
      --lb-focus:rgba(163,171,255,.72); --lb-ring:0 0 0 3px rgba(127,138,255,.28);
      --lb-relief-1:rgba(251,191,36,.05); --lb-relief-2:rgba(251,191,36,.09); --lb-relief-3:rgba(251,191,36,.14); --lb-relief-4:rgba(251,191,36,.20); --lb-relief-5:rgba(251,191,36,.27);
      --lb-relief-edge:rgba(251,191,36,.50); --lb-relief-ink:#F5C46A;
      --lb-sleep:rgba(148,163,214,.08);
      --lb-a-work:#86A9FF;  --lb-a-work-t:rgba(134,169,255,.13); --lb-a-work-p:rgba(134,169,255,.26); --lb-a-work-g:rgba(134,169,255,.36); --lb-a-work-e:rgba(134,169,255,.52);
      --lb-a-body:#5BD8AE;  --lb-a-body-t:rgba(91,216,174,.12);  --lb-a-body-p:rgba(91,216,174,.24);  --lb-a-body-g:rgba(91,216,174,.32);  --lb-a-body-e:rgba(91,216,174,.50);
      --lb-a-money:#FFBA55; --lb-a-money-t:rgba(255,186,85,.12); --lb-a-money-p:rgba(255,186,85,.24); --lb-a-money-g:rgba(255,186,85,.32); --lb-a-money-e:rgba(255,186,85,.50);
      --lb-a-home:#FF9183;  --lb-a-home-t:rgba(255,145,131,.12); --lb-a-home-p:rgba(255,145,131,.24); --lb-a-home-g:rgba(255,145,131,.32); --lb-a-home-e:rgba(255,145,131,.50);
      --lb-a-mind:#BBA4FF;  --lb-a-mind-t:rgba(187,164,255,.13); --lb-a-mind-p:rgba(187,164,255,.25); --lb-a-mind-g:rgba(187,164,255,.34); --lb-a-mind-e:rgba(187,164,255,.50);
      --lb-a-buf:#A3ADBF;   --lb-a-buf-t:rgba(163,173,191,.08);  --lb-a-buf-p:rgba(163,173,191,.16);  --lb-a-buf-g:rgba(163,173,191,.22);  --lb-a-buf-e:rgba(163,173,191,.40);
      --lb-buf-lived:#A3ADBF; --lb-buf-lived-bg:rgba(163,173,191,.18); --lb-key-on-ink:rgba(11,16,32,.35);
      --lb-sh-1:0 1px 2px rgba(0,0,0,.30), 0 3px 10px -4px rgba(0,0,0,.40);
      --lb-sh-2:0 1px 2px rgba(0,0,0,.25), 0 16px 38px -14px rgba(0,0,0,.60);
      --lb-sh-3:0 2px 8px rgba(0,0,0,.30), 0 30px 80px -18px rgba(0,0,0,.72);
      --lb-sh-lift:0 2px 6px rgba(0,0,0,.35), 0 18px 38px -10px rgba(0,0,0,.65);
      color-scheme: dark;
    }
  }
  /* reduced transparency: solid tints, no blur anywhere (GLASS.md §10). Same for browsers without backdrop-filter. */
  @media (prefers-reduced-transparency: reduce) {
    .lb-root {
      --lb-blur-1:none; --lb-blur-2:none; --lb-blur-3:none; --lb-blur-scrim:none;
      --lb-glass-1:rgba(250,251,254,.97); --lb-glass-2:rgba(255,255,255,.97); --lb-glass-3:#FBFCFE; --lb-glass-bar:#F7F8FC;
      --lb-page:#F4F6FB; --lb-sheet:#FBFCFE; --lb-scrim:rgba(17,24,46,.40);
    }
  }
  @media (prefers-reduced-transparency: reduce) and (prefers-color-scheme: dark) {
    .lb-root { --lb-glass-1:#151B2D; --lb-glass-2:#1B2236; --lb-glass-3:#1A2034; --lb-glass-bar:#121828; --lb-page:#121828; --lb-sheet:#151B2D; --lb-scrim:rgba(2,4,12,.62); }
  }
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .lb-root { --lb-glass-1:rgba(250,251,254,.95); --lb-glass-3:rgba(251,252,254,.98); --lb-glass-bar:rgba(247,248,252,.97); }
    @media (prefers-color-scheme: dark) { .lb-root { --lb-glass-1:rgba(21,27,45,.96); --lb-glass-3:rgba(26,32,52,.98); --lb-glass-bar:rgba(18,24,40,.97); } }
  }
  @media (prefers-reduced-motion: reduce) {
    .lb-root { --lb-d-flap:0ms; --lb-d-snap:0ms; --lb-d-hover:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-zoom:0ms; --lb-d-panel:0ms; --lb-d-sheet:0ms; --lb-d-tween:0ms; --lb-d-print:0ms; --lb-press:1; --lb-lift:0px; }
  }
  :global(:root[data-labs][data-reduce-motion='true']) .lb-root { --lb-d-flap:0ms; --lb-d-snap:0ms; --lb-d-hover:0ms; --lb-d-step:0ms; --lb-d-needle:0ms; --lb-d-zoom:0ms; --lb-d-panel:0ms; --lb-d-sheet:0ms; --lb-d-tween:0ms; --lb-d-print:0ms; --lb-press:1; --lb-lift:0px; }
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
    background: #E8ECF6; color-scheme: light; scrollbar-color: rgba(15,23,42,.22) transparent;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root[data-labs][data-labs]) { background: #070B16; color-scheme: dark; scrollbar-color: rgba(255,255,255,.22) transparent; }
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

  /* ================================================================ the sky (GLASS.md §2) */
  .lb-sky {
    position: fixed; inset: 0; z-index: -1; pointer-events: none;
    background:
      radial-gradient(48% 58% at 10% 4%, var(--lb-sky-1), transparent 72%),
      radial-gradient(42% 52% at 92% 0%, var(--lb-sky-2), transparent 72%),
      radial-gradient(52% 56% at 86% 96%, var(--lb-sky-3), transparent 72%),
      radial-gradient(46% 54% at 4% 100%, var(--lb-sky-4), transparent 72%),
      var(--lb-bg);
  }

  /* ================================================================ shell layout */
  .lb-page { min-height: calc(100dvh - 48px - 34px - var(--lb-banner-h, 0px)); }
  .lb-view { animation: lb-view-in var(--lb-d-panel) var(--lb-ease-out) both; }
  @keyframes lb-view-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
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
