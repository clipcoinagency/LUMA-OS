<script lang="ts">
  // The frame around every page. Desktop: a floating glass sidebar (grouped Home / Plan / Life /
  // Reflect) and a slim top bar with search + "New". Phone: a floating glass tab bar whose highlight
  // glides between tabs, a "New" sheet, and pill tabs to hop between pages of the current group.
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { House, Settings as SettingsIcon, Ellipsis, Search, Plus, Palette, Command, Focus, Compass } from '../../lib/navicons';
  import { focus } from '../../lib/focus.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import QuickHost from '../quick/QuickHost.svelte';
  import QuickActions from '../dashboard/widgets/QuickActions.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import { app } from '../../lib/app.svelte';
  import { palette } from '../../lib/palette.svelte';
  import { router, href } from '../../lib/router.svelte';
  import { navGroups, groupOfRoute, itemIsActive, tocNumbers, type GroupId, type NavItem } from '../../lib/nav';
  import Logo from '../../lib/ui/Logo.svelte';
  import { themeName, nextTheme, styleOf } from '../../lib/theme';
  import { lens as glassLens, type LensOpts } from '../../lib/ui/lens';
  import NowPill from './NowPill.svelte';
  import ShortcutsSheet from './ShortcutsSheet.svelte';
  import { initShortcuts } from '../../lib/shortcuts.svelte';
  import { initWidgets } from '../../lib/widgets.svelte';
  import { labsEntry, rememberLabsReturn } from '../labs/entry.svelte';
  import { prefs } from '../../lib/ui/prefs.svelte';
  import PlanDay from '../dashboard/PlanDay.svelte';
  import TriageDialog from '../modules/tasks/TriageDialog.svelte';
  import { ChevronsLeft } from '@lucide/svelte';
  import { drawable, drawOn, bounce, stretch, haptic, markUserNav, takeUserNav, installPressSpring } from '../../lib/ui/navfx';
  import { animateEl, reducedMotion, springEasing, SPRINGS } from '../../lib/motion';
  $effect(() => { initShortcuts(); initWidgets(); });
  // Glass only: the other looks keep their own CSS presses (no spring back on release)
  $effect(() => (glass ? installPressSpring() : undefined));

  let { children }: { children: Snippet } = $props();
  let more = $state(false);
  let creating = $state(false);
  let scrolled = $state(false);
  let sentinel: HTMLDivElement | undefined = $state();
  let navEl: HTMLElement | undefined = $state();

  const groups = $derived(navGroups(app.workspace!, true));
  const toc = $derived(tocNumbers(groups)); // Almanac: page numbers in the contents column
  const where = $derived(groupOfRoute(router.route));
  const currentGroup = $derived(groups.find((g) => g.id === where));
  const homeActive = $derived(router.route.name === 'dashboard');
  // Glass: the floating capsule chrome (tab bar + a separate + and the Now pill, scroll-edge blur, lensed sidebar)
  const glass = $derived(styleOf(app.settings?.theme ?? 'soft') === 'glass');
  const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

  // remember the last page visited in each group so its tab returns you there
  const lastIn: Partial<Record<GroupId, NavItem>> = {};
  $effect(() => {
    const g = currentGroup;
    if (!g) return;
    const it = g.items.find((i) => itemIsActive(i, router.route));
    if (it) lastIn[g.id] = it;
  });
  function openGroup(id: GroupId) {
    const g = groups.find((x) => x.id === id);
    if (!g) return;
    const remembered = lastIn[id] && g.items.find((i) => i.id === lastIn[id]!.id);
    router.go((remembered ?? g.items[0]!).route);
  }

  // top bar gains its glass only once content scrolls underneath it
  $effect(() => {
    if (!sentinel) return;
    const io = new IntersectionObserver(([e]) => { scrolled = !e!.isIntersecting; }, { threshold: 0 });
    io.observe(sentinel);
    return () => io.disconnect();
  });

  // sidebar: one indicator that glides to the active item on a spring (instead of each item snapping
  // on/off), stretching a little along the way; the icon tile you picked pops and re-draws itself.
  let indicatorEl: HTMLElement | undefined = $state();
  let indY: number | null = null;
  function placeIndicator(glide = false) {
    const nav = navEl;
    if (!nav) return;
    const a = nav.querySelector<HTMLElement>('a.active');
    if (!a) { nav.style.setProperty('--ind-o', '0'); indY = null; return; }
    const y = a.offsetTop;
    if (glass && glide && indY !== null && y !== indY) stretch(indicatorEl, 'y', Math.sign(y - indY), 0.16, 560);
    indY = y;
    nav.style.setProperty('--ind-y', `${y}px`);
    nav.style.setProperty('--ind-h', `${a.offsetHeight}px`);
    nav.style.setProperty('--ind-c', a.style.getPropertyValue('--c') || 'var(--accent)');
    nav.style.setProperty('--ind-o', '1');
  }
  function popSidebarIcon() {
    if (!takeUserNav('side') || !glass) return;
    const ico = navEl?.parentElement?.querySelector('a.active .ico');
    bounce(ico, 1.14); drawOn(ico);
  }
  function sidebarClick(e: MouseEvent) {
    const a = (e.target as Element | null)?.closest?.('a[href]');
    if (a && !a.classList.contains('brand') && !a.classList.contains('active')) markUserNav('side');
  }
  let asideEl: HTMLElement | undefined = $state();
  $effect(() => {
    const el = asideEl;
    if (!el) return;
    el.addEventListener('click', sidebarClick);
    return () => el.removeEventListener('click', sidebarClick);
  });
  $effect(() => {
    void router.route; void groups;
    void tick().then(() => { placeIndicator(true); popSidebarIcon(); placePill(true); });
  });
  $effect(() => {
    const on = () => { placeIndicator(); placePill(false); };
    window.addEventListener('resize', on);
    document.fonts?.ready.then(on);
    return () => window.removeEventListener('resize', on);
  });

  // phone page pills: ONE pill glides between them (the links themselves stay put) and the active one is
  // scrolled into view. FLIP on transform only: the pill takes its new size at once, then is animated from
  // its old place and width (translate + scaleX) on the bounce spring.
  let gtabsEl: HTMLElement | undefined = $state();
  let gpillEl: HTMLElement | undefined = $state();
  let pillAt: { x: number; w: number; g: string } | null = null;
  function placePill(animate: boolean) {
    const nav = gtabsEl, pill = gpillEl;
    if (!glass || !nav || !pill || !nav.isConnected) { pillAt = null; return; }
    const a = nav.querySelector<HTMLElement>('a.on');
    if (!a) { pill.style.opacity = '0'; pillAt = null; return; }
    const x = a.offsetLeft, w = a.offsetWidth, g = currentGroup?.id ?? '';
    pill.style.width = `${w}px`;
    pill.style.transform = `translateX(${x}px)`;
    pill.style.opacity = '1';
    pill.style.setProperty('--pc', a.style.getPropertyValue('--c') || 'var(--accent)');
    if (animate && pillAt && pillAt.g === g && (pillAt.x !== x || pillAt.w !== w)) {
      animateEl(pill, [
        { transform: `translateX(${pillAt.x}px) scaleX(${(pillAt.w / w).toFixed(4)})` },
        { transform: `translateX(${x}px) scaleX(1)` },
      ], { duration: SPRINGS.bounce.ms, easing: springEasing('bounce') });
    }
    pillAt = { x, w, g };
    if (nav.scrollWidth > nav.clientWidth + 1) {
      const left = Math.max(0, Math.min(nav.scrollWidth - nav.clientWidth, x - (nav.clientWidth - w) / 2));
      if (Math.abs(nav.scrollLeft - left) > 2) nav.scrollTo({ left, behavior: animate && !reducedMotion() ? 'smooth' : 'auto' });
    }
  }

  const tabs = $derived([
    { id: 'home', label: 'Home', icon: House, on: homeActive, go: () => router.go({ name: 'dashboard' }) },
    ...groups.map((g) => ({ id: g.id, label: g.label, icon: g.icon, on: where === g.id, go: () => openGroup(g.id) })),
  ]);
  const moreActive = $derived(where === 'settings');
  const slots = $derived(tabs.length + 1);
  const activeIdx = $derived(moreActive ? tabs.length : tabs.findIndex((t) => t.on));
  const showLens = $derived(activeIdx >= 0);
  // every look but Glass: main's tab bar, its lens glides by index (no lens at all when no tab is current)
  const lens = $derived(moreActive ? tabs.length : Math.max(0, tabs.findIndex((t) => t.on)));
  // the sidebar refracts in Glass only; elsewhere it carries no lens class at all
  function glassLensIf(node: HTMLElement, p: { on: boolean; opts: LensOpts }) {
    let h: ReturnType<typeof glassLens> | null = p.on ? glassLens(node, p.opts) : null;
    return {
      update(n: { on: boolean; opts: LensOpts }) {
        if (n.on && !h) h = glassLens(node, n.opts);
        else if (!n.on && h) { h.destroy(); h = null; }
        else h?.update(n.opts);
      },
      destroy() { h?.destroy(); },
    };
  }

  // ---- phone tab bar: a liquid lens --------------------------------------------------------------
  // • tap: the lens answers the touch at once (moves under the finger, a soft glow where you pressed),
  //   the tab compresses and springs back; the page changes on the click as before.
  // • press and slide: the lens follows the finger, the icon under it is magnified, letting go picks it.
  // • the lens glides on the bounce spring and stretches ~11% along its travel, then settles; the icon that
  //   just became active bounces once and re-draws its strokes — only when you caused the change.
  // Keyboard and plain clicks go through each button's own onclick, untouched.
  let barEl: HTMLElement | undefined = $state();
  let blobEl: HTMLElement | undefined = $state();
  let lastIdx = $state(0);
  $effect(() => { if (activeIdx >= 0) lastIdx = activeIdx; });
  let pressSlot = $state<number | null>(null); // where the lens is previewing / following the finger
  let pressing = $state<number | null>(null);  // the tab being pressed (compressed)
  let hotSlot = $state<number | null>(null);   // the tab under the finger while sliding (magnified)
  let scrubbing = $state(false);
  let dragX = $state<number | null>(null);     // lens offset in px while sliding
  let glow = $state<{ x: number; y: number } | null>(null);
  let glowAt = $state({ x: 0, y: 0 });         // where the glow last was (kept while it fades out)
  $effect(() => { if (glow) glowAt = glow; });
  let ptr: { id: number; x0: number; slot: number } | null = null;
  let suppressClick = false;
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  const blobAt = $derived(pressSlot ?? (activeIdx >= 0 ? activeIdx : lastIdx));

  function hit(clientX: number, clientY: number) {
    const bar = barEl!;
    const r = bar.getBoundingClientRect();
    const k = r.width / (bar.offsetWidth || r.width) || 1; // the bar may be slightly scaled (compact)
    const x = (clientX - r.left) / k, y = (clientY - r.top) / k;
    const btns = bar.querySelectorAll<HTMLElement>(':scope > button');
    const first = btns[0]!, last = btns[btns.length - 1]!;
    const left = first.offsetLeft, w = (last.offsetLeft + last.offsetWidth - left) / slots;
    const slot = Math.max(0, Math.min(slots - 1, Math.floor((x - left) / w)));
    return { x, y: y - first.offsetTop, left, w, slot };
  }
  function endPointer() { ptr = null; scrubbing = false; pressing = null; hotSlot = null; dragX = null; glow = null; }
  function barDown(e: PointerEvent) {
    if (!barEl || (e.pointerType === 'mouse' && e.button !== 0)) return;
    clearTimeout(releaseTimer);
    const h = hit(e.clientX, e.clientY);
    ptr = { id: e.pointerId, x0: e.clientX, slot: h.slot };
    pressing = h.slot;
    compact = false;
    if (h.slot < tabs.length) { pressSlot = h.slot; glow = { x: h.x - (h.left + h.slot * h.w), y: h.y }; }
  }
  function barMove(e: PointerEvent) {
    if (!ptr || e.pointerId !== ptr.id || !barEl) return;
    if (!scrubbing) {
      if (Math.abs(e.clientX - ptr.x0) < 10) return;
      scrubbing = true; pressing = null;
      try { barEl.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    }
    const h = hit(e.clientX, e.clientY);
    dragX = Math.max(0, Math.min((slots - 1) * h.w, h.x - h.left - h.w / 2));
    if (hotSlot !== h.slot) { if (hotSlot !== null) haptic(4); hotSlot = h.slot; }
    pressSlot = h.slot;
    glow = { x: h.w / 2, y: h.y };
  }
  function barUp(e: PointerEvent) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const slid = scrubbing;
    const slot = slid && barEl ? hit(e.clientX, e.clientY).slot : ptr.slot;
    endPointer();
    if (slid) {
      // the button's own click must not fire too (it may be a different tab from the one under the finger)
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
      selectSlot(slot);
    } else if (slot >= tabs.length || tabs[slot]?.on) {
      pressSlot = null;
    } else {
      // a tap: the click that follows changes the page; keep the lens where it is until it does
      releaseTimer = setTimeout(() => { if (!ptr) pressSlot = null; }, 700);
    }
  }
  function barCancel(e: PointerEvent) {
    if (!ptr || e.pointerId !== ptr.id) return;
    endPointer(); pressSlot = null;
  }
  function barClickCapture(e: MouseEvent) {
    if (!suppressClick) return;
    suppressClick = false; e.stopPropagation(); e.preventDefault();
  }
  // down on the bar; move/up/cancel on the window, so a finger that leaves the bar still ends the press
  $effect(() => {
    const bar = barEl;
    if (!bar) return;
    bar.addEventListener('pointerdown', barDown);
    bar.addEventListener('click', barClickCapture, true);
    window.addEventListener('pointermove', barMove, { passive: true });
    window.addEventListener('pointerup', barUp);
    window.addEventListener('pointercancel', barCancel);
    return () => {
      bar.removeEventListener('pointerdown', barDown);
      bar.removeEventListener('click', barClickCapture, true);
      window.removeEventListener('pointermove', barMove);
      window.removeEventListener('pointerup', barUp);
      window.removeEventListener('pointercancel', barCancel);
    };
  });
  function selectSlot(slot: number) {
    if (slot >= tabs.length) { pressSlot = null; openMore(); return; }
    const t = tabs[slot]!;
    if (t.on) { pressSlot = null; return; }
    tapTab(t);
  }
  function tapTab(t: (typeof tabs)[number]) {
    if (!t.on) { markUserNav(t.id); haptic(); }
    t.go();
  }
  function openMore() { more = true; }
  // the page changed: the lens rests on the real tab again
  $effect(() => { void router.route; clearTimeout(releaseTimer); if (!ptr) pressSlot = null; });

  // the glide's liquid stretch (not while the finger is dragging it)
  let prevLens: number | undefined;
  $effect(() => {
    const l = blobAt, dragging = dragX !== null;
    if (prevLens !== undefined && l !== prevLens && !dragging) stretch(blobEl, 'x', Math.sign(l - prevLens), 0.11, 560);
    prevLens = l;
  });
  // the icon that just became active: one bounce + its strokes drawn on — only if the user did it
  const activeId = $derived(moreActive ? 'more' : (tabs.find((t) => t.on)?.id ?? null));
  let prevActive: string | null | undefined;
  $effect(() => {
    const id = activeId;
    if (prevActive !== undefined && id && id !== prevActive && takeUserNav(id)) {
      const ic = barEl?.querySelector(`button[data-tab="${id}"] .tic`);
      bounce(ic, 1.16); drawOn(ic);
    }
    prevActive = id;
  });

  // iOS-26-like: the floating bar compacts a touch while you scroll down, and comes back on the way up / at the top
  let compact = $state(false);
  $effect(() => {
    if (!glass) { compact = false; return; } // Glass only: the other looks' tab bar never changes size
    let last = window.scrollY, raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY, d = y - last;
        if (y < 48) { compact = false; last = y; return; }
        if (Math.abs(d) < 10) return;
        if (!ptr) compact = d > 0;
        last = y;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  });
