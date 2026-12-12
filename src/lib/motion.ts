// Svelte transitions run in JS, so CSS `prefers-reduced-motion` doesn't reach them.
// Every transition duration goes through `dur()` so reduced motion is honoured everywhere.
export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return document.documentElement.dataset.reduceMotion === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function dur(ms: number): number {
  return reducedMotion() ? 0 : ms;
}

// ---- springs ---------------------------------------------------------------------------------
// One motion rhythm for the whole app. The same curves live in styles/motion.css as --spring-*
// tokens; these are the JS copies for the Web Animations API (sampled from a damped spring,
// SwiftUI-style "bounce" + perceptual duration, then simplified). `ms` is when the spring settles.
// Engines without CSS linear() (Safari < 17.2, old Android WebViews) get the cubic-bezier fallback.
export type SpringName = 'bounce' | 'pop' | 'smooth' | 'snappy';
export const SPRINGS: Record<SpringName, { ms: number; linear: string; fallback: string }> = {
  // bounce .28 / 0.5s — the lens, the sidebar indicator, the page pills: glides, overshoots ~4%, settles
  bounce: {
    ms: 600, fallback: 'cubic-bezier(.34, 1.3, .64, 1)',
    linear: 'linear(0, 0.006 1.5%, 0.023 3%, 0.059 5%, 0.107 7%, 0.211 10.5%, 0.463 18%, 0.574 21.5%, 0.675 25%, 0.751 28%, 0.817 31%, 0.881 34.5%, 0.925 37.5%, 0.965 41%, 0.994 44.5%, 1.017 48.5%, 1.03 52.5%, 1.038 57.5%, 1.036 65.5%, 1.013 85%, 1)',
  },
  // bounce .42 / 0.42s — small things that pop (icons)
  pop: {
    ms: 660, fallback: 'cubic-bezier(.34, 1.56, .64, 1)',
    linear: 'linear(0, 0.01 1.5%, 0.039 3%, 0.082 4.5%, 0.137 6%, 0.201 7.5%, 0.271 9%, 0.543 14.5%, 0.66 17%, 0.766 19.5%, 0.858 22%, 0.934 24.5%, 0.995 27%, 1.041 29.5%, 1.074 32%, 1.091 34%, 1.101 36%, 1.106 40%, 1.09 45.5%, 1.019 60%, 0.997 68%, 0.99 73%, 0.989 79%, 1)',
  },
  // no bounce / 0.42s — pages and sheets: decisive, no wobble
  smooth: {
    ms: 570, fallback: 'cubic-bezier(.22, 1, .36, 1)',
    linear: 'linear(0, 0.003 1%, 0.02 2.5%, 0.046 4%, 0.081 5.5%, 0.164 8.5%, 0.366 15%, 0.454 18%, 0.547 21.5%, 0.628 25%, 0.698 28.5%, 0.757 32%, 0.805 35.5%, 0.85 39.5%, 0.888 44%, 0.921 49%, 0.946 54.5%, 0.965 60.5%, 0.978 67%, 0.988 75%, 1)',
  },
  // bounce .12 / 0.28s — press release, toggles
  snappy: {
    ms: 350, fallback: 'cubic-bezier(.2, .9, .3, 1)',
    linear: 'linear(0, 0.006 1.5%, 0.024 3%, 0.051 4.5%, 0.097 6.5%, 0.18 9.5%, 0.397 16.5%, 0.5 20%, 0.593 23.5%, 0.675 27%, 0.735 30%, 0.795 33.5%, 0.844 37%, 0.884 40.5%, 0.923 45%, 0.951 49.5%, 0.972 54.5%, 0.988 60.5%, 0.997 67%, 1.002 75%, 1)',
  },
};

let linearOk: boolean | undefined;
function supportsLinear(): boolean {
  if (linearOk === undefined) {
    try { linearOk = typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', 'linear(0, 1)'); } catch { linearOk = false; }
  }
  return linearOk;
}

/** The easing string for a spring, for element.animate() — linear() where supported, a cubic-bezier otherwise. */
export function springEasing(name: SpringName): string {
  const s = SPRINGS[name];
  return supportsLinear() ? s.linear : s.fallback;
}

/** A critically damped spring (no bounce) as a JS easing function, for Svelte transitions: t ∈ [0,1] → progress. */
export function springOut(t: number): number {
  if (t >= 1) return 1;
  // SPRINGS.smooth: ω0 = 2π / 0.42s, sampled over its 570ms settle time
  const w = (2 * Math.PI / 0.42) * 0.57 * t;
  return 1 - (1 + w) * Math.exp(-w);
}

// ---- Glass ------------------------------------------------------------------------------------
/** The Glass look's spring (spec --spring): a quick rise with a soft overshoot. */
export const GLASS_SPRING = 'cubic-bezier(.34, 1.4, .5, 1)';
/** The Glass look is on (html[data-style='glass']). */
export function isGlass(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.style === 'glass';
}
/** The cheap Glass tier (T0 `no-lens`: Android by default, low memory, non-Chromium, Frosted / reduced transparency):
 *  blur + rim only, no filter animations. Also true until lib/ui/lens.ts has decided a tier. */
export function glassCheap(): boolean {
  if (typeof document === 'undefined') return true;
  const c = document.documentElement.classList;
  return c.contains('no-lens') || !c.contains('has-lens');
}

/**
 * Glass "appear": scale .92 → 1 and blur 6 → 0 on the spring (320ms), never a plain fade. `origin` (client px)
 * makes it grow out of whatever was pressed. The cheap tier skips the blur; reduced motion is a 150ms crossfade.
 * `transformEl` takes the scale (default: el itself) — pass an ancestor without opacity/filter when `el` must keep
 * blurring what is behind it.
 */
export function glassAppear(el: HTMLElement | null | undefined, o: { origin?: { x: number; y: number } | null; from?: number; ms?: number; transformEl?: HTMLElement } = {}): void {
  if (!el || typeof el.animate !== 'function') return;
  try {
    if (reducedMotion()) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }); return; }
    const t = o.transformEl ?? el;
    const r = t.getBoundingClientRect();
    const ox = o.origin ? o.origin.x - r.left : r.width / 2, oy = o.origin ? o.origin.y - r.top : r.height / 2;
    const origin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
    const ms = o.ms ?? 320, from = o.from ?? 0.92;
    t.animate([{ transform: `scale(${from})`, transformOrigin: origin }, { transform: 'scale(1)', transformOrigin: origin }], { duration: ms, easing: GLASS_SPRING });
    const cheap = glassCheap();
    el.animate(cheap ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }],
      { duration: Math.round(ms * 0.75), easing: 'cubic-bezier(.22, 1, .36, 1)' });
  } catch { /* an engine without WAAPI keyframe support: it just appears */ }
}

/**
 * element.animate() that respects reduced motion: returns null (and does nothing) when motion is
 * reduced or the Web Animations API is missing. Durations still pass through dur().
 */
export function animateEl(el: Element | null | undefined, keyframes: Keyframe[], opts: KeyframeAnimationOptions & { duration: number }): Animation | null {
  if (!el || reducedMotion() || typeof (el as HTMLElement).animate !== 'function') return null;
  const d = dur(opts.duration);
  if (!d) return null;
  try { return el.animate(keyframes, { ...opts, duration: d }); } catch { return null; }
}
