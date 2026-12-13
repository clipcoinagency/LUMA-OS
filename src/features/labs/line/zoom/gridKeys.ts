// Keyboard movement inside the Month and Quarter grids (a WAI-ARIA grid with one roving tab stop).
// ←/→ a day, ↑/↓ a week, Home/End the week's ends, PageUp/PageDown a month (Shift: a year). Pure.
import { addDays, addMonths, startOfWeek, type DateKey } from '../../../../lib/util/dates';

export function gridMove(key: string, focus: DateKey, shift = false): DateKey | null {
  switch (key) {
    case 'ArrowLeft': return addDays(focus, -1);
    case 'ArrowRight': return addDays(focus, 1);
    case 'ArrowUp': return addDays(focus, -7);
    case 'ArrowDown': return addDays(focus, 7);
    case 'Home': return startOfWeek(focus, 1);
    case 'End': return addDays(startOfWeek(focus, 1), 6);
    case 'PageUp': return addMonths(focus, shift ? -12 : -1);
    case 'PageDown': return addMonths(focus, shift ? 12 : 1);
    default: return null;
  }
}