</script>

<!-- Glass: the mark is a small hexagonal prism, part-poured with the day's colours (the Day crystal in miniature) -->
{#snippet prism(size: number, u: string)}
  <svg class="prism" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <defs>
      <linearGradient id="{u}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#dde2ee" /></linearGradient>
      <clipPath id="{u}-c"><path d="M7 9.2 12 11.2h8l5-2V25l-5 2.4h-8L7 25Z" /></clipPath>
    </defs>
    <path d="M16 1.6 25 9.2V25l-5 2.4h-8L7 25V9.2Z" fill="url(#{u}-g)" />
    <g clip-path="url(#{u}-c)">
      <rect x="6" y="15.6" width="20" height="3.2" fill="#7b4fe0" /><rect x="6" y="18.8" width="20" height="3" fill="#2463eb" />
      <rect x="6" y="21.8" width="20" height="2.6" fill="#f2a12c" /><rect x="6" y="24.4" width="20" height="4" fill="#0a9a6c" />
      <path d="M6 15.6h20v1H6Z" fill="#fff" opacity=".5" />
      <path d="M12 11.2h8v17h-8Z" fill="#fff" opacity=".16" />
    </g>
    <path d="M16 1.6 12 11.2M16 1.6l4 9.6M7 9.2l5 2h8l5-2M12 11.2v16.2M20 11.2v16.2" fill="none" stroke="#fff" stroke-width=".9" stroke-linejoin="round" />
    <path d="M16 1.6 25 9.2V25l-5 2.4h-8L7 25V9.2Z" fill="none" stroke="rgba(14,21,48,.34)" stroke-width=".9" stroke-linejoin="round" />
    <path d="M9.3 11.6v8.4" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".9" />
  </svg>
{/snippet}

<div class="shell">
  <aside class="sidebar glass-strong" aria-label="Main navigation" bind:this={asideEl} use:glassLensIf={{ on: glass, opts: { bezel: 22, disp: 14, radius: 28 } }}>
    <a class="brand" href={href({ name: 'dashboard' })}>{#if glass}{@render prism(30, "pb")}{:else}<Logo size={34} />{/if}Life OS</a>
    <p class="vol kicker" aria-hidden="true">Vol. II · A personal almanac</p>
    <nav bind:this={navEl}>
      <span class="indicator" aria-hidden="true" bind:this={indicatorEl}></span>
      <a href={href({ name: 'dashboard' })} class="press" class:active={homeActive} aria-current={homeActive ? 'page' : undefined} style="--c:var(--accent)" title={prefs.rail ? 'Home' : undefined}>
        <span class="ico" use:drawable><House size={18} /></span><span class="lbl">Home</span><span class="lead" aria-hidden="true"></span><span class="pg" aria-hidden="true" data-pg="i"></span>
      </a>
      {#each groups as g (g.id)}
        <p class="group">{g.label}</p>
        {#each g.items as it (it.id)}
          {@const on = itemIsActive(it, router.route)}
          <a href={href(it.route)} class="press" class:active={on} aria-current={on ? 'page' : undefined} style="--c:{it.color}" title={prefs.rail ? it.label : undefined}>
            <span class="ico mod" use:drawable><it.icon size={18} /></span><span class="lbl">{it.label}</span><span class="lead" aria-hidden="true"></span><span class="pg" aria-hidden="true" data-pg={toc[it.id]?.no}></span>
          </a>
        {/each}
      {/each}
    </nav>
    <div class="foot">
      <button type="button" class="focusbtn press" onclick={() => focus.openFor()}>
        <Focus size={17} aria-hidden="true" /><span class="flbl">{focus.active ? 'Focus in progress' : 'Start focus'}</span>{#if focus.active}<i class="fdot" aria-hidden="true"></i>{/if}
      </button>
      <button type="button" class="searchpill press" onclick={() => palette.show()} aria-label="Search or jump to…">
        <Search size={15} aria-hidden="true" /><span>Search…</span><kbd>{#if glass && modKey !== '⌘'}Ctrl&nbsp;{:else}<Command size={11} aria-hidden="true" />{/if}K</kbd>
      </button>
      <a href={href({ name: 'settings' })} class="press" class:active={where === 'settings'} aria-current={where === 'settings' ? 'page' : undefined} style="--c:var(--text-2)" title={prefs.rail ? 'Settings' : undefined}>
        <span class="ico" use:drawable><SettingsIcon size={18} /></span>Settings
      </a>
      {#if labsEntry.sidebar}
        <!-- Meridian (preview): off by default; Settings → Meridian · preview → Show in sidebar. After Settings and outside <nav>. -->
        <a href="#/labs" class="press labslink" onclick={() => rememberLabsReturn()} style="--c:var(--text-2)" title={prefs.rail ? 'Meridian · preview' : undefined}>
          <span class="ico" use:drawable><Compass size={18} /></span>Meridian · preview
        </a>
      {/if}
      <button type="button" class="railbtn press" onclick={() => { prefs.toggleRail(); void tick().then(() => placeIndicator()); }} aria-pressed={prefs.rail} aria-label={prefs.rail ? 'Expand the sidebar' : 'Collapse the sidebar to icons'}>
        <ChevronsLeft size={15} aria-hidden="true" /><span class="rtxt">Collapse</span>
      </button>
    </div>
  </aside>

  <div class="main">
    <div class="sentinel" bind:this={sentinel} aria-hidden="true"></div>
    <header class="top" class:scrolled>
      <a class="mbrand" href={href({ name: 'dashboard' })} aria-label="Life OS home">{#if glass}{@render prism(28, "pm")}{:else}<Logo size={28} />{/if}<span>Life OS</span></a>
      <span class="spacer"></span>
      <button type="button" class="tbtn icon press" onclick={() => palette.show()} aria-label="Search or jump to…"><Search size={18} aria-hidden="true" /></button>
      <button type="button" class="tbtn newbtn press" class:slab={glass} onclick={() => (creating = true)} aria-haspopup="dialog"><Plus size={17} aria-hidden="true" /><span>New</span></button>
    </header>

    {#if currentGroup && currentGroup.items.length > 1}
      <nav class="gtabs" aria-label="{currentGroup.label} pages" bind:this={gtabsEl}>
        {#if glass}<span class="gpill" aria-hidden="true" bind:this={gpillEl}></span>{/if}
        {#each currentGroup.items as it (it.id)}
          {@const on = itemIsActive(it, router.route)}
          <a href={href(it.route)} class="press" class:on aria-current={on ? 'page' : undefined} style="--c:{it.color}"><it.icon size={15} aria-hidden="true" />{it.label}</a>
        {/each}
      </nav>
    {/if}

    <main id="main" tabindex="-1">{@render children()}</main>
  </div>

  {#if glass}
  <nav class="bottom glass-strong" class:compact class:scrubbing aria-label="Main navigation" bind:this={barEl} use:glassLens={{ bezel: 16, disp: 12, ca: 0.5, radius: 31 }}
    style="--slots:{slots};--blob:{blobAt}{dragX !== null ? `;--drag:${dragX}px` : ''}">
    <span class="blob" class:idle={!showLens && pressSlot === null} class:drag={dragX !== null} class:lit={glow !== null}
      aria-hidden="true" bind:this={blobEl}><span class="glow" style="--gx:{glowAt.x}px;--gy:{glowAt.y}px"></span></span>
    {#each tabs as t, i (t.id)}
      <button type="button" data-tab={t.id} class:active={t.on} class:pressed={pressing === i} class:hot={hotSlot === i}
        aria-current={t.on ? 'page' : undefined} onclick={() => tapTab(t)}>
        <span class="tic" use:drawable><t.icon size={21} /></span><span class="tl">{t.label}</span>
      </button>
    {/each}
    <button type="button" data-tab="more" class:active={moreActive} class:pressed={pressing === tabs.length} class:hot={hotSlot === tabs.length}
      onclick={openMore} aria-haspopup="dialog"><span class="tic" use:drawable><Ellipsis size={21} /></span><span class="tl">More</span></button>
  </nav>
  {:else}
  <nav class="bottom glass-strong" aria-label="Main navigation" style="--slots:{slots};--lens:{lens}">
    {#if showLens}<span class="lens" aria-hidden="true"></span>{/if}
    {#each tabs as t (t.id)}
      <button type="button" class:active={t.on} aria-current={t.on ? 'page' : undefined} onclick={t.go}>
        <t.icon size={21} /><span>{t.label}</span>
      </button>
    {/each}
    <button type="button" class:active={moreActive} onclick={() => (more = true)} aria-haspopup="dialog"><Ellipsis size={21} /><span>More</span></button>
  </nav>
  {/if}
  {#if glass}
    <!-- Glass, phone: a separate accent + (outside the tab bar, which keeps its five tabs), the Now pill above the bar,
         and the scroll edges: content melts into a progressive blur under the bars instead of meeting a line -->
    <button type="button" class="fab slab press" class:compact onclick={() => (creating = true)} aria-label="Create" aria-haspopup="dialog"><Plus size={26} aria-hidden="true" /></button>
    <NowPill tucked={compact} />
    <div class="edge e-top" class:on={scrolled} aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <div class="edge e-bot" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  {/if}
</div>

<QuickHost />
<CommandPalette />
<ShortcutsSheet />
<PlanDay />
<TriageDialog />

<Modal bind:open={creating} title="Create" size={glass ? 'md' : 'sm'} place={glass ? 'end' : 'center'}>
  <QuickActions wrap onrun={() => (creating = false)} />
</Modal>

<Modal bind:open={more} title="More" size="sm">
  <div class="sheet-links">
    <a class="press" href={href({ name: 'settings' })} onclick={() => (more = false)}><span class="ico"><SettingsIcon size={20} /></span>Settings</a>
    <button type="button" class="press" onclick={() => { more = false; palette.show(); }}><span class="ico"><Search size={20} /></span>Search or jump to…</button>
    <button type="button" class="press" onclick={() => void app.updateSettings({ theme: nextTheme(app.settings?.theme ?? 'soft') })}>
      <span class="ico"><Palette size={20} /></span>Switch to {themeName(nextTheme(app.settings?.theme ?? 'soft'))} theme
    </button>
    <a class="press" href="#/labs" onclick={() => { rememberLabsReturn(); more = false; }}><span class="ico"><Compass size={20} /></span>Meridian · preview</a>
  </div>
</Modal>

<style>
  /* Isolation: every look but Glass keeps main's shell CSS exactly. Where Glass needs something different, the rule is
     split at the same place with a zero-specificity prefix, so each side's cascade is what it was:
       G  = :global(:where(:root[data-style='glass']))        — Glass only
       NG = :global(:where(:root:not([data-style='glass'])))  — every other look (main's rule, untouched) */
  .shell { min-height: 100dvh; }
  main:focus { outline: none; }

  /* ---- main column ---- */
  .main { padding: 0 var(--space-4) calc(104px + env(safe-area-inset-bottom)); max-width: var(--content-max); margin: 0 auto; }
  .sentinel { height: 1px; margin-bottom: -1px; }
  .top {
    position: sticky; top: var(--banner-offset, 0px); z-index: var(--z-nav); display: flex; align-items: center; gap: var(--space-2);
    margin: 0 calc(-1 * var(--space-4)); padding: max(var(--space-3), env(safe-area-inset-top)) var(--space-4) var(--space-3);
    border-bottom: 1px solid transparent; transition: background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  }
  :global(:where(:root[data-style='glass'])) .top { transition: background-color var(--dur-slow) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur-slow) var(--ease-out); }
  .top.scrolled {
    background: var(--glass-bg-strong); border-bottom-color: var(--glass-edge);
    -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  }
  :global(:where(:root[data-style='glass'])) .top.scrolled { border-bottom-color: transparent; }
  .mbrand { display: flex; align-items: center; gap: var(--space-2); font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-md); color: var(--text); text-decoration: none; }
  .spacer { flex: 1; }
  .tbtn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border-radius: var(--radius-btn); cursor: pointer;
    border: 1px solid var(--glass-border); background: var(--glass-bg); color: var(--text); font-weight: 600; font-size: var(--text-sm);
    box-shadow: var(--glass-highlight); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    transition: transform var(--dur-fast) var(--ease-out), background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  }
  :global(:where(:root[data-style='glass'])) .tbtn {
    transition: background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
    --press-scale: .94; /* the press itself + its spring back come from styles/motion.css */
  }
  /* Glass: once the bar itself blurs what is under it, its buttons need no second blur of their own */
  :global(:where(:root[data-style='glass'])) .top.scrolled .tbtn { -webkit-backdrop-filter: none; backdrop-filter: none; }
  .tbtn.icon { width: 40px; }
  .tbtn:hover { border-color: var(--border-strong); }
  :global(:where(:root:not([data-style='glass']))) .tbtn:active { transform: scale(.95); }
  .newbtn { padding: 0 var(--space-4); background: var(--accent-grad); color: var(--on-accent); border-color: transparent; box-shadow: var(--shadow-1), var(--glow); }
  :global(:is([data-theme='soft'], [data-theme='light'])) .newbtn { color: #fff; }
  .newbtn:hover { filter: brightness(1.06); border-color: transparent; }

  /* ---- phone: page pills for the current group ----
     Glass: ONE pill (.gpill, placed from JS) glides between them like a matched-geometry highlight; the links
     themselves stay put. Idle pills are see-through enough that the moving pill reads as passing behind them. */
  .gtabs { display: flex; gap: var(--space-2); overflow-x: auto; margin: 0 calc(-1 * var(--space-4)) var(--space-4); padding: 2px var(--space-4); scrollbar-width: none; }
  :global(:where(:root[data-style='glass'])) .gtabs { position: relative; }
  .gtabs::-webkit-scrollbar { display: none; }
  .gtabs a {
    display: inline-flex; align-items: center; gap: 6px; flex: none; height: 36px; padding: 0 var(--space-3); border-radius: 999px; text-decoration: none;
    font-weight: 600; font-size: var(--text-sm); color: var(--text-2); border: 1px solid var(--border); background: var(--surface);
    transition: background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  }
  :global(:where(:root[data-style='glass'])) .gtabs a { position: relative; z-index: 1; background: color-mix(in srgb, var(--surface) 62%, transparent); }
  .gtabs a.on { color: var(--text); border-color: color-mix(in srgb, var(--c) 55%, var(--border)); background: color-mix(in srgb, var(--c) 14%, var(--surface)); }
  :global(:where(:root[data-style='glass'])) .gtabs a.on { border-color: transparent; background: transparent; }
  .gtabs a :global(svg) { color: var(--c); }
  :global(:where(:root[data-style='glass'])) .gpill {
    position: absolute; z-index: 0; left: 0; top: 2px; width: 0; height: 36px; border-radius: 999px; pointer-events: none; opacity: 0;
    transform-origin: 0 50%; will-change: transform;
    background: color-mix(in srgb, var(--pc, var(--accent)) 14%, var(--surface));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pc, var(--accent)) 55%, var(--border));
    transition: opacity var(--dur) var(--ease-out), background-color var(--dur-slow) var(--ease-out), box-shadow var(--dur-slow) var(--ease-out);
  }

  /* ---- phone: floating tab bar ----
     Every look but Glass: a lens that glides between tabs (main's bar, verbatim).
     Glass: the lens (.blob) glides on the bounce spring (`translate`), stretches along its travel (`scale`, from JS)
     and glows where you touch it. Press and slide across the bar: the lens follows the finger, the icon under it
     grows, letting go picks it. While you scroll down the bar settles a touch smaller; it comes back on the way up. */
  .bottom {
    position: fixed; z-index: var(--z-nav); left: max(10px, env(safe-area-inset-left)); right: max(10px, env(safe-area-inset-right));
    bottom: max(10px, env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(var(--slots), 1fr); padding: 6px;
    border-radius: var(--radius-2xl);
  }
  :global(:where(:root[data-style='glass'])) .bottom {
    touch-action: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
    transform-origin: 50% 100%; transition: scale var(--spring-bounce-dur) var(--spring-bounce), translate var(--spring-bounce-dur) var(--spring-bounce);
  }
  :global(:where(:root[data-style='glass'])) .bottom.compact { scale: .93; translate: 0 5px; }
  :global(:where(:root:not([data-style='glass']))) .lens {
    position: absolute; top: 6px; bottom: 6px; left: 6px; width: calc((100% - 12px) / var(--slots)); border-radius: calc(var(--radius-2xl) - 6px);
    background: color-mix(in srgb, var(--accent) 16%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent), var(--glow);
    transform: translateX(calc(var(--lens) * 100%)); transition: transform var(--dur-xslow) var(--ease-emphasis);
  }
  .blob {
    position: absolute; top: 6px; bottom: 6px; left: 6px; width: calc((100% - 12px) / var(--slots)); border-radius: calc(var(--radius-2xl) - 6px);
    overflow: hidden; pointer-events: none;
    background: color-mix(in srgb, var(--accent) 16%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent), var(--glow);
    translate: calc(var(--blob) * 100%) 0;
    transition: translate var(--spring-bounce-dur) var(--spring-bounce), scale var(--spring-bounce-dur) var(--spring-bounce), opacity var(--dur-slow) var(--ease-out);
  }
  .blob.drag { translate: var(--drag) 0; transition: translate 90ms linear, scale var(--spring-bounce-dur) var(--spring-bounce), opacity var(--dur-slow) var(--ease-out); }
  .bottom.scrubbing .blob { scale: 1.06 1.1; }
  .blob.idle { opacity: .32; }
  @supports not (translate: 0) {
    .blob { transform: translateX(calc(var(--blob) * 100%)); transition: transform var(--dur-xslow) var(--ease-emphasis), opacity var(--dur-slow) var(--ease-out); }
    .blob.drag { transform: translateX(var(--drag)); transition: none; }
  }
  .glow {
    position: absolute; inset: 0; opacity: 0; transition: opacity 420ms var(--ease-out);
    background: radial-gradient(58px circle at var(--gx) var(--gy), color-mix(in srgb, var(--accent) 34%, transparent), transparent 72%);
  }
  .blob.lit .glow { opacity: 1; transition-duration: 90ms; }
  .bottom button {
    position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 52px; border-radius: var(--radius-lg);
    color: var(--text-3); font-size: 11px; font-weight: 650; background: none; border: 0; cursor: pointer;
    transition: color var(--dur) var(--ease-out);
  }
  :global(:where(:root[data-style='glass'])) .bottom button {
    -webkit-tap-highlight-color: transparent;
    scale: 1; transition: color var(--dur) var(--ease-out), scale var(--spring-pop-dur) var(--spring-pop);
  }
  .bottom button.pressed { scale: .92; transition: color var(--dur) var(--ease-out), scale 130ms var(--ease-out); }
  .bottom button.active { color: var(--text); }
  :global(:where(:root:not([data-style='glass']))) .bottom button.active :global(svg) { color: var(--accent-ink); transform: translateY(-1px); }
  :global(:where(:root:not([data-style='glass']))) .bottom button :global(svg) { transition: transform var(--dur) var(--ease-emphasis), color var(--dur) var(--ease-out); }
  .tic { display: grid; place-items: center; transition: scale var(--spring-bounce-dur) var(--spring-bounce), translate var(--spring-bounce-dur) var(--spring-bounce); }
  .tic :global(svg) { transition: color var(--dur) var(--ease-out), stroke-width var(--dur) var(--ease-out); }
  .bottom button.active .tic { translate: 0 -1px; }
  .bottom button.active .tic :global(svg) { color: var(--accent-ink); stroke-width: 2.3; }
  .bottom button.hot .tic { scale: 1.2; translate: 0 -2px; }
  .tl { transition: opacity var(--dur) var(--ease-out); }
  :global(.toaster) { --toast-offset: 92px; }

  .sidebar { display: none; }

  @media (min-width: 1024px) {
    .bottom, .gtabs, .mbrand { display: none; }
    :global(.toaster) { --toast-offset: 0px; }
    .sidebar {
      /* top honours --banner-offset so a banner above <AppShell> (stale-window / backup reminder)
         pushes the floating sidebar down instead of being covered by it. (Don't reparent it with
         contain/transform — that makes it scroll away with the page.) */
      position: fixed; top: calc(var(--banner-offset, 0px) + var(--sidebar-gap)); left: var(--sidebar-gap); bottom: var(--sidebar-gap);
      width: var(--sidebar-w); display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4) var(--space-3);
      border-radius: var(--radius-2xl); overflow-y: auto; z-index: var(--z-nav);
    }
    /* Glass: the nav is the scroller (on a laptop the full list does not fit): brand stays on top, Start focus /
       Search / Settings stay pinned underneath — they were being pushed below the fold and sliced by the corner */
    :global(:where(:root[data-style='glass'])) .sidebar { border-radius: var(--radius-2xl); overflow: hidden; }
    :global(:where(:root[data-style='glass'])) .sidebar nav { flex: 1 1 auto; min-height: 0; overflow-y: auto; align-content: start; overscroll-behavior: contain; scrollbar-width: thin; }
    :global(:where(:root[data-style='glass'])) .sidebar .brand, :global(:where(:root[data-style='glass'])) .sidebar .vol, :global(:where(:root[data-style='glass'])) .sidebar .foot { flex: none; }
    /* the focus ring sits inside the row: the scroller would clip one drawn outside it */
    :global(:where(:root[data-style='glass'])) .sidebar a:focus-visible { outline-offset: -2px; }
    .main { margin-left: calc(var(--sidebar-w) + var(--sidebar-gap) * 2); padding: 0 var(--space-8) var(--space-10); max-width: calc(var(--content-max) + var(--sidebar-w) + var(--sidebar-gap) * 2); }
    .top { margin: 0 calc(-1 * var(--space-8)); padding: var(--space-5) var(--space-8) var(--space-3); }
  }

  .brand { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-1) var(--space-3) var(--space-2); font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-lg); color: var(--text); text-decoration: none; }
  nav { position: relative; display: grid; gap: 2px; }
  .indicator {
    position: absolute; left: 0; right: 0; top: 0; height: var(--ind-h, 0px); border-radius: var(--radius-sm); pointer-events: none; opacity: var(--ind-o, 0);
    transform: translateY(var(--ind-y, 0px)); background: color-mix(in srgb, var(--ind-c, var(--accent)) 13%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ind-c, var(--accent)) 26%, transparent);
    transition: transform var(--dur-slow) var(--ease-glide), height var(--dur-slow) var(--ease-glide), opacity var(--dur) var(--ease-out), background-color var(--dur-slow) var(--ease-out);
  }
  /* Glass: glides on the bounce spring; the stretch along the way is a `scale` animation from JS (navfx.stretch) */
  :global(:where(:root[data-style='glass'])) .indicator {
    transform: none; translate: 0 var(--ind-y, 0px);
    transition: translate var(--spring-bounce-dur) var(--spring-bounce), opacity var(--dur) var(--ease-out), background-color var(--dur-slow) var(--ease-out), box-shadow var(--dur-slow) var(--ease-out);
  }
  @supports not (translate: 0) {
    :global(:where(:root[data-style='glass'])) .indicator { transform: translateY(var(--ind-y, 0px)); transition: transform var(--dur-slow) var(--ease-glide), opacity var(--dur) var(--ease-out); }
  }
  .group { font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: var(--text-3); padding: var(--space-4) var(--space-3) var(--space-1); }
  .sidebar a, .sheet-links a, .sheet-links button {
    position: relative; display: flex; align-items: center; gap: var(--space-3); min-height: 40px; padding: 0 var(--space-3);
    border-radius: var(--radius-sm); color: var(--text-2); text-decoration: none; font-weight: 600; background: none; border: 0; cursor: pointer; text-align: left;
    transition: background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out);
  }
  .sidebar nav a:hover { background: color-mix(in srgb, var(--text) 5%, transparent); color: var(--text); }
  .sidebar a.active { color: var(--text); }
  .ico { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--radius-xs); color: var(--text-2); flex: none; }
  .ico.mod, .sidebar a.active .ico { color: var(--c); }
  .ico.mod { background: color-mix(in srgb, var(--c) 12%, transparent); }
  /* Glass: the icon tile answers the pointer: leans in on hover, gives on press, springs back */
  :global(:where(:root[data-style='glass'])) .sidebar .ico { transition: scale var(--spring-pop-dur) var(--spring-pop), background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out); }
  :global(:where(:root[data-style='glass'])) .sidebar a:hover .ico { scale: 1.07; }
  :global(:where(:root[data-style='glass'])) .sidebar a:active .ico { scale: .9; transition-duration: 120ms; transition-timing-function: var(--ease-out); }
  :global(:where(:root[data-style='glass'])) .sidebar a.active .ico :global(svg) { stroke-width: 2.25; }
  :global(:where(:root[data-style='glass'])) .sidebar a.active .ico.mod { background: color-mix(in srgb, var(--c) 20%, transparent); }
  .foot { margin-top: auto; display: grid; gap: var(--space-2); border-top: 1px solid var(--glass-edge); padding-top: var(--space-3); }
  .focusbtn {
    display: flex; align-items: center; justify-content: center; gap: var(--space-2); height: 42px; border-radius: var(--radius-sm); cursor: pointer; font-weight: 700; font-size: var(--text-sm);
    color: var(--text); border: 1px solid color-mix(in srgb, var(--mod-focus) 40%, transparent);
    background: linear-gradient(135deg, color-mix(in srgb, var(--mod-focus) 20%, transparent), color-mix(in srgb, var(--accent) 12%, transparent));
    transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  }
  :global(:where(:root[data-style='glass'])) .focusbtn { transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out); }
  .focusbtn:hover { border-color: var(--mod-focus); box-shadow: 0 0 22px color-mix(in srgb, var(--mod-focus) 28%, transparent); }
  :global(:where(:root:not([data-style='glass']))) .focusbtn:active { transform: scale(.97); }
  .focusbtn :global(svg) { color: var(--mod-focus); }
  .searchpill {
    display: flex; align-items: center; gap: var(--space-2); height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); cursor: pointer;
    background: color-mix(in srgb, var(--text) 5%, transparent); border: 1px solid var(--glass-edge); color: var(--text-3); font-size: var(--text-sm);
    transition: border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out);
  }
  .searchpill:hover { color: var(--text-2); border-color: var(--border-strong); }
  .searchpill span { flex: 1; text-align: left; }
  kbd { display: inline-flex; align-items: center; gap: 2px; font: 600 11px var(--font-body); padding: 2px 6px; border-radius: 6px; border: 1px solid var(--border-strong); color: var(--text-3); }
  .sheet-links { display: grid; gap: var(--space-1); }
  .sheet-links a, .sheet-links button { min-height: 52px; font-size: var(--text-md); color: var(--text); width: 100%; }
  .sheet-links a:hover, .sheet-links button:hover { background: var(--surface-2); }

  /* Glass, a laptop screen (≤ 940px tall): tighter rows so Plan / Life / Reflect fit with little or no scrolling */
  @media (min-width: 1024px) and (max-height: 940px) {
    :global(:where(:root[data-style='glass'])) .sidebar { gap: var(--space-2); padding-block: var(--space-3); }
    :global(:where(:root[data-style='glass'])) .sidebar nav { gap: 0; }
    :global(:where(:root[data-style='glass'])) .sidebar nav a { min-height: 34px; }
    :global(:where(:root[data-style='glass'])) .sidebar .ico { width: 26px; height: 26px; }
    :global(:where(:root[data-style='glass'])) .group { padding-top: var(--space-2); padding-bottom: 2px; }
    :global(:where(:root[data-style='glass'])) .sidebar .foot { gap: 6px; padding-top: var(--space-2); }
    :global(:where(:root[data-style='glass'])) .sidebar .foot a { min-height: 36px; }
    :global(:where(:root[data-style='glass'])) .focusbtn { height: 38px; }
    :global(:where(:root[data-style='glass'])) .searchpill { height: 34px; }
  }
  @media (min-width: 1024px) and (max-height: 760px) {
    :global(:where(:root[data-style='glass'])) .vol { display: none !important; }
    :global(:where(:root[data-style='glass'])) .sidebar nav a { min-height: 32px; }
    :global(:where(:root[data-style='glass'])) .group { padding-top: var(--space-1); }
    :global(:where(:root[data-style='glass'])) .sidebar .foot a, :global(:where(:root[data-style='glass'])) .railbtn { min-height: 32px; }
  }

  /* ================================================================== Almanac (Paper / Night Ink)
     The sidebar becomes a printed table of contents: page numbers with dotted leaders, section marks,
     an ink rule down the spine, and a vermilion bookmark that glides to the current page. */
  .vol, .lead, .pg { display: none; }
  :global([data-style='almanac']) .vol { display: block; margin: -6px 0 var(--space-2); padding: 0 var(--space-3); font-size: 9.5px; color: var(--text-3); }
  :global([data-style='almanac']) .brand { font-style: italic; font-weight: 400; font-size: 26px; letter-spacing: -0.02em; gap: var(--space-3); }
  :global([data-style='almanac']) .mbrand { font-style: italic; font-weight: 400; font-size: 21px; }
  @media (min-width: 1024px) {
    :global([data-style='almanac']) .sidebar {
      top: var(--banner-offset, 0px); left: 0; bottom: 0; width: calc(var(--sidebar-w) + 12px); border-radius: 0;
      background: transparent; border: 0; border-right: 1px solid var(--text); padding: var(--space-6) var(--space-5) var(--space-5) var(--space-4);
    }
    :global([data-style='almanac']) .main { margin-left: calc(var(--sidebar-w) + 12px); padding: 0 var(--space-9) var(--space-10); max-width: calc(var(--content-max) + var(--sidebar-w) + 12px); }
    :global([data-style='almanac']) .top { margin: 0 calc(-1 * var(--space-9)); padding: var(--space-5) var(--space-9) var(--space-3); }
  }
  :global([data-style='almanac']) .sidebar nav { gap: 0; }
  :global([data-style='almanac']) .sidebar nav a { min-height: 34px; gap: var(--space-2); padding: 0 0 0 var(--space-3); border-radius: 0; font-weight: 500; color: var(--text-2); }
  :global([data-style='almanac']) .sidebar nav a .ico { display: none; }
  :global([data-style='almanac']) .sidebar nav a:hover { background: none; color: var(--text); }
  :global([data-style='almanac']) .sidebar nav a:hover .lbl { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }
  :global([data-style='almanac']) .lead { display: block; flex: 1; min-width: 12px; align-self: center; transform: translateY(4px); border-bottom: 1.5px dotted color-mix(in srgb, var(--text) 30%, transparent); }
  .pg::after { content: attr(data-pg); }
  :global([data-style='almanac']) .pg { display: inline; font: 500 11px var(--font-mono); letter-spacing: .04em; color: var(--text-3); min-width: 18px; text-align: right; }
  :global([data-style='almanac']) .sidebar nav a.active { color: var(--text); }
  :global([data-style='almanac']) .sidebar nav a.active .lbl { font-family: var(--font-display); font-style: italic; font-size: 18px; letter-spacing: -0.01em; }
  :global([data-style='almanac']) .sidebar nav a.active .pg { color: var(--accent-ink); }
  :global([data-style='almanac']) .indicator { right: auto; left: 0; width: 3px; border-radius: 0; background: var(--accent); box-shadow: none; }
  :global([data-style='almanac']) .group {
    display: flex; align-items: center; gap: var(--space-2); padding: var(--space-5) 0 var(--space-1) var(--space-3);
    font: 500 10px var(--font-mono); letter-spacing: .18em; color: var(--text-3);
  }
  :global([data-style='almanac']) .group::before { content: '§'; font-family: var(--font-display); font-size: 13px; letter-spacing: 0; color: var(--accent-ink); }
  :global([data-style='almanac']) .group::after { content: ''; flex: 1; height: 1px; background: var(--border-strong); }
  :global([data-style='almanac']) .foot { border-top: 1px solid var(--text); padding-top: var(--space-4); }
  :global([data-style='almanac']) .foot a { border-radius: 0; font-weight: 500; }
  :global([data-style='almanac']) .foot a:hover { background: none; color: var(--text); }
  :global([data-style='almanac']) .focusbtn { border-radius: 999px; border: 1px solid var(--text); background: transparent; color: var(--text); font-weight: 600; }
  :global([data-style='almanac']) .focusbtn:hover { background: var(--text); color: var(--bg); border-color: var(--text); box-shadow: none; }
  :global([data-style='almanac']) .focusbtn :global(svg) { color: var(--accent); }
  :global([data-style='almanac']) .searchpill { border-radius: 0; background: transparent; border: 0; border-bottom: 1px solid var(--border-strong); padding: 0 2px; }
  :global([data-style='almanac']) .searchpill:hover { border-bottom-color: var(--text); }
  :global([data-style='almanac']) kbd { border-radius: 3px; font-family: var(--font-mono); font-weight: 500; }

  :global([data-style='almanac']) .top.scrolled { background: color-mix(in srgb, var(--bg) 84%, transparent); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); border-bottom-color: var(--text); }
  :global([data-style='almanac']) .tbtn { background: transparent; border: 1px solid var(--text); box-shadow: none; color: var(--text); -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global([data-style='almanac']) .tbtn:hover { background: var(--text); color: var(--bg); border-color: var(--text); }
  :global([data-style='almanac']) .newbtn { background: var(--accent); border-color: var(--accent); color: var(--on-accent); box-shadow: none; }
  :global([data-style='almanac']) .newbtn:hover { background: var(--accent); color: var(--on-accent); border-color: var(--accent); filter: none; box-shadow: 3px 3px 0 var(--text); transform: translate(-2px, -2px); }

  :global([data-style='almanac']) .gtabs { gap: var(--space-5); border-bottom: 1px solid var(--border-strong); padding-bottom: 0; margin-bottom: var(--space-5); }
  :global([data-style='almanac']) .gtabs a { height: 42px; padding: 0 1px; border: 0; border-radius: 0; background: none; border-bottom: 2px solid transparent; margin-bottom: -1px; font-weight: 500; }
  :global([data-style='almanac']) .gtabs a.on { background: none; color: var(--text); border-bottom-color: var(--accent); }
  :global([data-style='almanac']) .gtabs a :global(svg) { display: none; }

  :global([data-style='almanac']) .bottom { left: 0; right: 0; bottom: 0; border-radius: 0; padding: 0 0 env(safe-area-inset-bottom); background: var(--bg); border: 0; border-top: 1px solid var(--text); }
  :global([data-style='almanac']) .lens { top: -1px; bottom: auto; left: 0; height: 3px; width: calc(100% / var(--slots)); border-radius: 0; background: var(--accent); box-shadow: none; }
  :global([data-style='almanac']) .bottom button { min-height: 60px; border-radius: 0; font: 500 9.5px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; }
  :global([data-style='almanac']) .bottom button.active :global(svg) { color: var(--accent-ink); }

  /* ==================================================================== Glass ("Light table")
     Floating chrome only is glass. Regular glass = a white gradient that follows the light (--light), a 14px blur +
     saturate, the refraction map on the lens tiers (var(--lens), set by lib/ui/lens.ts on the sidebar and tab bar), an
     inner light, a hairline and a soft shadow, plus a 1.2px rim (::before) brightest at the corners facing the light.
     Every material token has a fallback, so the shell stands on its own. The primary action is an accent slab. */
  :global(:root[data-style='glass']) { --sidebar-w: 240px; --sidebar-gap: 16px; }
  .fab, .edge { display: none; }

  :global(:root[data-style='glass']) .sidebar,
  :global(:root[data-style='glass']) .bottom,
  :global(:root[data-style='glass']) .top .tbtn:not(.newbtn) {
    --g-spec: var(--glass-specular);
    border: 0;
    background: var(--g-reg-fill, linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .8), rgba(255, 255, 255, .58)));
    box-shadow:
      var(--g-inner, inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff),
      var(--hairline-out, 0 0 0 .5px rgba(14, 21, 48, .1)),
      var(--shadow-over-text, 0 1px 1px rgba(14, 21, 48, .05), 0 18px 40px -18px rgba(14, 21, 48, .24));
    -webkit-backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9));
    backdrop-filter: var(--lens, ) blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9));
  }
  /* the sidebar is the biggest pane: the specular edge (a hairline of light all round + a shade pooled low) on top */
  :global(:root[data-style='glass']) .sidebar {
    box-shadow:
      var(--g-spec, inset 0 0 0 1px rgba(255, 255, 255, .5)),
      var(--g-inner, inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff),
      var(--hairline-out, 0 0 0 .5px rgba(14, 21, 48, .1)),
      var(--shadow-over-text, 0 1px 1px rgba(14, 21, 48, .05), 0 18px 40px -18px rgba(14, 21, 48, .24));
  }
  :global(:root[data-style='glass']) .sidebar::before,
  :global(:root[data-style='glass']) .bottom::before,
  :global(:root[data-style='glass']) .top .tbtn:not(.newbtn)::before,
  :global(:root[data-style='glass']) .indicator::before,
  :global(:root[data-style='glass']) .blob::before {
    content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.2px; pointer-events: none; z-index: 2;
    background: var(--rim, linear-gradient(calc(var(--light, 180deg) - 45deg), #fff, rgba(255, 255, 255, .25) 22%, rgba(255, 255, 255, .08) 50%, rgba(255, 255, 255, .3) 78%, rgba(255, 255, 255, .95)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask-composite: exclude;
  }

  /* ---- desktop sidebar: floating 16px in, r28; 40px capsules; the current page is a white pill with an inner rim ---- */
  @media (min-width: 1024px) {
    :global(:root[data-style='glass']) .sidebar {
      top: calc(var(--banner-offset, 0px) + 16px); left: 16px; bottom: 16px; border-radius: 28px; padding: 18px 12px 12px; gap: 6px;
    }
  }
  :global(:root[data-style='glass']) .brand { font-family: var(--font-body); font-size: 17px; font-weight: 650; letter-spacing: -0.02em; gap: 10px; padding: 2px 10px 12px; }
  /* the list scrolls on a laptop: it melts into the foot instead of slicing the next row's icon at the edge */
  :global(:root[data-style='glass']) .sidebar nav {
    gap: 2px; padding-bottom: 16px;
    -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 22px), transparent); mask-image: linear-gradient(180deg, #000 calc(100% - 22px), transparent);
  }
  :global(:root[data-style='glass']) .sidebar nav a {
    min-height: 40px; padding: 0 12px; gap: 12px; border-radius: 20px; font-weight: 500; color: var(--text-2); letter-spacing: -0.006em;
    --press-scale: 1.015;
  }
  :global(:root[data-style='glass']) .sidebar nav a:hover { background: rgba(255, 255, 255, .55); color: var(--text); }
  :global(:root[data-style='glass']) .sidebar nav a.active { color: var(--text); font-weight: 600; background: none; }
  :global(:root[data-style='glass']) .sidebar .ico,
  :global(:root[data-style='glass']) .sidebar .ico.mod { width: 22px; height: 22px; border-radius: 0; background: none; color: var(--text-3); }
  :global(:root[data-style='glass']) .sidebar a.active .ico,
  :global(:root[data-style='glass']) .sidebar a.active .ico.mod { color: var(--text); background: none; }
  :global(:root[data-style='glass']) .indicator {
    border-radius: 20px;
    background: linear-gradient(180deg, rgba(255, 255, 255, .97), rgba(255, 255, 255, .86));
    box-shadow: inset 0 -1px 1px rgba(255, 255, 255, .7), 0 0 0 .5px rgba(14, 21, 48, .1), 0 1px 2px rgba(14, 21, 48, .06), 0 6px 14px -6px rgba(14, 21, 48, .18);
  }
  /* section labels: sentence case, 13/600, ink-3 — no uppercase eyebrows */
  :global(:root[data-style='glass']) .group { text-transform: none; letter-spacing: 0; font-size: 12.5px; font-weight: 600; color: var(--text-3); padding: 14px 12px 4px; }
  /* foot: Start focus · Settings + collapse · Search (last, at the very bottom) */
  :global(:root[data-style='glass']) .foot { border-top: 0; padding-top: 8px; gap: 6px; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  /* Start focus is a quiet row like Settings (a second white pill read as a second "current page") */
  :global(:root[data-style='glass']) .focusbtn {
    grid-column: 1 / -1; order: 1; justify-content: flex-start; gap: 12px; height: 40px; padding: 0 12px; border: 0; border-radius: 20px;
    font-weight: 500; font-size: inherit; color: var(--text-2); background: none; box-shadow: none; letter-spacing: -0.006em;
  }
  :global(:root[data-style='glass']) .focusbtn:hover { background: rgba(255, 255, 255, .55); color: var(--text); box-shadow: none; border: 0; }
  :global(:root[data-style='glass']) .focusbtn :global(svg) { flex: none; width: 22px; color: var(--mod-focus); }
  .fdot { display: none; }
  :global(:root[data-style='glass']) .fdot {
    display: block; width: 7px; height: 7px; margin-left: auto; border-radius: 50%; background: var(--mod-focus);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--mod-focus) 18%, transparent);
  }
  :global(:root[data-style='glass']) .foot a { order: 2; min-height: 40px; border-radius: 20px; font-weight: 500; }
  /* the optional Meridian link (off by default) gets its own row above Settings + Collapse */
  :global(:root[data-style='glass']) .foot a.labslink { order: 1; grid-column: 1 / -1; }
  :global(:root[data-style='glass']) .foot a:hover { background: rgba(255, 255, 255, .55); color: var(--text); }
  :global(:root[data-style='glass']) .foot a .ico { width: 22px; height: 22px; background: none; color: var(--text-3); }
  :global(:root[data-style='glass']) .railbtn {
    order: 3; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%; color: var(--text-3);
    background: rgba(14, 21, 48, .04); box-shadow: inset 0 0 0 .5px var(--border);
  }
  :global(:root[data-style='glass']) .railbtn:hover { color: var(--text); background: rgba(255, 255, 255, .7); }
  :global(:root[data-style='glass']) .railbtn .rtxt { display: none; }
  :global(:root[data-style='glass']) .searchpill {
    grid-column: 1 / -1; order: 4; height: 40px; padding: 0 8px 0 13px; border: 0; border-radius: 20px; color: var(--text-3); font-size: 14.5px;
    background: rgba(14, 21, 48, .04); box-shadow: inset 0 0 0 .5px var(--border-strong);
  }
  :global(:root[data-style='glass']) .searchpill:hover { color: var(--text-2); background: rgba(255, 255, 255, .7); }
  :global(:root[data-style='glass']) kbd { font: 500 11px var(--font-mono, ui-monospace, monospace); border: 0; background: rgba(14, 21, 48, .05); box-shadow: inset 0 0 0 .5px var(--border-strong); color: var(--text-3); }
  @media (min-width: 1024px) and (max-height: 940px) {
    :global(:root[data-style='glass']) .sidebar nav a { min-height: 34px; }
    :global(:root[data-style='glass']) .sidebar nav { padding-bottom: 10px; }
    :global(:root[data-style='glass']) .brand { padding-bottom: 8px; }
    :global(:root[data-style='glass']) .group { padding-top: 8px; }
    :global(:root[data-style='glass']) :is(.focusbtn, .searchpill) { height: 36px; }
    :global(:root[data-style='glass']) .foot a { min-height: 36px; }
    :global(:root[data-style='glass']) .railbtn { width: 38px; height: 38px; }
  }
  @media (min-width: 1024px) and (max-height: 760px) {
    :global(:root[data-style='glass']) .sidebar nav a { min-height: 32px; }
    :global(:root[data-style='glass']) .group { padding-top: 6px; }
  }
  /* the icon rail (Collapse): icons centred, groups become hairlines, the foot stacks */
  @media (min-width: 1024px) {
    :global(:root[data-style='glass'][data-rail='true']) .sidebar { padding: 16px 10px 10px; }
    :global(:root[data-style='glass'][data-rail='true']) .brand { font-size: 0; justify-content: center; padding: 2px 0 10px; gap: 0; }
    :global(:root[data-style='glass'][data-rail='true']) .sidebar nav a { justify-content: center; padding: 0; gap: 0; }
    :global(:root[data-style='glass'][data-rail='true']) .group { height: 1px; padding: 0; margin: 10px 12px 8px; font-size: 0; background: rgba(14, 21, 48, .08); overflow: hidden; }
    :global(:root[data-style='glass'][data-rail='true']) .foot { grid-template-columns: minmax(0, 1fr); }
    :global(:root[data-style='glass'][data-rail='true']) .focusbtn,
    :global(:root[data-style='glass'][data-rail='true']) .searchpill,
    :global(:root[data-style='glass'][data-rail='true']) .foot a { font-size: 0; justify-content: center; padding: 0; gap: 0; }
    :global(:root[data-style='glass'][data-rail='true']) .railbtn { justify-self: center; }
  }

  /* ---- top bar: glass circles and the accent slab; no band when scrolled (the scroll edge blurs instead) ---- */
  :global(:root[data-style='glass']) .top { gap: 10px; }
  :global(:root[data-style='glass']) .top .tbtn { height: 48px; border-radius: 24px; color: var(--text); font-size: 15px; }
  :global(:root[data-style='glass']) .top .tbtn.icon { width: 48px; }
  :global(:root[data-style='glass']) .top .tbtn:not(.newbtn):hover { background: linear-gradient(var(--light, 180deg), #fff, rgba(255, 255, 255, .8)); }
  /* primary: the vermilion slab (glass.css .slab: its text zone is clamped dark enough that the white label is ≥ 4.5:1) */
  :global(:root[data-style='glass']) .top .newbtn {
    gap: 7px; padding: 0 20px 0 16px; border: 0; letter-spacing: -0.01em; color: #fff; font-weight: 600;
    -webkit-backdrop-filter: none; backdrop-filter: none;
  }
  :global(:root[data-style='glass']) .newbtn:hover { filter: brightness(1.06) saturate(1.04); }
  :global(:root[data-style='glass']) .newbtn:focus-visible { box-shadow: var(--focus); }
  :global(:root[data-style='glass']) .newbtn :global(svg) { stroke-width: 2.4; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .2)); }
  :global(:root[data-style='glass']) .mbrand { font-family: var(--font-body); font-size: 16px; font-weight: 650; letter-spacing: -0.02em; }
  :global(:root[data-style='glass']) .top.scrolled { background: none; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  /* a soft paper veil that melts away (no hard edge); the blur itself is the scroll edge below */
  :global(:root[data-style='glass']) .top.scrolled::before {
    content: ''; position: absolute; inset: 0 0 -20px; z-index: -1; pointer-events: none;
    /* strong enough at the top that a headline passing under the buttons never competes with them */
    background: linear-gradient(180deg, color-mix(in srgb, var(--bg) 94%, transparent), color-mix(in srgb, var(--bg) 84%, transparent) 50%, color-mix(in srgb, var(--bg) 0%, transparent));
    -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(180deg, #000 calc(100% - 36px), transparent);
  }
  :global(:root[data-style='glass']) .top::after { display: none; }

  /* ---- scroll edges: a progressive blur (1 / 2 / 4 / 8px, each layer masked shorter) under the top bar and, on a
     phone, under the tab bar + Now pill. The cheap tier (Android by default) keeps one 4px layer. */
  :global(:root[data-style='glass']) .edge { display: block; position: fixed; left: 0; right: 0; z-index: calc(var(--z-nav) - 1); pointer-events: none; }
  .edge i { position: absolute; inset: 0; }
  .e-top { top: var(--banner-offset, 0px); height: calc(68px + env(safe-area-inset-top)); visibility: hidden; }
  .e-top.on { visibility: visible; }
  .e-bot { bottom: 0; height: calc(176px + env(safe-area-inset-bottom)); background: linear-gradient(0deg, color-mix(in srgb, var(--bg) 42%, transparent), color-mix(in srgb, var(--bg) 0%, transparent) 70%); }
  .edge i:nth-child(1) { -webkit-backdrop-filter: blur(1px); backdrop-filter: blur(1px); --m: #000 0%, #000 72%, transparent 100%; }
  .edge i:nth-child(2) { -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); --m: #000 0%, #000 48%, transparent 78%; }
  .edge i:nth-child(3) { -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); --m: #000 0%, #000 26%, transparent 56%; }
  .edge i:nth-child(4) { -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); --m: #000 0%, #000 10%, transparent 34%; }
  .e-top i { -webkit-mask-image: linear-gradient(180deg, var(--m)); mask-image: linear-gradient(180deg, var(--m)); }
  .e-bot i { -webkit-mask-image: linear-gradient(0deg, var(--m)); mask-image: linear-gradient(0deg, var(--m)); }
  :global(:root[data-style='glass']:not(.has-lens)) .edge i:not(:nth-child(3)) { display: none; }
  :global(:root[data-style='glass']:not(.has-lens)) .edge i:nth-child(3) { --m: #000 0%, #000 30%, transparent 80%; }
  @media (min-width: 1024px) {
    .e-bot { display: none !important; }
    /* the desktop bar is taller (20px + 48px buttons + 12px): the melt covers all of it */
    .e-top { height: 92px; }
  }

  /* ---- phone tab bar: a floating Regular capsule, 62px, 16px in; a separate 62px accent + to its right ---- */
  :global(:root[data-style='glass']) .bottom {
    left: max(16px, env(safe-area-inset-left)); right: calc(max(16px, env(safe-area-inset-right)) + 72px);
    bottom: max(12px, env(safe-area-inset-bottom)); height: 62px; padding: 4px; border-radius: 31px;
    transition: height 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), right 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1));
  }
  /* scrolling down: the bar settles to 48px, icons only (and the + and the Now pill tuck in with it) */
  :global(:root[data-style='glass']) .bottom.compact { scale: 1; translate: 0 0; height: 48px; right: calc(max(16px, env(safe-area-inset-right)) + 58px); }
  :global(:root[data-style='glass']) .bottom.compact .tl { display: none; }
  :global(:root[data-style='glass']) .blob {
    top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / var(--slots)); border-radius: 27px;
    background: radial-gradient(80% 60% at 40% 0%, #fff, rgba(255, 255, 255, .64));
    box-shadow: inset 0 -6px 12px -8px rgba(14, 21, 48, .12), 0 0 0 .5px rgba(14, 21, 48, .1), 0 6px 14px -6px rgba(14, 21, 48, .22);
  }
  :global(:root[data-style='glass']) .glow { background: radial-gradient(56px circle at var(--gx) var(--gy), rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 72%); }
  :global(:root[data-style='glass']) .bottom button { min-height: 0; height: 100%; border-radius: 27px; gap: 1px; color: var(--text-2); font-size: 10.5px; font-weight: 600; letter-spacing: 0; }
  /* the current tab is ink on the white blob (the accent belongs to the + alone; two reds competed) */
  :global(:root[data-style='glass']) .bottom button.active { color: var(--text); }
  :global(:root[data-style='glass']) .bottom button.active .tic :global(svg) { color: var(--text); stroke-width: 2.25; }
  :global(:root[data-style='glass']) .bottom button .tic :global(svg) { width: 22px; height: 22px; }
  :global(:root[data-style='glass']) .bottom button.active .tic { translate: 0 0; scale: 1.08; }
  :global(:root[data-style='glass']) .bottom button.hot .tic { scale: 1.22; translate: 0 -2px; }
  /* the + : a round vermilion slab (glass.css .slab) with a window highlight up top, like a glass bead */
  :global(:root[data-style='glass']) .fab {
    display: grid; place-items: center; position: fixed; z-index: var(--z-nav);
    right: max(16px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); width: 62px; height: 62px;
    border: 0; border-radius: 50%; cursor: pointer; -webkit-tap-highlight-color: transparent;
    transition: width 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), height 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), bottom 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1));
  }
  :global(:root[data-style='glass']) .fab::before {
    content: ''; position: absolute; left: 20%; top: 4%; width: 60%; height: 26%; border-radius: 50%; pointer-events: none; /* stays above the glyph */
    background: radial-gradient(closest-side, rgba(255, 255, 255, .55), rgba(255, 255, 255, 0)); opacity: .8;
  }
  /* the + carries no text, only a 26px glyph (non-text contrast ≥ 3:1), so it can be the bright signal vermilion of
     the prototypes rather than the darker text-safe slab: white on #ff4a1c is 3.4:1, on the #f0441a mid-zone 3.6:1 */
  :global(:root[data-style='glass']) .fab.slab {
    background:
      radial-gradient(120% 70% at 50% 108%, rgba(255, 196, 150, .55), rgba(255, 196, 150, 0) 60%),
      linear-gradient(180deg, #ff8a5c 0%, #ff5326 30%, #f0441a 62%, #d6350d 100%);
    box-shadow:
      inset 0 1.2px 0 rgba(255, 255, 255, .75), inset 0 -2px 3px rgba(120, 20, 0, .28), inset 0 0 0 .5px rgba(150, 30, 0, .45),
      0 14px 24px -10px rgba(255, 74, 28, .6), 0 4px 8px -4px rgba(150, 30, 0, .3);
  }
  :global(:root[data-style='glass']) .fab.compact { width: 48px; height: 48px; }
  /* a sheet is open: the dock (bar, + and the Now pill) bows out instead of smearing coral through the sheet's glass */
  :global(:root[data-style='glass']:has(dialog:modal)) .bottom,
  :global(:root[data-style='glass']:has(dialog:modal)) .fab { opacity: 0; translate: 0 16px; pointer-events: none; }
  :global(:root[data-style='glass']) .bottom { transition: height 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), right 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), opacity 200ms var(--ease-out), translate 320ms var(--ease-out); }
  :global(:root[data-style='glass']) .fab { transition: width 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), height 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), bottom 420ms var(--g-spring, cubic-bezier(.34, 1.4, .5, 1)), opacity 200ms var(--ease-out), translate 320ms var(--ease-out); }
  .fab :global(svg) { stroke-width: 2.3; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .22)); }
  :global(:root[data-style='glass']) .fab:focus-visible { box-shadow: var(--focus); }
  @media (min-width: 1024px) { :global(:root[data-style='glass']) .fab { display: none; } }
  @media (max-width: 1023.98px) {
    /* the + replaces New; content scrolls clear of the bar + the Now pill */
    :global(:root[data-style='glass']) .newbtn { display: none; }
    :global(:root[data-style='glass']) .top .tbtn.icon { width: 44px; height: 44px; }
    :global(:root[data-style='glass']) .main { padding-bottom: calc(62px + 48px + 12px + 10px + 24px + env(safe-area-inset-bottom)); }
    :global(:root[data-style='glass'] .toaster) { --toast-offset: 140px; }
  }

  /* ---- phone page pills: the current page is a white pill that glides; the others are quiet paper wells ---- */
  /* the row scrolls sideways: it melts out at the right edge (and at the left once scrolled) instead of slicing a pill */
  :global(:root[data-style='glass']) .gtabs {
    -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 36px), transparent);
    mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 36px), transparent);
  }
  :global(:root[data-style='glass']) .gtabs a { height: 36px; border: 0; border-radius: 18px; background: rgba(14, 21, 48, .035); color: var(--text-2); font-weight: 550; }
  :global(:root[data-style='glass']) .gtabs a.on { color: var(--text); background: transparent; font-weight: 600; }
  :global(:root[data-style='glass']) .gpill {
    border-radius: 18px;
    background: linear-gradient(180deg, #fff, rgba(255, 255, 255, .84));
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .1), 0 4px 12px -4px rgba(14, 21, 48, .18);
  }

  /* ---- the More sheet ---- */
  :global(:root[data-style='glass']) .sheet-links { gap: 2px; }
  :global(:root[data-style='glass']) .sheet-links a,
  :global(:root[data-style='glass']) .sheet-links button { border-radius: 20px; font-weight: 550; --press-scale: 1.02; }
  :global(:root[data-style='glass']) .sheet-links a:hover,
  :global(:root[data-style='glass']) .sheet-links button:hover { background: rgba(255, 255, 255, .6); }
  :global(:root[data-style='glass']) .sheet-links .ico {
    width: 36px; height: 36px; border-radius: 50%; color: var(--text);
    background: radial-gradient(80% 60% at 40% 0%, #fff, rgba(255, 255, 255, .72));
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .1), 0 4px 10px -6px rgba(14, 21, 48, .25);
  }

  /* ---- reduced transparency / Frosted: same shapes, near-opaque paper, nothing blurred, no scroll-edge blur ---- */
  @media (prefers-reduced-transparency: reduce) {
    :global(:root[data-style='glass']) .sidebar, :global(:root[data-style='glass']) .bottom, :global(:root[data-style='glass']) .top .tbtn:not(.newbtn) { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
    :global(:root[data-style='glass']) .top.scrolled::before { background: linear-gradient(rgba(250, 251, 253, .97), rgba(250, 251, 253, .97)), var(--glass-bg-strong); -webkit-mask-image: none; mask-image: none; inset: 0; }
    :global(:root[data-style='glass']) .edge { display: none; }
  }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .sidebar,
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .bottom,
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .top .tbtn:not(.newbtn) { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .top.scrolled::before { background: linear-gradient(rgba(250, 251, 253, .97), rgba(250, 251, 253, .97)), var(--glass-bg-strong); -webkit-mask-image: none; mask-image: none; inset: 0; }
  :global(:root[data-style='glass'][data-reduce-transparency='true']) .edge { display: none; }
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    :global(:root[data-style='glass']) .sidebar, :global(:root[data-style='glass']) .bottom, :global(:root[data-style='glass']) .top .tbtn:not(.newbtn) { background: rgba(250, 251, 253, .97); }
  }
  /* more contrast: solid outlines instead of the light rim */
  @media (prefers-contrast: more) {
    :global(:root[data-style='glass']) .sidebar, :global(:root[data-style='glass']) .bottom, :global(:root[data-style='glass']) .top .tbtn:not(.newbtn) { box-shadow: 0 0 0 1px var(--border-strong), 0 10px 30px -14px rgba(14, 21, 48, .25); }
    :global(:root[data-style='glass']) .sidebar::before, :global(:root[data-style='glass']) .bottom::before, :global(:root[data-style='glass']) .top .tbtn:not(.newbtn)::before,
    :global(:root[data-style='glass']) .indicator::before, :global(:root[data-style='glass']) .blob::before { display: none; }
    :global(:root[data-style='glass']) .indicator, :global(:root[data-style='glass']) .blob { box-shadow: 0 0 0 1px var(--border-strong); }
  }
  /* reduced motion: the bar and + change size at once (base.css flattens transitions); nothing else to do here */
  /* forced colours: the lens / pill backgrounds are dropped, so the current tab and page get a real outline */
  @media (forced-colors: active) {
    :global(:root[data-style='glass']) .bottom button.active, :global(:root[data-style='glass']) .gtabs a.on, :global(:root[data-style='glass']) .sidebar a.active { outline: 2px solid Highlight; outline-offset: -2px; }
  }

  /* ---- Nebula (liquid glass) ---------------------------------------------------- */
  :global(:root[data-style='nebula']) .sidebar { background: linear-gradient(180deg, rgba(255, 255, 255, .06), rgba(255, 255, 255, 0) 24%), var(--glass-bg-strong); }
  :global(:root[data-style='nebula']) .indicator { background: linear-gradient(90deg, rgba(183, 140, 255, .28), rgba(255, 113, 200, .12)); box-shadow: inset 0 0 0 1px rgba(214, 190, 255, .3), 0 0 22px rgba(183, 140, 255, .25); }
  :global(:root[data-style='nebula']) .brand { font-weight: 650; letter-spacing: -0.03em; }
  :global(:root[data-style='nebula']) .newbtn { background: var(--accent-grad); color: #fff; box-shadow: 0 8px 22px rgba(123, 97, 255, .4), inset 0 1px 0 rgba(255, 255, 255, .35); }
  :global(:root[data-style='nebula']) .bottom { background: linear-gradient(180deg, rgba(255, 255, 255, .08), rgba(255, 255, 255, 0) 40%), var(--glass-bg-strong); }
  :global(:root[data-style='nebula']) .lens { background: linear-gradient(90deg, rgba(183, 140, 255, .3), rgba(255, 113, 200, .16)); box-shadow: inset 0 0 0 1px rgba(214, 190, 255, .35), 0 0 24px rgba(183, 140, 255, .35); }
</style>
