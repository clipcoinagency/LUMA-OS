// Modal motion.
// Closing: a native <dialog> vanishes the instant close() is called, so the exit is played by a short-lived, inert,
// aria-hidden copy of the sheet (and of its scrim) while the real dialog closes at once: focus returns, the page is
// usable again and `dialog[open]` is gone immediately — nothing waits on the animation. Reduced motion (or no Web
// Animations API) skips the copy entirely — except in Glass, where reduced motion still gets a 150ms crossfade.
// Opening (Glass only): the sheet grows out of whatever was pressed to open it (playDialogEnter).
import { reducedMotion, dur, isGlass, glassCheap, GLASS_SPRING } from '../motion';

const PHONE_MS = 220; // the sheet slides back down
const DESK_MS = 160;  // the card settles back and fades

// ---- the trigger: whatever was last pressed (pointer, or Enter / Space on a focused control) -----------------------
let last: { el: Element; at: number } | null = null;
function track(e: Event) {
  const t = e.target as Element | null;
  const el = t?.closest?.('button, a, [role="button"], [role="menuitem"], [role="option"], summary, label') ?? null;
  if (el) last = { el, at: performance.now() };
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', track, { capture: true, passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') track(e); }, { capture: true, passive: true });
}
/** Where the control that (probably) opened the dialog sits: its centre in client px, or null when nothing was pressed just now. */
function triggerPoint(maxAge = 1500): { x: number; y: number } | null {
  if (!last || performance.now() - last.at > maxAge || !last.el.isConnected) return null;
  const r = last.el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1 || r.width > innerWidth * 0.8) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * Glass only: the dialog grows out of its trigger — scale from the pressed control's centre on the spring, the panel
 * fades up from a 6px blur (not on the cheap tier) and gets more opaque as it expands (its fill rises by .15).
 * The scale rides the <dialog> itself (transform is not a backdrop root), opacity and blur ride the panel, so the
 * panel's own backdrop blur keeps working the whole way. Reduced motion: a 150ms crossfade.
 */
