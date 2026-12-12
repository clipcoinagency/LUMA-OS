<script lang="ts">
  // The focus river (Glass home, phone): the day as a vertical spine with each slab a vertical glass capsule.
  // What is behind you blurs out of focus (Apple Music lyrics style — tap a row to read it), the thing you are in
  // opens into a paper card with its progress and times, what is next is crisp. A 56px NOW lens sits on the spine;
  // long-press it and drag up or down to look through the day, let go and it springs back.
  import { Check, Circle } from '@lucide/svelte';
  import { lens } from '../../lib/ui/lens';
  import { reducedMotion } from '../../lib/motion';
  import { slabAt, stateOf, type Slab } from '../../lib/domain/ribbon';
  import { durLabel } from '../../lib/domain/crystal';
  import { SLAB_ICON, safeInk } from './icons';

  interface Props { slabs: Slab[]; now: number; fmt: (min: number) => string; onopen: (s: Slab) => void; ondone: (s: Slab, el: Element) => void }
  let { slabs, now, fmt, onopen, ondone }: Props = $props();

  type Vis = 'done' | 'open' | 'current' | 'future';
  const vis = (s: Slab): Vis => { if (s.done) return 'done'; const st = stateOf(s, now); return st === 'past' ? (s.kind === 'task' ? 'open' : 'done') : st; };
  const lane0 = $derived(slabs.filter((s) => s.lane === 0 || vis(s) === 'current'));
  const pastAll = $derived(lane0.filter((s) => vis(s) === 'done' || vis(s) === 'open'));
  let showEarlier = $state(false);
  const hiddenPast = $derived(showEarlier ? 0 : Math.max(0, pastAll.length - 2));
  const rows = $derived(lane0.slice(hiddenPast));
  const doneN = $derived(slabs.filter((s) => vis(s) === 'done').length);

  // capsule height follows duration, gently
  const capH = (s: Slab, cur: boolean) => (cur ? 150 : Math.round(Math.max(46, Math.min(104, (s.end - s.start) * 0.9))));

  // ---- the lens: placed on the spine at now; long-press + drag scrubs
  let host = $state<HTMLElement>();
  let anchors = $state<{ y: number; t: number }[]>([]);
  let drag = $state<number | null>(null);
  let hold: ReturnType<typeof setTimeout> | null = null;
  let armed = false;
  function measure() {
    if (!host) return;
    const top = host.getBoundingClientRect().top;
    const out: { y: number; t: number }[] = [];
    for (const el of host.querySelectorAll<HTMLElement>('[data-cap]')) {
      const r = el.getBoundingClientRect();
      out.push({ y: r.top - top, t: Number(el.dataset.start) }, { y: r.bottom - top, t: Number(el.dataset.end) });
    }
    anchors = out;
  }
  $effect(() => { void rows; void now; requestAnimationFrame(measure); });
  $effect(() => { const ro = new ResizeObserver(() => measure()); if (host) ro.observe(host); return () => ro.disconnect(); });
  const yAt = (t: number): number | null => {
    const a = anchors;
    if (!a.length) return null;
    if (t <= a[0]!.t) return a[0]!.y - 10;
    for (let i = 0; i < a.length - 1; i++) { const p = a[i]!, q = a[i + 1]!; if (t >= p.t && t <= q.t) return q.t === p.t ? p.y : p.y + ((t - p.t) / (q.t - p.t)) * (q.y - p.y); }
    return a[a.length - 1]!.y + 10;
  };
  const tAt = (y: number): number => {
    const a = anchors;
    if (!a.length) return now;
    if (y <= a[0]!.y) return a[0]!.t;
    for (let i = 0; i < a.length - 1; i++) { const p = a[i]!, q = a[i + 1]!; if (y >= p.y && y <= q.y) return q.y === p.y ? p.t : p.t + ((y - p.y) / (q.y - p.y)) * (q.t - p.t); }
    return a[a.length - 1]!.t;
  };
  const nowY = $derived(yAt(now));
  const ly = $derived(drag ?? nowY);
  const lt = $derived(drag !== null ? tAt(drag) : now);
  const under = $derived(slabAt(slabs, lt));
  let springRaf = 0;

  function toY(e: PointerEvent) { const r = host!.getBoundingClientRect(); return Math.max(0, Math.min(r.height, e.clientY - r.top)); }
  function down(e: PointerEvent) {
    cancelAnimationFrame(springRaf);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const y = toY(e);
    armed = false;
    // mouse / pen drags at once; touch needs a long-press so a casual swipe still scrolls the page
    if (e.pointerType !== 'touch') { armed = true; return; }
    hold = setTimeout(() => { armed = true; drag = y; navigator.vibrate?.(8); }, 320);
  }
  function move(e: PointerEvent) { if (armed && (e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) drag = toY(e); }
  function up() {
    if (hold) { clearTimeout(hold); hold = null; }
    const wasDrag = drag !== null;
    armed = false;
    if (!wasDrag) { if (under) onopen(under); return; }
    const from = drag!, to = nowY ?? from;
    if (reducedMotion()) { drag = null; return; }
    const t0 = performance.now(), D = 560;
    const back = (k: number) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
    const step = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / D)); drag = from + (to - from) * back(k); if (k < 1) springRaf = requestAnimationFrame(step); else drag = null; };
    springRaf = requestAnimationFrame(step);
  }
  function key(e: KeyboardEvent) {
    const cur = drag !== null ? tAt(drag) : now;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { drag = yAt(Math.min(1439, cur + 15)); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { drag = yAt(Math.max(0, cur - 15)); e.preventDefault(); }
    else if (e.key === 'Escape' || e.key === 'Home') { drag = null; e.preventDefault(); }
    else if (e.key === 'Enter' && under) { onopen(under); e.preventDefault(); }
  }
</script>

<section class="river" aria-labelledby="rv-h">
  <header><h2 id="rv-h">Your day</h2><span class="meta num">{doneN} of {slabs.length} done</span></header>
  {#if !slabs.length}
    <p class="empty">Nothing on the clock yet. Tap + and type “Gym at 6pm” — it lands here.</p>
  {:else}
    <div class="flow" bind:this={host}>
      {#if hiddenPast > 0}
        <button type="button" class="earlier" onclick={() => (showEarlier = true)}>{hiddenPast} earlier · show</button>
      {/if}
      <ol>
        {#each rows as s (s.id)}
          {@const v = vis(s)}
          {@const I = SLAB_ICON[s.icon]}
          {@const cur = v === 'current'}
          <li class="row {v}">
            <span class="t num">{fmt(s.start)}</span>
            <span class="spine"><span class="cap" data-cap data-start={s.start} data-end={s.end} style="--c:{s.color};--cs:{safeInk(s.color)};height:{capH(s, cur)}px">
              {#if v === 'done'}<Check size={20} />{:else if v === 'open'}<Circle size={18} />{:else}<I size={20} />{/if}
            </span></span>
            {#if cur}
              {@const p = Math.max(0, Math.min(1, (now - s.start) / Math.max(1, s.end - s.start)))}
              <div class="card">
                <button type="button" class="ttl" onclick={() => onopen(s)}>{s.title}</button>
                <div class="bar" style="--c:{s.color}" role="progressbar" aria-label="Time through “{s.title}”" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}><i style="width:{p * 100}%"></i></div>
                <div class="times num"><span>{fmt(s.start)}</span><b>{Math.max(1, Math.round(s.end - now))} min left</b><span>{fmt(s.end)}</span></div>
                {#if s.kind === 'task'}<button type="button" class="done" onclick={(e) => ondone(s, e.currentTarget)}><Check size={16} aria-hidden="true" />Done</button>{/if}
              </div>
            {:else}
              <div class="txt">
                <button type="button" class="ttl" onclick={() => onopen(s)}>{s.title}</button>
                <span class="sub num">{durLabel(s.end - s.start)}{s.kind === 'event' ? '' : s.kind === 'focus' ? ' · focus' : ''}</span>
                {#if v === 'open'}<button type="button" class="tick" onclick={(e) => ondone(s, e.currentTarget)} aria-label="Mark “{s.title}” done"><Check size={15} aria-hidden="true" />Done</button>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ol>
      {#if ly !== null}
        <span class="needle" style="top:{ly}px" aria-hidden="true"></span>
        <span class="tag num" style="top:{ly}px" aria-hidden="true">{fmt(Math.round(lt))}</span>
        <div class="lens" class:drag={drag !== null} style="top:{ly}px" use:lens={{ circle: true, bezel: 12, disp: 10, mag: 1.12 }}
          role="slider" tabindex="0" aria-label="Now lens — long-press and drag to look through the day"
          aria-valuemin={0} aria-valuemax={1439} aria-valuenow={Math.round(lt)} aria-valuetext="{fmt(Math.round(lt))}{under ? `, ${under.title}` : ', free time'}"
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => { if (hold) clearTimeout(hold); armed = false; drag = null; }} onkeydown={key} oncontextmenu={(e) => e.preventDefault()}>
          <i class="spec" aria-hidden="true"></i>
        </div>
        {#if drag !== null}<p class="peek" style="top:{ly}px"><b>{under?.title ?? 'Free time'}</b><span class="num">{fmt(Math.round(lt))}</span></p>{/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .river { margin-top: var(--space-6); }
  header { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 10px; }
  .river header h2 { font-size: 13px; font-weight: 600; color: var(--text-3); font-family: inherit; letter-spacing: 0; }
  .meta { font-size: 13px; color: var(--text-3); }
  .empty { color: var(--text-2); padding: 18px 0; }
  .flow { position: relative; }
  .earlier { display: block; margin: 0 0 8px 68px; height: 32px; padding: 0 12px; border-radius: 999px; border: 0; background: rgba(14, 21, 48, .05); color: var(--text-2); font-weight: 600; font-size: 13px; cursor: pointer; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; position: relative; }
  ol::before { content: ''; position: absolute; left: 99px; top: 0; bottom: 0; width: 0; border-left: 2px dotted rgba(14, 21, 48, .16); }
  .row { display: grid; grid-template-columns: 58px 62px minmax(0, 1fr); align-items: start; gap: 0 10px; position: relative; transition: filter .3s ease, opacity .3s ease; }
  .row.done, .row.open { filter: blur(3px); opacity: .45; }
  .row.done:is(:hover, :focus-within), .row.open:is(:hover, :focus-within) { filter: none; opacity: 1; }
  .t { font: 500 12px/1.2 var(--font-mono, ui-monospace, monospace); color: var(--text-3); padding-top: 15px; white-space: nowrap; letter-spacing: -.02em; }
  .row.current .t { color: var(--text); }
  .spine { display: grid; justify-items: center; position: relative; z-index: 1; }
  .cap { width: 62px; border-radius: 31px; display: grid; place-items: center; color: #fff;
    background: linear-gradient(90deg, rgba(255, 255, 255, .3), rgba(255, 255, 255, 0) 46%), linear-gradient(90deg, color-mix(in srgb, var(--cs) 88%, #fff), var(--cs) 55%, color-mix(in srgb, var(--cs) 86%, #000));
    box-shadow: inset 1.2px 0 0 rgba(255, 255, 255, .7), inset 0 0 0 .5px color-mix(in srgb, var(--cs) 60%, #000), 0 14px 24px -14px color-mix(in srgb, var(--c) 85%, transparent); }
  .row.done .cap, .row.open .cap { color: color-mix(in srgb, var(--cs) 85%, #000); background: linear-gradient(90deg, #fff, color-mix(in srgb, var(--c) 16%, #fff)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); }
  .txt { padding-top: 6px; display: grid; justify-items: start; gap: 2px; min-width: 0; }
  .ttl { border: 0; background: none; padding: 0; font: inherit; color: var(--text); font-size: 19px; font-weight: 600; letter-spacing: -.015em; line-height: 1.25; text-align: left; cursor: pointer; max-width: 100%; overflow-wrap: anywhere; }
  .sub { font-size: 14px; color: var(--text-3); }
  .tick { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; height: 32px; padding: 0 12px; border-radius: 999px; border: 0; background: rgba(14, 21, 48, .06); color: var(--text); font-weight: 600; font-size: 13px; cursor: pointer; }
  .card { margin-left: 4px; padding: 16px 18px 14px; border-radius: 24px; background: rgba(255, 255, 255, .92); box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .1), 0 14px 30px -18px rgba(14, 21, 48, .28); min-width: 0; }
  .card .ttl { font-size: 22px; font-weight: 650; letter-spacing: -.025em; line-height: 1.15; text-wrap: balance; }
  .bar { height: 8px; border-radius: 4px; margin: 14px 0 8px; background: rgba(14, 21, 48, .08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, color-mix(in srgb, var(--c) 70%, #fff), var(--c)); }
  .times { display: flex; justify-content: space-between; gap: 6px; white-space: nowrap; font: 500 12px/1.3 var(--font-mono, ui-monospace, monospace); color: var(--text-3); min-width: 0; }
  /* narrow phones: "33 min left" on its own line, start and end spread under it */
  @media (max-width: 374px) { .times { flex-wrap: wrap; gap: 2px 6px; } .times b { order: -1; flex-basis: 100%; } }
  .times b { color: var(--text); font-weight: 650; }
  .done { display: inline-flex; align-items: center; gap: 6px; margin-top: 12px; height: 40px; padding: 0 16px; border-radius: 999px; border: 0; cursor: pointer; font-weight: 600; color: var(--text);
    background: rgba(255, 255, 255, .9); box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px var(--border-strong), 0 4px 12px -6px rgba(14, 21, 48, .25); }

  .needle { position: absolute; left: 58px; width: 104px; height: 2px; margin-top: -1px; background: linear-gradient(90deg, #ff4a1c 0 13px, transparent 13px 69px, #ff4a1c 69px); z-index: 2; pointer-events: none; border-radius: 1px; }
  .tag { position: absolute; left: -4px; transform: translateY(-50%); z-index: 3; padding: 3px 8px; border-radius: 10px; font: 650 12px/1.2 var(--font-mono, ui-monospace, monospace); color: #fff;
    background: linear-gradient(#d8401a, #b42f0c); box-shadow: 0 0 0 1px rgba(150, 36, 4, .4), 0 6px 12px -6px rgba(200, 50, 12, .7); pointer-events: none; }
  .lens { position: absolute; left: 71px; width: 56px; height: 56px; margin-top: -28px; border-radius: 50%; z-index: 4; cursor: grab; touch-action: none; -webkit-touch-callout: none; user-select: none;
    background: radial-gradient(circle at 32% 26%, rgba(255, 255, 255, .55), rgba(255, 255, 255, 0) 36%), radial-gradient(circle, rgba(255, 255, 255, .05) 58%, rgba(255, 255, 255, .28));
    -webkit-backdrop-filter: var(--lens, ) blur(.5px) brightness(1.04); backdrop-filter: var(--lens, ) blur(.5px) brightness(1.04);
    box-shadow: inset 0 1px 0 #fff, inset 6px 8px 14px -8px #fff, inset -6px -8px 16px -8px rgba(30, 40, 90, .25), inset 0 0 0 1px rgba(255, 255, 255, .55), 0 0 0 .6px rgba(14, 21, 48, .18), 0 12px 22px -10px rgba(14, 21, 48, .4);
    transition: transform .2s var(--spring, ease); }
  .lens.drag { transform: scale(1.12); cursor: grabbing; }
  .lens .spec { position: absolute; left: 22%; top: 12%; width: 34%; height: 18%; border-radius: 50%; background: #fff; opacity: .85; filter: blur(1.5px); transform: rotate(-28deg); }
  .peek { position: absolute; left: 138px; right: 0; transform: translateY(-50%); z-index: 5; display: flex; gap: 10px; align-items: baseline; padding: 10px 14px; border-radius: 16px; pointer-events: none;
    background: rgba(255, 255, 255, .94); box-shadow: 0 0 0 .5px var(--border-strong), 0 12px 26px -12px rgba(14, 21, 48, .35); }
  .peek b { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .peek span { font: 500 12.5px var(--font-mono, ui-monospace, monospace); color: var(--text-3); margin-left: auto; }
  @media (prefers-reduced-motion: reduce) { .row { transition: none; } }
  @media (prefers-reduced-transparency: reduce) { .row.done, .row.open { filter: none; opacity: .62; } }
  :global([data-reduce-transparency='true']) .row.done, :global([data-reduce-transparency='true']) .row.open { filter: none; opacity: .62; }
</style>
