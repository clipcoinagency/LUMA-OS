<script lang="ts">
  // Carried (DESIGN §5.8): what is left over from earlier days — yesterday's skipped or unfinished movable blocks,
  // Meridian Shelf items in the "carried" group and overdue Life OS tasks. "Move all to today" places what fits into
  // today's free gaps (Meridian placements only; a task's Life OS due date is never changed). "Shelve" sends Line items
  // back to the Shelf and files carried Shelf items there; overdue tasks are already on the Shelf.
  // Variant "row" is the phone's Carried fact row (§6.3) with a 44-high Move button.
  import type { DateKey, MItem, ShelfItem } from '../types';
  import { addDays } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { lbToast } from '../ui/toast.svelte';
  import { fmtDur, weekdayLong } from '../logic/time';
  import LbButton from '../ui/LbButton.svelte';
  import { carriedHead, carriedRows, fitCarried, type CarriedRow } from './sheet';

  let { date, variant = 'column', max = 4 }: { date: DateKey; variant?: 'column' | 'row'; max?: number } = $props();

  const isToday = $derived(date === meridian.today);
  const yesterday = $derived(addDays(date, -1));
  // a row already placed on this day (or later) is no longer carried: Move all takes it off this list
  const placedKeys = $derived(new Set(meridian.placements.filter((p) => p.date >= date).map((p) => `${p.sourceKind}:${p.sourceId}`)));
  const isPlaced = (r: CarriedRow) => r.kind === 'shelf' ? placedKeys.has(`shelf:${r.shelf?.id}`) : r.kind === 'task' ? placedKeys.has(`task:${r.cand?.taskId}`) : placedKeys.has(r.id);
  const rows = $derived(carriedRows({ date, yesterday: meridian.day(yesterday), cands: meridian.life?.shelf ?? [], shelf: meridian.shelf }).filter((r) => !isPlaced(r)));
  const head = $derived(carriedHead(rows, weekdayLong(yesterday)));
  const todayGaps = $derived(meridian.day(meridian.today).gaps);
  const fit = $derived(fitCarried(rows, todayGaps));
  const freeMin = $derived(meridian.day(meridian.today).capacity.freeMin);
  const total = $derived(rows.reduce((s, r) => s + (r.min ?? 30), 0));
  const pushesOver = $derived(total > freeMin);
  const canShelve = $derived(rows.some((r) => r.kind !== 'task'));
  let busy = $state(false);

  /** an MItem to place for an overdue task (it is a Shelf candidate, not on the Line) */
  const taskItem = (r: CarriedRow): MItem => ({
    id: r.id, sourceKind: 'task', sourceId: r.cand!.taskId, title: r.title, area: r.area, date: meridian.today, start: null, end: null,
    allDay: false, flexible: true, movable: true, estimateMin: r.min,
  });

  async function moveAll() {
    if (busy || !fit.placed.length) return;
    busy = true;
    try {
      const placed = fit.placed, left = fit.left.length;
      const { undo } = await meridian.tracked(async () => {
        for (const p of placed) {
          const r = p.row;
          const target: MItem | ShelfItem | undefined = r.kind === 'line' ? r.block!.item : r.kind === 'shelf' ? r.shelf : taskItem(r);
          if (target) await meridian.place(target, meridian.today, p.start, p.end);
        }
      });
      const n = placed.length;
      lbToast.show(`Moved ${n} carried ${n === 1 ? 'item' : 'items'} to today${left ? `; ${left} didn’t fit` : ''}.`, { label: 'Undo', run: () => meridian.revert(undo) });
    } finally { busy = false; }
  }

  async function shelve() {
    if (busy || !canShelve) return;
    busy = true;
    try {
      let n = 0;
      const list = [...rows];
      const { undo } = await meridian.tracked(async () => {
      for (const r of list) {
        if (r.kind === 'shelf' && r.shelf) { await meridian.updateShelf(r.shelf.id, { group: 'manual' }); n++; }
        else if (r.kind === 'line' && r.block) {
          const it = r.block.item;
          // a sample or Shelf block goes back to the Shelf as a Shelf item; a task falls back to its Life OS date
          if (it.sourceKind === 'sample' && !meridian.shelf.some((x) => x.from === it.id)) await meridian.addShelf(it.title, { title: it.title, area: it.area, durationMin: r.min, group: 'manual', sample: true, from: it.id });
          if (it.sourceKind === 'shelf') { const s = meridian.shelfItems.find((x) => x.id === it.sourceId); if (s) await meridian.updateShelf(s.id, { group: 'manual' }); }
          await meridian.unschedule(it);
          n++;
        }
      }
      });
      lbToast.show(`Shelved ${n} ${n === 1 ? 'item' : 'items'}.`, { label: 'Undo', run: () => meridian.revert(undo) });
    } finally { busy = false; }
  }
  const shown = $derived(rows.slice(0, max));
