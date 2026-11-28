<script lang="ts">
  import { Plus, Wallet, HandCoins } from '@lucide/svelte';
  import { router } from '../../../lib/router.svelte';
  import { financeView } from '../../modules/finance/view.svelte';
  import { loadDebtViews, totalsByCurrency, type DebtTotals } from '../../../lib/domain/debts';
  import WidgetCard from '../WidgetCard.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import EmptyState from '../../../lib/ui/EmptyState.svelte';
  import { changes } from '../../../lib/db/changes.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { openQuick } from '../../quick/quick.svelte';
  import { listCategories, monthSummary, transactionsInRange, type PeriodSummary } from '../../../lib/domain/finance';
  import { buildForecast } from '../../../lib/domain/forecast';
  import { getAll } from '../../../lib/db/idb';
  import { endOfMonth, startOfMonth } from '../../../lib/util/dates';
  import { formatMoney } from '../../../lib/util/money';
  import { formatDateKey } from '../../../lib/util/dates';
  import type { FinanceCategory } from '../../../lib/db/schema';

  let sum = $state<PeriodSummary | null>(null);
  let cats = $state<Map<string, FinanceCategory>>(new Map());
  const currency = $derived(app.settings?.currency ?? 'USD');
  let debt = $state<DebtTotals | null>(null);
  let safe = $state<{ daily: number; today: number } | null>(null);

  $effect(() => {
    void changes.version;
    const d = clock.today;
    const cur = currency;
    void monthSummary(cur, d).then((s) => { sum = s; });
    void loadDebtViews(d).then((v) => { const t = totalsByCurrency(v, cur)[0]; debt = t && t.openCount > 0 ? t : null; });
    void Promise.all([transactionsInRange(startOfMonth(d), endOfMonth(d)), getAll('bills')]).then(([txns, bills]) => { const f = buildForecast({ day: d, currency: cur, txns, bills }); safe = f.safeDailyMinor === null || f.todayLeftMinor === null ? null : { daily: f.safeDailyMinor, today: f.todayLeftMinor }; });
    void listCategories().then((c) => { cats = new Map(c.map((x) => [x.id, x])); });
  });

  const money = (m: number) => formatMoney(m, currency);
  const top = $derived(sum ? sum.byCategory.slice(0, 4) : []);
  // spending donut: one arc per top category (real shares of this month's spending)
  const DR = 34, DC = 2 * Math.PI * DR;
  const arcs = $derived.by(() => {
    if (!sum || sum.expenseMinor <= 0) return [];
    let acc = 0;
    return sum.byCategory.slice(0, 5).map((c) => {
      const frac = c.amountMinor / sum!.expenseMinor;
      const a = { color: (c.categoryId ? cats.get(c.categoryId)?.color : undefined) ?? 'var(--text-3)', len: Math.max(0, frac * DC - 3), off: -acc * DC };
      acc += frac;
      return a;
    });
  });
  const month = $derived(formatDateKey(clock.today, { month: 'long' }));
</script>

