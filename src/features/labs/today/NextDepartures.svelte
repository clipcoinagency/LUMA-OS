<script lang="ts">
  // Phone "Next departures" (DESIGN §6.3, from Timetable): the block in service (a glass card with a course bar, time left, Stop),
  // then the next two with "Boards in 20 min" / "On time" / "Flex · movable". Tap a row's title to open it on the Line.
  import type { DayBlock, DayModel } from '../logic/day';
  import { meridian } from '../data/store.svelte';
  import { fmtDrift, fmtDur, hm } from '../logic/time';
  import LbButton from '../ui/LbButton.svelte';
  import { nextDepartures } from './sheet';

  let { dm, minute, onopen, ontimer }: { dm: DayModel; minute: number; onopen: (id: string) => void; ontimer: (b: DayBlock) => void } = $props();

  const rows = $derived(nextDepartures(dm.blocks, minute, 3));
  const nextId = $derived(dm.next?.item.id ?? null);
  const timerOn = (b: DayBlock) => meridian.runningTimer?.itemId === b.item.id;
  const after = (b: DayBlock) => rows.find((r) => r.start >= b.end && r !== b) ?? dm.blocks.find((r) => r.start >= (b.item.end ?? b.end) && r !== b && r.state !== 'buffer');
</script>

<section class="lb-nd" aria-label="Next departures">
  <p class="lb-h">Next departures</p>
  {#if rows.length === 0}
    <p class="lb-none">No more departures today · {fmtDur(dm.capacity.freeMin)} open</p>
  {:else}
    <ul>
      {#each rows as b (b.item.id)}
        {@const run = b.state === 'running'}
        {@const due = !run && b.start <= minute}
        <li class="lb-a-{b.item.area}" class:lb-run={run}>
          <button type="button" class="lb-main" onclick={() => onopen(b.item.id)} aria-label="Open {b.item.title} on the Line">
            <span class="lb-t">{#if !run}<span class="lb-tm">{hm(b.start)}</span>{/if}{b.item.title}{#if run && b.item.context}<span class="lb-ctx">{' '}· {b.item.context}</span>{/if}</span>
            {#if run}
              {@const end = b.item.end ?? b.end}
              {@const nx = after(b)}
              <span class="lb-s">{minute > end ? `ran ${fmtDrift(minute - end)}m` : `${fmtDur(Math.max(0, end - minute))} left`}{#if nx}{' '}· then {nx.item.title} {hm(nx.start)}{/if}{#if b.drift !== null && b.drift >= 5}{' '}· <em>{Math.round(b.drift)} min behind plan</em>{/if}</span>
            {:else if due}
              <span class="lb-s">Due now · until {hm(b.end)}</span>
            {:else if b.item.id === nextId}
              <span class="lb-s"><span class="lb-boards">Boards in {fmtDur(Math.max(0, Math.round(b.start - minute)))}</span></span>
            {:else}
              <span class="lb-s">{b.state === 'ahead-fixed' ? 'On time' : 'Flex · movable'} · {fmtDur(b.end - b.start)}</span>
            {/if}
          </button>
          {#if run || due}
            <LbButton size="touch" variant={run ? 'outline' : 'quiet'} onclick={() => ontimer(b)} label="{timerOn(b) ? 'Stop' : 'Start'} the timer on {b.item.title}">{timerOn(b) ? 'Stop' : 'Start'}</LbButton>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  /* Phone next departures (GLASS.md §9.7): sits in a phone panel. Rows split by soft hairlines; the row in service is a
     white glass card with a course "now" bar; "Boards in" is an accent pill. */
  .lb-nd :where(p, ul) { margin: 0; }
  .lb-h { padding: 0 2px 6px; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-none { padding: 8px 2px 4px; font: 400 14px/1.4 var(--lb-f-ui); color: var(--lb-ink-2); }
  ul { list-style: none; padding: 0; display: grid; gap: 2px; }
  li { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: center; min-height: 44px; padding: 6px 2px; border-top: 1px solid var(--lb-rule-2); }
  li:first-child { border-top: 0; }
  /* course: the row in service is "now" (§5.6) */
  li.lb-run {
    min-height: 60px; padding: 8px 10px 8px 14px; border-top: 0; border-radius: var(--lb-r-md);
    background: var(--lb-glass-thumb); box-shadow: inset 3px 0 0 var(--lb-course), var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1);
  }
  li.lb-run + li { border-top: 0; }
  .lb-main { display: grid; min-width: 0; margin: 0; padding: 0; border: 0; border-radius: var(--lb-r-sm); background: none; box-shadow: none; text-align: left; color: inherit; font: inherit; cursor: pointer; }
  .lb-main > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-t { font: 600 15px/1.3 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-tm { display: inline-block; min-width: 48px; font-weight: 600; color: var(--lb-ink-2); }
  .lb-ctx { font-weight: 600; }
  .lb-run .lb-t { font-size: 17px; letter-spacing: var(--lb-track-title); }
  .lb-s { margin-top: 2px; font: 400 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  li:not(.lb-run) .lb-s { padding-left: 48px; }
  .lb-s em { font-style: normal; font-weight: 600; color: var(--lb-course); }
  .lb-boards {
    display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: var(--lb-r-pill);
    background: var(--lb-accent-t); box-shadow: inset 0 0 0 1px var(--lb-accent-p); color: var(--lb-accent-ink); font-weight: 600; font-size: 12.5px;
  }
</style>
