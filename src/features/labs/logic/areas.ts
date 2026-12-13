// Life areas (map layers): names, letters, and a deterministic guess of an item's area from what Life OS knows.
import type { Area, SourceKind } from '../types';

export const AREA_LABEL: Record<Area, string> = { work: 'Work', body: 'Body', money: 'Money', home: 'Home', mind: 'Mind', buffer: 'Buffer' };
export const AREA_LETTER: Record<Area, string> = { work: 'W', body: 'B', money: '$', home: 'H', mind: 'M', buffer: '' };

/** `#tag` words that name an area (lower case). */
const TAG_AREA: Record<string, Area> = {
  work: 'work', job: 'work', office: 'work', client: 'work', meeting: 'work', career: 'work',
  body: 'body', health: 'body', fitness: 'body', gym: 'body', sport: 'body', run: 'body',
  money: 'money', finance: 'money', bills: 'money', bill: 'money', budget: 'money',
  home: 'home', house: 'home', family: 'home', errand: 'home', errands: 'home', chores: 'home', kids: 'home',
  mind: 'mind', study: 'mind', learn: 'mind', learning: 'mind', reading: 'mind', read: 'mind', journal: 'mind', rest: 'mind',
  buffer: 'buffer', travel: 'buffer', commute: 'buffer',
};

/** Area named by a tag (with or without '#'), or null. */
export function areaFromTag(tag: string): Area | null {
  return TAG_AREA[tag.replace(/^#/, '').toLowerCase()] ?? null;
}

const WORDS: [RegExp, Area][] = [
  [/\b(commute|travel|drive to|train to|flight|buffer|transit)\b/i, 'buffer'],
  [/\b(gym|run|running|walk|yoga|swim|workout|stretch|physio|doctor|dentist|gp|sleep|cycle|cycling|climb|climbing|pilates|lift|push day|pull day|leg day|meditat\w*)\b/i, 'body'],
  [/\b(rent|bill|bills|pay|payday|budget|bank|tax|taxes|invoice|isa|savings|mortgage|insurance|subscription|refund|expenses?)\b/i, 'money'],
  [/\b(clean|laundry|groceries|grocery|cook|cooking|dinner|lunch|breakfast|home|house|garden|kids|family|mum|mom|dad|parcel|post office|shopping|chores|tidy|dishes|plumber|boiler|landlord)\b/i, 'home'],
  [/\b(read|reading|journal|study|learn|lesson|course|spanish|french|german|chapter|book|write|writing|reflect|plan the week|review)\b/i, 'mind'],
  [/\b(meeting|standup|stand-up|1:1|one-on-one|client|deck|report|email|inbox|deadline|project|presentation|call with|sync|review prep|okrs?|sprint|deploy|code)\b/i, 'work'],
];

/** Deterministic guess, in this order: explicit tag → source kind → title words → 'work'. */
export function inferArea(i: { title: string; sourceKind?: SourceKind; tags?: string[]; eventKind?: string | null }): Area {
  for (const t of i.tags ?? []) { const a = areaFromTag(t); if (a) return a; }
  switch (i.sourceKind) {
    case 'workout': return 'body';
    case 'bill': case 'payday': return 'money';
    case 'journal': case 'note': return 'mind';
    case 'focus': return 'work';
    default: break;
  }
  if (i.eventKind === 'meeting' || i.eventKind === 'deadline') return 'work';
  if (i.eventKind === 'exam') return 'mind';
  for (const [re, a] of WORDS) if (re.test(i.title)) return a;
  if (i.sourceKind === 'habit' || i.sourceKind === 'routine') return 'body';
  return 'work';
}

/** "Heavy" work (§5.9 low-energy note): ≥ 60 minutes of Work or Mind. */
export const isHeavy = (area: Area, durMin: number): boolean => durMin >= 60 && (area === 'work' || area === 'mind');