</script>

{#if variant === 'column'}
  <section class="lb-car" aria-labelledby="lb-car-h">
    <p class="lb-fh"><b id="lb-car-h">{head.title}</b><span>{head.meta}</span></p>
    {#if rows.length === 0}
      <p class="lb-empty">Nothing carried over.</p>
    {:else}
      <ul class="lb-list">
        {#each shown as r (r.id)}
          <li class="lb-a-{r.area}">
            <i class="lb-sq" aria-hidden="true"></i>
            <span class="lb-tt"><span class="lb-t">{r.title}</span><span class="lb-s">{r.sub}{r.kind === 'task' ? ' · on the Shelf' : ''}</span></span>
            <span class="lb-d">{r.min !== null ? fmtDur(r.min) : '—'}</span>
          </li>
        {/each}
      </ul>
      {#if rows.length > shown.length}<p class="lb-more"><a href="#/labs/shelf">{rows.length - shown.length} more on the Shelf ›</a></p>{/if}
      {#if isToday}
        <div class="lb-acts">
          <LbButton variant="outline" disabled={busy || !fit.placed.length} onclick={moveAll} title={fit.placed.length ? 'Place what fits in today’s free gaps' : 'Nothing fits in today’s free time'}>Move all to today</LbButton>
          {#if canShelve}<LbButton variant="quiet" disabled={busy} onclick={shelve}>Shelve</LbButton>{/if}
          <!-- course: carrying would push the day over capacity (§5.8) -->
          {#if fit.left.length || pushesOver}<span class="lb-note" class:lb-c={pushesOver}>only {fmtDur(freeMin)} free{#if fit.left.length}{' '}· {fit.left.length} won’t fit{/if}</span>{/if}
        </div>
      {/if}
    {/if}
  </section>
{:else if rows.length}
  <div class="lb-prow">
    <span class="lb-pl">Carried</span>
    <span class="lb-pm"><b>{rows.length} {head.title.startsWith('Carried from') ? `from ${weekdayLong(yesterday)}` : 'carried over'} · {fmtDur(total)}</b><span>{rows.map((r) => r.title).join(', ')}</span></span>
    {#if isToday && fit.placed.length}<LbButton size="touch" variant="outline" disabled={busy} onclick={moveAll} label="Move {fit.placed.length} carried {fit.placed.length === 1 ? 'item' : 'items'} to today">Move</LbButton>{:else}<span></span>{/if}
  </div>
{/if}

<style>
  /* Carried (GLASS.md §9.7): sits in an L2 card. Rows split by soft hairlines, each with an area dot in a tint halo;
     glass buttons below. Phone: one fact row with a 44-high Move button. */
  .lb-car { min-width: 0; }
  .lb-car :where(p, ul) { margin: 0; }
  .lb-fh { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 6px; }
  .lb-fh b { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-fh span { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; }
  .lb-empty { font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-3); padding-top: 4px; }
  .lb-list { list-style: none; padding: 0; }
  .lb-list li { display: grid; grid-template-columns: 8px 1fr auto; gap: 10px; align-items: start; padding: 6px 0; border-top: 1px solid var(--lb-rule-2); }
  .lb-list li:first-child { border-top: 0; }
  .lb-sq { width: 8px; height: 8px; margin-top: 5px; border-radius: 50%; background: var(--a); box-shadow: 0 0 0 3px var(--at), 0 0 8px var(--ag); }
  .lb-tt { display: grid; min-width: 0; }
  .lb-t { font: 500 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-s { font: 400 11.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-d { font: 600 var(--lb-t-row) var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-more { margin-top: 4px; font: 400 12px/1.3 var(--lb-f-ui); }
  .lb-more a { color: var(--lb-accent-ink); font-weight: 500; text-decoration: underline 1px transparent; text-underline-offset: 3px; transition: text-decoration-color var(--lb-d-hover) var(--lb-ease); }
  .lb-more a:hover { text-decoration-color: currentColor; }
  .lb-acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
  .lb-note { margin-left: auto; font: 400 11.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }
  /* course: would push the day over (§5.8) */
  .lb-note.lb-c { color: var(--lb-course); font-weight: 600; }

  .lb-prow { display: grid; grid-template-columns: 62px 1fr auto; gap: 10px; align-items: center; min-height: 56px; padding: 8px 0; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-pl { font: 600 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-pm { display: grid; min-width: 0; font: 400 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-pm > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-pm b { font-weight: 600; color: var(--lb-ink); }
</style>
