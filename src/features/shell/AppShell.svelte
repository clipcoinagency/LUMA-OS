<script lang="ts">
  // The frame around every page. Desktop: a floating glass sidebar (grouped Home / Plan / Life /
  // Reflect) and a slim top bar with search + "New". Phone: a floating glass tab bar whose highlight
  // glides between tabs, a "New" sheet, and pill tabs to hop between pages of the current group.
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { House, Settings as SettingsIcon, Ellipsis, Search, Plus, Palette, Command, Focus } from '../../lib/navicons';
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
  import { themeName, nextTheme } from '../../lib/theme';
  import ShortcutsSheet from './ShortcutsSheet.svelte';
  import { initShortcuts } from '../../lib/shortcuts.svelte';
  import { initWidgets } from '../../lib/widgets.svelte';
  import { prefs } from '../../lib/ui/prefs.svelte';
  import PlanDay from '../dashboard/PlanDay.svelte';
  import TriageDialog from '../modules/tasks/TriageDialog.svelte';
  import { ChevronsLeft } from '@lucide/svelte';
  import { drawable, drawOn, bounce, stretch, haptic, markUserNav, takeUserNav, installPressSpring } from '../../lib/ui/navfx';
  import { animateEl, reducedMotion, springEasing, SPRINGS } from '../../lib/motion';
  $effect(() => { initShortcuts(); initWidgets(); });
  $effect(() => installPressSpring());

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
    if (glide && indY !== null && y !== indY) stretch(indicatorEl, 'y', Math.sign(y - indY), 0.16, 560);
    indY = y;
    nav.style.setProperty('--ind-y', `${y}px`);
    nav.style.setProperty('--ind-h', `${a.offsetHeight}px`);
    nav.style.setProperty('--ind-c', a.style.getPropertyValue('--c') || 'var(--accent)');
    nav.style.setProperty('--ind-o', '1');
  }
  function popSidebarIcon() {
    if (!takeUserNav('side')) return;
    const ico = navEl?.parentElement?.querySelector('a.active .ico');
    bounce(ico, 1.14); drawOn(ico);
  }
  function sidebarClick(e: MouseEvent) {
    const a = (e.target as Element | null)?.closest?.('a[href]');
    if (a && !a.classList.contains('brand')) markUserNav('side');
  }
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
    if (!nav || !pill || !nav.isConnected) { pillAt = null; return; }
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

  // ---- phone tab bar: a liquid lens --------------------------------------------------------------
  // • tap: the lens answers the touch at once (moves under the finger, a soft glow where you pressed),
  //   the tab compresses and springs back; the page changes on the click as before.
  // • press and slide: the lens follows the finger, the icon under it is magnified, letting go picks it.
  // • the lens glides on the bounce spring and stretches ~11% along its travel, then settles; the icon that
  //   just became active bounces once and re-draws its strokes — only when you caused the change.
  // Keyboard and plain clicks go through each button's own onclick, untouched.
  let barEl: HTMLElement | undefined = $state();
  let lensBody: HTMLElement | undefined = $state();
  let lastIdx = $state(0);
  $effect(() => { if (activeIdx >= 0) lastIdx = activeIdx; });
  let pressSlot = $state<number | null>(null); // where the lens is previewing / following the finger
  let pressing = $state<number | null>(null);  // the tab being pressed (compressed)
  let hotSlot = $state<number | null>(null);   // the tab under the finger while sliding (magnified)
  let scrubbing = $state(false);
  let dragX = $state<number | null>(null);     // lens offset in px while sliding
  let glow = $state<{ x: number; y: number } | null>(null);
  let ptr: { id: number; x0: number; slot: number } | null = null;
  let suppressClick = false;
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  const lens = $derived(pressSlot ?? (activeIdx >= 0 ? activeIdx : lastIdx));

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
    const l = lens, dragging = dragX !== null;
    if (prevLens !== undefined && l !== prevLens && !dragging) stretch(lensBody, 'x', Math.sign(l - prevLens), 0.11, 560);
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

