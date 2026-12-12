// The Day crystal (pure): every finished block of the day pours its colour into a clear glass prism. This module
// turns today's finished slabs into layers (bottom-up, in the order they were finished), the "NN% poured" figure,
// the legend's top four colours with their durations, and the wavy liquid surface the prism draws.
import type { Slab } from './ribbon';

export interface CrystalLayer { color: string; frac: number }
export interface PourGroup { key: string; label: string; color: string; minutes: number; first: number }

/** A day with less than this planned still needs this much done to fill the crystal (25 min of focus ≠ 100%). */
export const MIN_DAY_MIN = 60;

const dur = (s: Pick<Slab, 'start' | 'end'>) => Math.max(0, s.end - s.start);

/**
 * Finished slabs grouped by colour, in the order each colour was first poured. The label is the slab's own title
 * when a colour has one block, the colour family ("Work", "Move") when it has several.
 */
export function pourGroups(done: Pick<Slab, 'title' | 'color' | 'group' | 'start' | 'end'>[]): PourGroup[] {
  const by = new Map<string, { titles: string[]; group: string; minutes: number; first: number }>();
  for (const s of [...done].sort((a, b) => a.end - b.end)) {
    const g = by.get(s.color) ?? { titles: [], group: s.group, minutes: 0, first: s.end };
    if (!g.titles.includes(s.title)) g.titles.push(s.title);
    g.minutes += dur(s);
    by.set(s.color, g);
  }
  return [...by.entries()].map(([color, g]) => ({ key: color, color, minutes: g.minutes, first: g.first, label: g.titles.length === 1 ? g.titles[0]! : g.group }))
    .sort((a, b) => a.first - b.first);
}

/** How full the crystal is: done ÷ (done + still planned), with a one-hour floor; 0 … 1. */
export function pouredFraction(doneMin: number, remainingMin: number): number {
  const total = Math.max(MIN_DAY_MIN, doneMin + remainingMin);
  return total > 0 ? Math.max(0, Math.min(1, doneMin / total)) : 0;
}

export interface DayCrystal { layers: CrystalLayer[]; poured: number; legend: PourGroup[]; doneMin: number; remainingMin: number }

/** Everything the crystal and its caption need, from today's slabs split by state. */
export function dayCrystal(done: Pick<Slab, 'title' | 'color' | 'group' | 'start' | 'end'>[], remaining: Pick<Slab, 'start' | 'end'>[], now?: number): DayCrystal {
  const groups = pourGroups(done);
  const doneMin = groups.reduce((n, g) => n + g.minutes, 0);
  // what is left of a block that is running counts as remaining, not the whole block
  const remainingMin = remaining.reduce((n, s) => n + (now !== undefined && s.start < now ? Math.max(0, s.end - now) : dur(s)), 0);
  const poured = pouredFraction(doneMin, remainingMin);
  const layers = doneMin > 0 ? groups.map((g) => ({ color: g.color, frac: (g.minutes / doneMin) * poured })) : [];
  const legend = [...groups].sort((a, b) => b.minutes - a.minutes).slice(0, 4);
  return { layers, poured, legend, doneMin, remainingMin };
}

/** "3h 36m" · "1h" · "45m" — the legend's durations. */
export function durLabel(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
}

/**
 * An SVG path for a liquid surface at height `y`: a sine of `period` with a softer second harmonic, drawn from
 * x0 to x1 and closed down to `bottom`. The wave repeats every `period` px, so shifting it by one period is
 * seamless (that is how the surface wobbles without re-drawing).
 */
export function wavePath(y: number, amp: number, period: number, phase: number, x0: number, x1: number, bottom: number, step = 3): string {
  let d = '';
  for (let x = x0; x <= x1 + 0.001; x += step) {
    const a = ((x - x0) / period) * Math.PI * 2 + phase;
    const yy = y + amp * Math.sin(a) + amp * 0.35 * Math.sin(a * 2 + 1.3);
    d += `${d ? ' L' : 'M'}${x.toFixed(1)} ${yy.toFixed(2)}`;
  }
  return `${d} L${x1.toFixed(1)} ${bottom} L${x0.toFixed(1)} ${bottom}Z`;
}

/** The open line of the same surface (for the bright meniscus stroke). */
export function waveLine(y: number, amp: number, period: number, phase: number, x0: number, x1: number, step = 3): string {
  const p = wavePath(y, amp, period, phase, x0, x1, 0, step);
  return p.slice(0, p.lastIndexOf(' L', p.lastIndexOf(' L') - 1));
}

/** Layers as cumulative tops: [{color, from, to}] bottom-up in 0..1, clamped so the sum never passes 1. */
export function stack(layers: CrystalLayer[]): { color: string; from: number; to: number }[] {
  let acc = 0;
  const out: { color: string; from: number; to: number }[] = [];
  for (const l of layers) {
    const f = Math.max(0, Math.min(1 - acc, l.frac));
    if (f <= 0) continue;
    out.push({ color: l.color, from: acc, to: acc + f });
    acc += f;
  }
  return out;
}
