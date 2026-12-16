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
  // the track AND every tab in it are observed: a count that arrives after the first measure ("Shelf 6") widens its tab
  // without resizing the track, and the thumb must follow it (a MutationObserver re-observes tabs and catches text changes)
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(queue) : null;
  const watch = () => {
    if (!ro) return;
    ro.disconnect();
    ro.observe(node);
    for (const c of Array.from(node.children)) if (!c.classList.contains('lb-thumb')) ro.observe(c);
  };
  watch();
  const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver((recs) => {
    if (recs.some((r) => r.type === 'childList' && r.target === node)) watch();
    queue();
  }) : null;
  mo?.observe(node, { childList: true, characterData: true, subtree: true });
  void document.fonts?.ready.then(queue);
  return {
    update(n: GlideOpts) { o = n; queue(); },
    destroy() { ro?.disconnect(); mo?.disconnect(); if (raf) cancelAnimationFrame(raf); },
  };
}
