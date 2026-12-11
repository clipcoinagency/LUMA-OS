// "Calmer visuals": one switch that freezes the drifting background, removes the pointer light and drops the
// extra blurs (see html[data-calm='true'] in glass.css / Aurora.svelte / base.css). A person's own choice
// (Settings → Calmer visuals) always wins; when they have not chosen, a phone or tablet that looks short on
// power (little memory or few cores) is switched to calm by itself — without storing anything, so a better
// device or a later choice is never held back by it. Pure and DOM-free, so it is unit-tested.

export interface CalmEnv {
  /** `(hover: none)` — a touch-first device */
  touchFirst: boolean;
  /** navigator.deviceMemory (GB, rounded down to a power of two; Chromium only) */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency */
  cores?: number;
}

/** The automatic default: touch-first AND (≤ 4 GB of memory OR ≤ 4 cores). Unknown numbers never trigger it. */
export function autoCalm(env: CalmEnv): boolean {
  if (!env.touchFirst) return false;
  const lowMem = typeof env.deviceMemory === 'number' && env.deviceMemory > 0 && env.deviceMemory <= 4;
  const lowCores = typeof env.cores === 'number' && env.cores > 0 && env.cores <= 4;
  return lowMem || lowCores;
}

/** What is actually applied: the stored choice when there is one, otherwise the automatic default. */
export function effectiveCalm(chosen: boolean | undefined, env: CalmEnv): boolean {
  return typeof chosen === 'boolean' ? chosen : autoCalm(env);
}

/** Reads the real device (browser only). */
export function readCalmEnv(): CalmEnv {
  if (typeof navigator === 'undefined') return { touchFirst: false };
  const nav = navigator as Navigator & { deviceMemory?: number };
  let touchFirst = false;
  try { touchFirst = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches; } catch { /* no matchMedia */ }
  return { touchFirst, deviceMemory: nav.deviceMemory, cores: nav.hardwareConcurrency };
}
