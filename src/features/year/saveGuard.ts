// Overlapping saves of the year plan: only the newest save may write its result back into the screen, and while any
// save is still in flight a reload from the database must not replace what is on screen (it could be the older version).
export interface SaveGuard {
  /** a save starts: returns its ticket */
  begin(): number;
  /** a save finished (or failed): true when it was the newest, so its result may be shown */
  end(ticket: number): boolean;
  /** true while at least one save has not finished */
  readonly busy: boolean;
}

export function createSaveGuard(): SaveGuard {
  let seq = 0, inflight = 0;
  return {
    begin() { inflight++; return ++seq; },
    end(ticket) { inflight = Math.max(0, inflight - 1); return ticket === seq; },
    get busy() { return inflight > 0; },
  };
}
