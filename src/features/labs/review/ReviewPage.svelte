<script lang="ts">
  // The Review tab (#/labs/review[/<arg>]; DESIGN §5.26–5.27). Props are FINAL (CONTRACTS.md): { arg? }.
  //   (none) Close today — the Week review on Sundays · day · <date> · week · week-<date> · rhythm   (see week.ts)
  // One sheet frame; the masthead carries the Day | Week | Rhythm switch and the pager (J / K).
  import { addDays } from '../../../lib/util/dates';
  import { meridian } from '../data/store.svelte';
  import { fmtDayShort } from '../logic/time';
  import CloseDay from './CloseDay.svelte';
  import CloseWeek from './CloseWeek.svelte';
  import RhythmView from '../rhythm/RhythmView.svelte';
  import ReviewTools from './ReviewTools.svelte';
  import { parseReviewArg, reviewArg, type ReviewView } from './week';

  let { arg }: { arg?: string } = $props();
  const today = $derived(meridian.today);
  const route = $derived(parseReviewArg(arg, today));
  const go = (view: ReviewView, date = route.date) => meridian.go('review', reviewArg(view, date, today));

  const pager = $derived.by(() => {
    if (route.view === 'day') {
      return {
        unit: 'day', label: fmtDayShort(route.date), atHome: route.date === today, homeLabel: 'Today',
        prev: () => go('day', addDays(route.date, -1)), next: () => go('day', addDays(route.date, 1)), nextDisabled: route.date >= today,
        home: () => go('day', today),
      };
    }
    if (route.view === 'week') {
      const thisWeek = reviewArg('week', today, today) === reviewArg('week', route.weekStart, today);
      return {
        unit: 'week', label: `Week of ${fmtDayShort(route.weekStart)}`, atHome: thisWeek, homeLabel: 'This week',
        prev: () => go('week', addDays(route.weekStart, -7)), next: () => go('week', addDays(route.weekStart, 7)), nextDisabled: thisWeek,
        home: () => go('week', today),
      };
    }
    return null;
  });
</script>

<div class="lb-rp">
  {#snippet tools()}
    <ReviewTools view={route.view} {pager} onview={(v) => go(v, v === 'week' ? route.weekStart : v === 'day' ? (route.view === 'week' ? (today >= route.weekStart && today <= addDays(route.weekStart, 6) ? today : addDays(route.weekStart, 6)) : route.date) : today)} />
  {/snippet}
  {#if route.view === 'week'}
    {#key route.weekStart}<CloseWeek weekStart={route.weekStart} {tools} />{/key}
  {:else if route.view === 'rhythm'}
    <RhythmView date={today} {tools} />
  {:else}
    {#key route.date}<CloseDay date={route.date} {tools} />{/key}
  {/if}
</div>

<style>
  /* the Review page: one L1 glass panel (LbSheet) on the sky, inset like the notice strips (GLASS.md §9.4) */
  .lb-rp { padding: 10px 24px 28px; }
  @media (max-width: 1199px) { .lb-rp { padding: 10px 16px 24px; } }
  @media (max-width: 767px) { .lb-rp { padding: 8px 8px 16px; } }
</style>
