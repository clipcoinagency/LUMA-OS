// Svelte action: move an element into Meridian's overlay layer (#lb-layer, inside .lb-root) so popovers, menus,
// sheets and the command bar inherit the --lb-* tokens and are never clipped by a scrolling column.
// Never portal into <body>: the tokens live on .lb-root only.
export function portal(node: HTMLElement) {
  const layer = document.getElementById('lb-layer');
  if (layer) layer.appendChild(node);
  return { destroy() { node.remove(); } };
}
