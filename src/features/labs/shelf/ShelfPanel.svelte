<script lang="ts">
  // The Shelf beside the Line (DESIGN §5.14, §6.1–6.3). Props are FINAL (CONTRACTS.md): onclose hides the panel (\).
  //  desktop (≥ 1200): docked, 304 wide, page fill, left ink rule; fills the height LinePage gives it.
  //  tablet (768–1199): a 304 overlay drawer from the right (not modal, so the grid stays usable); Esc closes it, and
  //    it closes itself once a lifted card leaves it.
  //  phone (< 768): a bottom sheet peeking at 196 px (head + 2 rows) above the nav; half / full by the handle. A
  //    long-pressed row lifts and the sheet drops back to its peek so the day grid is free to drop on.
  // The whole panel is the `shelf` drop target: a block dragged onto it goes back to the Shelf.
  import { meridian } from '../data/store.svelte';
  import { dropTarget, labsDnd, type DropTargetSpec } from '../dnd.svelte';
  import { fmtDur } from '../logic/time';
  import LbBottomSheet from '../ui/LbBottomSheet.svelte';
  import ShelfList from './ShelfList.svelte';
  import { arrangeShelf } from './shelf';
  import { rowsNow, todayGaps, unplaceToShelf } from './place.svelte';
  import { viewport } from './ui.svelte';

  const props: { onclose: () => void } = $props();

  $effect(() => viewport.use());

  const spec: DropTargetSpec = {
    id: 'shelf',
    accepts: (p) => p.kind === 'item',
    hover: () => ({ kind: 'shelf' }),
    drop: (p) => { if (p.kind === 'item') void unplaceToShelf(p.itemId); },
  };

  // tablet: a card lifted from the drawer closes it once it leaves the drawer (§6.2)
  let drawerEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    if (!viewport.tablet || !drawerEl) return;
    const a = labsDnd.active;
    if (!a || a.kind !== 'shelf') return;
    const r = drawerEl.getBoundingClientRect();
    if (labsDnd.pointer.x < r.left - 8) props.onclose();
  });

  // phone: the sheet's head numbers
  let detent = $state<'peek' | 'half' | 'full'>('peek');
  const summary = $derived.by(() => {
    if (!viewport.phone) return '';
    const v = arrangeShelf(rowsNow(), meridian.prefs.shelfSort, { gaps: todayGaps(), curve: meridian.energy.curve, wake: meridian.prefs.wakeMin, sleep: meridian.prefs.sleepMin });
    return v.count === 0 ? 'Nothing unplaced' : `${v.count} unplaced · ${v.fitCount} fit today${v.totalMin ? ` · ${fmtDur(v.totalMin)}` : ''}`;
  });
</script>

{#if viewport.desktop}
  <aside class="lb-shp" aria-label="Shelf" use:dropTarget={spec}>
    <ShelfList variant="panel" onclose={props.onclose} />
  </aside>
{:else if viewport.tablet}
  <LbBottomSheet open side="right" label="Shelf" modal={false} onclose={props.onclose}>
    <div class="lb-shp-fill" bind:this={drawerEl} use:dropTarget={spec}>
      <ShelfList variant="drawer" onclose={props.onclose} />
    </div>
  </LbBottomSheet>
{:else}
  <LbBottomSheet open side="bottom" label="Shelf" bind:detent detents={['peek', 'half', 'full']} peek={196}>
    {#snippet head()}
      <div class="lb-shp-head"><h2 class="lb-shp-h">Shelf</h2><span class="lb-shp-sum">{summary}</span></div>
    {/snippet}
    <div class="lb-shp-fill" use:dropTarget={spec}>
      <ShelfList variant="phone" head={false} sorts={detent !== 'peek'} onlift={() => (detent = 'peek')} />
    </div>
  </LbBottomSheet>
{/if}

<style>
  .lb-shp {
    display: flex; flex-direction: column; width: 304px; max-width: 100%; height: 100%; min-height: 0;
    background: var(--lb-page); border-left: 1px solid var(--lb-ink);
  }
  .lb-shp-fill { display: flex; flex-direction: column; min-height: 100%; }
  .lb-shp-head { display: flex; align-items: baseline; gap: 10px; padding: 0 16px 10px; }
  .lb-shp-h { font: 600 16px/1.25 var(--lb-f-ui); }
  .lb-shp-sum { margin-left: auto; font: 400 14px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
