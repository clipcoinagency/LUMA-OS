// Free gaps inside the waking window (§5.10) and which Shelf items fit them (§5.14 "Fits today").
import type { Area } from '../types';
import { isHeavy } from './areas';
import { meanEnergy, type Curve } from './energy';
import { mergeSpans, snapUp } from './time';

export interface Gap { start: number; end: number; min: number }

export interface GapInput {
  busy: { start: number | null; end: number | null; allDay?: boolean; skipped?: boolean }[];
  wake: number;
  sleep: number;
  /** don't offer time before this (now, for today) */
  from?: number | null;
  /** minimum gap length worth showing (default 30) */
  minGap?: number;
}

/** Gaps ≥ minGap between busy items, inside [max(wake, from↑15), sleep). Buffers count as busy. */
export function freeGaps(i: GapInput): Gap[] {
  const minGap = i.minGap ?? 30;
  const lo = Math.max(i.wake, i.from != null ? snapUp(i.from) : i.wake);
  const busy = mergeSpans(i.busy.filter((b) => !b.allDay && !b.skipped && b.start !== null && b.end !== null).map((b) => ({ start: b.start!, end: b.end! })));
  const out: Gap[] = [];
  let cur = lo;
  for (const b of busy) {
    if (b.end <= cur) continue;
    if (b.start >= i.sleep) break;
    if (b.start > cur && b.start - cur >= minGap) out.push({ start: cur, end: Math.min(b.start, i.sleep), min: Math.min(b.start, i.sleep) - cur });
    cur = Math.max(cur, b.end);
  }
  if (i.sleep - cur >= minGap) out.push({ start: cur, end: i.sleep, min: i.sleep - cur });
  return out.filter((g) => g.min >= minGap);
}

export interface FitCandidate { id: string; durationMin: number | null; area: Area }
export interface FitResult<T extends FitCandidate> { item: T; dur: number; gap: Gap | null; energy: number }

/** Items that fit `gap` (a missing duration counts as 30m), best energy match first: heavy items prefer high energy,
 *  light items don't mind; ties keep the input order. */
export function fitsIn<T extends FitCandidate>(gap: Gap, items: T[], curve: Curve, defaultMin = 30): FitResult<T>[] {
  const out: (FitResult<T> & { idx: number; score: number })[] = [];
  items.forEach((item, idx) => {
    const dur = item.durationMin ?? defaultMin;
    if (dur > gap.min) return;
    const e = meanEnergy(curve, gap.start, gap.start + dur);
    const score = isHeavy(item.area, dur) ? e : 3 - Math.abs(e - 3) / 2;
    out.push({ item, dur, gap, energy: e, idx, score });
  });
  return out.sort((a, b) => b.score - a.score || a.idx - b.idx).map(({ item, dur, gap: g, energy }) => ({ item, dur, gap: g, energy }));
}

/** For every item: the first gap today it fits in (or null). Drives the "Fits today" sort and "no gap" label. */
export function fitsToday<T extends FitCandidate>(gaps: Gap[], items: T[], defaultMin = 30): Map<string, Gap | null> {
  const m = new Map<string, Gap | null>();
  for (const it of items) {
    const dur = it.durationMin ?? defaultMin;
    m.set(it.id, gaps.find((g) => g.min >= dur) ?? null);
  }
  return m;
}

/** First slot of `dur` minutes in today's gaps (keyboard placement, §8.7). */
export function firstSlot(gaps: Gap[], dur: number): { start: number; end: number } | null {
  const g = gaps.find((x) => x.min >= dur);
  return g ? { start: g.start, end: g.start + dur } : null;
}
