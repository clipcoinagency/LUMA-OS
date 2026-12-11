// Journal prompts: a small, thoughtful set (gratitude, reflection, planning, kindness, the year ahead) plus a
// New-year set that takes over from 20 December to the end of January. Pure and offline — the pick is
// deterministic for a day (same prompt all day, on every device), and "another prompt" steps through the
// pool without repeats until it has shown them all. Years are never hard-coded: {year} is the year being
// planned (next year in December, this year otherwise) and {past} is the one before it. {thisyear} reads
// "this year" — except in December, when the year being planned is next year: then it reads "next year", so a
// prompt is never unclear about which year it means.
import type { DateKey } from '../util/dates';

export type PromptCategory = 'gratitude' | 'reflection' | 'planning' | 'kindness' | 'year-ahead' | 'new-year';
export interface JournalPrompt { id: string; category: PromptCategory; text: string }

/** Where the prompt is shown: the evening "one line about today" box, or a full journal entry. */
export type PromptPlace = 'evening' | 'journal';

export const CATEGORY_LABEL: Record<PromptCategory, string> = {
  gratitude: 'Gratitude', reflection: 'Reflection', planning: 'Planning', kindness: 'Kindness', 'year-ahead': 'The year ahead', 'new-year': 'New year',
};

const RAW: Record<PromptCategory, string[]> = {
  gratitude: [
    'What is one small thing that went right today?',
    'Who made today a little easier, and how?',
    'What did you enjoy today that you nearly missed?',
    'Which ordinary comfort are you glad to have tonight?',
    'What made you smile or laugh today?',
    'What is something your body did for you today?',
    'Which part of your home felt good to be in today?',
    'What did you learn today that you are glad to know?',
    'Who would you like to thank, even if you never say it out loud?',
    'What is one thing you have now that you once hoped for?',
    'What sound, smell or taste stood out today?',
    'What problem turned out smaller than you feared?',
    'Which moment today would you happily live again?',
    'What is a skill you are quietly grateful to have?',
    'What did someone share with you today — time, food, an idea?',
    'Which place outside felt good today, even for a minute?',
    'What is one thing that is easier this month than last?',
    'What are you looking forward to that you have not mentioned to anyone?',
    'Name a tool, app or object that saved you time today.',
    'Who believed in you before you believed in yourself?',
    'What part of your routine are you glad you kept today?',
    'What is something kind you did for yourself today?',
    'What did today give you that yesterday did not?',
    'Which conversation today left you feeling lighter?',
  ],
  reflection: [
    'What took most of your energy today, and was it worth it?',
    'When did you feel most like yourself today?',
    'What would you do differently if you could replay today?',
    'What did you avoid today, and why?',
    'Which feeling visited you most often today?',
    'What is on your mind that you have not written down yet?',
    'What did you say yes to today that you meant?',
    'What did you say yes to today that you wish you had not?',
    'Where did your time go today — and where did you want it to go?',
    'What surprised you about yourself this week?',
    'What is a worry you can put down for tonight?',
    'What did you finish today, however small?',
    'What did you notice about your mood after lunch, or after a walk?',
    'What story are you telling yourself that might not be true?',
    'What would a kinder version of you say about today?',
    'Which habit helped you today, and which one got in the way?',
    'What drained you today, and what refilled you?',
    'What is one thing you understood better today?',
    'Which decision today are you proud of?',
    'What are you holding onto that you could let go of?',
    'If today had a title, what would it be?',
    'What did you need today that you did not get?',
    'What is changing in your life right now, slowly?',
    'What did you notice today when you slowed down?',
    'What question keeps coming back to you lately?',
    'What would make tomorrow ten percent better than today?',
  ],
  planning: [
    'What is the one thing that would make tomorrow a good day?',
    'Which task have you been carrying for too long? What is its next tiny step?',
    'What can you say no to this week?',
    'What does a calm morning look like for you tomorrow?',
    'What are the three things that matter most this week?',
    'What can you prepare tonight so tomorrow starts easier?',
    'Which appointment or deadline needs a little attention soon?',
    'Where could you leave some empty space in your week?',
    'What is one thing you can hand off, automate or drop?',
    'What would you work on if you had a free afternoon?',
    'Who do you need to get back to, and when?',
    'What is the smallest version of the habit you want to build?',
    'What will you do first tomorrow, before anything else?',
    'Which goal needs a fresh plan, not more effort?',
    'What does "enough" look like for this week?',
    'What do you want to be true by the end of this month?',
    'What is coming up that you would like to feel ready for?',
    'Which part of your day would benefit from a routine?',
  ],
  kindness: [
    'Who could use a message from you this week?',
    'How could you make someone’s day a little easier tomorrow?',
    'What is one kind thing you noticed someone do today?',
    'What would you tell a friend who had the day you had?',
    'Who do you miss, and what would you say to them?',
    'What is a compliment you could give tomorrow and mean it?',
    'How did you show patience today — with someone else or with yourself?',
    'Who taught you something this year, and do they know?',
    'What is one way to rest without earning it first?',
    'Which small favour could you offer this week?',
    'What do you forgive yourself for today?',
    'Who helped you this month without being asked?',
    'How can you be gentler with yourself this week?',
    'What does someone close to you need right now?',
    'When did someone listen to you well? How could you do the same?',
    'What good news could you share with someone today?',
  ],
  'year-ahead': [
    'What would make {year} a year you are proud of?',
    'Which three words do you want to describe your {year}?',
    'What is one habit that would quietly change your {year}?',
    'What do you want more of in the months ahead — and less of?',
    'Which relationship do you want to give more time to {thisyear}?',
    'What is something you want to learn before {year} is over?',
    'Where do you want to be living, working or spending time a year from now?',
    'What is a goal for {thisyear} that scares you a little, in a good way?',
    'How do you want to feel on an ordinary Tuesday {thisyear}?',
    'What would you try {thisyear} if you knew no one would judge it?',
    'Which part of your health deserves more care {thisyear}?',
    'What does a good weekend look like for you {thisyear}?',
    'What is one thing you want to stop doing {thisyear}?',
    'What is the first small step toward your biggest wish for {year}?',
    'What will you do {thisyear} just for the joy of it?',
    'Who do you want to become by the end of {year}?',
  ],
  'new-year': [
    'What are you most proud of from {past}?',
    'What did {past} teach you that you want to remember?',
    'What would you like to leave behind in {past}?',
    'Which moment from {past} would you frame and put on the wall?',
    'Who mattered most to you in {past}?',
    'What surprised you most about {past}?',
    'What was harder in {past} than you expected — and how did you get through it?',
    'Which habit or routine carried you through {past}?',
    'What is one word for {year}?',
    'If {year} were a book, what would its first chapter be called?',
    'What do you want your {year} to feel like, more than look like?',
    'What will you make time for in {year} that you did not in {past}?',
    'What is one promise you want to keep to yourself in {year}?',
    'Imagine it is December {year} and it went well. What happened?',
    'Which three goals would make {year} worthwhile — and which one comes first?',
    'What do you want to celebrate at the end of {year}?',
    'What would you tell yourself a year ago, at the start of {past}?',
    'What is one thing from {past} you want to do again in {year}?',
    'Who do you want to thank for {past}?',
    'What will you say no to in {year} so you can say yes to what matters?',
  ],
};

