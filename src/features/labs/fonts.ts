// Meridian's two embedded faces (DESIGN §3.3). Latin subset, OFL. Inlined by Vite (?url → data URI) so the
// single-file build stays offline. NOT added to the global installFonts(): the main app is unchanged.
// "Almanac Mono" (key caps) is already registered globally by src/styles/fonts.ts.
// Budget (DESIGN §3.3): 140 KB inlined. The real files are larger than the spec estimated (Barlow ~22 KB/weight), so the
// serif ships 400 only (≈117 KB inlined in all); its 600 lead phrase is synthesised by the browser. The list of files
// is exported for the budget checks (tests/unit/labs-css.test.ts, scripts/check-singlefile.mjs).
import ui300 from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-300-normal.woff2?url';
import ui400 from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-400-normal.woff2?url';
import ui600 from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2?url';
import serif400 from '@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff2?url';

/** package-relative paths of the embedded files (node_modules/@fontsource/…) */
export const LABS_FONT_FILES = [
  'barlow-semi-condensed/files/barlow-semi-condensed-latin-300-normal.woff2',
  'barlow-semi-condensed/files/barlow-semi-condensed-latin-400-normal.woff2',
  'barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2',
  'source-serif-4/files/source-serif-4-latin-400-normal.woff2',
] as const;

const FACES: [family: string, src: string, weight: number, display: 'block' | 'swap'][] = [
  ['Meridian UI', ui300, 300, 'block'],
  ['Meridian UI', ui400, 400, 'block'],
  ['Meridian UI', ui600, 600, 'block'],
  ['Meridian Serif', serif400, 400, 'swap'],
];

/** Register Meridian's faces once. Idempotent (checks style[data-fonts="labs"]); never removed. */
export function installLabsFonts(): void {
  if (typeof document === 'undefined' || document.querySelector('style[data-fonts="labs"]')) return;
  const style = document.createElement('style');
  style.dataset.fonts = 'labs';
  style.textContent = FACES.map(([f, src, w, d]) => `@font-face{font-family:'${f}';font-style:normal;font-display:${d};font-weight:${w};src:url(${src}) format('woff2');}`).join('');
  document.head.appendChild(style);
}
