// Guards for Meridian's isolation (docs/labs/architecture.md §2) and its glass design contract (docs/labs/GLASS.md):
// Meridian must never restyle or reconfigure the rest of Life OS, and every colour, blur, radius, shadow and duration
// comes from the --lb-* tokens on .lb-root (so night, reduced motion and reduced transparency work everywhere).
// Static checks over src/features/labs/**.
// @ts-ignore node built-ins are available to vitest (the app tsconfig has no node types)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LABS_FONT_FILES } from '../../src/features/labs/fonts';

const ROOT = new URL('../../src/features/labs/', import.meta.url);
function walk(dir: URL): URL[] {
  const out: URL[] = [];
  for (const name of readdirSync(dir) as string[]) {
    const u = new URL(name, dir);
    if ((statSync(u) as { isDirectory(): boolean }).isDirectory()) out.push(...walk(new URL(name + '/', dir)));
    else out.push(u);
  }
  return out;
}
const files = walk(ROOT).filter((u) => /\.(svelte|ts)$/.test(u.pathname));
const read = (u: URL) => readFileSync(u, 'utf8') as string;
const rel = (u: URL) => decodeURIComponent(u.pathname).replace(/.*src\/features\/labs\//, '');
const styles = (src: string) => [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, ''));
const svelte = files.filter((u) => u.pathname.endsWith('.svelte'));
/** Split on commas that are not inside parentheses. */
const splitTop = (s: string): string[] => {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

/** Selectors of a stylesheet (the text before each `{` that isn't an at-rule). */
function selectors(css: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{};]+)\{/g)) {
    const s = m[1]!.trim();
    if (!s || s.startsWith('@') || /^(from|to|\d+%)$/.test(s)) continue;
    out.push(...s.split(/,(?![^(]*\))/).map((x) => x.trim()));
  }
  return out;
}

