// The energy curve (synthesis §3.2): a default human curve, learned on the device from 1–5 energy taps and from
// when things actually get finished. Hour resolution, levels 1–5. Drawn as stepped relief, never a line chart.
import type { EnergySample } from '../types';

export type Level = 1 | 2 | 3 | 4 | 5;
/** 24 hourly levels, index = hour of day. */
export type Curve = Level[];

/** A sensible default: low at night, rising after waking, a late-morning peak, an after-lunch dip, a gentle second wind. */
export const DEFAULT_CURVE: Curve = [1, 1, 1, 1, 1, 1, 2, 3, 3, 4, 5, 5, 4, 2, 2, 3, 3, 3, 3, 3, 2, 2, 1, 1];
/** Taps needed before the curve calls itself "learned". */
export const LEARNED_AFTER = 14;

export interface LearnInput {
  /** energy taps (any day): minute of day + level */
  samples: EnergySample[];
  /** minutes of day at which tasks were ticked / lived blocks ended (a weak "you get things done then" signal) */
  completions?: number[];
  prior?: Curve;
}

const clampLevel = (v: number): Level => Math.min(5, Math.max(1, Math.round(v))) as Level;

/** Bayesian-ish blend per hour: the prior counts as 3 taps; each tap counts 1 at its hour and ½ at the neighbours;
 *  completions nudge an hour up by at most +0.6 in proportion to how many of all completions fall there. */
export function learnCurve(i: LearnInput): { curve: Curve; learned: boolean; taps: number } {
  const prior = i.prior ?? DEFAULT_CURVE;
  const sum = prior.map((v) => v * 3);
  const w = prior.map(() => 3);
  for (const s of i.samples) {
    const h = Math.floor((((s.at % 1440) + 1440) % 1440) / 60);
    for (const [dh, wt] of [[0, 1], [-1, 0.5], [1, 0.5]] as const) {
      const k = h + dh;
      if (k < 0 || k > 23) continue;
      sum[k]! += s.level * wt;
      w[k]! += wt;
    }
  }
  const mean = sum.map((v, k) => v / w[k]!);
  const comps = i.completions ?? [];
  if (comps.length >= 5) {
    const per = new Array<number>(24).fill(0);
    for (const c of comps) per[Math.floor((((c % 1440) + 1440) % 1440) / 60)]! += 1;
    const max = Math.max(...per);
    if (max > 0) for (let k = 0; k < 24; k++) mean[k]! += 0.6 * (per[k]! / max);
  }
  return { curve: mean.map(clampLevel), learned: i.samples.length >= LEARNED_AFTER, taps: i.samples.length };
}

export const energyAt = (curve: Curve, minute: number): Level => curve[Math.min(23, Math.max(0, Math.floor(minute / 60)))]!;

/** Mean level over [start, end). */
export function meanEnergy(curve: Curve, start: number, end: number): number {
  if (end <= start) return energyAt(curve, start);
  let s = 0, n = 0;
  for (let m = start; m < end; m += 15) { s += energyAt(curve, m); n++; }
  return s / n;
}

/** Runs of equal level inside [from, to), for drawing the relief. */
export function energySteps(curve: Curve, from = 0, to = 1440): { start: number; end: number; level: Level }[] {
  const out: { start: number; end: number; level: Level }[] = [];
  for (let h = Math.floor(from / 60); h * 60 < to; h++) {
    const s = Math.max(from, h * 60), e = Math.min(to, (h + 1) * 60);
    const lv = curve[Math.min(23, h)]!;
    const last = out[out.length - 1];
    if (last && last.level === lv && last.end === s) last.end = e;
    else out.push({ start: s, end: e, level: lv });
  }
  return out;
}

/** Where to put the "peak" and "dip" labels inside the waking window: the middle of the highest / lowest run. */
export function peakAndDip(curve: Curve, wake: number, sleep: number): { peak: { start: number; end: number; level: Level }; dip: { start: number; end: number; level: Level } | null } {
  const steps = energySteps(curve, wake, sleep);
  let peak = steps[0]!;
  for (const s of steps) if (s.level > peak.level || (s.level === peak.level && s.end - s.start > peak.end - peak.start)) peak = s;
  // the dip is the lowest run AFTER the peak and before the last two hours (the evening wind-down isn't a "dip")
  const cand = steps.filter((s) => s.start >= peak.end && s.end <= sleep - 120);
  let dip: typeof peak | null = null;
  for (const s of cand) if (!dip || s.level < dip.level) dip = s;
  if (dip && dip.level >= peak.level) dip = null;
  return { peak, dip };
}

/** §5.9: a heavy block sitting where learned energy is 1–2. */
export const isLowEnergySlot = (curve: Curve, start: number, end: number): boolean => meanEnergy(curve, start, end) < 2.5;

/** Snap-to-energy (§8.6 step 6): within ±15 minutes of `proposed`, prefer the start whose block has the higher mean
 *  energy, staying inside [gapStart, gapEnd]. Returns the chosen start (on the 15-minute grid). */
export function snapToEnergy(curve: Curve, proposed: number, dur: number, gapStart: number, gapEnd: number): number {
  let best = proposed, bestE = meanEnergy(curve, proposed, proposed + dur);
  for (const d of [-15, 15]) {
    const s = proposed + d;
    if (s < gapStart || s + dur > gapEnd) continue;
    const e = meanEnergy(curve, s, s + dur);
    if (e > bestE + 0.25) { best = s; bestE = e; }
  }
  return best;
}
