// Guards for Meridian's isolation (docs/labs/architecture.md §2, DESIGN §2 and §10): Meridian must never restyle
// or reconfigure the rest of Life OS. Static checks over src/features/labs/**.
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

  it('follows the drawing rules: no radius but 0/50%, no blur, no Lucide icons, no <dialog>', () => {
    const bad: string[] = [];
    for (const f of svelte) {
      const src = read(f);
      for (const css of styles(src)) {
        for (const m of css.matchAll(/border-radius\s*:\s*([^;}]+)/g)) if (!/^(0|50%)$/.test(m[1]!.trim())) bad.push(`${rel(f)}: border-radius ${m[1]}`);
        if (/backdrop-filter|filter\s*:\s*blur/.test(css)) bad.push(`${rel(f)}: blur`);
      }
      if (/lucide/.test(src)) bad.push(`${rel(f)}: Lucide icon`);
      if (/<dialog\b/.test(src)) bad.push(`${rel(f)}: <dialog> (use a div role="dialog")`);
      if (/<svelte:(window|document|body)[^>]*onkey/.test(src)) bad.push(`${rel(f)}: global key handler (use labsKeys.register)`);
    }
    expect(bad).toEqual([]);
  });

  it('uses colours only from the token block, the two print shadows, and patterns (no decorative gradients)', () => {
    const bad: string[] = [];
    for (const f of svelte) {
      const tokenFile = rel(f) === 'LabsApp.svelte';
      for (const css of styles(read(f))) {
        if (!tokenFile) for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) bad.push(`${rel(f)}: hex colour ${m[0]} outside the token block`);
        for (const m of css.matchAll(/box-shadow\s*:\s*([^;}]+)/g)) {
          for (const part of splitTop(m[1]!)) {
            if (!/^(none|var\(--lb-shadow-(lift|float|float-l)\)|inset\b.*)$/.test(part)) bad.push(`${rel(f)}: box-shadow ${part}`);
          }
        }
        for (const m of css.matchAll(/(?<!repeating-)linear-gradient\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
          const stops = splitTop(m[1]!);
          if (stops.length !== 2 || stops[0] !== stops[1]) bad.push(`${rel(f)}: decorative linear-gradient(${m[1]})`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps every Meridian layer below the app overlays (z-index < 100)', () => {
    const bad: string[] = [];
    for (const f of svelte) for (const css of styles(read(f))) for (const m of css.matchAll(/z-index\s*:\s*(\d+)/g)) if (Number(m[1]) >= 100) bad.push(`${rel(f)}: z-index ${m[1]}`);
    expect(bad).toEqual([]);
  });

  it('keeps the embedded Meridian fonts inside the 140 KB (inlined) budget', () => {
    const pkg = new URL('../../node_modules/@fontsource/', import.meta.url);
    const parts = LABS_FONT_FILES;
    // every face fonts.ts installs is in the measured list
    const src = readFileSync(new URL('../../src/features/labs/fonts.ts', import.meta.url), 'utf8') as string;
    for (const m of src.matchAll(/from '@fontsource\/([^']+)\?url'/g)) expect(parts).toContain(m[1]);
    const raw = parts.reduce((n, p) => n + (statSync(new URL(p, pkg)) as { size: number }).size, 0);
    expect(Math.ceil(raw / 3) * 4).toBeLessThanOrEqual(140 * 1024);
  });
});
