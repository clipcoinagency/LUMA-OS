import { describe, expect, it } from 'vitest';
import { backlinksTo, completeLink, extractLinks, findByTitle, linkQueryAt, linksOf, normalizeTitle, suggestTitles } from '../../src/lib/domain/notelinks';
import type { Note } from '../../src/lib/db/schema';
import type { DateKey } from '../../src/lib/util/dates';

const note = (id: string, title: string, content = '', updatedAt = '2026-11-01T00:00:00Z'): Note => ({ id, title, content, date: '2026-11-01' as DateKey, pinned: false, tags: [], kind: 'note', mood: null, projectId: null, createdAt: updatedAt, updatedAt });

describe('note links: parsing', () => {
  it('finds each linked title once, in order, ignoring aliases, spacing and case', () => {
    expect(extractLinks('See [[Trip ideas]] and [[ trip   IDEAS ]] then [[Budget|the budget]] and [[Packing list]].')).toEqual(['Trip ideas', 'Budget', 'Packing list']);
  });
  it('ignores empty, unclosed and multi-line links', () => {
    expect(extractLinks('[[]] [[   ]] [[unclosed and [[a\nb]] plain [text]')).toEqual([]);
    expect(extractLinks('no links here')).toEqual([]);
  });
  it('normalises titles', () => { expect(normalizeTitle('  Hello   World ')).toBe('hello world'); });
});

describe('note links: resolving', () => {
  const notes = [note('a', 'Trip ideas'), note('b', 'Budget'), note('c', 'Packing list', 'Bring [[trip ideas]] and [[Passport]]', '2026-11-05T00:00:00Z'), note('d', 'Journal of the trip', 'Wrote up [[Trip Ideas]]', '2026-11-09T00:00:00Z')];
  it('finds a note by title, ignoring case', () => {
    expect(findByTitle(notes, 'TRIP IDEAS')?.id).toBe('a');
    expect(findByTitle(notes, 'missing')).toBeUndefined();
    expect(findByTitle(notes, '   ')).toBeUndefined();
  });
  it('splits a note’s links into existing notes and ones still to be written', () => {
    const l = linksOf(notes[2]!.content, notes[2]!, notes);
    expect(l.resolved.map((r) => r.note.id)).toEqual(['a']);
    expect(l.unresolved).toEqual(['Passport']);
  });
  it('never links a note to itself', () => {
    const self = note('s', 'Self', 'I am [[Self]]');
    expect(linksOf(self.content, self, [self]).resolved).toEqual([]);
  });
  it('lists the notes that link here, newest edit first, and none for an untitled note', () => {
    expect(backlinksTo(notes[0]!, notes).map((n) => n.id)).toEqual(['d', 'c']);
    expect(backlinksTo(notes[1]!, notes)).toEqual([]);
    expect(backlinksTo(note('x', '  '), notes)).toEqual([]);
  });
});

describe('note links: typing "[["', () => {
  it('sees the partial title being typed, and nothing once it is closed', () => {
    expect(linkQueryAt('hello [[par', 11)).toEqual({ query: 'par', from: 8 });
    expect(linkQueryAt('hello [[', 8)).toEqual({ query: '', from: 8 });
    expect(linkQueryAt('hello [[par]] more', 18)).toBeNull();
    expect(linkQueryAt('plain text', 5)).toBeNull();
    expect(linkQueryAt('[[a\nb', 5)).toBeNull();
  });
  it('suggests matching titles, starts-with first, never the note itself', () => {
    const ns = [note('1', 'Parent note'), note('2', 'Apartment'), note('3', 'Park run'), note('4', 'Unrelated'), note('5', 'Par')];
    expect(suggestTitles(ns, 'par', '5').map((n) => n.title)).toEqual(['Parent note', 'Park run', 'Apartment']);
    expect(suggestTitles(ns, '', '1', 2)).toHaveLength(2);
  });
  it('completes the link in place without doubling a closing bracket', () => {
    expect(completeLink('hello [[par and more', 11, 8, 'Parent note')).toEqual({ text: 'hello [[Parent note]] and more', caret: 21 });
    expect(completeLink('x [[par]] y', 7, 4, 'Parent')).toEqual({ text: 'x [[Parent]] y', caret: 12 });
  });
});
