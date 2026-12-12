// Guards for the Glass look's accessibility / performance rules. They read the stylesheets as text: a refactor that
// silently drops one of these rules is what the reviewers found (focus ring lost to a component's box-shadow, hero
// blur surviving the touch rule, the scrolled top bar ignoring reduced transparency, …).
import { describe, expect, it } from 'vitest';
// @ts-ignore — node types are not part of the app's tsconfig; vitest runs this in node
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8');
const base = read('styles/base.css');
const glass = read('styles/glass.css');
const tokens = read('styles/tokens.css');
const shell = read('features/shell/AppShell.svelte');

/** the text of every `@media <query> { … }` block whose header contains `query` (balanced braces), joined */
function mediaBlock(css: string, query: string, from = 0): string {
  let out = '', at = css.indexOf(`@media ${query}`, from);
  while (at >= 0) {
    let i = css.indexOf('{', at), depth = 0;
    const start = i;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) break;
    }
    out += css.slice(start + 1, i) + '\n';
    at = css.indexOf(`@media ${query}`, i);
  }
  return out;
}

describe('focus ring', () => {
  it('is also an outline in Glass, so no component box-shadow can remove it (the other looks keep main\'s ring)', () => {
    expect(base).toMatch(/html:root:where\(\[data-style='glass'\]\) :is\(a\[href\], button[^)]*\[role='switch'\][^)]*\):focus-visible\s*\{\s*outline: 2px solid/);
    expect(base).not.toMatch(/^html:root :is\(/m);
  });
  it('keeps the old box-shadow ring too', () => {
    expect(base).toMatch(/:focus-visible \{ box-shadow: var\(--focus\)/);
  });
  it('is Highlight-coloured under forced colours', () => {
    expect(mediaBlock(base, '(forced-colors: active)')).toContain('Highlight');
  });
});

describe('reduced transparency (Glass)', () => {
  it('turns the hero and floating glass opaque in the OS media query', () => {
    const m = mediaBlock(glass, '(prefers-reduced-transparency: reduce)');
    expect(m).toContain('.hero.glass-strong');
    expect(m).toMatch(/backdrop-filter: none/);
  });
  it('turns every glass material opaque, with no blur (utilities, sheets, popovers)', () => {
    const m = mediaBlock(glass, '(prefers-reduced-transparency: reduce)');
    expect(m).toMatch(/\.g-reg, \.g-clear/);
    expect(m).toContain('dialog > .sheet');
    expect(glass).toMatch(/\[data-reduce-transparency='true'\] :is\(\.glass, \.glass-strong, \.g-reg, \.g-clear/);
  });
  it('the shell still answers the OS setting (AppShell)', () => {
    expect(shell).toMatch(/prefers-reduced-transparency: reduce/);
  });
});

describe('touch devices (Glass)', () => {
  it('the hero loses its blur under hover:none', () => {
    expect(mediaBlock(glass, '(hover: none)')).toContain('.hero.glass-strong');
  });
});

describe('calmer visuals', () => {
  it('drops card / hero blurs in Glass only (base.css); the other looks never read data-calm', () => {
    expect(base).toMatch(/html\[data-style='glass'\]\[data-calm='true'\] :is\(\.gcard, \.hero,/);
    expect(base).not.toMatch(/^html\[data-calm='true'\]/m);
    expect(read('lib/ui/Aurora.svelte')).not.toContain('data-calm');
  });
});

describe('print (Glass)', () => {
  it('page titles print as plain ink, not transparent gradient text', () => {
    const m = mediaBlock(glass, 'print');
    expect(m).toContain('main h1');
    expect(m).toMatch(/background: none/);
    expect(m).toMatch(/color: var\(--text\)/);
  });
});

describe('Glass material', () => {
  it('has a second specular edge token used by the sheets', () => {
    expect(tokens).toMatch(/--glass-specular:/);
    expect(glass).toContain('var(--glass-specular)');
  });
  it('the sheet blur is ~18px, not 30px', () => {
    expect(glass).toMatch(/dialog > \.sheet \{[^}]*blur\(18px\)/s);
  });
});

describe('sidebar', () => {
  it('the nav is the scroller and the foot is pinned', () => {
    expect(shell).toMatch(/\.sidebar nav \{[^}]*overflow-y: auto/);
    expect(shell).toMatch(/border-radius: var\(--radius-2xl\); overflow: hidden/);
  });
});

describe('cascade order (same specificity: the last rule wins)', () => {
  it('the hero blur rule comes BEFORE the reduced-transparency and touch overrides', () => {
    const heroBlur = glass.indexOf(":root[data-style='glass'] .hero.glass-strong {");
    const reduced = glass.indexOf('@media (prefers-reduced-transparency: reduce)');
    const touch = glass.indexOf('@media (hover: none)');
    expect(heroBlur).toBeGreaterThan(-1);
    expect(heroBlur).toBeLessThan(reduced);
    expect(heroBlur).toBeLessThan(touch);
  });
});

describe('contrast on glass', () => {
  it('deepens the module colour on the 12px kickers and action pills', () => {
    expect(glass).toMatch(/\.brief \.b \.ba \{ color: color-mix\(in srgb, var\(--t\) 62%, #000\)/);
    expect(glass).toMatch(/\.ar \{ color: color-mix\(in srgb, var\(--c\) 62%, #000\)/);
  });
});

describe('segmented controls (Glass)', () => {
  it('tighten their padding and type on a phone, and never break a word', () => {
    expect(glass).toMatch(/\.seg\[role='radiogroup'\] > button \{[^}]*white-space: nowrap/);
    expect(mediaBlock(glass, '(max-width: 420px)')).toMatch(/padding-inline: 4px/);
  });
});

describe('theme picker', () => {
  const picker = read('features/workspace/ThemePicker.svelte');
  it('pins every preview to the same top edge and height', () => {
    expect(picker).toMatch(/\.opt \{[^}]*display: grid; align-content: start/s);
    expect(picker).toMatch(/\.preview \{[^}]*height: 172px/s);
  });
});

describe('Calmer visuals setting', () => {
  const settings = read('features/settings/Settings.svelte');
  const app = read('lib/app.svelte.ts');
  it('has its own switch, stored as settings.calmVisuals', () => {
    expect(settings).toContain('label="Calmer visuals"');
    expect(settings).toContain('calmVisuals: v');
  });
  it('is applied at boot, on load and on every change', () => {
    expect((app.match(/applyCalm\(/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});

// ---------------------------------------------------------------- Glass v2: "Light table"
const glassTokens = tokens.slice(tokens.indexOf("[data-theme='glass'] {"));

describe('Light table tokens', () => {
  it('paper, ink and the vermilion accent', () => {
    expect(glassTokens).toMatch(/--bg: #f5f6f9;/);
    expect(glassTokens).toMatch(/--text: #0e1530;/);
    expect(glassTokens).toMatch(/--accent: #c8320c;/);
    expect(glassTokens).toMatch(/--accent-signal: #ff4a1c;/);
  });
  it('the material recipes from the spec, with the light angle set from JS', () => {
    for (const t of ['--g-reg-fill:', '--g-reg-blur: 14px', '--g-clear-fill:', '--rim:', '--hairline-out:', '--g-inner:', '--shadow-over-text:', '--r-sheet: 32px', '--light: 180deg', '--warm: 0']) expect(glassTokens).toContain(t);
  });
});

describe('published utility classes', () => {
  it('are documented at the top of glass.css and defined for Glass only', () => {
    const head = glass.slice(0, glass.indexOf('*/'));
    for (const c of ['.g-reg', '.g-clear', '.slab', '.marble', '.caustic', '.paper-lift', '.well', '.press']) expect(head).toContain(c);
    for (const c of ['g-reg', 'g-clear', 'slab', 'marble', 'caustic', 'paper-lift', 'well']) expect(glass).toMatch(new RegExp(`(:root|:where\\(:root)\\[data-style='glass'\\]\\)? \\.${c}\\b`));
  });
  it('regular glass refracts through the lens variable and draws a masked rim', () => {
    expect(glass).toMatch(/backdrop-filter: var\(--lens, \) blur\(var\(--g-reg-blur\)\)/);
    expect(glass).toMatch(/:is\(\.g-reg, \.g-clear\)::before \{[^}]*background: var\(--rim\);[^}]*mask: [^}]*exclude/s);
  });
  it('a slab clamps its text zone so a white label passes on every module colour', () => {
    // module colours clamp at L .53 (greens are the tightest: 4.79:1 measured); only the accent slab (no inline --c:
    // the New button, the +) may sit at .55, nudged 6° toward orange (5.3:1, 4.6:1 under the New button's hover)
    expect(glass).toContain('oklch(from var(--sc) min(l, var(--zl, .53)) c calc(h + var(--zh, 0)))');
    expect(glass).toMatch(/\.slab:not\(\[style\*='--c:'\]\) \{ --zl: \.55; --zh: 6; \}/);
    expect(glass).not.toMatch(/--zl: \.(5[6-9]|[6-9])/);
    expect(glass).toContain('color-mix(in oklab, var(--sc) 78%, #000)');
    expect(glass).toMatch(/\.slab \{[^}]*color: #fff/s);
  });
});

describe('Clarity', () => {
  it('has clear / frosted steps, and tinted glass still means frosted', () => {
    expect(glass).toContain("[data-clarity='clear']");
    expect(glass).toContain(":is([data-clarity='frosted'], [data-glass-tint='true'])");
  });
  it('more contrast swaps the rim for a solid outline', () => {
    expect(mediaBlock(glass, '(prefers-contrast: more)')).toMatch(/--rim: linear-gradient\(var\(--border-strong\), var\(--border-strong\)\)/);
  });
  it('is a Settings control stored as glassClarity, applied as html[data-clarity]', () => {
    const settings = read('features/settings/Settings.svelte');
    const app = read('lib/app.svelte.ts');
    expect(settings).toContain('label="Glass clarity"');
    expect(settings).toContain('glassClarity:');
    expect(settings).not.toContain('label="Tinted glass"');
    expect(app).toMatch(/dataset\.clarity = /);
    expect((app.match(/applyClarity\(/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});

describe('the field', () => {
  it('Glass draws no aurora; the light table renders instead', () => {
    const aurora = read('lib/ui/Aurora.svelte');
    expect(aurora).toMatch(/\{#if glass\}\s*<GlassTable \/>/);
    const table = read('lib/ui/GlassTable.svelte');
    expect(table).not.toMatch(/<feTurbulence|%3CfeTurbulence/);
    expect(table).toContain('--warm');
    expect(table).toContain('--lx');
  });
});

describe('lens tiers', async () => {
  const { decideTier } = await import('../../src/lib/ui/lens');
  const desk = { chromium: true, android: false, deviceMemory: 8, cores: 12, finePointer: true, reducedTransparency: false, clarity: 'balanced', calm: false };
  it('a roomy Chromium desktop gets T2, a smaller one T1', () => {
    expect(decideTier(desk)).toBe(2);
    expect(decideTier({ ...desk, cores: 4 })).toBe(1);
  });
  it('T0 for non-Chromium, low memory, reduced transparency, Frosted and Calmer visuals', () => {
    expect(decideTier({ ...desk, chromium: false })).toBe(0);
    expect(decideTier({ ...desk, deviceMemory: 2 })).toBe(0);
    expect(decideTier({ ...desk, reducedTransparency: true })).toBe(0);
    expect(decideTier({ ...desk, clarity: 'frosted' })).toBe(0);
    expect(decideTier({ ...desk, calm: true })).toBe(0);
  });
  it('Android defaults to T0; Clarity = Clear opts in to T1 only after the frame benchmark passes', () => {
    const phone = { ...desk, android: true, finePointer: false };
    expect(decideTier(phone)).toBe(0);
    expect(decideTier({ ...phone, clarity: 'clear', androidBenchOk: false })).toBe(0);
    expect(decideTier({ ...phone, clarity: 'clear', androidBenchOk: true })).toBe(1);
  });
  it('?nolens and ?lens=N override everything', () => {
    expect(decideTier({ ...desk, noLens: true })).toBe(0);
    expect(decideTier({ ...desk, chromium: false, forced: '1' })).toBe(1);
  });
});

describe('the light follows the clock', async () => {
  const { lightAt, clarityOf } = await import('../../src/lib/app.svelte');
  it('--light = 90deg + (hour − 12)·15deg, the sun bloom crosses the page through the day', () => {
    const noon = lightAt(new Date(2026, 5, 21, 12, 0));
    expect(noon.light).toBe(90);
    expect(lightAt(new Date(2026, 5, 21, 18, 0)).light).toBe(180);
    const morning = lightAt(new Date(2026, 5, 21, 8, 0)), evening = lightAt(new Date(2026, 5, 21, 17, 0));
    expect(morning.lx).toBeLessThan(noon.lx);
    expect(evening.lx).toBeGreaterThan(noon.lx);
  });
  it('--warm peaks around sunrise and sunset and is 0 at midday and midnight', () => {
    expect(lightAt(new Date(2026, 5, 21, 12, 30)).warm).toBe(0);
    expect(lightAt(new Date(2026, 5, 21, 0, 30)).warm).toBe(0);
    // December: the day is short, so golden hour falls mid-afternoon
    const dusk = [14, 15, 16, 17, 18].map((h) => lightAt(new Date(2026, 11, 12, h, 0)).warm);
    expect(Math.max(...dusk)).toBeGreaterThan(0.6);
  });
  it('Clarity: unset = balanced, old "tinted glass" = frosted, an explicit choice wins', () => {
    expect(clarityOf(undefined)).toBe('balanced');
    expect(clarityOf({ glassTint: true })).toBe('frosted');
    expect(clarityOf({ glassTint: true, glassClarity: 'clear' })).toBe('clear');
  });
});
