// "Today in one line" (§5.4): one honest sentence written from templates — never AI. The first matching template
// wins; a money clause is appended when a bill or payday is within two days. Returns the bold lead phrase and the rest
// separately so the view can set the lead in 600.
import type { LifeStatus } from '../types';
import { fmtDur, fmtMoney, hm } from './time';
import { STATUS_LABEL } from './status';

export interface HeadlineInput {
  weekday: string;                 // "Tuesday"
  plannedMin: number;
  capacityMin: number;
  overMin: number;
  freeMin: number;
  status: LifeStatus;
  fixedCount: number;
  /** what Reflow would do (the same preview the popover shows): items moved later today, items spilled to another
   *  day (and that day, "Fri", when they all land on one), items sent back to the Shelf */
  reflowMoved?: number;
  reflowSpill?: number;
  reflowTo?: string | null;
  reflowShelf?: number;
  /** first fixed item's start (rest day template) */
  firstFixed?: number | null;
  restDay?: boolean;
  shelfFitCount?: number;
  /** how many dated things Meridian found in total (blank-sheet template below 20) */
  datedCount?: number;
  money?: {
    /** the next bill within 2 days */
    bill?: { name: string; amountMinor: number; when: string } | null;
    /** what's clear after it until payday */
    clearMinor?: number | null;
    payday?: { when: string; amountMinor: number } | null;
    currency: string;
  } | null;
}

export interface Headline { lead: string; rest: string; template: 'blank' | 'over' | 'gentle' | 'full' | 'light' | 'rest' | 'steady' }

function moneyClause(m: HeadlineInput['money']): string {
  if (!m) return '';
  if (m.bill) {
    const amt = fmtMoney(m.bill.amountMinor, m.currency);
    const clear = m.clearMinor != null ? `, and after it you're ${fmtMoney(Math.max(0, m.clearMinor), m.currency)} clear${m.payday ? ' until payday' : ''}` : '';
    return ` ${capFirst(m.bill.name)} (${amt}) leaves ${m.bill.when}${clear}.`;
  }
  if (m.payday) return ` Payday ${m.payday.when}: +${fmtMoney(m.payday.amountMinor, m.currency)}.`;
  return '';
}

const capFirst = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export function headline(i: HeadlineInput): Headline {
  const money = moneyClause(i.money);
  const planned = fmtDur(i.plannedMin), open = fmtDur(i.capacityMin);
  if (i.datedCount !== undefined && i.datedCount < 20) {
    return { template: 'blank', lead: 'A blank sheet.', rest: ` Meridian fills itself from Life OS; you have ${i.datedCount} dated ${i.datedCount === 1 ? 'thing' : 'things'} so far.` };
  }
  if (i.overMin > 0) {
    const parts: string[] = [];
    if (i.reflowMoved) parts.push(`moves ${i.reflowMoved} later`);
    if (i.reflowSpill) parts.push(`spills ${i.reflowSpill} to ${i.reflowTo ?? 'later days'}`);
    if (i.reflowShelf) parts.push(`sends ${i.reflowShelf} back to the Shelf`);
    const reflow = parts.length ? ` Reflow ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}.` : '';
    return { template: 'over', lead: `Over by ${fmtDur(i.overMin)}:`, rest: ` ${planned} planned in ${open} of open time.${reflow}${money}` };
  }
  if (i.status === 'sick' || i.status === 'low') {
    const k = i.fixedCount;
    return { template: 'gentle', lead: `A gentle ${i.weekday}:`, rest: ` capacity is ${open} while you're ${STATUS_LABEL[i.status].toLowerCase()}. ${k === 0 ? 'Nothing is fixed' : `${k} ${k === 1 ? 'thing is' : 'things are'} fixed`}; the rest can wait.${money}` };
  }
  if (i.restDay) {
    const first = i.firstFixed != null ? ` Nothing fixed until ${hm(i.firstFixed)}.` : ' Nothing fixed today.';
    return { template: 'rest', lead: `${i.weekday}, rest day.`, rest: `${first}${money}` };
  }
  const fit = i.capacityMin > 0 ? i.plannedMin / i.capacityMin : 0;
  if (fit >= 0.8) return { template: 'full', lead: `A full ${i.weekday}:`, rest: ` ${planned} planned in ${open} of open time.${money}` };
  if (fit < 0.5) {
    const n = i.shelfFitCount ?? 0;
    const shelf = n > 0 ? ` ${n} Shelf ${n === 1 ? 'item fits' : 'items fit'} today.` : '';
    return { template: 'light', lead: `A light ${i.weekday}:`, rest: ` ${fmtDur(i.freeMin)} free.${shelf}${money}` };
  }
  return { template: 'steady', lead: `A steady ${i.weekday}:`, rest: ` ${planned} planned in ${open}, ${fmtDur(i.freeMin)} to spare.${money}` };
}

/** Close masthead (§5.26): "You kept 82% of the plan." + the biggest change. */
export function closeHeadline(keptPct: number | null, biggest: string | null): Headline {
  if (keptPct === null) return { template: 'steady', lead: 'No plan was set today.', rest: biggest ? ` ${biggest}` : ' Here is what you lived.' };
  return { template: 'steady', lead: `You kept ${keptPct}% of the plan.`, rest: biggest ? ` ${biggest}` : '' };
}
