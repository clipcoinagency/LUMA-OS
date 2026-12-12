<script lang="ts">
  // The ribbon (Glass home, desktop / tablet): today as tinted glass slabs on one line, full-bleed on the paper.
  // Time is a fisheye — x = cx + K·asinh((t − now)/s) — so the hours around now are wide and the far day folds
  // away (a "Linear time" toggle shows even hours). Past slabs are frosted with a check, the current one is clear
  // glass filling with its colour, future ones are saturated. Labels sit inside wide slabs and alternate above /
  // below narrow ones. The NOW lens hugs the current slab and magnifies it (a real, crisp copy of the slabs under
  // it, scaled — no bitmap); drag it (or use the arrow keys) to scrub through the day, let go and it springs back.
  // Week shows the seven days as even little tracks.
  import { Check, Circle } from '@lucide/svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { lens } from '../../lib/ui/lens';
  import { reducedMotion } from '../../lib/motion';
  import { fisheye, layoutLabels, linearRange, linearScale, slabAt, stateOf, type Scale, type Slab } from '../../lib/domain/ribbon';
  import { SLAB_ICON, safeInk } from './icons';

  interface WeekDay { day: string; label: string; today: boolean; slabs: Slab[] }
  interface Props {
    slabs: Slab[]; now: number; fmt: (min: number) => string;
    week: WeekDay[] | null; view?: 'day' | 'week'; linear?: boolean;
    onopen: (s: Slab) => void; ondone: (s: Slab, el: Element) => void;
  }
  let { slabs, now, fmt, week, view = $bindable('day'), linear = $bindable(false), onopen, ondone }: Props = $props();

  let W = $state(1000);
  // vertical rhythm (px): hours · labels above · the groove and its slabs · thin overlaps · labels below · caption
  const Y_SLAB = 60, H_SLAB = 60, Y_THIN = Y_SLAB + H_SLAB + 4, Y_BELOW = Y_SLAB + H_SLAB + 20, HEIGHT = 206;

  const scale = $derived.by((): Scale => {
    if (linear) { const r = linearRange(slabs, now); return linearScale(r.from, r.to, 36, W - 36); }
    // bend just enough that the rest of the day stays on the paper (the finished morning may fold away off the left
    // edge); K between 0.14·W and 0.2·W so it always reads as a lens
    const cx = W * 0.46, S = 66, pad = 40;
    const last = Math.max(now + 60, ...slabs.map((s) => s.end));
    const K = Math.max(W * 0.14, Math.min(W * 0.2, (W - cx - pad) / Math.asinh((last - now) / S)));
    return fisheye(now, cx, K, S);
  });
  const textW = (s: Slab) => Math.min(190, Math.max(s.title.length * 7.3, 46) + 6);
  const EDGE = 56;                                  // the paper fades out over this many px at each end

  // the visible state of a slab: a finished thing is 'done' (frosted + check); a task whose time passed without
  // being ticked is 'open' (frosted, an empty ring to tick it — nothing is "late"); otherwise past/current/future
  type Vis = 'done' | 'open' | 'current' | 'future';
  const vis = (s: Slab, t: number): Vis => {
    if (s.done) return 'done';
    const st = stateOf(s, t);
    if (st === 'past') return s.kind === 'task' ? 'open' : 'done';
    return st;
  };

  interface Placed { s: Slab; x0: number; lx: number; w: number; v: Vis; ink: string; side: 'in' | 'above' | 'below' | 'none'; icon: boolean; prog: number }
  const placed = $derived.by((): Placed[] => {
    // short slabs grow to a 36px capsule where there is room; where the fisheye packs them tight (the far day) they
    // share the room instead of piling on top of each other (never thinner than 12px)
    const raw = slabs.map((s) => ({ s, rx0: scale.x(s.start) + 2, rx1: scale.x(s.end) - 2 }));
    const main = raw.filter((r) => !r.s.lane);
    const fit = new Map<string, [number, number]>();
    let prevEnd = -Infinity;
    main.forEach((r, i) => {
      const nextStart = main[i + 1] ? main[i + 1]!.rx0 - 3 : Infinity;
      const w = Math.max(12, r.rx1 - r.rx0, Math.min(36, nextStart - Math.max(prevEnd, -1e6)));
      let x0 = (r.rx0 + r.rx1) / 2 - w / 2;
      if (x0 < prevEnd) x0 = prevEnd;
      fit.set(r.s.id, [x0, x0 + w]);
      prevEnd = x0 + w + 3;
    });
    // labels never start inside the faded ends of the paper (EDGE px each side); one that would run off the right
    // end slides left so it ends inside it
    const rows = raw.map(({ s, rx0, rx1 }) => {
      let [x0, x1] = fit.get(s.id) ?? [rx0, rx1];
      if (s.lane && x1 - x0 < 14) { const c = (x0 + x1) / 2; x0 = c - 7; x1 = c + 7; }
      return { s, x0, x1, lx: Math.max(EDGE, Math.min(x0, W - EDGE - textW(s))) };
    }).filter((r) => r.x1 > -60 && r.x0 < W + 60);
    // a slab folded into a faded end keeps its accessible name (and the lens still reads it) but shows no label —
    // and takes no label room, so the first slab on the paper is never left nameless by ones you can't see
    const isGone = (r: { x0: number; x1: number }) => r.x1 < EDGE * 0.7 || r.x0 > W - EDGE * 0.7;
    const sides = layoutLabels(rows.filter((r) => !isGone(r)).map((r) => ({ id: r.s.id, x0: r.lx, x1: r.s.lane ? r.lx : Math.max(r.lx, r.x1), text: textW(r.s) })), 66, 10, 0);
    return rows.map((r) => {
      const v = vis(r.s, now);
      const side = sides[r.s.id] ?? 'none';
      return {
        s: r.s, x0: r.x0, lx: r.lx, w: r.x1 - r.x0, v, ink: safeInk(r.s.color, 5.5),
        side: r.s.lane ? (side === 'above' ? 'below' : side) : side,
        icon: !r.s.lane && r.x1 - r.x0 >= 40,
        prog: v === 'current' ? Math.max(0, Math.min(1, (now - r.s.start) / Math.max(1, r.s.end - r.s.start))) : 0,
      };
    });
  });

  const hours = $derived.by(() => {
    const out: { x: number; label: string; tick: boolean }[] = [];
    let last = -1e9;
    for (let h = 0; h <= 24; h++) {
      const x = scale.x(h * 60);
      if (x < 6 || x > W - 6) continue;
      const show = x - last >= 58 && x > EDGE * 0.7 && x < W - EDGE * 0.7;
      if (show) last = x;
      out.push({ x, tick: true, label: show ? new Date(2000, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric' }) : '' });
    }
    return out;
  });
  const quarters = $derived.by(() => {
    const out: number[] = [];
    let last = -1e9;
    for (let q = 0; q <= 96; q++) {
      if (q % 4 === 0) continue;
      const x = scale.x(q * 15);
      if (x < 0 || x > W || x - last < 7) continue;
      last = x;
      out.push(x);
    }
    return out;
  });

  // ---- the NOW lens: where it is, how big, what it says
  // At rest the lens hugs the slab you are in (centred on it, 10px of clear glass each side) and the needle marks
  // now. While scrubbing, needle and lens follow the pointer; on release both spring back (needle → now, lens → slab).
  let drag = $state<number | null>(null);         // needle x while scrubbing (or springing back)
  let lensDrag = $state<number | null>(null);     // lens centre while scrubbing (or springing back)
  let squash = $state(false);
  let lensEl = $state<HTMLElement>();
  const nowX = $derived(scale.x(now));
  const lx = $derived(drag ?? nowX);
  const lt = $derived(scale.t(lx));
  const under = $derived(slabAt(slabs, lt));
  const nowSlab = $derived(slabAt(slabs, now));
  const restP = $derived(nowSlab ? placed.find((p) => p.s.id === nowSlab.id && p.s.lane === 0) : undefined);
  const restX = $derived(restP ? restP.x0 + restP.w / 2 : nowX);
  const lcx = $derived(lensDrag ?? restX);
  const lensSlab = $derived(lensDrag !== null ? slabAt(slabs, scale.t(lensDrag)) : nowSlab);
  const underP = $derived(lensSlab ? placed.find((p) => p.s.id === lensSlab.id) : undefined);
  const xl = $derived(typeof document !== 'undefined' && document.documentElement.classList.contains('lens-xl'));
  const MAG = $derived(xl ? 1.16 : 1.1);
  const lensW = $derived(Math.max(96, Math.min(400, (underP && underP.s.lane === 0 ? underP.w * MAG : 64) + 20)));
  const LENS_H = H_SLAB + 26;
  const RIM = 4;                                    // px of refracting rim around the magnified core
  const lensTop = Y_SLAB - 13;
  const scrubbing = $derived(drag !== null);
  const caption = $derived.by(() => {
    if (scrubbing) return { t: fmt(Math.round(lt)), title: under?.title ?? 'Free time' };
    if (under && vis(under, now) === 'done') { const nxt = slabs.find((s) => s.start >= now && vis(s, now) !== 'done'); return { t: nxt ? `done · next at ${fmt(nxt.start)}` : 'done', title: under.title }; }
    if (under) return { t: `${Math.max(1, Math.round(under.end - now))} min left`, title: under.title };
    const nxt = slabs.find((s) => s.start > now);
    return { t: nxt ? `next at ${fmt(nxt.start)}` : 'nothing else on the clock', title: 'Free time' };
  });

  function toX(e: PointerEvent): number {
    const host = (e.currentTarget as HTMLElement).closest('.track') as HTMLElement;
    const r = host.getBoundingClientRect();
    return Math.max(0, Math.min(W, e.clientX - r.left));
  }
  let springRaf = 0;
  let press: { x: number; moved: boolean } | null = null;
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    cancelAnimationFrame(springRaf);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    press = { x: e.clientX, moved: false };
  }
  function move(e: PointerEvent) {
    if (!press || !(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
    if (!press.moved && Math.abs(e.clientX - press.x) < 4) return;
    press.moved = true;
    drag = lensDrag = toX(e);
  }
  // a press without a drag is a click: open what is under the lens
  function up() {
    const p = press;
    press = null;
    if (p && !p.moved) { if (drag === null && under) onopen(under); return; }
    if (drag !== null) springBack();
  }
  // back to now with a little overshoot, then a squash (0.94 → 1)
  function springBack() {
    const from = drag ?? nowX, lfrom = lensDrag ?? restX;
    if (reducedMotion() || (Math.abs(from - nowX) < 1 && Math.abs(lfrom - restX) < 1)) { drag = lensDrag = null; return; }
    const t0 = performance.now(), D = 620;
    const back = (k: number) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2; };
    const step = () => {
      const k = Math.max(0, Math.min(1, (performance.now() - t0) / D)), b = back(k);
      drag = from + (nowX - from) * b;
      lensDrag = lfrom + (restX - lfrom) * b;
      if (k < 1) springRaf = requestAnimationFrame(step);
      else { drag = lensDrag = null; squash = true; setTimeout(() => (squash = false), 260); }
    };
    springRaf = requestAnimationFrame(step);
  }
  function key(e: KeyboardEvent) {
    const stepMin = e.shiftKey ? 60 : 15;
    const t = scale.t(lx);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { drag = lensDrag = Math.max(0, Math.min(W, scale.x(Math.min(1439, t + stepMin)))); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { drag = lensDrag = Math.max(0, Math.min(W, scale.x(Math.max(0, t - stepMin)))); e.preventDefault(); }
    else if (e.key === 'Home' || e.key === 'Escape') { if (drag !== null) { springBack(); e.preventDefault(); } }
    else if (e.key === 'Enter' && under) { onopen(under); e.preventDefault(); }
  }
  const valueText = $derived(`${fmt(Math.round(lt))}${under ? `, ${under.title}` : ', free time'}${scrubbing ? '' : ' (now)'}`);

  const done = $derived(slabs.filter((s) => vis(s, now) === 'done').length);
  const togo = $derived(slabs.length - done);

  // week
  const W_FROM = 6 * 60, W_TO = 24 * 60;
  const wx = (m: number) => `${((Math.max(W_FROM, Math.min(W_TO, m)) - W_FROM) / (W_TO - W_FROM)) * 100}%`;
</script>

{#snippet slabsLayer(live: boolean)}
  {#each placed as p (p.s.id)}
    {@const I = SLAB_ICON[p.s.icon]}
    <div class="slab {p.v}" class:thin={p.s.lane === 1} class:slim={p.side !== 'in'}
      style="left:{p.x0}px;width:{p.w}px;top:{p.s.lane ? Y_THIN : Y_SLAB}px;--c:{p.s.color};--cs:{p.ink};--p:{p.prog}">
      {#if p.icon}
        {#if live && p.s.kind === 'task' && (p.v === 'open' || p.v === 'current')}
          <button type="button" class="bi tick" aria-label="Mark “{p.s.title}” done" onclick={(e) => ondone(p.s, e.currentTarget)}>
            <span class="ic"><I size={19} /></span><span class="ck"><Check size={19} /></span>
          </button>
        {:else}
          <span class="bi" aria-hidden="true">{#if p.v === 'done'}<Check size={19} />{:else if p.v === 'open'}<Circle size={17} />{:else}<I size={19} />{/if}</span>
        {/if}
      {/if}
      {#if p.side === 'in'}
        {#if live}<button type="button" class="bt" onclick={() => onopen(p.s)}><b>{p.s.title}</b><em>{fmt(p.s.start)}</em></button>
        {:else}<span class="bt"><b>{p.s.title}</b><em>{fmt(p.s.start)}</em></span>{/if}
      {:else if live}
        <button type="button" class="hit" aria-label="{p.s.title}, {fmt(p.s.start)}" onclick={() => onopen(p.s)}></button>
      {/if}
      {#if p.v === 'current'}
        <!-- the part of now that has passed is poured: the same slab in its tinted glass, cut at the elapsed edge,
             so the label turns from ink to white exactly where the colour has reached -->
        <span class="fillc" aria-hidden="true">
          {#if p.icon}<span class="bi"><span class="ic"><I size={19} /></span>{#if p.s.kind === 'task'}<span class="ck"><Check size={19} /></span>{/if}</span>{/if}
          {#if p.side === 'in'}<span class="bt"><b>{p.s.title}</b><em>{fmt(p.s.start)}</em></span>{/if}
        </span>
        <i class="meniscus" aria-hidden="true"></i>
      {/if}
    </div>
    {#if p.side === 'above' || p.side === 'below'}
      <div class="lbl {p.side} {p.v}" class:under={p.side === 'above' && p.lx < lx + 50 && p.lx + textW(p.s) > lx - 50} style="left:{p.lx}px;max-width:{Math.max(90, W - p.lx - 8)}px;top:{p.side === 'above' ? 20 : Y_BELOW}px" aria-hidden="true">
        <b>{p.s.title}</b><em>{fmt(p.s.start)}</em>
      </div>
    {/if}
  {/each}
{/snippet}

<section class="ribbon" aria-labelledby="rb-h">
  <header>
    <h2 id="rb-h">{view === 'week' ? 'Your week' : 'Your day'}</h2>
    {#if view === 'day'}<span class="meta num">{done} done · {togo} to go</span>{/if}
    <span class="sp"></span>
    {#if view === 'day'}
      <button type="button" class="lin" aria-pressed={linear} onclick={() => (linear = !linear)}>Linear time</button>
    {/if}
    <div class="seg"><Segmented label="Ribbon view" size="sm" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]} bind:value={view} /></div>
  </header>

  {#if view === 'day'}
    <div class="track" style="height:{HEIGHT}px" bind:clientWidth={W}>
      <div class="hours" aria-hidden="true">
        {#each hours as h, i (i)}{#if h.label && Math.abs(h.x - lx) > 34}<span style="left:{h.x}px">{h.label}</span>{/if}{/each}
      </div>
      <div class="groove" style="top:{Y_SLAB}px;height:{H_SLAB}px" aria-hidden="true">
        {#each quarters as x, i (i)}<i style="left:{x}px"></i>{/each}
        {#each hours as h, i (i)}<i class="h" style="left:{h.x}px"></i>{/each}
      </div>
      {#if !slabs.length}
        <p class="empty" style="top:{Y_SLAB + 18}px">Nothing on the clock yet. Type “Gym at 6pm” below and it lands here.</p>
      {/if}
      <div class="layer">{@render slabsLayer(true)}</div>

      <!-- the NOW lens -->
      <div class="needle" style="left:{lx}px;top:{lensTop - 10}px" aria-hidden="true"></div>
      <div class="nowtag num" style="left:{lx}px;top:{lensTop - 30}px" aria-hidden="true"><span class="live"></span>{fmt(Math.round(lt))}</div>
      <div class="nowlens" class:scrub={scrubbing} class:squash bind:this={lensEl}
        style="left:{lcx - lensW / 2}px;top:{lensTop}px;width:{lensW}px;height:{LENS_H}px"
        use:lens={{ bezel: 16, disp: 12, ca: xl ? 0.25 : 0, mag: MAG, radius: LENS_H / 2 }}
        role="slider" tabindex="0" aria-label="Now lens — drag or use the arrow keys to look through the day"
        aria-valuemin={0} aria-valuemax={1439} aria-valuenow={Math.round(lt)} aria-valuetext={valueText}
        onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => { press = null; if (drag !== null) springBack(); }} onkeydown={key} onblur={() => { if (drag !== null) springBack(); }}>
        <!-- the core: a crisp, magnified copy of the groove and slabs (vector, not a bitmap); the rim band around it
             shows the paper refracted by the lens filter -->
        <div class="core" aria-hidden="true">
          <div class="mag" inert style="left:{-(lcx - lensW / 2) - RIM}px;top:{-lensTop - RIM}px;width:{W}px;height:{HEIGHT}px;transform-origin:{lcx}px {lensTop + LENS_H / 2}px;transform:scale({MAG})">
            <div class="groove" style="top:{Y_SLAB}px;height:{H_SLAB}px">
              {#each quarters as x, i (i)}<i style="left:{x}px"></i>{/each}
              {#each hours as h, i (i)}<i class="h" style="left:{h.x}px"></i>{/each}
            </div>
            {@render slabsLayer(false)}
          </div>
        </div>
        <i class="mneedle" aria-hidden="true" style="left:{lcx + (lx - lcx) * MAG - (lcx - lensW / 2)}px"></i>
        <i class="spec" aria-hidden="true"></i>
      </div>
      <p class="cap" style="left:{Math.max(120, Math.min(W - 120, lx))}px;top:{HEIGHT - 26}px"><b>{caption.title}</b> · {caption.t}</p>
    </div>
  {:else if week}
    <div class="week" role="list" aria-label="This week">
      {#each week as d (d.day)}
        <div class="wrow" class:today={d.today} role="listitem" aria-label="{d.label}: {d.slabs.length} timed {d.slabs.length === 1 ? 'thing' : 'things'}">
          <span class="wd">{d.label}</span>
          <div class="wtrack" aria-hidden="true">
            {#each d.slabs as s (s.id)}<i class:done={s.done || (d.today && s.end <= now)} style="left:{wx(s.start)};width:max(6px, calc({wx(s.end)} - {wx(s.start)}));--c:{s.color}" title="{fmt(s.start)} {s.title}"></i>{/each}
            {#if d.today}<b class="wnow" style="left:{wx(now)}"></b>{/if}
          </div>
          <span class="wn num">{d.slabs.length || ''}</span>
        </div>
      {/each}
      <div class="waxis" aria-hidden="true">{#each [6, 9, 12, 15, 18, 21, 24] as h (h)}<span style="left:{wx(h * 60)}">{new Date(2000, 0, 1, h % 24).toLocaleTimeString(undefined, { hour: 'numeric' })}</span>{/each}</div>
    </div>
  {/if}
</section>

<style>
  .ribbon { position: relative; margin: var(--space-2) -24px 0; }
  header { display: flex; align-items: center; gap: 12px; padding: 0 24px; min-height: 40px; }
  .ribbon header h2 { font-size: 13px; font-weight: 600; color: var(--text-3); letter-spacing: 0; font-family: inherit; }
  .meta { font-size: 13px; color: var(--text-3); }
  .sp { flex: 1; }
  .lin { height: 32px; padding: 0 12px; border-radius: 999px; border: 0; background: none; color: var(--text-2); font-weight: 600; font-size: 13px; cursor: pointer; }
  .lin[aria-pressed='true'] { background: rgba(14, 21, 48, .06); color: var(--text); box-shadow: inset 0 0 0 .5px var(--border-strong); }
  .seg { width: 168px; }

  .track { position: relative; overflow: hidden; touch-action: pan-y;
    -webkit-mask: linear-gradient(90deg, transparent 0, #000 56px, #000 calc(100% - 56px), transparent); mask: linear-gradient(90deg, transparent 0, #000 56px, #000 calc(100% - 56px), transparent); }
  .hours { position: absolute; left: 0; right: 0; top: 0; height: 16px; }
  .hours span { position: absolute; top: 0; transform: translateX(-50%); font: 500 11.5px/1 var(--font-mono, ui-monospace, monospace); color: var(--text-3); white-space: nowrap; }
  .groove { position: absolute; left: -20px; right: -20px; border-radius: 999px;
    background: linear-gradient(180deg, rgba(14, 21, 48, .05), rgba(14, 21, 48, .02));
    box-shadow: inset 0 1.5px 3px rgba(14, 21, 48, .10), inset 0 0 0 .5px rgba(14, 21, 48, .10), 0 1px 0 #fff; }
  .groove i { position: absolute; top: 22px; bottom: 22px; width: 1px; margin-left: 20px; background: rgba(14, 21, 48, .09); }
  .groove i.h { top: 12px; bottom: 12px; background: rgba(14, 21, 48, .18); }
  /* empty day: the line sits on the left half of the groove so the NOW lens (centred on now) never covers it */
  .empty { position: absolute; left: 24px; max-width: calc(50% - 96px); text-align: left; color: var(--text-2); font-size: 15px; line-height: 1.35; }
  .layer, .mag { position: absolute; inset: 0; }

  /* ---- slabs: tinted glass that casts its colour onto the paper ---- */
  .slab { position: absolute; height: 60px; border-radius: 999px; display: flex; align-items: center; gap: 10px; padding: 0 8px; white-space: nowrap; color: #fff;
    background: linear-gradient(180deg, rgba(255, 255, 255, .34), rgba(255, 255, 255, 0) 24%),
      linear-gradient(180deg, color-mix(in srgb, var(--cs) 94%, #fff), var(--cs) 30%, color-mix(in srgb, var(--cs) 86%, #000));
    box-shadow: inset 0 1.2px 0 rgba(255, 255, 255, .7), inset 0 -2px 0 color-mix(in srgb, var(--cs) 70%, #000), inset 0 0 0 .5px color-mix(in srgb, var(--cs) 60%, #000),
      0 16px 26px -14px color-mix(in srgb, var(--c) 85%, transparent), 0 26px 40px -22px color-mix(in srgb, var(--c) 55%, transparent); }
  .slab.slim { justify-content: center; padding: 0; }
  .slab.thin { height: 12px; padding: 0; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), 0 6px 12px -6px color-mix(in srgb, var(--c) 70%, transparent); }
  .bi { position: relative; z-index: 1; width: 44px; height: 44px; border-radius: 50%; flex: none; display: grid; place-items: center; color: inherit; border: 0; padding: 0;
    background: radial-gradient(circle at 35% 25%, rgba(255, 255, 255, .55), rgba(255, 255, 255, .16) 60%); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .8), inset 0 -1px 2px rgba(0, 0, 0, .12);
    filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .15)); }
  .slab.slim .bi { width: 38px; height: 38px; }
  .bi.tick { cursor: pointer; }
  .bi.tick .ck { position: absolute; inset: 0; display: grid; place-items: center; opacity: 0; transition: opacity var(--dur-fast, .16s) ease; }
  .bi.tick .ic { transition: opacity var(--dur-fast, .16s) ease; }
  .bi.tick:hover .ck, .bi.tick:focus-visible .ck { opacity: 1; }
  .bi.tick:hover .ic, .bi.tick:focus-visible .ic { opacity: 0; }
  .bt { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: flex-start; line-height: 1.2; min-width: 0; border: 0; background: none; color: inherit; padding: 0 8px 0 0; text-align: left; cursor: pointer; font: inherit; }
  .bt b { font-weight: 650; font-size: 15px; letter-spacing: -.01em; text-shadow: 0 1px 2px rgba(0, 0, 0, .25); overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .bt em { font: 500 12px/1.3 var(--font-mono, ui-monospace, monospace); font-style: normal; text-shadow: 0 1px 2px rgba(0, 0, 0, .25); }
  .hit { position: absolute; inset: 0; border: 0; background: none; border-radius: inherit; cursor: pointer; padding: 0; }
  .slab .bi.tick { z-index: 1; }

  /* the past frosts over: paper, its colour at a third, a check */
  .slab.done, .slab.open { color: var(--text-2);
    background: linear-gradient(180deg, rgba(255, 255, 255, .92), color-mix(in srgb, var(--c) 14%, #fff));
    box-shadow: inset 0 1px 0 #fff, inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent), 0 10px 20px -14px color-mix(in srgb, var(--c) 40%, transparent); }
  .slab.done .bi, .slab.open .bi { color: color-mix(in srgb, var(--cs) 85%, #000); background: color-mix(in srgb, var(--c) 12%, #fff); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 26%, transparent); filter: none; }
  .slab.done .bt b, .slab.done .bt em, .slab.open .bt b, .slab.open .bt em { text-shadow: none; }
  .slab.done .bt em, .slab.open .bt em { color: var(--text-3); }
  .slab.open { box-shadow: inset 0 1px 0 #fff, inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); background: rgba(255, 255, 255, .7); }
  /* now: clear glass, filling with its colour */
  .slab.current { color: var(--text); overflow: hidden;
    background: linear-gradient(180deg, rgba(255, 255, 255, .9), rgba(255, 255, 255, .66));
    box-shadow: inset 0 1.2px 0 #fff, inset 0 0 0 1.5px color-mix(in srgb, var(--c) 55%, transparent), 0 0 0 4px color-mix(in srgb, var(--c) 14%, transparent), 0 16px 28px -14px color-mix(in srgb, var(--c) 70%, transparent); }
  .slab.current > .bi { color: var(--cs); background: radial-gradient(circle at 35% 25%, #fff, color-mix(in srgb, var(--c) 12%, #fff) 70%); box-shadow: inset 0 1px 0 #fff, inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); filter: none; }
  .slab.current > .bt b, .slab.current > .bt em { text-shadow: none; }
  .slab.current > .bt em { color: var(--text-2); }
  .fillc { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; gap: 10px; padding: 0 8px; color: #fff; pointer-events: none; border-radius: inherit;
    clip-path: inset(0 calc(100% - var(--p) * 100%) 0 0);
    background: linear-gradient(180deg, rgba(255, 255, 255, .34), rgba(255, 255, 255, 0) 24%),
      linear-gradient(180deg, color-mix(in srgb, var(--cs) 94%, #fff), var(--cs) 30%, color-mix(in srgb, var(--cs) 86%, #000));
    box-shadow: inset 0 1.2px 0 rgba(255, 255, 255, .7), inset 0 -2px 0 color-mix(in srgb, var(--cs) 70%, #000); }
  .slab.slim .fillc { justify-content: center; padding: 0; }
  .fillc .bt { cursor: default; }
  .fillc .bi .ck { position: absolute; inset: 0; display: grid; place-items: center; opacity: 0; }
  .slab.current:has(.bi.tick:hover, .bi.tick:focus-visible) .fillc .ic { opacity: 0; }
  .slab.current:has(.bi.tick:hover, .bi.tick:focus-visible) .fillc .ck { opacity: 1; }
  /* the bright edge of the poured part, like a meniscus seen side-on */
  .meniscus { position: absolute; z-index: 3; top: 3px; bottom: 3px; left: calc(var(--p) * 100%); width: 2px; margin-left: -1px; border-radius: 2px; pointer-events: none;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0), #fff 30%, #fff 70%, rgba(255, 255, 255, 0)); box-shadow: 0 0 5px color-mix(in srgb, var(--c) 45%, #fff); }

  .lbl { position: absolute; display: flex; flex-direction: column; line-height: 1.2; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text); pointer-events: none; }
  /* a label the NOW tag sits on steps back (the caption under the lens says the same thing) */
  .lbl.under { opacity: 0; }
  .lbl { transition: opacity var(--t-fast, 160ms) ease; }
  .lbl b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
  .lbl em { font: 500 11.5px/1.3 var(--font-mono, ui-monospace, monospace); font-style: normal; color: var(--text-3); }
  .lbl.done b, .lbl.open b { color: var(--text-2); font-weight: 550; }

  /* ---- the NOW lens ---- */
  .needle { position: absolute; width: 2px; height: 104px; margin-left: -1px; border-radius: 2px; z-index: 3; pointer-events: none;
    background: linear-gradient(180deg, #ff4a1c 0 10px, transparent 10px calc(100% - 10px), #ff4a1c calc(100% - 10px)); }
  .nowtag { position: absolute; z-index: 6; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 12px;
    font: 650 12.5px/1.2 var(--font-mono, ui-monospace, monospace); color: #a8290a; white-space: nowrap; pointer-events: none;
    background: rgba(255, 255, 255, .94); box-shadow: 0 0 0 .5px rgba(168, 41, 10, .28), 0 4px 10px -4px rgba(168, 41, 10, .3); }
  .live { width: 7px; height: 7px; border-radius: 50%; background: #ff4a1c; box-shadow: 0 0 0 3px rgba(255, 74, 28, .2); animation: pulse 2s infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 6px rgba(255, 74, 28, 0); } }
  .nowlens { position: absolute; z-index: 5; border-radius: 999px; overflow: hidden; cursor: grab; touch-action: none; outline-offset: 4px;
    transition: width var(--t-fast, 160ms) var(--ease-out, ease), left 0s;
    background: radial-gradient(60% 50% at 30% 8%, rgba(255, 255, 255, .5), rgba(255, 255, 255, 0) 70%), radial-gradient(50% 40% at 72% 100%, rgba(255, 255, 255, .4), rgba(255, 255, 255, 0) 70%), rgba(255, 255, 255, .05);
    -webkit-backdrop-filter: var(--lens, ) blur(0.5px) brightness(1.03); backdrop-filter: var(--lens, ) blur(0.5px) brightness(1.03);
    box-shadow: inset 2px 2px 1px -1px rgba(255, 255, 255, .95), inset -2px -2px 1px -1px rgba(255, 255, 255, .8), inset 0 0 0 1px rgba(255, 255, 255, .35),
      inset 0 -10px 22px -8px rgba(255, 255, 255, .7), inset 0 10px 18px -10px rgba(255, 255, 255, .8), inset 10px 0 20px -14px rgba(14, 21, 48, .18), inset -10px 0 20px -14px rgba(14, 21, 48, .18),
      0 0 0 .6px rgba(14, 21, 48, .16), 0 2px 3px rgba(14, 21, 48, .08), 0 24px 40px -18px rgba(14, 21, 48, .35); }
  .nowlens::before { content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.6px; pointer-events: none; z-index: 3;
    background: conic-gradient(from 210deg, rgba(255, 255, 255, .95), rgba(170, 205, 255, .6) 12%, rgba(255, 255, 255, .2) 25%, rgba(255, 190, 170, .55) 46%, rgba(255, 255, 255, .95) 52%, rgba(200, 180, 255, .5) 66%, rgba(255, 255, 255, .25) 80%, rgba(170, 235, 205, .5) 92%, rgba(255, 255, 255, .95));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
  .nowlens.scrub { cursor: grabbing; }
  .nowlens.squash { animation: squash .26s var(--spring, cubic-bezier(.34, 1.4, .5, 1)); }
  @keyframes squash { 0% { transform: scale(.94, 1.04); } 100% { transform: none; } }
  .nowlens .core { position: absolute; inset: 4px; border-radius: inherit; overflow: hidden; pointer-events: none; background: var(--bg, #f5f6f9);
    box-shadow: inset 0 0 0 .5px rgba(14, 21, 48, .08); }
  .nowlens .mag { position: absolute; inset: auto; pointer-events: none; }
  .nowlens .mneedle { position: absolute; top: 4px; bottom: 4px; width: 2px; margin-left: -1px; z-index: 2; pointer-events: none; border-radius: 1px;
    background: linear-gradient(180deg, #ff4a1c 0 9px, transparent 9px calc(100% - 9px), #ff4a1c calc(100% - 9px)); }
  .nowlens .mag :global(.lbl) { display: none; }
  .nowlens .spec { position: absolute; left: 14%; top: 7px; width: 34%; height: 14px; border-radius: 50%; background: linear-gradient(180deg, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0)); filter: blur(1.5px); opacity: .8; z-index: 2; pointer-events: none; }
  .cap { position: absolute; z-index: 4; transform: translateX(-50%); font-size: 14px; color: var(--text-2); white-space: nowrap; }
  .cap b { color: var(--text); font-weight: 650; }

  /* ---- week ---- */
  .week { position: relative; padding: 6px 24px 30px; display: grid; gap: 8px; }
  .wrow { display: grid; grid-template-columns: 76px 1fr 24px; align-items: center; gap: 12px; height: 26px; }
  .wd { font-size: 13px; font-weight: 600; color: var(--text-2); }
  .wrow.today .wd { color: var(--text); }
  .wtrack { position: relative; height: 20px; border-radius: 999px; background: rgba(14, 21, 48, .045); box-shadow: inset 0 1px 2px rgba(14, 21, 48, .08), inset 0 0 0 .5px var(--border); }
  .wtrack i { position: absolute; top: 3px; height: 14px; border-radius: 999px; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 78%, #fff), var(--c)); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .55); }
  .wtrack i.done { background: color-mix(in srgb, var(--c) 30%, #fff); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 40%, transparent); }
  .wnow { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: 2px; background: #ff4a1c; }
  .wn { font-size: 12px; color: var(--text-3); text-align: right; }
  .waxis { position: relative; margin-left: 88px; margin-right: 36px; height: 16px; }
  .waxis span { position: absolute; transform: translateX(-50%); font: 500 11px var(--font-mono, ui-monospace, monospace); color: var(--text-3); white-space: nowrap; }

  @media (prefers-reduced-motion: reduce) { .live { animation: none; } .nowlens.squash { animation: none; } }
  :global([data-reduce-motion='true']) .live { animation: none; }
  @media (prefers-contrast: more) { .slab { box-shadow: inset 0 0 0 1px var(--border-strong); } .nowlens::before { background: var(--border-strong); } }
  @media (forced-colors: active) { .slab { border: 1px solid CanvasText; } .nowlens { border: 2px solid Highlight; } }
</style>
