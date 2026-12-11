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
      applyGlassTint(!!info.settings.glassTint);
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
    applyGlassTint(!!s.settings.glassTint);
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
    if (patch.glassTint !== undefined) applyGlassTint(patch.glassTint);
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

const THEME_COLORS: Record<ThemeId, string> = { paper: '#efe9dd', ink: '#11100e', nebula: '#0b0716', soft: '#fbf6f2', light: '#f2f5fc', dark: '#04050d', glass: '#dfe7f7' };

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

/** Glass only: "Tinted" frosts the panels for more contrast (glass.css reads html[data-glass-tint]). Set for
 *  every look so switching to Glass later needs no extra step; the other looks never read it. */
export function applyGlassTint(tint: boolean) {
  document.documentElement.dataset.glassTint = String(tint);
}

/** "Calmer visuals": html[data-calm='true'] freezes the background drift, removes the pointer light and drops the
 *  extra blurs (base.css). The person's own choice wins; when they never chose, a touch device that looks short on
 *  power gets it automatically — and nothing is stored for that, so a later choice is never held back by it. */
export function applyCalm(chosen: boolean | undefined) {
  document.documentElement.dataset.calm = String(effectiveCalm(chosen, readCalmEnv()));
}
