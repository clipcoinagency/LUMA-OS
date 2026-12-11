// The closing half of Modal's motion. A native <dialog> vanishes the instant close() is called, so the exit
// is played by a short-lived, inert, aria-hidden copy of the sheet (and of its scrim) while the real dialog
// closes at once: focus returns, the page is usable again and `dialog[open]` is gone immediately — nothing
// waits on the animation. Reduced motion (or no Web Animations API) skips the copy entirely.
import { reducedMotion, dur } from '../motion';

const PHONE_MS = 220; // the sheet slides back down
const DESK_MS = 160;  // the card settles back and fades

export function playDialogExit(dialog: HTMLDialogElement): void {
  if (typeof document === 'undefined' || reducedMotion() || typeof dialog.animate !== 'function' || !dialog.open) return;
  const sheet = dialog.querySelector<HTMLElement>(':scope > .sheet');
  const r = dialog.getBoundingClientRect();
  if (!sheet || r.width < 1 || r.height < 1) return;
  const phone = !matchMedia('(min-width: 640px)').matches;
  const ms = dur(phone ? PHONE_MS : DESK_MS);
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
    const gs = ghost.querySelector<HTMLElement>(':scope > .sheet');
    if (gs) { gs.style.animation = 'none'; gs.scrollTop = sheet.scrollTop; } // (don't replay the opening)
  } catch {
    return;
  }

  const gs = ghost.querySelector<HTMLElement>(':scope > .sheet') ?? ghost;
  const done = () => { ghost.remove(); scrim.remove(); };
  const timer = setTimeout(done, ms + 120); // belt and braces if an animation never finishes
  const anims: Animation[] = [];
  try {
    if (phone) {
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
