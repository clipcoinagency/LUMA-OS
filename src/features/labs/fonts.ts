// Meridian's face (docs/labs/GLASS.md §4): "Meridian UI" is Inter with its optical-size + weight axes — the SAME
// file Life OS already bundles for the Glass look (src/styles/fonts.ts, "Inter Glass"). Vite resolves both imports to
// one asset module, so Meridian adds 0 bytes of font to the single-file build. It is registered under Meridian's own
// family name so no Life OS look (or a future change to "Inter Glass") can change Meridian's type.
// NOT added to the global installFonts(): the main app is unchanged. "Almanac Mono" (key caps) is registered globally.
// The list of files is exported for the budget checks (tests/unit/labs-css.test.ts, scripts/check-singlefile.mjs).
import ui from '@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2?url';

/** node_modules-relative paths of the embedded files */
export const LABS_FONT_FILES = [
  '@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2',
] as const;

const FACES: [family: string, src: string, weight: string][] = [
  ['Meridian UI', ui, '100 900'],
];

/** Register Meridian's face once. Idempotent (checks style[data-fonts="labs"]); never removed. */
export function installLabsFonts(): void {
  if (typeof document === 'undefined' || document.querySelector('style[data-fonts="labs"]')) return;
  const style = document.createElement('style');
  style.dataset.fonts = 'labs';
  style.textContent = FACES.map(([f, src, w]) => `@font-face{font-family:'${f}';font-style:normal;font-display:block;font-weight:${w};src:url(${src}) format('woff2-variations'),url(${src}) format('woff2');}`).join('');
  document.head.appendChild(style);
}
