<script lang="ts">
  // Reflow preview popover (DESIGN §5.20), shared by the Day Sheet (Fit row "R Reflow") and the Line (header link, R).
  // While open it publishes the proposal on meridian.reflowDraft so the Line can draw original → proposed positions.
  // Enter accepts (meridian.applyReflow → toast with Z Undo), Esc cancels. Nothing is written until Enter.
  import { untrack } from 'svelte';
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { labsKeys } from '../keys.svelte';
  import { fmtDayShort, fmtDur, hm, weekdayShort } from '../logic/time';
  import LbPopover from './LbPopover.svelte';
  import LbBottomSheet from './LbBottomSheet.svelte';
  import LbButton from './LbButton.svelte';

  let { open, date, anchor, onclose }: {
    open: boolean;
    /** the day to reflow (from now when it is today, else from the wake time) */
    date: DateKey;
    anchor: HTMLElement | null | undefined;
    onclose: () => void;
  } = $props();

  let vw = $state(typeof window === 'undefined' ? 1200 : window.innerWidth);
  const phone = $derived(vw < 768);
  let sheetDetent = $state<'peek' | 'half' | 'full'>('half');
  $effect(() => { if (open) sheetDetent = 'half'; });

  // the proposal is computed once per opening (it must not shift under the user while they read it)
  let result = $state<ReturnType<typeof meridian.reflowPreview> | null>(null);
  $effect(() => {
    if (!open) { result = null; return; }
    const r = untrack(() => meridian.reflowPreview(date));
    result = r;
    meridian.reflowDraft = { date, result: r };
    return () => { if (meridian.reflowDraft?.result === r) meridian.reflowDraft = null; };
  });
  const cap = $derived(meridian.day(date).capacity);
  const from = $derived(date === meridian.today ? hm(meridian.nowMin) : hm(meridian.prefs.wakeMin));
  const spillDays = $derived.by(() => {
    const m = new Map<DateKey, { title: string; min: number }[]>();
    for (const s of result?.spills ?? []) (m.get(s.to.date) ?? m.set(s.to.date, []).get(s.to.date)!).push({ title: s.title ?? '', min: s.to.end - s.to.start });
    return [...m.entries()];
  });

  async function accept() {
    const r = result;
    onclose();
    if (r && !r.noop) await meridian.applyReflow(r);
  }
  $effect(() => {
    if (!open) return;
    return labsKeys.register([{ key: 'Enter', label: 'Accept reflow', run: () => { void accept(); } }]);
  });
</script>

<svelte:window bind:innerWidth={vw} />

{#snippet body()}
  {#if result}
    <div class="lb-rf">
      <p class="lb-rf-t">Reflow after {from}</p>
      {#if result.noop}
        {#if cap.over}
          <!-- course: over capacity (§2.3) -->
          <p class="lb-rf-note"><b class="lb-rf-c">Over by {fmtDur(cap.overMin)}</b>; nothing after {from} is flexible. Shelve or shorten a fixed item.</p>
        {:else}
          <p class="lb-rf-note">Nothing flexible lies after {from}. Fixed items never move.</p>
        {/if}
      {:else}
        <p class="lb-rf-row"><span>Moves later</span><b>{result.moves.length} flexible {result.moves.length === 1 ? 'item' : 'items'}</b></p>
        <p class="lb-rf-row"><span>Fixed stays</span><b>{result.fixedCount}</b></p>
        {#each spillDays as [d, items] (d)}
          <p class="lb-rf-row"><span>Spills to {fmtDayShort(d)}</span><b>{items.length}</b></p>
          <ul class="lb-rf-list">{#each items as it, i (i)}<li><span>{it.title}</span><span>{fmtDur(it.min)}</span></li>{/each}</ul>
        {/each}
        {#if result.toShelf.length}
          <p class="lb-rf-row"><span>Back to Shelf</span><b>{result.toShelf.length}</b></p>
        {/if}
        {#if result.totalSpillMin > 0}<p class="lb-rf-row"><span>Total spill</span><b>{fmtDur(result.totalSpillMin)}</b></p>{/if}
        {#each result.overAfter.filter((o) => o.overMin > 0) as o (o.date)}
          <!-- course: an over-capacity consequence (§2.3) -->
          <p class="lb-rf-over">{weekdayShort(o.date)} becomes over by {fmtDur(o.overMin)}</p>
        {/each}
      {/if}
      <div class="lb-rf-acts">
        {#if !result.noop}<LbButton variant="primary" key="Enter" onclick={accept}>Accept</LbButton>{/if}
        <LbButton variant={result.noop ? 'outline' : 'quiet'} key={result.noop ? undefined : 'Esc'} onclick={onclose}>{result.noop ? 'Close' : 'Cancel'}</LbButton>
      </div>
    </div>
  {/if}
{/snippet}
{#if phone}
  <!-- phone (≤ 767px): a bottom sheet over the Shelf (which drops to its peek), never a popover pressed against the toolbar -->
  <LbBottomSheet open={open && !!result} side="bottom" label="Reflow preview" bind:detent={sheetDetent} detents={['half', 'full']} {onclose}>{@render body()}</LbBottomSheet>
{:else}
<LbPopover {open} {anchor} {onclose} label="Reflow preview" width={320}>{@render body()}</LbPopover>
{/if}

<style>
  .lb-rf { padding: 6px 16px 10px; font: 400 12.5px/1.35 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-rf-t { font: 600 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); margin-bottom: 8px; }
  .lb-rf-row { display: flex; justify-content: space-between; gap: 12px; min-height: 28px; align-items: center; border-bottom: 1px solid var(--lb-rule-2); color: var(--lb-ink-2); }
  .lb-rf-row b { color: var(--lb-ink); font-weight: 600; }
  .lb-rf-list { list-style: none; margin: 4px 0; padding: 4px 8px; border-radius: var(--lb-r-sm); background: var(--lb-fill-1); }
  .lb-rf-list li { display: flex; justify-content: space-between; gap: 12px; min-height: 22px; align-items: center; color: var(--lb-ink-2); font-size: 12px; }
  .lb-rf-note { margin: 0 0 4px; color: var(--lb-ink-2); line-height: 1.45; }
  .lb-rf-c { color: var(--lb-course); font-weight: 600; }
  .lb-rf-over { margin-top: 8px; padding: 6px 10px; border-radius: var(--lb-r-sm); background: var(--lb-course-t); color: var(--lb-course); font-weight: 600; }
  .lb-rf-acts { display: flex; gap: 8px; margin-top: 12px; }
</style>
