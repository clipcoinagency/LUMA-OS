<script lang="ts">
  // The Line's zoom stage (DESIGN §8.2). LinePage wraps its zoom views in it. It owns:
  //  - keys 1–5 (Day, Days, Month, Quarter, Year),
  //  - Ctrl+wheel (one level per 100 wheel units; trackpad pinch arrives as Ctrl+wheel too) and touch pinch (snaps on
  //    release, with a live scale while the fingers move),
  //  - the step transition (GLASS.md §8): whoever changes meridian.zoom (keys, the scale bar, the wheel), the incoming
  //    level crossfades in with a gentle scale (≈0.98 → 1 zooming in, ≈1.03 → 1 zooming out) around the anchor, on
  //    --lb-d-zoom with --lb-ease-out, and the anchor keeps its screen position. The anchor is the selected item if it is
  //    drawn, else "now": an element marked [data-lb-zoom-anchor] (today's cell / column), else [aria-current="date"].
  //    Reduced motion: --lb-d-zoom is 0, so the swap is instant. A released pinch settles back on the same tokens.
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import { meridian } from '../../data/store.svelte';
  import { labsKeys } from '../../keys.svelte';
  import type { Zoom } from '../../types';
  import { clampZoom, pinchSteps, WheelDetents, wheelPx, zoomFromScale } from './gesture';

  let { children }: { children: Snippet } = $props();
  let host: HTMLDivElement | undefined = $state();

  const NAMES = ['Day', 'Days', 'Month', 'Quarter', 'Year'] as const;
  const setZoom = (z: number) => { const n = clampZoom(z); if (n !== meridian.zoom) meridian.setZoom(n); };

  $effect(() => labsKeys.register(([1, 2, 3, 4, 5] as const).map((z) => ({
    key: String(z), label: z === 1 ? 'Zoom: Day · Days · Month · Quarter · Year (1–5)' : undefined, run: () => setZoom(z),
  }))));

  // ---------------------------------------------------------------- anchor + transition
  function anchorEl(): HTMLElement | null {
    if (!host) return null;
    const sel = meridian.selection;
    if (sel) {
      const s = [...host.querySelectorAll<HTMLElement>('[data-item-id]')].find((e) => e.dataset.itemId === sel);
      if (s) return s;
    }
    return host.querySelector<HTMLElement>('[data-lb-zoom-anchor]') ?? host.querySelector<HTMLElement>('[aria-current="date"]');
  }
  const centre = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 40) }; };
  const token = (name: string) => (host ? getComputedStyle(host).getPropertyValue(name).trim() : '');
  const zoomMs = () => parseFloat(token('--lb-d-zoom')) || 0;
  /** the step scale, softened from the semantic one (0.72 / 1.35) to a calm glass crossfade */
  const SOFT = 0.08;

  let shown: Zoom = meridian.zoom;
  let pending: { from: Zoom; to: Zoom; at: { x: number; y: number } | null } | null = null;
  $effect.pre(() => {
    const z = meridian.zoom;
    if (z === shown) return;
    const a = anchorEl();
    pending = { from: shown, to: z, at: a ? centre(a) : null };
    shown = z;
  });
  $effect(() => {
    void meridian.zoom;
    const p = pending;
    if (!p) return;
    pending = null;
    void tick().then(() => requestAnimationFrame(() => play(p)));
  });

  function play(p: { from: Zoom; to: Zoom; at: { x: number; y: number } | null }) {
    if (!host) return;
    const a = anchorEl();
    const now = a ? centre(a) : null;
    // keep the anchor at the same height on screen (the page scrolls; the browser clamps at the ends)
    if (p.at && now && Math.abs(now.y - p.at.y) > 2) window.scrollBy({ top: now.y - p.at.y, behavior: 'instant' as ScrollBehavior });
    const ms = zoomMs();
    if (!ms || typeof host.animate !== 'function') return;
    const after = a ? centre(a) : null;
    const box = host.getBoundingClientRect();
    const ox = (after?.x ?? box.left + box.width / 2) - box.left, oy = (after?.y ?? box.top + 80) - box.top;
    const dx = p.at && after ? p.at.x - after.x : 0;
    const s = 1 + (zoomFromScale(p.from, p.to) - 1) * SOFT;
    host.style.overflow = 'clip';
    const anim = host.animate(
      [
        { transformOrigin: `${ox}px ${oy}px`, transform: `translateX(${dx}px) scale(${s})`, opacity: 0 },
        { transformOrigin: `${ox}px ${oy}px`, transform: 'none', opacity: 1 },
      ],
      { duration: ms, easing: token('--lb-ease-out') || 'ease-out' },
    );
    anim.onfinish = anim.oncancel = () => { if (host) host.style.overflow = ''; };
  }

  // ---------------------------------------------------------------- Ctrl+wheel and pinch
  const detents = new WheelDetents();
  $effect(() => {
    const el = host;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();                                   // no browser page zoom inside the Line
      const step = detents.push(wheelPx(e.deltaY, e.deltaMode), e.timeStamp || Date.now());
      if (step) setZoom(meridian.zoom + step);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { d0: number; ratio: number } | null = $state(null);
  const spread = () => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  function down(e: PointerEvent) {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) pinch = { d0: spread() || 1, ratio: 1 };
  }
  function move(e: PointerEvent) {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) pinch.ratio = spread() / pinch.d0;
  }
  function up(e: PointerEvent) {
    if (!touches.delete(e.pointerId)) return;
    if (pinch && touches.size < 2) {
      const steps = pinchSteps(pinch.ratio);
      pinch = null;
      if (steps) setZoom(meridian.zoom + steps);
    }
  }
</script>

<div class="lb-zstage" class:lb-pinching={!!pinch} bind:this={host} data-zoom={meridian.zoom} aria-label={`Zoom: ${NAMES[meridian.zoom - 1]}`} role="group"
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}
  style:transform={pinch ? `scale(${Math.min(2, Math.max(0.5, pinch.ratio))})` : undefined}>
  {@render children()}
</div>

<style>
  .lb-zstage { position: relative; min-width: 0; touch-action: pan-x pan-y; transform-origin: 50% 30%; transition: transform var(--lb-d-zoom) var(--lb-ease-out); }
  /* while two fingers move, the live scale follows them exactly */
  .lb-pinching { transition: none; }
</style>