<div class="shell">
  <aside class="sidebar glass-strong" aria-label="Main navigation">
    <a class="brand" href={href({ name: 'dashboard' })}><Logo size={34} />Life OS</a>
    <p class="vol kicker" aria-hidden="true">Vol. II · A personal almanac</p>
    <nav bind:this={navEl}>
      <span class="indicator" aria-hidden="true"></span>
      <a href={href({ name: 'dashboard' })} class:active={homeActive} aria-current={homeActive ? 'page' : undefined} style="--c:var(--accent)" title={prefs.rail ? 'Home' : undefined}>
        <span class="ico"><House size={18} /></span><span class="lbl">Home</span><span class="lead" aria-hidden="true"></span><span class="pg" aria-hidden="true" data-pg="i"></span>
      </a>
      {#each groups as g (g.id)}
        <p class="group">{g.label}</p>
        {#each g.items as it (it.id)}
          {@const on = itemIsActive(it, router.route)}
          <a href={href(it.route)} class:active={on} aria-current={on ? 'page' : undefined} style="--c:{it.color}" title={prefs.rail ? it.label : undefined}>
            <span class="ico mod"><it.icon size={18} /></span><span class="lbl">{it.label}</span><span class="lead" aria-hidden="true"></span><span class="pg" aria-hidden="true" data-pg={toc[it.id]?.no}></span>
          </a>
        {/each}
      {/each}
    </nav>
    <div class="foot">
      <button type="button" class="focusbtn" onclick={() => focus.openFor()}>
        <Focus size={17} aria-hidden="true" />{focus.active ? 'Focus in progress' : 'Start focus'}
      </button>
      <button type="button" class="searchpill" onclick={() => palette.show()} aria-label="Search or jump to…">
        <Search size={15} aria-hidden="true" /><span>Search…</span><kbd><Command size={11} aria-hidden="true" />K</kbd>
      </button>
      <a href={href({ name: 'settings' })} class:active={where === 'settings'} aria-current={where === 'settings' ? 'page' : undefined} style="--c:var(--text-2)" title={prefs.rail ? 'Settings' : undefined}>
        <span class="ico"><SettingsIcon size={18} /></span>Settings
      </a>
      <button type="button" class="railbtn" onclick={() => { prefs.toggleRail(); void tick().then(placeIndicator); }} aria-pressed={prefs.rail} aria-label={prefs.rail ? 'Expand the sidebar' : 'Collapse the sidebar to icons'}>
        <ChevronsLeft size={15} aria-hidden="true" /><span class="rtxt">Collapse</span>
      </button>
    </div>
  </aside>

  <div class="main">
    <div class="sentinel" bind:this={sentinel} aria-hidden="true"></div>
    <header class="top" class:scrolled>
      <a class="mbrand" href={href({ name: 'dashboard' })} aria-label="Life OS home"><Logo size={28} /><span>Life OS</span></a>
      <span class="spacer"></span>
      <button type="button" class="tbtn icon" onclick={() => palette.show()} aria-label="Search or jump to…"><Search size={18} aria-hidden="true" /></button>
      <button type="button" class="tbtn newbtn" onclick={() => (creating = true)}><Plus size={17} aria-hidden="true" /><span>New</span></button>
    </header>

    {#if currentGroup && currentGroup.items.length > 1}
      <nav class="gtabs" aria-label="{currentGroup.label} pages">
        {#each currentGroup.items as it (it.id)}
          {@const on = itemIsActive(it, router.route)}
          <a href={href(it.route)} class:on aria-current={on ? 'page' : undefined} style="--c:{it.color}"><it.icon size={15} aria-hidden="true" />{it.label}</a>
        {/each}
      </nav>
    {/if}

    <main id="main" tabindex="-1">{@render children()}</main>
  </div>

  <nav class="bottom glass-strong" aria-label="Main navigation" style="--slots:{slots};--lens:{lens}">
    {#if showLens}<span class="lens" aria-hidden="true"></span>{/if}
    {#each tabs as t (t.id)}
      <button type="button" class:active={t.on} aria-current={t.on ? 'page' : undefined} onclick={t.go}>
        <t.icon size={21} /><span>{t.label}</span>
      </button>
    {/each}
    <button type="button" class:active={moreActive} onclick={() => (more = true)} aria-haspopup="dialog"><Ellipsis size={21} /><span>More</span></button>
  </nav>
</div>

<QuickHost />
<CommandPalette />
<ShortcutsSheet />
<PlanDay />
<TriageDialog />

<Modal bind:open={creating} title="Create" size="sm">
  <QuickActions wrap onrun={() => (creating = false)} />
</Modal>

<Modal bind:open={more} title="More" size="sm">
  <div class="sheet-links">
    <a href={href({ name: 'settings' })} onclick={() => (more = false)}><span class="ico"><SettingsIcon size={20} /></span>Settings</a>
    <button type="button" onclick={() => { more = false; palette.show(); }}><span class="ico"><Search size={20} /></span>Search or jump to…</button>
    <button type="button" onclick={() => void app.updateSettings({ theme: nextTheme(app.settings?.theme ?? 'soft') })}>
      <span class="ico"><Palette size={20} /></span>Switch to {themeName(nextTheme(app.settings?.theme ?? 'soft'))} theme
    </button>
  </div>
</Modal>

<style>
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
  .top.scrolled {
    background: var(--glass-bg-strong); border-bottom-color: var(--glass-edge);
    -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
  }
  .mbrand { display: flex; align-items: center; gap: var(--space-2); font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-md); color: var(--text); text-decoration: none; }
  .spacer { flex: 1; }
  .tbtn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border-radius: var(--radius-btn); cursor: pointer;
    border: 1px solid var(--glass-border); background: var(--glass-bg); color: var(--text); font-weight: 600; font-size: var(--text-sm);
    box-shadow: var(--glass-highlight); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    transition: transform var(--dur-fast) var(--ease-out), background-color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  }
  .tbtn.icon { width: 40px; }
  .tbtn:hover { border-color: var(--border-strong); }
  .tbtn:active { transform: scale(.95); }
  .newbtn { padding: 0 var(--space-4); background: var(--accent-grad); color: var(--on-accent); border-color: transparent; box-shadow: var(--shadow-1), var(--glow); }
  :global(:is([data-theme='soft'], [data-theme='light'])) .newbtn { color: #fff; }
  .newbtn:hover { filter: brightness(1.06); border-color: transparent; }

  /* ---- phone: page pills for the current group ---- */
  .gtabs { display: flex; gap: var(--space-2); overflow-x: auto; margin: 0 calc(-1 * var(--space-4)) var(--space-4); padding: 2px var(--space-4); scrollbar-width: none; }
  .gtabs::-webkit-scrollbar { display: none; }
  .gtabs a {
    display: inline-flex; align-items: center; gap: 6px; flex: none; height: 36px; padding: 0 var(--space-3); border-radius: 999px; text-decoration: none;
    font-weight: 600; font-size: var(--text-sm); color: var(--text-2); border: 1px solid var(--border); background: var(--surface);
    transition: background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out);
  }
  .gtabs a.on { color: var(--text); border-color: color-mix(in srgb, var(--c) 55%, var(--border)); background: color-mix(in srgb, var(--c) 14%, var(--surface)); }
  .gtabs a :global(svg) { color: var(--c); }

  /* ---- phone: floating tab bar ---- */
  .bottom {
    position: fixed; z-index: var(--z-nav); left: max(10px, env(safe-area-inset-left)); right: max(10px, env(safe-area-inset-right));
    bottom: max(10px, env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(var(--slots), 1fr); padding: 6px;
    border-radius: var(--radius-2xl);
  }
  .lens {
    position: absolute; top: 6px; bottom: 6px; left: 6px; width: calc((100% - 12px) / var(--slots)); border-radius: calc(var(--radius-2xl) - 6px);
    background: color-mix(in srgb, var(--accent) 16%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent), var(--glow);
    transform: translateX(calc(var(--lens) * 100%)); transition: transform var(--dur-xslow) var(--ease-emphasis);
  }
  .bottom button {
    position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 52px; border-radius: var(--radius-lg);
    color: var(--text-3); font-size: 11px; font-weight: 650; background: none; border: 0; cursor: pointer;
    transition: color var(--dur) var(--ease-out);
  }
  .bottom button.active { color: var(--text); }
  .bottom button.active :global(svg) { color: var(--accent-ink); transform: translateY(-1px); }
  .bottom button :global(svg) { transition: transform var(--dur) var(--ease-emphasis), color var(--dur) var(--ease-out); }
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
  .foot { margin-top: auto; display: grid; gap: var(--space-2); border-top: 1px solid var(--glass-edge); padding-top: var(--space-3); }
  .focusbtn {
    display: flex; align-items: center; justify-content: center; gap: var(--space-2); height: 42px; border-radius: var(--radius-sm); cursor: pointer; font-weight: 700; font-size: var(--text-sm);
    color: var(--text); border: 1px solid color-mix(in srgb, var(--mod-focus) 40%, transparent);
    background: linear-gradient(135deg, color-mix(in srgb, var(--mod-focus) 20%, transparent), color-mix(in srgb, var(--accent) 12%, transparent));
    transition: transform var(--dur-fast) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  }
  .focusbtn:hover { border-color: var(--mod-focus); box-shadow: 0 0 22px color-mix(in srgb, var(--mod-focus) 28%, transparent); }
  .focusbtn:active { transform: scale(.97); }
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

  /* ---- Nebula (liquid glass) ---------------------------------------------------- */
  :global(:root[data-style='nebula']) .sidebar { background: linear-gradient(180deg, rgba(255, 255, 255, .06), rgba(255, 255, 255, 0) 24%), var(--glass-bg-strong); }
  :global(:root[data-style='nebula']) .indicator { background: linear-gradient(90deg, rgba(183, 140, 255, .28), rgba(255, 113, 200, .12)); box-shadow: inset 0 0 0 1px rgba(214, 190, 255, .3), 0 0 22px rgba(183, 140, 255, .25); }
  :global(:root[data-style='nebula']) .brand { font-weight: 650; letter-spacing: -0.03em; }
  :global(:root[data-style='nebula']) .newbtn { background: var(--accent-grad); color: #fff; box-shadow: 0 8px 22px rgba(123, 97, 255, .4), inset 0 1px 0 rgba(255, 255, 255, .35); }
  :global(:root[data-style='nebula']) .bottom { background: linear-gradient(180deg, rgba(255, 255, 255, .08), rgba(255, 255, 255, 0) 40%), var(--glass-bg-strong); }
  :global(:root[data-style='nebula']) .lens { background: linear-gradient(90deg, rgba(183, 140, 255, .3), rgba(255, 113, 200, .16)); box-shadow: inset 0 0 0 1px rgba(214, 190, 255, .35), 0 0 24px rgba(183, 140, 255, .35); }
</style>
