<script lang="ts">
  // Glass, phone: the "Now" pill that floats above the tab bar. Regular glass, 48px: a progress ring in the item's
  // colour, "Now · Reply to emails", the time left, and a play button that starts focus on it. A running focus
  // session takes the pill over (ring = session progress, clock = time left, the button pauses / resumes).
  // Data: tasks + today's events, re-read when anything changes, every 30s, and when the app comes back.
  import { app } from '../../lib/app.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { getRange } from '../../lib/db/idb';
  import { listTasks } from '../../lib/domain/tasks';
  import { today } from '../../lib/util/dates';
  import { focus } from '../../lib/focus.svelte';
  import { router } from '../../lib/router.svelte';
  import { Play, Pause, Moon } from '../../lib/navicons';
  import { buildNowPill, type NowPillData } from './nowpill';

  let { tucked = false }: { tucked?: boolean } = $props();

  let data = $state<NowPillData | null>(null);
  let seq = 0;
  async function load() {
    const ws = app.workspace;
    if (!ws) return;
    const mine = ++seq;
    const day = today();
    const d = new Date();
    const minutes = d.getHours() * 60 + d.getMinutes();
    try {
      const [tasks, events] = await Promise.all([
        ws.enabledModules.includes('tasks') ? listTasks() : Promise.resolve([]),
        ws.enabledModules.includes('calendar') ? getRange('events', 'by_date', day, day) : Promise.resolve([]),
      ]);
      if (mine === seq) data = buildNowPill({ day, minutes, tasks, events });
    } catch { /* storage hiccup: keep what is shown */ }
  }
  $effect(() => {
    void changes.version; void app.workspace?.enabledModules;
    void load();
  });
  $effect(() => {
    const t = setInterval(() => void load(), 30_000);
    const vis = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  });

  const R = 14.5, C = 2 * Math.PI * R;
  const f = $derived(focus.active);
  const show = $derived(!!f || !!data);
  const ring = $derived(f ? focus.progress : (data?.progress ?? 0));
  const color = $derived(f ? 'var(--mod-focus)' : (data?.color ?? 'var(--accent)'));
  const eyebrow = $derived(f ? (focus.reached ? 'Done' : f.pausedAt ? 'Paused' : 'Focus') : data?.kind === 'now' ? 'Now' : data?.kind === 'evening' ? 'Evening' : 'Next');
  const title = $derived(f ? f.label : (data?.title ?? ''));
  const time = $derived(f ? (focus.reached ? '' : focus.clock) : (data?.time ?? ''));
  const detail = $derived(f ? (focus.reached ? 'time is up' : f.pausedAt ? 'on hold' : 'in progress') : (data?.detail ?? ''));
  const live = $derived(f ? !f.pausedAt && !focus.reached : data?.kind === 'now');
  const timeLong = $derived(f ? (focus.reached ? 'time is up' : `${focus.clock} left`) : (data?.timeLong ?? ''));

  function open() {
    if (f) { focus.show(); return; }
    if (!data) return;
    if (data.kind === 'evening') router.go({ name: 'close' });
    else if (data.eventId) router.go({ name: 'module', module: 'calendar' });
    else router.go({ name: 'module', module: 'tasks' });
  }
  function act() {
    if (f) { if (focus.reached) focus.show(); else if (f.pausedAt) void focus.resume(); else void focus.pause(); return; }
    if (!data) return;
    if (data.kind === 'evening') { router.go({ name: 'close' }); return; }
    focus.openFor(data.taskId ? { id: data.taskId, title: data.title } : undefined);
  }
  const actLabel = $derived(f ? (focus.reached ? 'Open the focus session' : f.pausedAt ? 'Resume focus' : 'Pause focus')
    : data?.kind === 'evening' ? 'Close the day' : `Start focus on ${title}`);
</script>

