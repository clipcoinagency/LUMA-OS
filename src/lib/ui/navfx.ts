// Small navigation effects shared by the shell: the icon "draw-on" (like SF Symbols' Draw), a single
// spring bounce, the liquid stretch of a moving highlight, and a light haptic tick on Android.
// Everything goes through animateEl() (lib/motion.ts), so reduced motion makes all of it a no-op.
import { animateEl, reducedMotion, springEasing, isGlass } from '../motion';

const SHAPES = 'path, line, polyline, polygon, circle, rect, ellipse';

/** Svelte action: normalise every stroke in the icon(s) inside `node` to a length of 1, so drawOn() can trace them. */
export function drawable(node: HTMLElement) {
  const prep = () => node.querySelectorAll(SHAPES).forEach((s) => { if (!s.hasAttribute('pathLength')) s.setAttribute('pathLength', '1'); });
  prep();
  // icons are static, but a component can swap its svg (e.g. a different icon for the same slot)
  const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(prep) : null;
  mo?.observe(node, { childList: true, subtree: true });
  return { destroy: () => mo?.disconnect() };
}

/** Trace the icon's strokes on, like a pen (~300ms), each stroke slightly after the previous one. */
export function drawOn(root: Element | null | undefined, ms = 300) {
  if (!root || reducedMotion()) return;
  const shapes = Array.from(root.querySelectorAll(SHAPES)).filter((s) => s.getAttribute('pathLength') === '1');
  const step = shapes.length > 1 ? Math.min(40, 120 / shapes.length) : 0;
  shapes.forEach((s, i) => {
    animateEl(s, [
      { strokeDasharray: '1 1', strokeDashoffset: 1 },
      { strokeDasharray: '1 1', strokeDashoffset: 0 },
    ], { duration: ms, delay: i * step, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'backwards' });
  });
}

/** One spring bounce: 1 → peak → a hair under 1 → 1. Uses `transform`, so CSS `scale`/`translate` on the same element still apply. */
export function bounce(el: Element | null | undefined, peak = 1.16, ms = 460) {
  animateEl(el, [
    { transform: 'scale(1)' },
    { transform: `scale(${peak})`, offset: 0.34 },
    { transform: `scale(${1 - (peak - 1) * 0.22})`, offset: 0.68 },
    { transform: 'scale(1)' },
  ], { duration: ms, easing: 'cubic-bezier(.33, .9, .45, 1)' });
}

let individualTransforms: boolean | undefined;
function hasScaleProp(): boolean {
  if (individualTransforms === undefined) {
    try { individualTransforms = typeof CSS !== 'undefined' && CSS.supports('scale', '1'); } catch { individualTransforms = false; }
  }
  return individualTransforms;
}

/**
 * The "liquid" part of a glide: stretch `el` along the direction of travel, anchored at the trailing
 * edge, then settle. Animates the `scale` property only (the glide itself is a `translate` transition).
 */
export function stretch(el: HTMLElement | null | undefined, axis: 'x' | 'y', dir: number, amount = 0.1, ms = 520) {
  if (!el || !dir || !hasScaleProp()) return;
  const along = 1 + amount, across = 1 - amount * 0.45;
  const mid = axis === 'x' ? `${along} ${across}` : `${across} ${along}`;
  const origin = axis === 'x' ? (dir > 0 ? '0% 50%' : '100% 50%') : (dir > 0 ? '50% 0%' : '50% 100%');
  animateEl(el, [
    { scale: '1 1', transformOrigin: origin },
    { scale: mid, transformOrigin: origin, offset: 0.3 },
    { scale: '1 1', transformOrigin: origin },
  ], { duration: ms, easing: springEasing('snappy') });
}

// Must match the :active selector in styles/motion.css.
const PRESSABLE = "button, [role='button'], [role='tab'], [role='radio'], [role='checkbox'], [role='switch'], summary, a.card, a.tile, .gcard.lift";

/**
 * Spring back after a press. CSS gives the press itself (scale on :active); when the pointer lets go,
 * this plays the release on the snappy spring instead of a snap. Installed once by the shell.
 */
export function installPressSpring(): () => void {
  if (typeof document === 'undefined' || !hasScaleProp()) return () => {};
  let held: HTMLElement | null = null;
  let from = ''; // the scale the press left the element at, read a frame after pointerdown
  const down = (e: PointerEvent) => {
    // Glass only: the other looks keep their own CSS presses, with no spring back
    if (!isGlass()) { held = null; from = ''; return; }
    if (e.button !== 0) return;
    const t = e.target as Element | null;
    // Glass: anything marked .press swells a touch and lights up where it was touched (styles/motion.css);
    // --px/--py place that inner glow under the finger
    const glassPress = isGlass() ? t?.closest?.<HTMLElement>('.press') ?? null : null;
    if (glassPress) {
      const r = glassPress.getBoundingClientRect();
      glassPress.style.setProperty('--px', `${Math.round(e.clientX - r.left)}px`);
      glassPress.style.setProperty('--py', `${Math.round(e.clientY - r.top)}px`);
    }
    const el = glassPress ?? t?.closest?.<HTMLElement>(PRESSABLE) ?? null;
    held = el && !el.matches('.btn, :disabled, [aria-disabled="true"], .bottom button') ? el : null;
    from = '';
    // Read what is computed once :active has been applied (it is already cleared by the time pointerup fires).
    // A component that does its own press (a transform in its own :active rule) is never scaled by us, so it
    // reads 'none' here and gets no release blip either.
    const target = held;
    if (target) requestAnimationFrame(() => {
      if (held !== target) return;
      const s = getComputedStyle(target).scale;
      const v = s && s !== 'none' ? parseFloat(s) : 1;
      from = v < 0.999 || (target === glassPress && v > 1.001) ? s : '';   // pressed in (< 1), or swelled (a Glass .press, > 1)
    });
  };
  const up = () => {
    const el = held, s = from; held = null; from = '';
    if (!el || !el.isConnected || !s) return;
    animateEl(el, [{ scale: s }, { scale: '1' }], { duration: 350, easing: springEasing('snappy') });
  };
  document.addEventListener('pointerdown', down, { capture: true, passive: true });
  document.addEventListener('pointerup', up, { capture: true, passive: true });
  document.addEventListener('pointercancel', up, { capture: true, passive: true });
  return () => {
    document.removeEventListener('pointerdown', down, { capture: true });
    document.removeEventListener('pointerup', up, { capture: true });
    document.removeEventListener('pointercancel', up, { capture: true });
  };
}

/** A barely-there tick when the tab changes (Android/Chrome only — iOS Safari has no vibrate). */
export function haptic(ms = 8) {
  if (reducedMotion()) return;
  try { (navigator as Navigator & { vibrate?: (p: number) => boolean }).vibrate?.(ms); } catch { /* not allowed here */ }
}

/**
 * Who changed the page? Icon effects only play when the user caused the change from the nav itself
 * (never on load, deep links or programmatic redirects).
 */
let userNav: { id: string; at: number } | null = null;
export function markUserNav(id: string) { userNav = { id, at: performance.now() }; }
export function takeUserNav(id: string, withinMs = 2500): boolean {
  const ok = !!userNav && userNav.id === id && performance.now() - userNav.at < withinMs;
  if (ok) userNav = null;
  return ok;
}