<WidgetCard title="This month" module="finance" loaded={!!sum}>
  {#snippet actions()}<Button size="sm" variant="ghost" onclick={() => openQuick('transaction')} aria-label="Record money">{#snippet icon()}<Plus />{/snippet}</Button>{/snippet}
  {#if sum}
    {#if sum.count === 0}
      <EmptyState compact title="No money recorded in {month}" body="Record income and spending to see where it goes.">
        {#snippet icon()}<Wallet />{/snippet}
        {#snippet action()}<Button size="sm" variant="primary" onclick={() => openQuick('transaction')}>{#snippet icon()}<Plus />{/snippet}Record spending</Button>{/snippet}
      </EmptyState>
    {:else}
      <div class="hero">
        {#if arcs.length}
          <svg class="donut" viewBox="0 0 88 88" width="88" height="88" role="img" aria-label="Spending by category">
            <circle cx="44" cy="44" r={DR} class="dtrack" />
            {#each arcs as a, i (i)}<circle cx="44" cy="44" r={DR} class="darc" stroke={a.color} stroke-dasharray="{a.len} {DC}" stroke-dashoffset={a.off} style="animation-delay:{i * 90}ms" />{/each}
          </svg>
        {/if}
        <div class="spent"><span class="lbl">Spent</span><span class="big num">{money(sum.expenseMinor)}</span></div>
      </div>
      <div class="stats">
        <div><span class="lbl">Income</span><span class="num">{money(sum.incomeMinor)}</span></div>
        <div><span class="lbl">Saved</span><span class="num">{money(sum.savingMinor)}</span></div>
        <div><span class="lbl">Left</span><span class="num" class:neg={sum.balanceMinor < 0}>{money(sum.balanceMinor)}</span></div>
      </div>
      {#if safe}<p class="safe" class:neg={safe.today < 0}><b class="num">{money(safe.daily)}</b> safe to spend a day · {safe.today >= 0 ? `${money(safe.today)} left today` : `${money(-safe.today)} over today`}</p>{/if}
      {#if top.length}
        <ul class="cats" aria-label="Top spending categories">
          {#each top as c (c.categoryId ?? 'none')}
            {@const cat = c.categoryId ? cats.get(c.categoryId) : undefined}
            <li>
              <span class="name">{cat?.name ?? 'Uncategorised'}</span>
              <span class="track" aria-hidden="true"><span style="width:{(c.amountMinor / sum.expenseMinor) * 100}%;background:{cat?.color ?? 'var(--text-3)'}"></span></span>
              <span class="num amt">{money(c.amountMinor)}</span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if sum.otherCurrencyCount}<p class="meta">{sum.otherCurrencyCount} transaction{sum.otherCurrencyCount === 1 ? '' : 's'} in other currencies not included.</p>{/if}
    {/if}
  {/if}
  {#if debt}
    <button type="button" class="debts" onclick={() => { financeView.tab = 'debts'; router.go({ name: 'module', module: 'finance' }); }} aria-label="Open debts: you owe {money(debt.oweMinor)}, owed to you {money(debt.owedMinor)}{debt.overdueCount ? `, ${debt.overdueCount} overdue` : ''}">
      <span class="dico" aria-hidden="true"><HandCoins size={16} /></span>
      <span class="dtxt"><span class="lbl">Debts</span>
        <span class="drow">{#if debt.oweMinor}<span class="o">you owe <b class="num">{money(debt.oweMinor)}</b></span>{/if}{#if debt.owedMinor}<span class="w">owed to you <b class="num">{money(debt.owedMinor)}</b></span>{/if}</span></span>
      {#if debt.overdueCount}<span class="late">{debt.overdueCount} overdue</span>{/if}
    </button>
  {/if}
</WidgetCard>

<style>
  .hero { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-3); }
  .donut { flex: none; transform: rotate(-90deg); overflow: visible; }
  .dtrack { fill: none; stroke: var(--ring-track); stroke-width: 10; }
  .darc { fill: none; stroke-width: 10; stroke-linecap: butt; animation: sweep .9s var(--ease-glide) both; filter: drop-shadow(0 0 4px color-mix(in srgb, currentColor 0%, transparent)); }
  @keyframes sweep { from { opacity: 0; stroke-dasharray: 0 999; } }
  .spent { display: grid; gap: 2px; min-width: 0; }
  .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin-bottom: var(--space-4); padding: var(--space-3); border-radius: var(--radius-md); background: var(--surface-2); }
  .stats .num { overflow-wrap: anywhere; }
  .stats > div { display: grid; gap: 2px; }
  .lbl { font-size: var(--text-xs); font-weight: 650; color: var(--text-2); text-transform: uppercase; letter-spacing: .06em; }
  .stats .num { font-weight: 650; }
  .big { font-family: var(--font-display); font-size: var(--text-2xl); font-weight: var(--display-weight); line-height: 1.1; }
  .neg { color: var(--danger); }
  .cats { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .cats li { display: grid; grid-template-columns: minmax(80px, 1fr) 2fr auto; align-items: center; gap: var(--space-3); font-size: var(--text-sm); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .track { height: 8px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
  .track span { display: block; height: 100%; border-radius: inherit; animation: grow var(--dur-slow) var(--ease-out); }
  @keyframes grow { from { width: 0 !important; } }
  .amt { color: var(--text-2); }
  .safe { margin: 0 0 var(--space-3); padding: 6px var(--space-3); border-radius: var(--radius-sm); font-size: var(--text-xs); color: var(--text-2); background: var(--success-soft); }
  .safe b { color: var(--success); } .safe.neg { background: var(--warning-soft); } .safe.neg b { color: var(--warning); }
  .debts { margin-top: var(--space-4); width: 100%; display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface-2); color: var(--text); text-align: left; cursor: pointer; }
  .debts:hover { border-color: var(--border-strong); }
  .dico { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; flex: none; color: var(--mod-finance); background: color-mix(in srgb, var(--mod-finance) 16%, transparent); }
  .dtxt { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .drow { display: flex; flex-wrap: wrap; gap: 2px var(--space-3); font-size: var(--text-sm); color: var(--text-2); }
  .drow b { color: var(--text); } .drow .o b { color: var(--warning); } .drow .w b { color: var(--success); }
  .late { flex: none; font-size: var(--text-xs); font-weight: 750; color: var(--danger); background: color-mix(in srgb, var(--danger) 14%, transparent); padding: 3px 8px; border-radius: 99px; }
</style>
