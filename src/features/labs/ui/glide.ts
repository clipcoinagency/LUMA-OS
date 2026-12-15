// use:glide — the gliding thumb behind a pill track (the app-bar tabs, the phone dock, LbSegmented). GLASS.md §8.
// Measures the child matching `sel` and writes its offset and width to the track as --gx / --gw (and --go: 1 once it
// is placed). The thumb itself is drawn by the component: `transform: translateX(var(--gx)); width: var(--gw)` with a
// transition on --lb-d-panel + --lb-ease-spring, so it glides (and is instant under reduced motion). The first
// placement is not animated. Re-measures on key change, resize and font load.
export type GlideOpts = { sel: string; key?: unknown };

export function glide(node: HTMLElement, opts: GlideOpts) {
  let o = opts;
  let first = true;
  let raf = 0;
  const thumb = () => node.querySelector<HTMLElement>(':scope > .lb-thumb');
  const measure = () => {
    raf = 0;
    const el = node.querySelector<HTMLElement>(o.sel);
    if (!el || el.offsetWidth === 0) { node.style.setProperty('--go', '0'); return; }
    const t = thumb();
    if (first && t) t.style.transition = 'none';
    node.style.setProperty('--gx', `${el.offsetLeft}px`);
    node.style.setProperty('--gw', `${el.offsetWidth}px`);
    node.style.setProperty('--go', '1');
    if (first && t) { void t.offsetWidth; requestAnimationFrame(() => { t.style.transition = ''; }); }
    first = false;
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(measure); };
  queue();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(queue) : null;
  ro?.observe(node);
  void document.fonts?.ready.then(queue);
  return {
    update(n: GlideOpts) { o = n; queue(); },
    destroy() { ro?.disconnect(); if (raf) cancelAnimationFrame(raf); },
  };
}
