// Typing a time by hand: "23:46", "2346", "9.07", "9:07 pm", "9pm", "930", "12am" → "HH:MM" (24-hour) or null.
// Strict about what it accepts: anything that isn't clearly a time returns null, so a typo never becomes a wrong time.

export function parseTypedTime(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?(am|pm|a|p)?$/.exec(s) ?? /^(\d{3,4})(am|pm|a|p)?$/.exec(s);
  if (!m) return null;
  let h: number, min: number, ap: string | undefined;
  if (m.length === 3 && /^\d{3,4}$/.test(m[1]!)) {
    // "930" / "2346": the last two digits are the minutes
    const d = m[1]!;
    h = Number(d.slice(0, d.length - 2)); min = Number(d.slice(-2)); ap = m[2];
  } else {
    h = Number(m[1]); min = m[2] === undefined ? 0 : Number(m[2]); ap = m[3];
  }
  if (!Number.isInteger(h) || !Number.isInteger(min) || min < 0 || min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    const pm = ap.startsWith('p');
    h = (h % 12) + (pm ? 12 : 0);
  } else if (h > 23) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