export function playDialogEnter(dialog: HTMLDialogElement, panelSel = ':scope > .sheet'): void {
  if (typeof document === 'undefined' || !isGlass() || typeof dialog.animate !== 'function' || !dialog.open) return;
  const panel = dialog.querySelector<HTMLElement>(panelSel);
  if (!panel) return;
  try {
    if (reducedMotion()) { panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }); return; }
    const r = dialog.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const phone = !matchMedia('(min-width: 640px)').matches;
    const t = triggerPoint();
    const o = t ?? { x: r.left + r.width / 2, y: phone ? r.bottom : r.top + r.height * 0.4 };
    dialog.dataset.gox = String(Math.round(o.x));
    dialog.dataset.goy = String(Math.round(o.y));
    const origin = `${(o.x - r.left).toFixed(1)}px ${(o.y - r.top).toFixed(1)}px`;
    const from = t ? (phone ? 0.42 : 0.6) : 0.92;
    const ms = phone ? 420 : 340;
    dialog.animate([{ transform: `scale(${from})`, transformOrigin: origin }, { transform: 'scale(1)', transformOrigin: origin }], { duration: ms, easing: GLASS_SPRING });
    const cheap = glassCheap();
    panel.animate(cheap ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }],
      { duration: Math.round(ms * 0.6), easing: 'cubic-bezier(.22, 1, .36, 1)' });
    // more opaque as it expands: the panel's base fill (background-color, under its gradient) comes up from clear
    const fill = getComputedStyle(panel).backgroundColor;
    if (fill && fill !== 'rgba(0, 0, 0, 0)' && fill !== 'transparent') {
      panel.animate([{ backgroundColor: 'rgba(255, 255, 255, 0)' }, { backgroundColor: fill }], { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
  } catch { /* it simply appears */ }
}

export function playDialogExit(dialog: HTMLDialogElement, panelSel = ':scope > .sheet'): void {
  const glass = isGlass();
  const reduced = reducedMotion();
  // Glass only: every other look closes its dialogs at once, as it always has
  if (typeof document === 'undefined' || !glass || typeof dialog.animate !== 'function' || !dialog.open) return;
  const sheet = dialog.querySelector<HTMLElement>(panelSel);
  const r = dialog.getBoundingClientRect();
  if (!sheet || r.width < 1 || r.height < 1) return;
  const phone = !matchMedia('(min-width: 640px)').matches;
  const ms = reduced ? 150 : glass ? (phone ? 240 : 190) : dur(phone ? PHONE_MS : DESK_MS);
  if (!ms) return;

  let ghost: HTMLDialogElement, scrim: HTMLDivElement;
  try {
    // the scrim the real ::backdrop was painting
    const bd = getComputedStyle(dialog, '::backdrop');
    scrim = document.createElement('div');
    scrim.className = 'modal-ghost-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    scrim.style.cssText = 'position:fixed;inset:0;z-index:2147482990;pointer-events:none;';
    scrim.style.background = bd.background || bd.backgroundColor;
    const bf = bd.getPropertyValue('backdrop-filter') || bd.getPropertyValue('-webkit-backdrop-filter');
    if (bf && bf !== 'none') { scrim.style.setProperty('backdrop-filter', bf); scrim.style.setProperty('-webkit-backdrop-filter', bf); }

    ghost = dialog.cloneNode(true) as HTMLDialogElement;
    ghost.removeAttribute('open');
    for (const a of ['aria-labelledby', 'aria-describedby', 'id']) ghost.removeAttribute(a);
    // no duplicate ids, and no cloned radio may join (and uncheck) the real radio group
    ghost.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    ghost.querySelectorAll('[name]').forEach((e) => e.removeAttribute('name'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.classList.add('modal-ghost');
    ghost.style.cssText =
      `display:block;position:fixed;z-index:2147483000;pointer-events:none;margin:0;inset:auto;` +
      `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;max-width:none;max-height:none;`;
    document.body.append(scrim, ghost);
    // keep what was scrolled into view inside the sheet
    const gs = ghost.querySelector<HTMLElement>(panelSel);
    if (gs) { gs.style.animation = 'none'; gs.scrollTop = sheet.scrollTop; } // (don't replay the opening)
  } catch {
    return;
  }

  const gs = ghost.querySelector<HTMLElement>(panelSel) ?? ghost;
  const done = () => { ghost.remove(); scrim.remove(); };
  const timer = setTimeout(done, ms + 120); // belt and braces if an animation never finishes
  const anims: Animation[] = [];
  try {
    if (reduced) {
      // Glass + reduced motion: a plain crossfade, nothing moves
      anims.push(gs.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }));
    } else if (glass) {
      // back into whatever opened it: shrink toward the trigger, fade (and, on the good tiers, blur) away
      const ox = Number(dialog.dataset.gox), oy = Number(dialog.dataset.goy);
      const has = Number.isFinite(ox) && Number.isFinite(oy) && dialog.dataset.gox !== undefined;
      const origin = has ? `${(ox - r.left).toFixed(1)}px ${(oy - r.top).toFixed(1)}px` : (phone ? '50% 100%' : '50% 40%');
      anims.push(ghost.animate([{ transform: 'scale(1)', transformOrigin: origin }, { transform: `scale(${has ? (phone ? 0.5 : 0.7) : 0.94})`, transformOrigin: origin }],
        { duration: ms, easing: 'cubic-bezier(.4, 0, .7, .2)', fill: 'forwards' }));
      anims.push(gs.animate(glassCheap() ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(6px)' }],
        { duration: ms, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }));
    } else if (phone) {
      anims.push(ghost.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${Math.ceil(r.height) + 12}px)` }],
        { duration: ms, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' }));
    } else {
      anims.push(ghost.animate([{ transform: 'scale(1)' }, { transform: 'translateY(4px) scale(.96)' }],
        { duration: ms, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' }));
      // fade the sheet itself (not an ancestor), so glass keeps blurring what is behind it while it goes
      anims.push(gs.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }));
    }
    anims.push(scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'linear', fill: 'forwards' }));
    void Promise.all(anims.map((a) => a.finished)).then(() => { clearTimeout(timer); done(); }, () => { clearTimeout(timer); done(); });
  } catch {
    clearTimeout(timer); done();
  }
}