{#if show}
  <div class="nowpill" class:tucked role="group" aria-label="Now" style="--c:{color}">
    <button type="button" class="main press" onclick={open} tabindex={tucked ? -1 : 0}
      aria-label="{eyebrow}: {title}{detail ? `, ${detail}` : ''}{timeLong ? `, ${timeLong}` : ''}. Open.">
      <span class="ringwrap" class:live aria-hidden="true">
        <svg class="ring" viewBox="0 0 34 34" width="34" height="34">
          <circle cx="17" cy="17" r={R} class="track" />
          {#if ring > 0}<circle cx="17" cy="17" r={R} class="arc" stroke-dasharray={C} stroke-dashoffset={C * (1 - Math.min(1, ring))} transform="rotate(-90 17 17)" />{/if}
        </svg>
        <span class="bead"></span>
      </span>
      <span class="txt">
        <span class="eye"><b>{eyebrow}</b>{#if detail}<span class="sep" aria-hidden="true">·</span><span class="det">{detail}</span>{/if}</span>
        <span class="ttl">{title}</span>
      </span>
      {#if time}<span class="time num">{time}</span>{/if}
    </button>
    <button type="button" class="act press" onclick={act} aria-label={actLabel} tabindex={tucked ? -1 : 0}>
      {#if f && !f.pausedAt && !focus.reached}<Pause size={16} aria-hidden="true" />{:else if !f && data?.kind === 'evening'}<Moon size={16} aria-hidden="true" />{:else}<Play size={16} aria-hidden="true" />{/if}
    </button>
  </div>
{/if}

<style>
  .nowpill {
    position: fixed; z-index: var(--z-nav); left: max(16px, env(safe-area-inset-left)); right: max(16px, env(safe-area-inset-right));
    bottom: calc(max(12px, env(safe-area-inset-bottom)) + 62px + 10px);
    display: flex; align-items: center; gap: 4px; height: 48px; padding: 0 6px 0 4px; border-radius: 999px; isolation: isolate;
    /* Regular glass, a touch fuller: it carries two lines of small text over whatever scrolls under it */
    background: linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .88), rgba(255, 255, 255, .74));
    box-shadow: var(--g-inner, inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff),
      var(--hairline-out, 0 0 0 .5px rgba(14, 21, 48, .1)), var(--shadow-over-text, 0 1px 1px rgba(14, 21, 48, .05), 0 18px 40px -18px rgba(14, 21, 48, .24));
    -webkit-backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9)); backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9));
    transform-origin: 50% 100%;
    transition: translate 420ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)), scale 420ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)), opacity 220ms var(--ease-out);
    animation: np-in 420ms var(--spring, cubic-bezier(.34, 1.4, .5, 1)) both;
  }
  /* the rim: a 1.2px light edge, brightest at the corners facing the light */
  .nowpill::before {
    content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.2px; pointer-events: none; z-index: 2;
    background: var(--rim, linear-gradient(135deg, #fff, rgba(255, 255, 255, .25) 22%, rgba(255, 255, 255, .08) 50%, rgba(255, 255, 255, .3) 78%, rgba(255, 255, 255, .95)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask-composite: exclude;
  }
  .nowpill.tucked { translate: 0 30px; scale: .86; opacity: 0; pointer-events: none; }
  /* a sheet is open over it: bow out with the tab bar and the + (AppShell) rather than tint the sheet's glass */
  :global(:root:has(dialog:modal)) .nowpill { translate: 0 16px; opacity: 0; pointer-events: none; }
  @keyframes np-in { from { translate: 0 14px; scale: .92; opacity: 0; } }

  .main {
    position: relative; flex: 1; min-width: 0; height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 10px 0 6px;
    border: 0; background: none; color: var(--text); border-radius: 999px; cursor: pointer; text-align: left; font: inherit;
  }
  /* the ring: progress through the block in its own colour, around a small glass bead of that colour */
  .ringwrap { position: relative; flex: none; width: 34px; height: 34px; display: grid; place-items: center; }
  .ring { position: absolute; inset: 0; }
  .track { fill: none; stroke: rgba(14, 21, 48, .09); stroke-width: 3; }
  .arc { fill: none; stroke: var(--c); stroke-width: 3; stroke-linecap: round; transition: stroke-dashoffset 600ms var(--ease-out); }
  .bead {
    width: 14px; height: 14px; border-radius: 50%;
    background: radial-gradient(circle at 38% 30%, color-mix(in srgb, var(--c) 40%, #fff), var(--c) 62%, color-mix(in srgb, var(--c) 70%, #000));
    box-shadow: inset 0 0 0 .5px rgba(255, 255, 255, .5), 0 0 0 .5px color-mix(in srgb, var(--c) 60%, #000), 0 2px 4px -1px color-mix(in srgb, var(--c) 60%, transparent);
  }
  /* something is running right now: the bead breathes (never under reduced motion) */
  .ringwrap.live .bead { animation: np-breathe 2.4s ease-in-out infinite; }
  @keyframes np-breathe { 50% { scale: .78; } }
  .txt { flex: 1; min-width: 0; display: grid; gap: 1px; white-space: nowrap; line-height: 1.15; }
  .eye { display: flex; align-items: baseline; gap: 4px; min-width: 0; font-size: 12px; font-weight: 500; color: var(--text-2); letter-spacing: 0; }
  .eye b { font-weight: 650; color: var(--text); flex: none; }
  .sep { flex: none; }
  .det { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .ttl { color: var(--text); font-size: 15px; font-weight: 600; letter-spacing: -0.015em; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .time { flex: none; font-family: var(--font-mono, ui-monospace, monospace); font-size: 12.5px; font-weight: 500; color: var(--text-2); letter-spacing: -0.01em; }
  .act {
    position: relative; flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; border: 0; cursor: pointer; color: var(--text);
    background: radial-gradient(80% 60% at 40% 0%, #fff, rgba(255, 255, 255, .7));
    box-shadow: inset 0 1px 0 #fff, inset 0 -4px 8px -6px rgba(14, 21, 48, .2), 0 0 0 .5px rgba(14, 21, 48, .12), 0 4px 10px -4px rgba(14, 21, 48, .22);
  }
  .act :global(svg) { fill: currentColor; stroke-width: 2; translate: 1px 0; }
  .act :global(svg.lucide-pause), .act :global(svg.lucide-moon) { translate: 0 0; }
  .act :global(svg.lucide-moon) { fill: none; }
  .main:focus-visible, .act:focus-visible { outline: none; box-shadow: var(--focus); }

  @media (min-width: 1024px) { .nowpill { display: none; } }
  @media (prefers-reduced-transparency: reduce) {
    .nowpill { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  }
  :global(:root[data-reduce-transparency='true']) .nowpill { background: rgba(250, 251, 253, .97); -webkit-backdrop-filter: none; backdrop-filter: none; }
  @media (prefers-contrast: more) {
    .nowpill { box-shadow: 0 0 0 1px var(--border-strong); }
    .nowpill::before { display: none; }
  }
  /* reduced motion: no spring, no slide — the pill simply fades (base.css flattens the transitions; this keeps a 150ms crossfade) */
  @media (prefers-reduced-motion: reduce) {
    .nowpill { animation: np-fade 150ms ease-out both !important; transition: opacity 150ms ease-out !important; }
    .nowpill.tucked { translate: 0 0; scale: 1; }
  }
  :global(:root[data-reduce-motion='true']) .nowpill { animation: np-fade 150ms ease-out both !important; animation-duration: 150ms !important; transition: opacity 150ms ease-out !important; transition-duration: 150ms !important; }
  :global(:root[data-reduce-motion='true']) .nowpill.tucked { translate: 0 0; scale: 1; }
  @keyframes np-fade { from { opacity: 0; } }
</style>
