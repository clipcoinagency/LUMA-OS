// Meridian markup guard: Svelte 5 drops whitespace at the start of an element, so "<span> · planned</span>" renders
// as "Pricing review· planned". A space that must show is written outside the text ({' '} or before the tag).
// @ts-ignore node built-ins are available to vitest (the app tsconfig has no node types)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
const svelte = walk(ROOT).filter((u) => u.pathname.endsWith('.svelte'));
/** The template only: no <script>, <style> or comments. */
const markup = (src: string) => src.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
/** An opening <span>, <b> or <i> whose text starts with a space (attribute values may hold braces, never ">" outside them). */
const LEADING = /<(span|b|i)\b(?:[^>{]|\{[^{}]*\})*>[ \t]+[·a-z]/g;

describe('Meridian markup', () => {
  it('never starts the text of a <span>, <b> or <i> with a space (Svelte 5 removes it)', () => {
    const bad: string[] = [];
    for (const u of svelte) {
      const m = markup(readFileSync(u, 'utf8') as string);
      for (const x of m.matchAll(LEADING)) bad.push(`${decodeURIComponent(u.pathname).replace(/.*src\/features\/labs\//, '')}: ${x[0].slice(-40)}`);
    }
    expect(bad).toEqual([]);
  });
  it('the guard catches the pattern', () => {
    expect('<span class="lb-why"> · Sick</span>'.match(LEADING)).not.toBeNull();
    expect('<b>Lead</b><span>{\' \'}· planned</span>'.match(LEADING)).toBeNull();
  });
});
