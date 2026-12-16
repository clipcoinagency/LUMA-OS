<script lang="ts">
  // Proof habits (DESIGN §5.8): habits that tick themselves from Life OS data — last 30 days as 30 cells, "17 / 30",
  // never a streak. Today's cell is a course outline until it is done (course fill once it is). Read-only.
  import type { ProofRow } from '../logic/proof';

  let { rows, loading = false }: { rows: ProofRow[]; loading?: boolean } = $props();
</script>

<section class="lb-proof" aria-labelledby="lb-proof-h">
  <p class="lb-fh"><b id="lb-proof-h">Proof habits</b><span>last 30 days · ticked from your data</span></p>
  {#if rows.length === 0}
    <p class="lb-empty">{loading ? 'Reading the last 30 days…' : 'Proof habits tick themselves when Life OS has workouts, focus sessions, spending or journal entries.'}</p>
  {:else}
    <ul class="lb-rows">
      {#each rows as r (r.id)}
        <li aria-label="{r.label}: {r.count} of {r.days.length} days{r.doneToday ? ', done today' : ''}">
          <span class="lb-l">{r.label}</span>
          <span class="lb-cells" aria-hidden="true">
            {#each r.days as d, i (i)}<i class:lb-on={d} class:lb-today={i === r.days.length - 1}></i>{/each}
          </span>
          <span class="lb-n">{r.count} / {r.days.length}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  /* Proof habits (GLASS.md §9.7): sits in an L2 card. 30 rounded cells per habit — done days in the "good" colour,
     the rest a neutral well; today's cell is a course ring until done (course fill once it is). */
  .lb-proof { min-width: 0; }
  .lb-proof :where(p, ul) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 8px; }
  .lb-fh b { flex: none; font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-fh span { min-width: 0; font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-empty { font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  .lb-rows { list-style: none; padding: 0; display: grid; gap: 4px; }
  .lb-rows li { display: grid; grid-template-columns: 118px 1fr 48px; gap: 12px; align-items: center; min-height: 26px; }
  .lb-l { font: 500 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cells { display: flex; gap: 2px; height: 12px; min-width: 0; }
  .lb-cells i { flex: 1; min-width: 2px; border-radius: var(--lb-r-pill); background: var(--lb-fill-2); box-sizing: border-box; }
  .lb-cells i.lb-on { background: var(--lb-good); box-shadow: inset 0 1px 0 var(--lb-spec-2), 0 0 5px var(--lb-good-glow); }
  /* course: today's cell — ring while not done, fill once done (§5.8) */
  .lb-cells i.lb-today { background: var(--lb-course-t); box-shadow: inset 0 0 0 1px var(--lb-course); }
  .lb-cells i.lb-today.lb-on { background: var(--lb-course); box-shadow: 0 0 6px var(--lb-course-glow); }
  .lb-n { font: 600 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); text-align: right; white-space: nowrap; }
  @media (max-width: 767px) { .lb-rows li { grid-template-columns: 104px 1fr 44px; min-height: 30px; } .lb-l, .lb-n { font-size: 13.5px; } }
</style>