describe('Meridian isolation guards', () => {
  it('found the Meridian sources', () => {
    expect(svelte.length).toBeGreaterThan(20);
  });

  it('every selector that starts global is guarded by :root[data-labs]', () => {
    const bad: string[] = [];
    for (const f of svelte) for (const css of styles(read(f))) for (const s of selectors(css)) {
      if (!s.startsWith(':global(')) continue;               // starts with a scoped (component) class: not global
      if (/^:global\((:root\[data-labs\]|:where\(:root\[data-labs\]\))/.test(s)) continue;
      bad.push(`${rel(f)}: ${s}`);
    }
    expect(bad).toEqual([]);
  });

  it('every class in Meridian markup and CSS is prefixed lb-', () => {
    const bad: string[] = [];
    for (const f of svelte) {
      const src = read(f);
      const markup = src.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
      for (const m of markup.matchAll(/\bclass="([^"]*)"/g)) for (const t of m[1]!.split(/\s+/).filter(Boolean)) if (!t.startsWith('lb-') && !t.startsWith('{')) bad.push(`${rel(f)}: class ${t}`);
      for (const m of markup.matchAll(/\bclass:([\w-]+)/g)) if (!m[1]!.startsWith('lb-')) bad.push(`${rel(f)}: class:${m[1]}`);
      for (const css of styles(src)) for (const m of css.matchAll(/(?:^|[^\w\d)'"-])\.([a-zA-Z][\w-]*)/g)) if (!m[1]!.startsWith('lb-')) bad.push(`${rel(f)}: .${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  it('never touches the Life OS look on <html> (theme, style, class, inline style)', () => {
    const bad: string[] = [];
    for (const f of files) {
      const src = read(f);
      if (/dataset\.(theme|style|calm|clarity|glassTint|reduceMotion)\s*=/.test(src)) bad.push(`${rel(f)}: writes a Life OS dataset key`);
      if (/documentElement\.(className|classList|style|setAttribute)/.test(src)) bad.push(`${rel(f)}: writes <html> class/style/attributes`);
      if (/setAttribute\(\s*['"]data-(theme|style)/.test(src)) bad.push(`${rel(f)}: sets data-theme/data-style`);
    }
    expect(bad).toEqual([]);
  });

  it('uses its own database: never opens or writes "lifeos" directly', () => {
    const bad: string[] = [];
    for (const f of files) {
      const src = read(f);
      for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][./]*lib\/db\/idb['"]/g)) {
        const names = m[1]!.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]!);
        for (const n of names) if (!['get', 'getAll', 'getRange', 'getByIndex'].includes(n)) bad.push(`${rel(f)}: imports ${n} from lib/db/idb`);
      }
      if (/indexedDB\.open\(\s*['"]lifeos['"]/.test(src)) bad.push(`${rel(f)}: opens "lifeos"`);
    }
    expect(bad).toEqual([]);
  });

  it('writes to Life OS only through setTaskDone and createTask (in data/adapter.ts)', () => {
    const writers = /\b(updateTask|updateTasks|deleteTask|restoreTask|setHabitDone|saveHabit|addReminder|updateReminder|saveReminder|deleteReminder|addRoutine|updateRoutine|completeRun|undoRun|addBill|payBill|addTransaction|recordProgress|saveGoal|setGoalStatus|closeTheDay|updateWellness|moveLooseEnd)\b/;
    const bad: string[] = [];
    for (const f of files) {
      const src = read(f);
      if (writers.test(src)) bad.push(`${rel(f)}: uses a Life OS writer`);
      if (/\b(setTaskDone|createTask)\b/.test(src) && rel(f) !== 'data/adapter.ts') bad.push(`${rel(f)}: calls a Life OS writer outside the adapter`);
    }
    expect(bad).toEqual([]);
  });

  it('uses no Lucide icons, no <dialog> and no global key handler', () => {
    const bad: string[] = [];
    for (const f of svelte) {
      const src = read(f);
      if (/lucide/.test(src)) bad.push(`${rel(f)}: Lucide icon`);
      if (/<dialog\b/.test(src)) bad.push(`${rel(f)}: <dialog> (use a div role="dialog")`);
      if (/<svelte:(window|document|body)[^>]*onkey/.test(src)) bad.push(`${rel(f)}: global key handler (use labsKeys.register)`);
    }
    expect(bad).toEqual([]);
  });

  it('takes every colour from the token block (no hex, rgb(), hsl() or named colours outside LabsApp)', () => {
    const bad: string[] = [];
    const fn = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/;
    const named = /(^|[\s,(])(white|black|red|green|blue|gray|grey|silver|yellow|orange|pink|purple|navy|teal)(?=$|[\s,);])/i;
    for (const f of svelte) {
      if (rel(f) === 'LabsApp.svelte') continue;
      for (const css of styles(read(f))) {
        for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) bad.push(`${rel(f)}: hex colour ${m[0]}`);
        for (const m of css.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/g)) {
          if (m[1]!.startsWith('--lb-') === false && fn.test(m[2]!)) bad.push(`${rel(f)}: literal colour in ${m[1]}: ${m[2]!.trim()}`);
          if (named.test(m[2]!) && !/^(content|font|font-family|grid-template-areas|animation|animation-name)$/.test(m[1]!)) bad.push(`${rel(f)}: named colour in ${m[1]}: ${m[2]!.trim()}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('draws glass with the recipe tokens: blur, radius and shadow come from --lb-blur-*, --lb-r-* and --lb-sh-*', () => {
    const bad: string[] = [];
    for (const f of svelte) {
      for (const css of styles(read(f))) {
        const decls = [...css.replace(/@supports[^{]*/g, '').matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/g)].map((m) => [m[1]!, m[2]!.trim()] as const);
        for (const [prop, val] of decls) {
          if (prop.startsWith('--')) continue;
          if (/^(-webkit-)?backdrop-filter$/.test(prop) && !/^(none|var\(--lb-blur-[\w-]+\))$/.test(val)) bad.push(`${rel(f)}: ${prop}: ${val} (use var(--lb-blur-1|2|3|scrim))`);
          if (prop === 'filter' && /blur\(/.test(val)) bad.push(`${rel(f)}: filter blur (use a backdrop-filter token on chrome only)`);
          if (prop === 'border-radius' || /^border-(top|bottom)-(left|right)-radius$/.test(prop)) {
            for (const part of val.split(/\s+(?![^(]*\))/)) if (!/^(0|0px|50%|inherit|var\(--lb-r-[\w-]+\))$/.test(part) && part !== '/') bad.push(`${rel(f)}: ${prop}: ${val} (use var(--lb-r-xs|sm|md|lg|xl|2xl|pill))`);
          }
          if (prop === 'box-shadow') {
            for (const part of splitTop(val)) {
              const ok = /^(none|var\(--lb-[\w-]+\))$/.test(part) || part.startsWith('inset') || part.startsWith('0 0 0 ') || /var\(--(ag|ae|lb-[\w-]*glow|lb-a-\w+-g)\b/.test(part);
              if (!ok) bad.push(`${rel(f)}: box-shadow ${part} (use var(--lb-sh-1|2|3|lift), an inset edge, a 0 0 0 ring or an area/accent glow)`);
            }
          }
          if (/^(transition|animation)(-duration|-delay)?$/.test(prop) && /(^|[\s,])\d*\.?\d+m?s\b/.test(val)) bad.push(`${rel(f)}: ${prop}: ${val} (durations must be var(--lb-d-*), 0 under reduced motion)`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('never blurs per item: blocks, cards, chips, keys, buttons and the drag ghost are tinted glass without backdrop-filter', () => {
    const perItem = ['line/days/Block.svelte', 'line/days/DayColumn.svelte', 'line/zoom/DayBar.svelte', 'ui/LbButton.svelte', 'ui/LbChip.svelte', 'ui/LbKey.svelte', 'ui/LbSegmented.svelte', 'ui/LbDragGhost.svelte', 'ui/LbLegend.svelte', 'ui/LbMark.svelte', 'ui/LbLiquid.svelte', 'ui/LbWave.svelte', 'ui/LbGlow.svelte'];
    const bad = svelte.filter((f) => perItem.includes(rel(f)) && styles(read(f)).some((css) => /backdrop-filter/.test(css))).map(rel);
    expect(bad).toEqual([]);
  });

  it('defines the glass, motion and fallback tokens on .lb-root: every blur is off under reduced transparency, every duration 0 under reduced motion', () => {
    const app = svelte.find((f) => rel(f) === 'LabsApp.svelte')!;
    const css = styles(read(app)).join('\n');
    const rootBlock = css.slice(css.indexOf('.lb-root {'), css.indexOf('@media (prefers-color-scheme: dark)'));
    const blurs = [...new Set([...rootBlock.matchAll(/(--lb-blur-[\w-]+)\s*:/g)].map((m) => m[1]!))];
    const durs = [...new Set([...rootBlock.matchAll(/(--lb-d-[\w-]+)\s*:/g)].map((m) => m[1]!))];
    expect(blurs.length).toBeGreaterThanOrEqual(3);
    expect(durs.length).toBeGreaterThanOrEqual(6);
    for (const t of ['--lb-glass-1', '--lb-glass-2', '--lb-glass-3', '--lb-sh-1', '--lb-sh-2', '--lb-sh-3', '--lb-r-md', '--lb-r-xl', '--lb-ease', '--lb-accent', '--lb-course', '--lb-focus']) expect(rootBlock).toContain(`${t}:`);
    // the light-glass kit (GLASS.md §2, §10): sky blobs, gloss, glass stacks, iris, sheen, liquid and wave
    for (const t of ['--lb-sky-base', '--lb-sky-1', '--lb-sky-5', '--lb-gloss', '--lb-sh-glass-1', '--lb-sh-glass-3', '--lb-iris', '--lb-iris-conic', '--lb-sheen', '--lb-liquid', '--lb-liquid-glow', '--lb-wave-1', '--lb-wave-line', '--lb-d-drift', '--lb-d-breathe', '--lb-d-wave', '--lb-d-sheen']) expect(rootBlock).toContain(`${t}:`);
    const block = (head: string) => { const i = css.indexOf(head); expect(i, head).toBeGreaterThan(-1); return css.slice(i, css.indexOf('}', css.indexOf('{', css.indexOf('{', i) + 1)) + 1); };
    const rt = block('@media (prefers-reduced-transparency: reduce) {');
    for (const b of blurs) expect(rt, `${b} under reduced transparency`).toMatch(new RegExp(`${b}\\s*:\\s*none`));
    expect(css).toMatch(/@supports not \(\(backdrop-filter/);
    const rm = block('@media (prefers-reduced-motion: reduce) {');
    const rm2 = css.slice(css.indexOf("[data-reduce-motion='true']"), css.indexOf('}', css.indexOf("[data-reduce-motion='true']")));
    for (const d of durs) {
      expect(rm, `${d} under prefers-reduced-motion`).toMatch(new RegExp(`${d}\\s*:\\s*0m?s`));
      expect(rm2, `${d} under data-reduce-motion`).toMatch(new RegExp(`${d}\\s*:\\s*0m?s`));
    }
  });

  it('the drifting sky is frozen under both reduced-motion switches and only animates transform', () => {
    const app = svelte.find((f) => rel(f) === 'LabsApp.svelte')!;
    const css = styles(read(app)).join('\n');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.lb-blob \{ animation: none; \} \}/);
    expect(css).toMatch(/\[data-reduce-motion='true'\]\) \.lb-blob \{ animation: none; \}/);
    for (const m of css.matchAll(/@keyframes -global-lb-sky-drift-\w+ \{([^\n]*)\}/g)) expect(m[1]!.replace(/transform:[^;]*;/g, '')).not.toMatch(/[a-z-]+\s*:/);
    const markup = read(app).replace(/<style[\s\S]*?<\/style>/g, '');
    expect((markup.match(/class="lb-blob /g) ?? []).length).toBeLessThanOrEqual(6);
  });

  it('keeps every Meridian layer below the app overlays (z-index < 100)', () => {
    const bad: string[] = [];
    for (const f of svelte) for (const css of styles(read(f))) for (const m of css.matchAll(/z-index\s*:\s*(\d+)/g)) if (Number(m[1]) >= 100) bad.push(`${rel(f)}: z-index ${m[1]}`);
    expect(bad).toEqual([]);
  });

  it('embeds no font bytes of its own: Meridian UI reuses a file Life OS already bundles, inside the 140 KB budget', () => {
    const nm = new URL('../../node_modules/', import.meta.url);
    const src = readFileSync(new URL('../../src/features/labs/fonts.ts', import.meta.url), 'utf8') as string;
    const global = readFileSync(new URL('../../src/styles/fonts.ts', import.meta.url), 'utf8') as string;
    const parts = LABS_FONT_FILES as readonly string[];
    expect(parts.length).toBeGreaterThan(0);
    // every face fonts.ts installs is in the measured list, and Life OS's own installFonts() imports the same file
    for (const m of src.matchAll(/from '([^']+)\?url'/g)) expect(parts).toContain(m[1]);
    for (const p of parts) expect(global, `${p} is bundled by Life OS`).toContain(`'${p}?url'`);
    const raw = parts.reduce((n, p) => n + (statSync(new URL(p, nm)) as { size: number }).size, 0);
    expect(Math.ceil(raw / 3) * 4).toBeLessThanOrEqual(140 * 1024);
  });
});
