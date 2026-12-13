// Meridian's own keyboard (DESIGN §7). One document-level listener while Meridian is mounted:
//  - dispatches to bindings registered by components (the most recently registered layer wins, so an open popover
//    or the command bar shadows page keys);
//  - handles "G then X" chords;
//  - ISOLATION: it stops the event from bubbling to window, where Life OS's global shortcuts listen
//    (src/lib/shortcuts.svelte.ts), so no global app shortcut fires inside Meridian. Element handlers have already
//    run by then. Events aimed at a Life OS overlay (an open <dialog> outside Meridian: reminder alert, focus mode…)
//    are left alone so those overlays keep working.
//
// Binding keys are KeyboardEvent.key values (letters case-insensitive): 'k', '/', '[', '{' (Shift+[), 'ArrowUp',
// 'Escape', ' ' (Space), 'Delete'. Chords are written 'g t'. 'g *' is the chord fallback (any other key after G).

export interface KeyBinding {
  key: string;
  /** Ctrl (Windows/Linux) or ⌘ (macOS) must be held */
  mod?: boolean;
  /** Shift must be held (letters only; for symbols bind the shifted character instead) */
  shift?: boolean;
  /** also fire while typing in an input (Esc, Enter, Ctrl K) */
  allowInInput?: boolean;
  /** skip this binding unless true (checked at press time) */
  when?: () => boolean;
  /** return false to let the key fall through to the next layer */
  run: (e: KeyboardEvent) => void | boolean;
  /** shown in the ? cheat sheet */
  label?: string;
}

const CHORD_MS = 1500;

export function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  const tag = el?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!el?.isContentEditable;
}

const norm = (k: string) => (k.length === 1 ? k.toLowerCase() : k);

class LabsKeys {
  /** true while waiting for the second key of a G chord (for the status bar hint) */
  chordPending = $state(false);
  private layers: { id: number; bindings: KeyBinding[] }[] = [];
  private seq = 0;
  private chordTimer: ReturnType<typeof setTimeout> | undefined;
  private root: HTMLElement | null = null;

  /** Register a layer of bindings; returns the unregister function. Call from a component $effect. */
  register(bindings: KeyBinding[]): () => void {
    const id = ++this.seq;
    this.layers.push({ id, bindings });
    return () => { this.layers = this.layers.filter((l) => l.id !== id); };
  }

  /** Every binding with a label, top layer first (for the cheat sheet). */
  list(): KeyBinding[] {
    return [...this.layers].reverse().flatMap((l) => l.bindings).filter((b) => b.label);
  }

  /** Start listening (LabsApp onMount). `root` is .lb-root. Returns the detach function. */
  attach(root: HTMLElement): () => void {
    this.root = root;
    const onKey = (e: KeyboardEvent) => this.onKey(e);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(this.chordTimer);
      this.chordPending = false;
      this.root = null;
    };
  }

  /** Is this event ours to isolate? Inside Meridian, or on the bare page with no Life OS dialog open. */
  private ours(e: KeyboardEvent): boolean {
    const t = e.target as Node | null;
    if (this.root && t && this.root.contains(t)) return true;
    const bare = !t || t === document.body || t === document.documentElement || t === document;
    if (!bare) return false;
    const foreign = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')].some((d) => !this.root?.contains(d));
    return !foreign;
  }

  private match(b: KeyBinding, key: string, e: KeyboardEvent): boolean {
    if (norm(b.key) !== key) return false;
    if (!!b.mod !== (e.ctrlKey || e.metaKey)) return false;
    if (b.shift !== undefined && b.shift !== e.shiftKey) return false;
    if (e.altKey) return false;
    if (isTyping(e.target) && !b.allowInInput) return false;
    return !b.when || b.when();
  }

  private fire(key: string, e: KeyboardEvent): boolean {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      for (const b of this.layers[i]!.bindings) {
        if (!this.match(b, key, e)) continue;
        if (b.run(e) === false) continue;
        e.preventDefault();
        return true;
      }
    }
    return false;
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.ours(e)) return;
    e.stopPropagation();                         // isolation from Life OS global shortcuts (window listener)
    if (e.isComposing) return;
    const key = norm(e.key);
    if (this.chordPending) {
      this.chordPending = false;
      clearTimeout(this.chordTimer);
      if (!this.fire(`g ${key}`, e) && key.length === 1) this.fire('g *', e);
      return;
    }
    if (this.fire(key, e)) return;
    if (key === 'g' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target) && this.layers.some((l) => l.bindings.some((b) => b.key.startsWith('g ')))) {
      this.chordPending = true;
      this.chordTimer = setTimeout(() => { this.chordPending = false; }, CHORD_MS);
    }
  }
}

export const labsKeys = new LabsKeys();
