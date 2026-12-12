// Global app state: boot status, settings and workspace (persisted through the db layer).
import { boot, loadState, saveSettings, saveWorkspace, type BootInfo } from './db/defaults';
import { setVersionChangeHandler, toStorageError, type StorageError } from './db/idb';
import type { Settings, ThemeId, Workspace } from './db/schema';
import { styleOf, THEMES } from './theme';
import { effectiveCalm, readCalmEnv } from './calm';
import { detectPlatform, requestPersistentStorage } from './platform/platform';
import { checkBackupReminder } from './domain/backupReminder';
import { initReminders } from './reminders.svelte';
import { initNotifications } from './notifications.svelte';
import { focus } from './focus.svelte';

type Status = 'loading' | 'ready' | 'error';

class AppState {
  status = $state<Status>('loading');
  error = $state<StorageError | null>(null);
  settings = $state<Settings | null>(null);
  workspace = $state<Workspace | null>(null);
  firstRun = $state(false);
  launches = $state(0);
  staleWindow = $state(false);
  showBackupReminder = $state(false);
  readonly platform = detectPlatform();

  async start() {
    this.status = 'loading';
    this.error = null;
    setVersionChangeHandler(() => { this.staleWindow = true; });
    try {
      const info: BootInfo = await boot();
      this.settings = info.settings;
      this.workspace = info.workspace;
      this.firstRun = info.firstRun;
      this.launches = info.launches;
      applyTheme(shownTheme(info.settings.theme, info.settings.almanacAuto), false);
      setInterval(() => this.syncAutoTheme(), 60_000); // "turn the page at night" (Paper / Night Ink only)
      applyMotion(info.settings.reduceMotion);
      applyClarity(info.settings);
      startLightClock();
      applyCalm(info.settings.calmVisuals);
      this.status = 'ready';
      // Durable storage where the browser grants it silently; never blocks (Firefox prompts).
      if (this.platform !== 'file') void requestPersistentStorage();
      void this.refreshBackupReminder();
      void focus.restore(); // a session that was running when the page closed picks up where it left off
      // (the small Today window only looks — the main window rings and notifies, so two windows never both do)
      if (!location.hash.startsWith('#/widget')) {
        initReminders(); // harmless pre-onboarding (no tasks exist yet); idempotent, so reload()/retry can't double it up
        initNotifications(); // events, habits, morning briefing, Weekly Reset; Android schedules them natively
      }
    } catch (e) {
      this.error = toStorageError(e);
      this.status = 'error';
    }
  }

  /** Re-reads settings/workspace after a restore or reset, without unmounting the UI. */
  async reload() {
    const s = await loadState();
    this.settings = s.settings;
    this.workspace = s.workspace;
    this.firstRun = s.firstRun;
    applyTheme(shownTheme(s.settings.theme, s.settings.almanacAuto), true);
    applyMotion(s.settings.reduceMotion);
    applyClarity(s.settings);
    applyCalm(s.settings.calmVisuals);
    void this.refreshBackupReminder();
  }

  /** Re-checks whether the backup reminder banner should show. Call after anything that could
   *  change the answer: boot, restore/reset, a fresh backup, or the reminder interval setting. */
  async refreshBackupReminder() {
    if (this.status !== 'ready' || !this.workspace?.onboarded) { this.showBackupReminder = false; return; }
    this.showBackupReminder = await checkBackupReminder(this.settings?.backupReminderDays ?? 0);
  }

  // $state.snapshot: values coming from components may be reactive proxies, which IndexedDB
  // cannot store (DataCloneError). Always persist plain data.
  async updateSettings(patch: Partial<Omit<Settings, 'id'>>) {
    patch = $state.snapshot(patch) as typeof patch;
    if ((patch.theme && patch.theme !== this.settings?.theme) || patch.almanacAuto !== undefined) {
      applyTheme(shownTheme(patch.theme ?? this.settings?.theme ?? 'soft', patch.almanacAuto ?? this.settings?.almanacAuto), true);
    }
    if (patch.reduceMotion !== undefined) applyMotion(patch.reduceMotion);
    if (patch.glassTint !== undefined || patch.glassClarity !== undefined) applyClarity({ ...this.settings, ...patch });
    if ('calmVisuals' in patch) applyCalm(patch.calmVisuals);
    this.settings = await saveSettings(patch);
    if (patch.backupReminderDays !== undefined) void this.refreshBackupReminder();
  }

  /** Paper ↔ Night Ink at 7 am / 7 pm when "turn the page at night" is on; a no-op otherwise. */
  syncAutoTheme() {
    const s = this.settings;
    if (!s?.almanacAuto) return;
    const t = shownTheme(s.theme, true);
    if (document.documentElement.dataset.theme !== t) applyTheme(t, true);
  }

  async updateWorkspace(patch: Partial<Omit<Workspace, 'id'>>) {
    patch = $state.snapshot(patch) as typeof patch;
    this.workspace = await saveWorkspace(patch);
  }
}

export const app = new AppState();

const THEME_COLORS: Record<ThemeId, string> = { paper: '#efe9dd', ink: '#11100e', nebula: '#0b0716', soft: '#fbf6f2', light: '#f2f5fc', dark: '#04050d', glass: '#f5f6f9' };

