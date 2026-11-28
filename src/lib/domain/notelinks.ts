// Linking notes: write [[Another note]] (or [[Another note|shown text]]) inside a note and it becomes a link;
// the other note then lists this one under "Linked from". Pure text maths — links resolve by title (ignoring case and
// extra spaces), and a link to a note that doesn't exist yet is shown as one you can create in a tap.
import type { Note } from '../db/schema';

const LINK = /\[\[([^\[\]\n]{1,120})\]\]/g;

export const normalizeTitle = (t: string) => t.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** The note titles a piece of text links to, in order of first appearance, once each. */
export function extractLinks(content: string): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const m of content.matchAll(LINK)) {
    const title = (m[1] ?? '').split('|')[0]!.trim().replace(/\s+/g, ' ');
    const key = normalizeTitle(title);
    if (!key || seen.has(key)) continue;
    seen.add(key); out.push(title);
  }
  return out;
}

export function findByTitle<T extends Pick<Note, 'id' | 'title'>>(notes: T[], title: string): T | undefined {
  const key = normalizeTitle(title);
  return key ? notes.find((n) => normalizeTitle(n.title) === key) : undefined;
}

export interface NoteLinks {
  resolved: { label: string; note: Note }[];
  unresolved: string[];
}
/** What a note links to: notes that exist (never itself), and titles that don't exist yet. */
export function linksOf(content: string, self: Pick<Note, 'id'>, notes: Note[]): NoteLinks {
  const resolved: NoteLinks['resolved'] = [], unresolved: string[] = [];
  for (const label of extractLinks(content)) {
    const hit = findByTitle(notes, label);
    if (!hit) unresolved.push(label);
    else if (hit.id !== self.id) resolved.push({ label, note: hit });
  }
  return { resolved, unresolved };
}

/** The notes that link to this one, most recently edited first. A note with no title cannot be linked to. */
export function backlinksTo(note: Pick<Note, 'id' | 'title'>, notes: Note[]): Note[] {
  const key = normalizeTitle(note.title);
  if (!key) return [];
  return notes
    .filter((n) => n.id !== note.id && extractLinks(n.content).some((l) => normalizeTitle(l) === key))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** While typing "[[par": the partial text after the last unclosed "[[" before the caret, else null. */
export function linkQueryAt(text: string, caret: number): { query: string; from: number } | null {
  const before = text.slice(0, caret);
  const open = before.lastIndexOf('[[');
  if (open === -1) return null;
  const partial = before.slice(open + 2);
  if (partial.includes(']') || partial.includes('\n') || partial.length > 80) return null;
  return { query: partial.split('|')[0]!, from: open + 2 };
}

/** Notes whose title contains the query (starts-with first), for the "[[" suggestions. */
export function suggestTitles(notes: Pick<Note, 'id' | 'title'>[], query: string, selfId: string, limit = 6): Pick<Note, 'id' | 'title'>[] {
  const q = normalizeTitle(query);
  return notes
    .filter((n) => n.id !== selfId && n.title.trim() && (!q || normalizeTitle(n.title).includes(q)))
    .sort((a, b) => Number(normalizeTitle(b.title).startsWith(q)) - Number(normalizeTitle(a.title).startsWith(q)) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** Complete the link being typed: replaces "[[par" with "[[Parent note]]" and returns the new text and caret. */
export function completeLink(text: string, caret: number, from: number, title: string): { text: string; caret: number } {
  const after = text.slice(caret).replace(/^\]\]/, '');           // an already-typed closing "]]" is not doubled
  const insert = `${title}]]`;
  return { text: text.slice(0, from) + insert + after, caret: from + insert.length };
}
