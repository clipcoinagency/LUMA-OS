import { describe, expect, it } from 'vitest';
import { PROMPTS, fillPrompt, isNewYearSeason, promptFor, promptPool, promptYears } from '../../src/lib/domain/prompts';

describe('journal prompts', () => {
  it('has about 120 unique prompts across every category, no emoji', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(110);
    expect(new Set(PROMPTS.map((p) => p.id)).size).toBe(PROMPTS.length);
    expect(new Set(PROMPTS.map((p) => p.text)).size).toBe(PROMPTS.length);
    for (const c of ['gratitude', 'reflection', 'planning', 'kindness', 'year-ahead', 'new-year']) expect(PROMPTS.filter((p) => p.category === c).length).toBeGreaterThanOrEqual(12);
    for (const p of PROMPTS) {
      expect(p.text).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(p.text.length).toBeLessThan(110);
    }
  });

  it('is the same prompt all day, and usually different the next day', () => {
    expect(promptFor('2027-03-04').id).toBe(promptFor('2027-03-04').id);
    const week = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06', '2027-03-07'].map((d) => promptFor(d).id);
    expect(new Set(week).size).toBeGreaterThanOrEqual(5);
  });

  it('"another prompt" never repeats until the whole pool has been shown', () => {
    for (const [day, place] of [['2027-05-11', 'journal'], ['2027-05-11', 'evening'], ['2026-12-28', 'journal'], ['2027-01-09', 'evening']] as const) {
      const n = promptPool(day, place).length;
      const seen = new Set(Array.from({ length: n }, (_, i) => promptFor(day, i, place).id));
      expect(seen.size).toBe(n);
      expect(promptFor(day, n, place).id).toBe(promptFor(day, 0, place).id);
    }
  });

  it('the evening box only offers gratitude, reflection and kindness', () => {
    expect(new Set(promptPool('2027-06-15', 'evening').map((p) => p.category))).toEqual(new Set(['gratitude', 'reflection', 'kindness']));
    expect(promptPool('2027-06-15', 'journal').some((p) => p.category === 'new-year')).toBe(false);
  });

  it('the New-year set takes over from 20 December to the end of January', () => {
    expect(isNewYearSeason('2026-12-19')).toBe(false);
    expect(isNewYearSeason('2026-12-20')).toBe(true);
    expect(isNewYearSeason('2027-01-31')).toBe(true);
    expect(isNewYearSeason('2027-02-01')).toBe(false);
    expect(promptPool('2026-12-24', 'journal').every((p) => p.category === 'new-year' || p.category === 'year-ahead')).toBe(true);
    expect(promptPool('2027-01-05', 'journal').every((p) => p.category === 'new-year' || p.category === 'year-ahead')).toBe(true);
  });

  it('the evening box still offers questions about today in the New-year season', () => {
    for (const day of ['2026-12-20', '2026-12-28', '2027-01-15'] as const) {
      const cats = new Set(promptPool(day, 'evening').map((p) => p.category));
      expect(cats).toEqual(new Set(['new-year', 'gratitude', 'reflection', 'kindness']));
    }
    // and the day-level ones really are picked on some days
    const picked = new Set(Array.from({ length: 31 }, (_, i) => promptFor(`2026-12-${String(i + 1).padStart(2, '0')}`, 0, 'evening').category));
    expect(picked.has('gratitude') || picked.has('reflection') || picked.has('kindness')).toBe(true);
    expect(promptPool('2027-02-01', 'evening').some((p) => p.category === 'new-year')).toBe(false);
  });

  it('"this year" never points at the wrong year in December', () => {
    const yearAhead = PROMPTS.filter((p) => p.category === 'year-ahead' && p.text.includes('{thisyear}'));
    expect(yearAhead.length).toBeGreaterThanOrEqual(6);
    const t = yearAhead[0]!.text;
    expect(fillPrompt(t, '2027-03-04')).toContain('this year');
    expect(fillPrompt(t, '2027-01-04')).toContain('this year');
    expect(fillPrompt(t, '2026-12-05')).toContain('next year');
    expect(fillPrompt(t, '2026-12-05')).not.toContain('this year');
    // no year-ahead prompt says "this year" literally: it all goes through the token
    expect(PROMPTS.filter((p) => p.category === 'year-ahead').every((p) => !/this year/.test(p.text))).toBe(true);
    for (let i = 0; i < 16; i++) { const x = promptFor('2026-12-05', i, 'journal').text; expect(x).not.toMatch(/[{}]/); if (x.includes('next year')) expect(x).not.toMatch(/this year/); }
  });

  it('fills the years from the date, never hard-coded', () => {
    expect(promptYears('2026-12-24')).toEqual({ year: 2027, past: 2026 });
    expect(promptYears('2027-01-03')).toEqual({ year: 2027, past: 2026 });
    expect(promptYears('2027-12-28')).toEqual({ year: 2028, past: 2027 });
    expect(fillPrompt('One word for {year}, after {past}?', '2027-12-28')).toBe('One word for 2028, after 2027?');
    for (let i = 0; i < 40; i++) expect(promptFor('2026-12-24', i).text).not.toMatch(/[{}]/);
  });
});