/** The theme actually on screen: the chosen one, except that Paper/Night Ink with "turn the page at
 *  night" follow the clock. The original three themes are always shown exactly as chosen. */
export function shownTheme(theme: ThemeId, auto?: boolean, hour = new Date().getHours()): ThemeId {
  if (!THEMES.some((t) => t.id === theme)) theme = 'soft';   // a look that no longer exists (e.g. an earlier test build)
  if (!auto || styleOf(theme) !== 'almanac') return theme;
  return hour >= 7 && hour < 19 ? 'paper' : 'ink';
}

export function applyTheme(theme: ThemeId, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transition');
    setTimeout(() => root.classList.remove('theme-transition'), 400);
  }
  root.dataset.theme = theme;
  root.dataset.style = styleOf(theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

export function applyMotion(reduce: boolean) {
  document.documentElement.dataset.reduceMotion = String(reduce);
}

/** Glass only: Clarity — how see-through the floating chrome is (glass.css reads html[data-clarity]; lens.ts drops the
 *  refraction for 'frosted'). Old backups only carry glassTint: tinted = frosted. data-glass-tint mirrors 'frosted' so
 *  older selectors keep working. Set for every look so switching to Glass later needs no extra step. */
export function clarityOf(s: Pick<Settings, 'glassClarity' | 'glassTint'> | null | undefined): 'clear' | 'balanced' | 'frosted' {
  return s?.glassClarity ?? (s?.glassTint ? 'frosted' : 'balanced');
}
export function applyClarity(s: Pick<Settings, 'glassClarity' | 'glassTint'> | null | undefined) {
  const os = osReducedTransparency();
  const c = os ? 'frosted' : clarityOf(s);
  document.documentElement.dataset.clarity = c;
  document.documentElement.dataset.glassTint = String(c === 'frosted');
  // the OS "reduce transparency" preference, mirrored as an attribute so component rules keyed on
  // html[data-reduce-transparency] (add bar, river, create sheet, shell) answer it too, not only the media query
  document.documentElement.dataset.reduceTransparency = String(os);
  if (!rtWatch && typeof matchMedia === 'function') {
    try {
      rtWatch = matchMedia('(prefers-reduced-transparency: reduce)');
      rtWatch.addEventListener?.('change', () => applyClarity(lastClarity));
    } catch { /* old engines */ }
  }
  lastClarity = s ? { glassClarity: s.glassClarity, glassTint: s.glassTint } : null;
}
let rtWatch: MediaQueryList | null = null;
let lastClarity: Pick<Settings, 'glassClarity' | 'glassTint'> | null = null;
function osReducedTransparency(): boolean {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches; } catch { return false; }
}
/** kept for callers of the old API: tinted = frosted, untinted = balanced */
export function applyGlassTint(tint: boolean) { applyClarity({ glassTint: tint }); }

/** The light of the Glass look follows the clock. Every minute: --light = 90deg + (hour − 12)·15deg (the angle the rim
 *  light falls from), --lx = where the sun bloom sits across the page, and --warm = golden-hour strength, peaking
 *  within ±1 h of sunrise and sunset (a seasonal day length for mid latitudes — no location needed). Plain inline
 *  custom properties on <html>, so the pop-out window copies them with the style attribute. */
export function lightAt(d: Date): { light: number; lx: number; warm: number } {
  const h = d.getHours() + d.getMinutes() / 60;
  const start = new Date(d.getFullYear(), 0, 0).getTime();
  const doy = Math.floor((d.getTime() - start) / 86_400_000);
  const dayLen = 12 + 3.6 * Math.cos((2 * Math.PI * (doy - 172)) / 365);   // ≈ 8.4 h in December, 15.6 h in June
  const noon = 12.5, rise = noon - dayLen / 2, set = noon + dayLen / 2;
  const light = 90 + (h - 12) * 15;
  const day = Math.min(1, Math.max(0, (h - rise) / (set - rise)));
  const lx = 8 + day * 84;
  const near = Math.min(Math.abs(h - rise), Math.abs(h - set));
  const t = Math.max(0, 1 - near / 1.25);
  const warm = t * t * (3 - 2 * t);
  return { light, lx, warm };
}
let lightTimer: ReturnType<typeof setInterval> | null = null;
export function startLightClock() {
  const set = () => {
    const { light, lx, warm } = lightAt(new Date());
    const st = document.documentElement.style;
    st.setProperty('--light', `${light.toFixed(1)}deg`);
    st.setProperty('--lx', `${lx.toFixed(1)}%`);
    st.setProperty('--warm', warm.toFixed(3));
  };
  set();
  if (!lightTimer) lightTimer = setInterval(set, 60_000);
}

/** "Calmer visuals": html[data-calm='true'] freezes the background drift, removes the pointer light and drops the
 *  extra blurs (base.css). The person's own choice wins; when they never chose, a touch device that looks short on
 *  power gets it automatically — and nothing is stored for that, so a later choice is never held back by it. */
export function applyCalm(chosen: boolean | undefined) {
  document.documentElement.dataset.calm = String(effectiveCalm(chosen, readCalmEnv()));
}
