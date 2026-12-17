<script lang="ts">
  // Soft (the pink look) only: a page-a-day wall calendar. Tear off today's page to see tomorrow's, put it
  // back to look at yesterday's. It only changes what you are looking at — nothing is saved or edited.
  import { Plus } from '@lucide/svelte';
  import { clock } from '../../lib/clock.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { upcomingEvents } from '../../lib/domain/daily';
  import { addDays, formatDateKey, fromDateKey } from '../../lib/util/dates';
  import { reducedMotion } from '../../lib/motion';
  import { openQuick } from '../quick/quick.svelte';
  import type { CalendarEvent } from '../../lib/db/schema';

  let offset = $state(0);            // days away from today
  let tearing = $state(false);       // the top page is coming off
  let placing = $state(false);       // a page is being put back
  let events = $state<CalendarEvent[]>([]);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const day = $derived(addDays(clock.today, offset));
  const next = $derived(addDays(clock.today, offset + 1));
  const parts = (d: string) => ({
    dow: formatDateKey(d, { weekday: 'long' }),
    month: formatDateKey(d, { month: 'long' }),
    year: formatDateKey(d, { year: 'numeric' }),
    num: Number(d.slice(8, 10)),
  });
  const shown = $derived(parts(day));
  const under = $derived(parts(next));
  const rel = $derived(offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : offset === -1 ? 'Yesterday' : offset > 0 ? `In ${offset} days` : `${-offset} days ago`);

  $effect(() => {
    void changes.version;
    const d = day;
    void upcomingEvents(d, 0, 4).then((rows) => { if (d === day) events = rows.filter((e) => e.date === d); });
  });
  $effect(() => () => { if (timer) clearTimeout(timer); });

  function time(t: string | null): string {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number) as [number, number];
    const d = fromDateKey(clock.today);
    d.setHours(h, m);
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(d);
  }

  function settle(ms: number, done: () => void) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(done, ms);
  }
  function tear() {
    if (tearing || placing) return;
    if (reducedMotion()) { offset += 1; return; }
    tearing = true;
    settle(640, () => { offset += 1; tearing = false; });
  }
  function back() {
    if (tearing || placing) return;
    offset -= 1;
    if (reducedMotion()) return;
    placing = true;
    settle(520, () => { placing = false; });
  }
  function today() {
    if (offset === 0 || tearing) return;
    offset = 0;
    placing = false;
  }
</script>