export const PROMPTS: JournalPrompt[] = (Object.keys(RAW) as PromptCategory[]).flatMap((c) => RAW[c].map((text, i) => ({ id: `${c}-${i + 1}`, category: c, text })));

const ymd = (k: DateKey) => k.split('-').map(Number) as [number, number, number];

/** 20 December – 31 January: the New-year prompts take over. */
export function isNewYearSeason(day: DateKey): boolean {
  const [, m, d] = ymd(day);
  return (m === 12 && d >= 20) || m === 1;
}

/** The year being planned (next year in December) and the one being closed. */
export function promptYears(day: DateKey): { year: number; past: number } {
  const [y, m] = ymd(day);
  const year = m === 12 ? y + 1 : y;
  return { year, past: year - 1 };
}

/** Fills {year}, {past} and {thisyear} for this day. */
export function fillPrompt(text: string, day: DateKey): string {
  const { year, past } = promptYears(day);
  const calendarYear = ymd(day)[0];
  return text
    .replace(/\{thisyear\}/g, year === calendarYear ? 'this year' : 'next year')
    .replace(/\{year\}/g, String(year)).replace(/\{past\}/g, String(past));
}

/**
 * The prompts that fit a place on a day. In the New-year season the journal is given the New-year set (and the
 * year-ahead ones); the evening box keeps its questions about today and the New-year set joins them, so a
 * one-line check-in on 28 December can still be about that day.
 */
export function promptPool(day: DateKey, place: PromptPlace = 'journal'): JournalPrompt[] {
  if (isNewYearSeason(day)) return PROMPTS.filter((p) => p.category === 'new-year' || (place === 'journal' ? p.category === 'year-ahead' : ['gratitude', 'reflection', 'kindness'].includes(p.category)));
  const cats: PromptCategory[] = place === 'evening' ? ['gratitude', 'reflection', 'kindness'] : ['gratitude', 'reflection', 'planning', 'kindness', 'year-ahead'];
  return PROMPTS.filter((p) => cats.includes(p.category));
}

/** FNV-1a: a small stable hash, so the pick is the same on every device and every run. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * The prompt for a day. `shuffle` (0, 1, 2 …) is "another prompt": each step gives a different one, and the
 * pool is walked with a stride coprime to its size, so no prompt repeats until all of them have been shown.
 */
export function promptFor(day: DateKey, shuffle = 0, place: PromptPlace = 'journal'): JournalPrompt {
  const pool = promptPool(day, place);
  const n = pool.length;
  const h = hash(`${day}|${place}`);
  let step = 7 + (h % 23);
  while (gcd(step, n) !== 1) step++;
  const i = (h % n + (((shuffle % n) + n) % n) * step) % n;
  const p = pool[i]!;
  return { ...p, text: fillPrompt(p.text, day) };
}
