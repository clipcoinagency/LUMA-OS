// Money forecast: "how much can I spend today?" and "where is this month heading?" — from the user's OWN records only.
//   safe to spend = (income so far − spent − saved − bills still to come this month) ÷ days left, including today.
// Honest by construction: with no income recorded this month there is no "safe" figure (it says so instead of guessing),
// and the month-end projection needs a few days of real spending before it will show.
import { daysInMonth, endOfMonth, startOfMonth, type DateKey } from '../util/dates';
import type { Bill, Transaction } from '../db/schema';
import { nextOccurrence } from './bills';

export interface ForecastInput {
  day: DateKey;
  currency: string;
  txns: Transaction[];             // this month's transactions (any currency; other currencies are ignored)
  bills: Pick<Bill, 'amountMinor' | 'currency' | 'cadence' | 'anchor' | 'nextDue' | 'paused'>[];
}
export interface Forecast {
  daysInMonth: number;
  dayOfMonth: number;
  daysLeft: number;                // including today
  incomeMinor: number; expenseMinor: number; savingMinor: number;
  spentTodayMinor: number;
  billsAheadMinor: number;         // unpaid bills falling due from today to the end of the month
  /** what is left to spend this month after bills (null when no income has been recorded) */
  availableMinor: number | null;
  safeDailyMinor: number | null;   // available ÷ days left (never below 0)
  todayLeftMinor: number | null;   // safe daily − spent today (negative = over)
  paceProjectionMinor: number | null; // month-end spending at the current daily pace
  paceStatus: 'under' | 'on' | 'over' | null;
  /** cumulative spending by day, from the 1st to `day` */
  cumulative: number[];
  /** straight-line "safe zone" ceiling per day (total spendable ÷ days in month × day); null without a safe figure */
  safeLine: number[] | null;
}

const MIN_DAYS_FOR_PACE = 5, MIN_TXNS_FOR_PACE = 3;

/** The bills still to pay from `from` to the end of the month. An overdue bill counts once (not once per missed cycle);
 *  a weekly bill counts each time it falls due. */
export function billsDueBetween(bills: ForecastInput['bills'], currency: string, from: DateKey, to: DateKey): number {
  let total = 0;
  for (const b of bills) {
    if (b.paused || b.currency !== currency || !Number.isSafeInteger(b.amountMinor) || b.amountMinor <= 0) continue;
    let due = b.nextDue;
    if (due < from) { total += b.amountMinor; for (let g = 0; g < 400 && due < from; g++) due = nextOccurrence(b, due); }
    for (let g = 0; g < 70 && due <= to; g++) { total += b.amountMinor; due = nextOccurrence(b, due); }
  }
  return total;
}

export function buildForecast(i: ForecastInput): Forecast {
  const first = startOfMonth(i.day), last = endOfMonth(i.day);
  const dim = daysInMonth(Number(i.day.slice(0, 4)), Number(i.day.slice(5, 7)) - 1);
  const dom = Number(i.day.slice(8, 10));
  const daysLeft = dim - dom + 1;
  let income = 0, expense = 0, saving = 0, today = 0, expenseCount = 0;
  const perDay = new Array<number>(dim).fill(0);
  for (const t of i.txns) {
    if (t.currency !== i.currency || t.date < first || t.date > last || !Number.isSafeInteger(t.amountMinor) || t.amountMinor < 0) continue;
    if (t.type === 'income') income += t.amountMinor;
    else if (t.type === 'saving') saving += t.amountMinor;
    else { expense += t.amountMinor; expenseCount++; perDay[Number(t.date.slice(8, 10)) - 1]! += t.amountMinor; if (t.date === i.day) today += t.amountMinor; }
  }
  const billsAhead = billsDueBetween(i.bills, i.currency, i.day, last);
  const cumulative: number[] = [];
  let run = 0;
  for (let d = 0; d < dom; d++) { run += perDay[d]!; cumulative.push(run); }

  const available = income > 0 ? income - expense - saving - billsAhead : null;
  const safeDaily = available === null ? null : Math.max(0, Math.floor(available / daysLeft));
  const todayLeft = safeDaily === null ? null : safeDaily - today;
  const enough = dom >= MIN_DAYS_FOR_PACE && expenseCount >= MIN_TXNS_FOR_PACE;
  const pace = enough ? Math.round((expense / dom) * dim) : null;
  // total spendable this month = what is already spent + what is still available (bills excluded: they are accounted for)
  const spendable = available === null ? null : expense + Math.max(0, available);
  const status = pace === null || spendable === null ? null : pace > spendable * 1.05 ? 'over' : pace < spendable * 0.85 ? 'under' : 'on';
  const safeLine = spendable === null ? null : Array.from({ length: dim }, (_, d) => Math.round((spendable * (d + 1)) / dim));
  return { daysInMonth: dim, dayOfMonth: dom, daysLeft, incomeMinor: income, expenseMinor: expense, savingMinor: saving, spentTodayMinor: today, billsAheadMinor: billsAhead, availableMinor: available, safeDailyMinor: safeDaily, todayLeftMinor: todayLeft, paceProjectionMinor: pace, paceStatus: status, cumulative, safeLine };
}

