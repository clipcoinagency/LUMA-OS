// The app's look, handed to the home-screen widgets so they match whichever theme is on (Soft, Dark, Paper, Nebula …).
// Colours travel as Android-style "#AARRGGBB" strings. Pure parsing lives here (unit-tested); reading the live colours
// from the page happens in widgets.svelte.ts.

export interface WidgetTheme {
  name: string;          // the theme's id, e.g. 'soft'
  square: boolean;       // Paper / Night Ink draw hard edges: the widgets drop their rounded corners
  surface: string;       // the card
  text: string;
  text2: string;         // quieter text
  accent: string;
  accent2: string;
  onAccent: string;      // text on an accent-coloured button
  line: string;          // the thin glowing ring round the card (accent, translucent)
  danger: string;
}

const h2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
const argb = (r: number, g: number, b: number, a = 1) => `#${h2(a * 255)}${h2(r)}${h2(g)}${h2(b)}`;

/**
 * Any colour string a browser gives back ("#a24f69", "rgb(162, 79, 105)", "rgba(255,255,255,.5)", "color(srgb .6 .3 .4 / .8)")
 * → "#AARRGGBB", or null when it isn't one of those.
 */
export function toArgb(input: string): string | null {
  const s = input.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    const x = m[1]!;
    if (x.length === 3 || x.length === 4) { const [r, g, b, a = 'f'] = x.split(''); return `#${(a + a).toUpperCase()}${(r! + r!).toUpperCase()}${(g! + g!).toUpperCase()}${(b! + b!).toUpperCase()}`; }
    if (x.length === 6) return `#FF${x.toUpperCase()}`;
    if (x.length === 8) return `#${x.slice(6).toUpperCase()}${x.slice(0, 6).toUpperCase()}`;   // CSS is RRGGBBAA, Android is AARRGGBB
    return null;
  }
  m = /^rgba?\(\s*([\d.]+)[ ,]+\s*([\d.]+)[ ,]+\s*([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(s);
  if (m) {
    const a = m[4] === undefined ? 1 : m[5] ? Number(m[4]) / 100 : Number(m[4]);
    return argb(Number(m[1]), Number(m[2]), Number(m[3]), a);
  }
  m = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/.exec(s);
  if (m) {
    const a = m[4] === undefined ? 1 : m[5] ? Number(m[4]) / 100 : Number(m[4]);
    return argb(Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255, a);
  }
  return null;
}

/** The same colour at a different opacity (0–1); keeps the red/green/blue of an "#AARRGGBB" string. */
export function withAlpha(colour: string, alpha: number): string {
  return `#${h2(alpha * 255)}${colour.slice(3)}`;
}
