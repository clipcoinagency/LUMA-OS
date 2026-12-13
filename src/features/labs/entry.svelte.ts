// Entry and exit (architecture §5). This is the ONLY Meridian module the Life OS shell imports (AppShell, the command
// palette and Settings use it for the four entry points), so it stays tiny. On import it adds one passive hashchange
// listener that remembers the Life OS page a #/labs visit came from (typed URL, Back/Forward, any link).
//  - Entry points call openLabs() (or rememberLabsReturn() + a plain #/labs link) so "Exit to Life OS" can return to the
//    page the user came from. Falls back to #/ (Home). Esc never exits Meridian; the Exit button or Ctrl Shift L does.
//  - The optional desktop sidebar link is off by default; Settings → "Meridian · preview" → "Show in sidebar" turns it
//    on. Stored in localStorage under lifeos.labs.* (not in Settings, so never in backups).
const RETURN_KEY = 'lifeos.labs.from';
/** localStorage flag behind the optional desktop sidebar link ('1' = shown). */
export const SIDEBAR_KEY = 'lifeos.labs.sidebar';

function readSidebar(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
}

class LabsEntry {
  /** Show the "Meridian · preview" link under Settings in the desktop sidebar. Reactive (AppShell reads it). */
  sidebar = $state(readSidebar());

  setSidebar(on: boolean): void {
    this.sidebar = on;
    try { if (on) localStorage.setItem(SIDEBAR_KEY, '1'); else localStorage.removeItem(SIDEBAR_KEY); } catch { /* storage off */ }
  }
}
export const labsEntry = new LabsEntry();

/** Remember where the user is (call from an entry point's click handler, before navigating). */
export function rememberLabsReturn(hash: string = typeof location !== 'undefined' ? location.hash : ''): void {
  try {
    if (hash && hash.startsWith('#/') && !hash.startsWith('#/labs')) sessionStorage.setItem(RETURN_KEY, hash);
    else if (!hash || hash === '#' || hash === '#/') sessionStorage.removeItem(RETURN_KEY);
  } catch { /* storage off */ }
}

/** hashchange: entering #/labs from a Life OS page remembers that page (entry points also call rememberLabsReturn). */
export function noteLabsEntry(newURL: string, oldURL: string): void {
  const hashOf = (u: string) => { const i = u.indexOf('#'); return i < 0 ? '' : u.slice(i); };
  const to = hashOf(newURL), from = hashOf(oldURL);
  if (to.startsWith('#/labs') && !from.startsWith('#/labs')) rememberLabsReturn(from || '#/');
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('hashchange', (e) => noteLabsEntry(e.newURL, e.oldURL));
}

/** Open Meridian from Life OS (remembers the current page for Exit). */
export function openLabs(): void {
  rememberLabsReturn();
  location.hash = '#/labs';
}

/** Where "Exit to Life OS" goes: the remembered Life OS page, else Home. Never back into Meridian. */
export function labsReturnHash(): string {
  try {
    const h = sessionStorage.getItem(RETURN_KEY);
    if (h && h.startsWith('#/') && !h.startsWith('#/labs')) return h;
  } catch { /* storage off */ }
  return '#/';
}

/** Forget the remembered page (LabsApp unmount), so a later direct visit to #/labs exits to Home. */
export function forgetLabsReturn(): void {
  try { sessionStorage.removeItem(RETURN_KEY); } catch { /* storage off */ }
}

/** "← Exit to Life OS" (and Ctrl Shift L). */
export function exitLabs(): void {
  location.hash = labsReturnHash();
}
