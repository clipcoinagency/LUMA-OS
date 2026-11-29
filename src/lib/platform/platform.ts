// The ONLY per-platform code. Everything else is identical on every package (Phase 0 decision).

export type Platform = 'file' | 'web' | 'tauri' | 'capacitor';

interface TauriGlobal {
  dialog?: { save(opts: unknown): Promise<string | null> };
  fs?: { writeTextFile(path: string, text: string): Promise<void> };
}
/** One reminder for Android's alarm scheduler. `at` = epoch ms; omitted = show now. */
export interface NativeNote { id: number; title: string; body: string; at?: number | null; route?: string }
export interface NativeNotifications {
  permission(): Promise<string>;
  request(): Promise<string>;
  replaceAll(items: NativeNote[]): Promise<void>;
  showNow(item: NativeNote): Promise<void>;
  onTap(cb: (route: string) => void): void;
  /** Android 12+: may this app ring at the exact minute? 'prompt' = the person has to allow "Alarms & reminders". */
  exactAlarm?(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'>;
  openExactAlarmSettings?(): Promise<void>;
  /** What is waiting in Android's scheduler (for the Settings health check). */
  pending?(): Promise<{ id: number; title: string; at: number | null }[]>;
}
interface NativeBridge {
  saveTextFile(name: string, text: string): Promise<SaveResult>;
  notifications?: NativeNotifications;
  /** Android home-screen widgets: hand them the day's snapshot (JSON). */
  widget?: { update(json: string): Promise<void>; takeRoute(): Promise<string> };
}
declare global {
  interface Window {
    __TAURI__?: TauriGlobal;
    __TAURI_INTERNALS__?: unknown;
    Capacitor?: { getPlatform?: () => string };
    androidBridge?: unknown;
    LifeOSNative?: NativeBridge;
  }
}

export interface SaveResult {
  ok: boolean;
  cancelled?: boolean;
  where?: string;
}

export function detectPlatform(): Platform {
  if (typeof window === 'undefined') return 'web';
  if (window.__TAURI__ || window.__TAURI_INTERNALS__) return 'tauri';
  const cap = window.Capacitor;
  if (cap && ((cap.getPlatform && cap.getPlatform() !== 'web') || window.androidBridge)) return 'capacitor';
  return location.protocol === 'file:' ? 'file' : 'web';
}

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** What kind of file is being saved. Defaults to a JSON backup, so existing callers are unchanged. */
export interface FileKind { mime: string; label: string; ext: string }
const JSON_FILE: FileKind = { mime: 'application/json', label: 'Life OS backup', ext: 'json' };
export const CSV_FILE: FileKind = { mime: 'text/csv', label: 'Spreadsheet (CSV)', ext: 'csv' };

function download(name: string, text: string, kind: FileKind = JSON_FILE): SaveResult {
  const url = URL.createObjectURL(new Blob([text], { type: kind.mime + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { ok: true, where: 'your Downloads folder' };
}

// The Capacitor Filesystem/Share bridge can't be inlined into the single-file build (it's native
// glue code specific to the Android shell, bundled separately by packaging/android's build step) —
// it ships as a sibling `native-capacitor.js` next to index.html inside the app's webDir instead,
// and is loaded on demand the first time a save is attempted. A classic (non-module) script tag
// like this loads fine even from file://; only `type="module"` and fetch() are blocked there.
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`load ${src}`));
    document.head.appendChild(s);
  });
}

/** Android only: loads the native bridge (once) and returns it, or null on every other platform. */
let bridgeLoad: Promise<void> | null = null;
export async function nativeBridge(): Promise<NativeBridge | null> {
  if (detectPlatform() !== 'capacitor') return null;
  if (!window.LifeOSNative) {
    bridgeLoad ??= loadScript('native-capacitor.js').catch(() => { bridgeLoad = null; });
    await bridgeLoad;
  }
  return window.LifeOSNative ?? null;
}

export async function saveTextFile(name: string, text: string, kind: FileKind = JSON_FILE): Promise<SaveResult> {
  const platform = detectPlatform();
  if (platform === 'tauri') {
    const T = window.__TAURI__;
    if (T?.dialog && T.fs) {
      const path = await T.dialog.save({ defaultPath: name, filters: [{ name: kind.label, extensions: [kind.ext] }] });
      if (!path) return { ok: false, cancelled: true };
      await T.fs.writeTextFile(path, text);
      return { ok: true, where: path };
    }
    return download(name, text, kind);
  }
  if (platform === 'capacitor') {
    if (!window.LifeOSNative) {
      try { await loadScript('native-capacitor.js'); } catch { /* fall through to download below */ }
    }
    if (window.LifeOSNative) return window.LifeOSNative.saveTextFile(name, text);
  }
  if (isIOS() && typeof navigator.canShare === 'function') {
    const file = new File([text], name, { type: kind.mime });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return { ok: true, where: 'the place you chose' };
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return { ok: false, cancelled: true };
      }
    }
  }
  return download(name, text, kind);
}

/** Opens the system file picker; resolves null if the user cancels. */
export function pickTextFile(accept = '.json,application/json'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    let settled = false;
    const done = (f: File | null) => { if (!settled) { settled = true; input.remove(); resolve(f); } };
    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    // Older browsers have no "cancel" event: when focus returns without a file, treat it as cancelled.
    window.addEventListener('focus', () => setTimeout(() => done(input.files?.[0] ?? null), 700), { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

/** Asks for durable storage. Never awaited in a user flow: Firefox shows a prompt (Phase 0 finding). */
export async function requestPersistentStorage(timeoutMs = 4000): Promise<boolean | 'pending'> {
  if (!navigator.storage?.persist) return false;
  const timeout = new Promise<'pending'>((res) => setTimeout(() => res('pending'), timeoutMs));
  return Promise.race([navigator.storage.persist().catch(() => false), timeout]);
}