<section class="cal" aria-label="Tear-off calendar">
  <div class="pad">
    <div class="rings" aria-hidden="true">{#each Array(7) as _, i (i)}<i></i>{/each}</div>

    <!-- the page underneath: the next day, waiting -->
    <div class="leaf under" aria-hidden="true">
      <div class="sheet">
        <div class="band"><span>{under.month}</span><span>{under.year}</span></div>
        <div class="num">{under.num}</div>
        <div class="dow">{under.dow}</div>
      </div>
    </div>

    <div class="leaf top" class:tearing class:placing>
      <div class="sheet">
        <div class="band"><span>{shown.month}</span><span>{shown.year}</span></div>
        <div class="perf" aria-hidden="true"></div>
        <div class="num" aria-label="{shown.dow}, {shown.month} {shown.num}">{shown.num}</div>
        <div class="dow">{shown.dow}<small>{rel}</small></div>
        <ul class="plans" aria-label="Plans for {rel.toLowerCase()}">
          {#each events as e (e.id)}
            <li><span class="t">{e.allDay ? 'All day' : time(e.startTime)}</span><span class="w">{e.title}</span></li>
          {:else}
            <li class="none">A blank page — nothing planned.</li>
          {/each}
        </ul>
      </div>
    </div>
  </div>

  <div class="acts">
    <button type="button" class="tear" onclick={tear} disabled={tearing}>Tear off this page</button>
    <button type="button" class="ghost" onclick={back} disabled={tearing}>Put back a page</button>
    {#if offset !== 0}<button type="button" class="ghost" onclick={today} disabled={tearing}>Back to today</button>{/if}
    <button type="button" class="ghost add" onclick={() => openQuick('event')}><Plus size={14} aria-hidden="true" />Add plan</button>
  </div>
</section>

<style>
  .cal { display: grid; gap: var(--space-3); min-width: 0; }
  .pad { position: relative; min-height: 292px; padding-top: 14px; }
  /* thickness: two pages peeking out behind the stack */
  .pad::before, .pad::after { content: ''; position: absolute; left: 10px; right: 10px; top: 24px; bottom: 0; border-radius: 16px 16px 26px 26px; background: #fff; border: 2px solid #ffd0e3; z-index: 0; }
  .pad::before { transform: rotate(-1.6deg) translateY(5px); } .pad::after { transform: rotate(1.3deg) translateY(8px); background: #fff7fb; }

  .rings { position: absolute; z-index: 6; left: 0; right: 0; top: 0; display: flex; justify-content: space-evenly; padding: 0 12px; pointer-events: none; }
  .rings i { width: 11px; height: 30px; border-radius: 99px; background: linear-gradient(90deg, #fff, #cdb8ff 55%, #a47bff); box-shadow: 0 2px 3px rgba(60, 20, 70, .3); position: relative; }
  .rings i::after { content: ''; position: absolute; left: 50%; bottom: -5px; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: #5a2a50; opacity: .45; }

  .leaf { position: absolute; inset: 14px 0 0; z-index: 2; filter: drop-shadow(0 6px 0 rgba(214, 58, 120, .22)) drop-shadow(0 14px 14px rgba(214, 58, 120, .16)); }
  .leaf.under { z-index: 1; transform: translateY(2px) scale(.985); transform-origin: 50% 0; }
  .sheet {
    position: relative; height: 100%; padding: 0 var(--space-4) var(--space-4); display: grid; align-content: start; justify-items: center; text-align: center;
    background: #fffdf8; border-radius: 16px 16px 0 0; overflow: hidden;
    /* scalloped bottom edge, like a page torn from a block */
    --sc: 7px;
    -webkit-mask: linear-gradient(#000 0 0) top / 100% calc(100% - var(--sc)) no-repeat, radial-gradient(circle at 50% 0, #000 calc(var(--sc) - .5px), transparent var(--sc)) bottom / calc(var(--sc) * 2) var(--sc) repeat-x;
            mask: linear-gradient(#000 0 0) top / 100% calc(100% - var(--sc)) no-repeat, radial-gradient(circle at 50% 0, #000 calc(var(--sc) - .5px), transparent var(--sc)) bottom / calc(var(--sc) * 2) var(--sc) repeat-x;
  }
  .band { width: calc(100% + var(--space-4) * 2); display: flex; justify-content: space-between; align-items: baseline; padding: 22px var(--space-5) 8px; background: var(--accent-grad); color: #fff; font-weight: 800; letter-spacing: .02em; text-shadow: 0 1px 0 rgba(141, 31, 85, .45); }
  .band span:first-child { font-family: var(--font-hand); font-size: 1.5rem; letter-spacing: 0; line-height: 1; }
  .band span:last-child { font-size: var(--text-sm); opacity: .9; }
  .perf { width: calc(100% + var(--space-4) * 2); height: 0; border-top: 3px dotted rgba(255, 255, 255, .85); margin-top: -3px; position: relative; z-index: 1; }
  .num { font-family: var(--font-hand); font-weight: 700; font-size: clamp(5.4rem, 8vw, 6.6rem); line-height: .95; color: var(--accent); margin-top: var(--space-2); text-shadow: 3px 3px 0 #ffd0e3; font-variant-numeric: tabular-nums; }
  .dow { font-weight: 800; color: var(--text); display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; justify-content: center; }
  .dow small { font-size: var(--text-xs); font-weight: 800; text-transform: none; letter-spacing: 0; color: var(--accent-ink); background: var(--accent-soft); padding: 2px 9px; border-radius: 99px; }
  .plans { list-style: none; margin: var(--space-3) 0 0; padding: 0; display: grid; gap: 6px; width: 100%; text-align: left; }
  .plans li { display: flex; gap: 8px; align-items: baseline; padding: 5px 10px; border-radius: 10px; background: #fff0f6; font-size: var(--text-sm); min-width: 0; }
  .plans .t { flex: none; font-weight: 800; color: var(--accent-ink); font-size: var(--text-xs); }
  .plans .w { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 650; }
  .plans li.none { justify-content: center; background: none; border: 2px dashed #ffc5dc; color: var(--text-2); font-family: var(--font-hand); font-size: 1.1rem; }

  /* tear: pulled from the corner, then it drops away */
  .top.tearing { animation: tear-off 640ms cubic-bezier(.5, 0, .75, .4) forwards; transform-origin: 96% 6%; z-index: 4; }
  .top.placing { animation: put-back 520ms var(--ease-emphasis) both; transform-origin: 96% 6%; }
  @keyframes tear-off {
    0% { transform: rotate(0); }
    22% { transform: rotate(-3deg) translate(-4px, -3px); }
    100% { transform: translate(-70px, 150px) rotate(-26deg); opacity: 0; }
  }
  @keyframes put-back { from { transform: translate(-60px, 120px) rotate(-22deg); opacity: 0; } 70% { opacity: 1; } }

  .acts { display: flex; flex-wrap: wrap; gap: 8px; }
  .acts button { height: 38px; padding: 0 14px; border-radius: 999px; font: inherit; font-weight: 800; font-size: var(--text-sm); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
  .acts button:disabled { opacity: .55; cursor: default; }
  .tear { border: 0; color: #fff; background: var(--accent-grad); box-shadow: 0 3px 0 #8d1f55, 0 8px 14px rgba(214, 58, 120, .25); transition: transform .12s var(--ease-out), box-shadow .12s var(--ease-out); }
  .tear:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 0 0 #8d1f55, 0 3px 6px rgba(214, 58, 120, .2); }
  .ghost { border: 2px solid #ffc5dc; background: #fff; color: var(--accent-ink); }
  .ghost:hover:not(:disabled) { border-color: var(--accent); }
  .acts button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

  @media (prefers-reduced-motion: reduce) { .top.tearing, .top.placing { animation: none; } }
  :global(:root[data-reduce-motion='true']) .top.tearing, :global(:root[data-reduce-motion='true']) .top.placing { animation: none; }
</style>
