// The POUR moment: a finished block shrinks into a droplet of its colour that arcs into the Day crystal
// (600 ms along a quadratic bezier). Resolves when the droplet lands, so the caller writes the change then and
// the crystal's layer rises right after. Reduced motion, a missing crystal or no Web Animations → resolves at once.
import { reducedMotion } from '../../lib/motion';

export async function pour(from: Element | null, color: string): Promise<void> {
  const target = document.querySelector<HTMLElement>('[data-pour-target]');
  if (!from || !target || reducedMotion() || typeof (from as HTMLElement).animate !== 'function') return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  if (!a.width || !b.width || b.bottom < 0 || b.top > innerHeight) return;   // the crystal is off screen: no flight
  const p0 = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
  const p2 = { x: b.left + b.width * 0.5, y: b.top + b.height * 0.36 };
  const p1 = { x: (p0.x + p2.x) / 2, y: Math.min(p0.y, p2.y) - Math.max(90, Math.abs(p2.x - p0.x) * 0.25) };
  const drop = document.createElement('div');
  drop.setAttribute('aria-hidden', 'true');
  drop.style.cssText = `position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;z-index:9999;pointer-events:none;
    background:radial-gradient(circle at 35% 28%, rgba(255,255,255,.95), rgba(255,255,255,0) 40%), ${color};
    box-shadow:inset 0 -2px 4px rgba(0,0,0,.22), 0 6px 14px -4px ${color};`;
  document.body.appendChild(drop);
  const frames: Keyframe[] = [];
  const N = 18;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
    const y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y;
    const s = i === 0 ? 1.6 : 1 - t * 0.45;
    frames.push({ transform: `translate(${x}px, ${y}px) scale(${s.toFixed(3)}, ${(s * (1 + Math.sin(t * Math.PI) * 0.18)).toFixed(3)})`, opacity: t > 0.92 ? 0 : 1, offset: t });
  }
  try {
    (from as HTMLElement).animate([{ transform: 'scale(1)' }, { transform: 'scale(.86)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.34,1.4,.5,1)' });
    await drop.animate(frames, { duration: 600, easing: 'cubic-bezier(.42,0,.58,1)', fill: 'forwards' }).finished;
  } catch { /* interrupted: fine */ } finally { drop.remove(); }
}
