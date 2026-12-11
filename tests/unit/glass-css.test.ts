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
  it('is also an outline, so no component box-shadow can remove it', () => {
    expect(base).toMatch(/html:root :is\(a\[href\], button[^)]*\[role='switch'\][^)]*\):focus-visible\s*\{\s*outline: 2px solid/);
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
  it('turns the scrolled top bar opaque (AppShell)', () => {
    const m = mediaBlock(shell, '(prefers-reduced-transparency: reduce)', shell.indexOf("data-style='glass'"));
    expect(m).toContain('.top.scrolled::before');
    expect(m).toContain('var(--glass-bg-strong)');
  });
});

describe('touch devices (Glass)', () => {
  it('the hero loses its blur under hover:none', () => {
    expect(mediaBlock(glass, '(hover: none)')).toContain('.hero.glass-strong');
  });
});

describe('calmer visuals', () => {
  it('freezes the field, removes the lamp and drops card / hero blurs (base.css)', () => {
    expect(base).toMatch(/html\[data-calm='true'\] \.aurora :is\(\.b, \.orb, \.lamp\) \{ animation: none/);
    expect(base).toMatch(/html\[data-calm='true'\] \.aurora \.lamp \{ display: none/);
    expect(base).toMatch(/html\[data-calm='true'\] :is\(\.gcard, \.hero,/);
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
  it('has a second specular edge token used by the sidebar and sheets', () => {
    expect(tokens).toMatch(/--glass-specular:/);
    expect(shell).toContain('var(--glass-specular)');
    expect(glass).toContain('var(--glass-specular)');
  });
  it('the sheet blur is ~18px, not 30px', () => {
    expect(glass).toMatch(/dialog > \.sheet \{[^}]*blur\(18px\)/s);
  });
  it('the scrolled top bar is feathered with a mask on its pseudo-element', () => {
    expect(shell).toMatch(/\.top\.scrolled::before \{[^}]*mask-image: linear-gradient/s);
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
