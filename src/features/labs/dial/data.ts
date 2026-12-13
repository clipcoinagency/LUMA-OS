// What the Day Dial draws, from the day model (pure). Outer ring = the plan (the frozen snapshot when one exists,
// otherwise the day's planned positions); inner ring = what was lived; sleep from Rhythm (wake this morning, bed tonight).
import type { DayModel } from '../logic/day';
import type { PlanSnapshot } from '../types';
import { cleanSegs, type DialSeg } from './geometry';

export interface DialData {
  plan: DialSeg[];
  lived: DialSeg[];
  sleep: DialSeg[];
  plannedMin: number;
  livedMin: number;
}

export function dialData(d: DayModel, snapshot: PlanSnapshot | null, sleep: { wake: number | null; bed: number | null }, nowMin: number): DialData {
  const style = (area: string, flexible: boolean): DialSeg['style'] => (area === 'buffer' ? 'buffer' : flexible ? 'flexible' : 'fixed');
  const plan: DialSeg[] = snapshot && snapshot.items.length
    ? snapshot.items.map((p) => ({ start: p.start, end: p.end, area: p.area, style: style(p.area, p.flexible) }))
    : d.blocks.filter((b) => b.state !== 'skipped').map((b) => ({ start: b.item.start!, end: b.item.end!, area: b.item.area, style: style(b.item.area, b.item.flexible) }));
  const now = d.isToday ? nowMin : d.isPast ? Infinity : -Infinity;
  const lived: DialSeg[] = [];
  for (const b of d.blocks) {
    if (b.lived) lived.push({ start: b.lived.start, end: b.lived.end, area: b.item.area });
    else if (b.state === 'lived') lived.push({ start: b.start, end: b.end, area: b.item.area });
    else if (b.state === 'buffer' && b.end <= now) lived.push({ start: b.start, end: b.end, area: 'buffer', style: 'buffer' });
  }
  for (const u of d.unplanned) lived.push({ start: u.start, end: u.end ?? (d.isToday ? nowMin : u.start), area: u.area });
  const sl: DialSeg[] = [];
  if (sleep.wake != null && sleep.wake > 0 && sleep.wake < 720) sl.push({ start: 0, end: sleep.wake, area: 'sleep' });
  if (sleep.bed != null && sleep.bed > 720 && sleep.bed < 1440 && !(d.isToday && sleep.bed > nowMin)) sl.push({ start: sleep.bed, end: 1440, area: 'sleep' });
  return { plan: cleanSegs(plan), lived: cleanSegs(lived), sleep: sl, plannedMin: d.capacity.plannedMin, livedMin: d.capacity.livedMin };
}
