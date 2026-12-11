// Clear Glass refraction engine (Glass theme). STUB — the real implementation is filled in by the material package.
// API (stable, used by shell / home / year / brain dump):
//   initLens()                 call once at app start: decides the tier and sets html classes
//                              'has-lens' | 'no-lens' and optionally 'lens-xl' (desktop, ≥8 cores, fine pointer).
//   use:lens={{ bezel, disp, ca?, radius?, circle?, mag?, xl? }}
//                              Svelte action: adds class 'lens' (and 'lens-xl' when xl) to the node, builds/reuses an SVG
//                              displacement filter sized to the node and sets --lens: url(#lf-…) on it. Re-measures on
//                              resize. No-op (only the classes) when the tier is 'no-lens' or the theme is not Glass.
export interface LensOpts { bezel?: number; disp?: number; ca?: number; radius?: number; circle?: boolean; mag?: number; xl?: boolean }
export function initLens(): void {}
export function lens(node: HTMLElement, opts: LensOpts = {}) {
  node.classList.add('lens');
  if (opts.xl) node.classList.add('lens-xl');
  return { update(_o: LensOpts) {}, destroy() {} };
}
