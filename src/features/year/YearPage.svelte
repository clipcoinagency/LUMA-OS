<script lang="ts">
  // Your year: the planning page for the year ahead (in December) or the one in progress. A word and an intention,
  // four 90-day quarters, the year at a glance, what's counting down, the year in pixels and — looking back — the
  // year in review. The year is derived from today; it is never written into the code.
  import { CalendarRange } from '@lucide/svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { toast } from '../../lib/ui/toast.svelte';
  import { defaultYear, emptyPlan, loadPlan, loadYear, samePlan, savePlan, yearOf, type YearData, type YearPlan } from '../../lib/domain/year';
  import WordOfYear from './WordOfYear.svelte';
  import Quarters from './Quarters.svelte';
  import YearGlance from './YearGlance.svelte';
  import Countdowns from './Countdowns.svelte';
  import YearPixels from './YearPixels.svelte';
  import YearReview from './YearReview.svelte';
  import { createSaveGuard } from './saveGuard';
  import { styleOf } from '../../lib/theme';
  import GlassWord from './GlassWord.svelte';
  import GlassQuarters from './GlassQuarters.svelte';
  import StainedGlass from './StainedGlass.svelte';

  const thisYear = $derived(yearOf(clock.today));
  let picked = $state<number | null>(null);
  const year = $derived(picked !== null && (picked === thisYear || picked === thisYear + 1) ? picked : defaultYear(clock.today));

  let data = $state.raw<YearData | null>(null);
  let plan = $state.raw<YearPlan>(emptyPlan());
  let planYear = $state<number | null>(null);

  $effect(() => {
    void changes.version;
    const y = year, t = clock.today, v = changes.version;
    void loadYear(y, t).then((d) => { if (v === changes.version && y === year) data = d; });
  });
  // the plan only changes when it really differs, so a field being typed in is never overwritten by a reload.
  // While a save is in flight a reload is ignored too: it could carry the previous save and flicker the plan back.
  const saves = createSaveGuard();
  $effect(() => {
    void changes.version;
    const y = year;
    void loadPlan(y).then((p) => { if (y !== year || saves.busy) return; if (planYear !== y || !samePlan(p, plan)) { plan = p; planYear = y; } });
  });

  async function save(patch: Partial<YearPlan>) {
    const y = year;
    const next = { ...plan, ...patch };
    plan = next;
    const ticket = saves.begin();
    try {
      const saved = await savePlan(y, next);
      if (saves.end(ticket) && y === year) plan = saved; // only the newest save writes back
    } catch {
      saves.end(ticket);
      toast('Couldn’t save — your device storage may be full.', { tone: 'danger' });
    }
  }

  const goalsOn = $derived(app.workspace?.enabledModules.includes('goals') ?? false);
  const ready = $derived(data !== null && data.year === year && planYear === year);
  // Glass: its own word, quarters and stained glass; before a year begins the window shows the year so far
  const glass = $derived(styleOf(app.settings?.theme ?? 'soft') === 'glass');
  const pix = $derived(data ? (data.prior ?? { year: data.year, moods: data.moods, ink: data.ink, lines: data.lines }) : null);
</script>

{#if glass}
<header class="gph">
  <h1><span class="crumb" aria-hidden="true">{'Plan · '}</span>Your year</h1>
  <div class="gacts">
    <Segmented label="Year" size="sm" options={[{ value: String(thisYear), label: String(thisYear) }, { value: String(thisYear + 1), label: String(thisYear + 1) }]}
      value={String(year)} onchange={(v) => { picked = Number(v); }} />
  </div>
</header>
{#if ready && data && pix}
  <div class="glass-year">
    <GlassWord {year} {plan} onsave={save} />
    <GlassQuarters {year} {plan} goals={data.goals} {goalsOn} onsave={save} />
    <div class="gpair">
      <YearGlance {year} marks={data.marks} />
      <Countdowns items={data.countdowns} />
    </div>
    <StainedGlass year={pix.year} moods={pix.moods} ink={pix.ink} lines={pix.lines} />
    {#if data.review}<YearReview stats={data.review} partial={data.reviewPartial} />{/if}
  </div>
{/if}
{:else}
<header class="ph">
  <span class="ico" aria-hidden="true"><CalendarRange size={24} /></span>
  <div class="t">
    <h1>Your year</h1>
    <p class="muted">{year > thisYear ? `Plan ${year} on one page` : `${year} on one page`}: a word to steer by, four 90-day quarters and the dates that matter.</p>
  </div>
  <div class="acts">
    <Segmented label="Year" size="sm" options={[{ value: String(thisYear), label: String(thisYear) }, { value: String(thisYear + 1), label: String(thisYear + 1) }]}
      value={String(year)} onchange={(v) => { picked = Number(v); }} />
  </div>
</header>

{#if ready && data}
  <WordOfYear {year} {plan} onsave={save} />
  <Quarters {year} {plan} goals={data.goals} {goalsOn} onsave={save} />
  <div class="pair">
    <YearGlance {year} marks={data.marks} />
    <Countdowns items={data.countdowns} />
  </div>
  <YearPixels {year} moods={data.moods} ink={data.ink} />
  {#if data.review}<YearReview stats={data.review} partial={data.reviewPartial} />{/if}
{/if}
{/if}

<style>
  /* ---- Glass ---------------------------------------------------------------------------------------------- */
  .gph { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin: 4px 0 var(--space-5); flex-wrap: wrap; }
  .gph h1 { margin: 0; font: 500 15px var(--font-body); letter-spacing: -0.005em; color: var(--text-2); }
  .crumb { color: var(--text-3); }
  .gacts { width: 172px; max-width: 100%; display: flex; }
  .gacts > :global(*) { flex: 1; }
  .glass-year { position: relative; }
  .gpair { container-type: inline-size; display: grid; margin-top: var(--space-8); gap: 28px 40px; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 1180px) { .gpair { grid-template-columns: minmax(0, 1fr) 300px; align-items: start; } .gpair > :global(.cd) { margin-top: 58px; } }
  .ph { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-6); flex-wrap: wrap; }
  .ico { width: 52px; height: 52px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--mod-goals); background: color-mix(in srgb, var(--mod-goals) 14%, transparent); box-shadow: var(--glow); flex: none; }
  .t { flex: 1; min-width: 180px; }
  .acts { display: flex; gap: var(--space-2); width: 200px; max-width: 100%; }
  .acts > :global(*) { flex: 1; }
  .pair { container-type: inline-size; display: grid; gap: var(--space-4); grid-template-columns: minmax(0, 1fr); margin-bottom: var(--space-4); }
  @media (min-width: 1180px) {
    .pair { grid-template-columns: minmax(0, 1fr) 320px; align-items: start; }
    /* the countdown list is short beside twelve months: it rides along while the months scroll */
    .pair > :global(.cd) { position: sticky; top: calc(64px + var(--space-4)); }
  }
  :global(:root[data-style='almanac']) .ico { border-radius: 0; box-shadow: none; }
</style>
