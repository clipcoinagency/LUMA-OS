<script lang="ts">
  // "Safe to spend": what you can spend each day for the rest of the month — after the bills still to come —
  // and where the month is heading. Computed from this month's records only (domain/forecast.ts).
  import { ShieldCheck, TrendingUp } from '@lucide/svelte';
  import PaceChart from '../../../lib/ui/PaceChart.svelte';
  import { changes } from '../../../lib/db/changes.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { getAll } from '../../../lib/db/idb';
  import { transactionsInRange } from '../../../lib/domain/finance';
  import { buildForecast, type Forecast } from '../../../lib/domain/forecast';
  import { formatMoney, minorDigits } from '../../../lib/util/money';
  import { endOfMonth, startOfMonth } from '../../../lib/util/dates';

  let f = $state<Forecast | null>(null);
  const currency = $derived(app.settings?.currency ?? 'USD');
  const money = (m: number) => formatMoney(m, currency);

  $effect(() => {
    void changes.version;
    const day = clock.today, cur = currency;
    void Promise.all([transactionsInRange(startOfMonth(day), endOfMonth(day)), getAll('bills')]).then(([txns, bills]) => { f = buildForecast({ day, currency: cur, txns, bills }); });
  });
  const unit = $derived(10 ** minorDigits(currency));
  const fmtMajor = (v: number) => formatMoney(Math.round(v * unit), currency);   // the chart works in major units
  const hasSpend = $derived(!!f && (f.expenseMinor > 0 || f.incomeMinor > 0));
</script>

{#if f && hasSpend}
  <section class="sts" aria-labelledby="sts-h">
    <div class="lead">
      <p class="eye"><ShieldCheck size={14} aria-hidden="true" /><span id="sts-h">Safe to spend</span></p>
      {#if f.safeDailyMinor !== null}
        <p class="big"><span class="num">{money(f.safeDailyMinor)}</span><span class="per"> a day</span></p>
        <p class="sub">for the next {f.daysLeft} {f.daysLeft === 1 ? 'day' : 'days'}{#if f.billsAheadMinor > 0}, after <b class="num">{money(f.billsAheadMinor)}</b> of bills still to come{/if}.</p>
        {#if f.todayLeftMinor !== null}
          <p class="today" class:neg={f.todayLeftMinor < 0}>{f.todayLeftMinor >= 0 ? `${money(f.todayLeftMinor)} left today` : `${money(-f.todayLeftMinor)} over today’s share`}</p>
        {/if}
        {#if f.availableMinor !== null && f.availableMinor < 0}<p class="warn">You have spent {money(-f.availableMinor)} more than this month’s income and bills allow.</p>{/if}
      {:else}
        <p class="sub none">Record this month’s income to see what you can safely spend each day.</p>
      {/if}
      {#if f.paceProjectionMinor !== null}
        <p class="pace {f.paceStatus ?? ''}"><TrendingUp size={14} aria-hidden="true" />At this pace you’ll spend about <b class="num">{money(f.paceProjectionMinor)}</b> this month{f.paceStatus === 'over' ? ' — more than you can safely spend' : f.paceStatus === 'under' ? ' — comfortably inside your means' : ''}.</p>
      {/if}
    </div>
    <div class="chart">
      <PaceChart cumulative={f.cumulative.map((v) => v / unit)} safeLine={f.safeLine ? f.safeLine.map((v) => v / unit) : null} projection={f.paceProjectionMinor === null ? null : f.paceProjectionMinor / unit} days={f.daysInMonth}
        label="Spending through the month against your safe zone" format={fmtMajor} />
    </div>
  </section>
{/if}

<style>
  .sts { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: var(--space-6); align-items: center; margin-bottom: var(--space-4); padding: var(--space-5) var(--space-6); background: var(--surface); border: var(--card-border); border-radius: var(--radius-xl); box-shadow: var(--shadow-2); position: relative; overflow: hidden; }
  .sts::before { content: ''; position: absolute; inset: 0; background: radial-gradient(420px 200px at 0% 0%, color-mix(in srgb, var(--success) 12%, transparent), transparent 70%); pointer-events: none; }
  .lead, .chart { position: relative; min-width: 0; }
  .eye { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; font: 600 var(--text-xs) var(--font-mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-2); }
  .eye :global(svg) { color: var(--success); }
  .big { margin: 0; font-family: var(--font-display); font-weight: var(--display-weight); font-size: clamp(var(--text-2xl), 4vw, var(--text-4xl)); line-height: 1.05; overflow-wrap: anywhere; }
  .per { font-size: var(--text-lg); color: var(--text-2); font-weight: 500; }
  .sub { margin: var(--space-2) 0 0; color: var(--text-2); font-size: var(--text-sm); }
  .sub.none { font-size: var(--text-base); }
  .today { display: inline-block; margin: var(--space-3) 0 0; padding: 3px 11px; border-radius: 99px; font-size: var(--text-sm); font-weight: 700; color: var(--success); background: var(--success-soft); }
  .today.neg { color: var(--warning); background: var(--warning-soft); }
  .warn { margin: var(--space-2) 0 0; font-size: var(--text-sm); color: var(--warning); font-weight: 650; }
  .pace { margin: var(--space-3) 0 0; font-size: var(--text-sm); color: var(--text-2); }
  .pace :global(svg) { display: inline; vertical-align: -2px; margin-right: 6px; }
  .pace.over { color: var(--warning); }
  @media (max-width: 820px) { .sts { grid-template-columns: 1fr; gap: var(--space-4); padding: var(--space-4); } }
</style>
