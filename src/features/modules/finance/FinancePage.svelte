<script lang="ts">
  // Month-by-month finance: summary, category breakdown, daily spending, and every transaction.
  // Browse back to any previous month — nothing is overwritten.
  import { Plus, Wallet, Tags, SearchX, TrendingDown, TrendingUp, HandCoins } from '@lucide/svelte';
  import PageHeader from '../PageHeader.svelte';
  import CurrencyPicker from '../../../lib/ui/CurrencyPicker.svelte';
  import CategoriesManager from './CategoriesManager.svelte';
  import DebtsPanel from './DebtsPanel.svelte';
  import BillsPanel from './BillsPanel.svelte';
  import SafeToSpend from './SafeToSpend.svelte';
  import { financeView } from './view.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import MonthNav from '../../../lib/ui/MonthNav.svelte';
  import Segmented from '../../../lib/ui/Segmented.svelte';
  import SearchField from '../../../lib/ui/SearchField.svelte';
  import BarChart from '../../../lib/ui/BarChart.svelte';
  import PairedBars from '../../../lib/ui/PairedBars.svelte';
  import EmptyState from '../../../lib/ui/EmptyState.svelte';
  import { changes } from '../../../lib/db/changes.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { openQuick } from '../../quick/quick.svelte';
  import { budgetStatus, monthlyCashflow, monthlyExpenseSeries, savingsRate, summarize, transactionsInRange } from '../../../lib/domain/finance';
  import { getAll } from '../../../lib/db/idb';
  import { formatMoney, minorDigits } from '../../../lib/util/money';
  import { addMonths, diffDays, eachDay, endOfMonth, formatDateKey, startOfMonth } from '../../../lib/util/dates';
  import type { FinanceCategory, Transaction } from '../../../lib/db/schema';

  let month = $state(startOfMonth(clock.today));
  let txns = $state.raw<Transaction[] | null>(null);
  let prevTxns = $state.raw<Transaction[]>([]);
  let history = $state.raw<Transaction[]>([]);
  let cats = $state.raw<Map<string, FinanceCategory>>(new Map());
  let filter = $state('all');
  let q = $state('');
  let manage = $state(false);

  const currency = $derived(app.settings?.currency ?? 'USD');
  $effect(() => {
    void changes.version;
    const m = month;
    void transactionsInRange(m, endOfMonth(m)).then((t) => { txns = t; });
    void transactionsInRange(addMonths(m, -1), endOfMonth(addMonths(m, -1))).then((t) => { prevTxns = t; });
    void transactionsInRange(addMonths(m, -5), endOfMonth(m)).then((t) => { history = t; });
    void getAll('finance_categories').then((c) => { cats = new Map(c.map((x) => [x.id, x])); });
  });

  const sum = $derived(txns ? summarize(txns, currency) : null);
  const prev = $derived(summarize(prevTxns, currency));
  const budgets = $derived(sum ? budgetStatus(sum, [...cats.values()]) : []);
  const trend = $derived(monthlyExpenseSeries(history, currency, 6, month).map((x) => ({ label: formatDateKey(x.month, { month: 'short' }), value: x.expenseMinor / 10 ** minorDigits(currency) })));
  const cashflow = $derived(monthlyCashflow(history, currency, 6, month).map((x) => ({ label: formatDateKey(x.month, { month: 'short' }), a: x.incomeMinor / 10 ** minorDigits(currency), b: x.expenseMinor / 10 ** minorDigits(currency) })));
  const hasCashflow = $derived(cashflow.filter((c) => c.a > 0 || c.b > 0).length >= 2 && cashflow.some((c) => c.a > 0));
  const rate = $derived(sum ? savingsRate(sum.incomeMinor, sum.expenseMinor) : null);
  const hasTrend = $derived(trend.filter((t) => t.value > 0).length >= 2);
  const money = (m: number) => formatMoney(m, currency);
  // the current month isn't over, so compare it with the same number of days last month
  const isThisMonth = $derived(month === startOfMonth(clock.today));
  const prevComparable = $derived(isThisMonth ? summarize(prevTxns.filter((t) => Number(t.date.slice(8)) <= Number(clock.today.slice(8))), currency) : prev);
  const spendChange = $derived(sum && prevComparable.expenseMinor > 0 ? (sum.expenseMinor - prevComparable.expenseMinor) / prevComparable.expenseMinor : null);
  const daily = $derived.by(() => {
    if (!txns) return [];
    const last = month === startOfMonth(clock.today) ? clock.today : endOfMonth(month);
    const by = new Map<string, number>();
    for (const t of txns) if (t.type === 'expense' && t.currency === currency) by.set(t.date, (by.get(t.date) ?? 0) + t.amountMinor);
    const unit = 10 ** minorDigits(currency);
    return eachDay(month, last).map((d) => ({ label: String(Number(d.slice(8))), value: (by.get(d) ?? 0) / unit }));
  });
  const shownTx = $derived.by(() => {
    if (!txns) return [];
    const s = q.trim().toLowerCase();
    return txns
      .filter((t) => (filter === 'all' || t.type === filter) && (!s || t.note.toLowerCase().includes(s) || (t.categoryId && cats.get(t.categoryId)?.name.toLowerCase().includes(s))))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  });
  const groups = $derived.by(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of shownTx) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return [...m];
  });
  const dayTitle = (d: string) => { const n = diffDays(d, clock.today); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'short' }); };
  const signed = (t: Transaction) => `${t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}${formatMoney(t.amountMinor, t.currency)}`;
</script>

<PageHeader module="finance">
  {#snippet actions()}
    <CurrencyPicker variant="pill" label="Currency" value={currency} onchange={(v) => app.updateSettings({ currency: v })} />
    {#if financeView.tab === 'debts'}
      <Button variant="primary" onclick={() => openQuick('debt')}>{#snippet icon()}<Plus />{/snippet}Add debt</Button>
    {:else if financeView.tab === 'bills'}
      <Button variant="primary" onclick={() => openQuick('bill')}>{#snippet icon()}<Plus />{/snippet}Add bill</Button>
    {:else}
      <Button onclick={() => (manage = true)}>{#snippet icon()}<Tags />{/snippet}Categories</Button>
      <Button variant="primary" onclick={() => openQuick('transaction')}>{#snippet icon()}<Plus />{/snippet}Record</Button>
    {/if}
  {/snippet}
</PageHeader>

<div class="views"><Segmented label="Finance view" bind:value={financeView.tab} options={[{ value: 'money', label: 'Money' }, { value: 'bills', label: 'Bills' }, { value: 'debts', label: 'Debts' }]} /></div>

{#if financeView.tab === 'debts'}
  <DebtsPanel />
{:else if financeView.tab === 'bills'}
  <BillsPanel />
{:else}
<div class="bar"><MonthNav {month} today={clock.today} allowFuture={false} onchange={(m) => (month = m)} /></div>

{#if month === startOfMonth(clock.today)}<SafeToSpend />{/if}

{#if sum}
  <section class="summary" aria-label="Month summary">
    <div class="s main"><span class="l">Spent</span><span class="v big num">{money(sum.expenseMinor)}</span>
      {#if spendChange !== null}<span class="chg" class:up={spendChange > 0}>{#if spendChange > 0}<TrendingUp size={14} aria-hidden="true" />{:else}<TrendingDown size={14} aria-hidden="true" />{/if}{Math.abs(Math.round(spendChange * 100))}% {spendChange > 0 ? 'more' : 'less'} than {isThisMonth ? 'this point last month' : 'the month before'}</span>{/if}
    </div>
    <div class="s"><span class="l">Income</span><span class="v num">{money(sum.incomeMinor)}</span></div>
    <div class="s"><span class="l">Saved</span><span class="v num">{money(sum.savingMinor)}</span></div>
    <div class="s"><span class="l">Left</span><span class="v num" class:neg={sum.balanceMinor < 0}>{money(sum.balanceMinor)}</span>{#if rate !== null}<span class="rate" class:neg={rate < 0}>{rate >= 0 ? `You kept ${Math.round(rate * 100)}% of your income` : `Spent ${Math.round(-rate * 100)}% more than you earned`}</span>{/if}</div>
  </section>
  {#if sum.otherCurrencyCount}<p class="meta other">{sum.otherCurrencyCount} transaction{sum.otherCurrencyCount === 1 ? '' : 's'} in other currencies are listed below but not included in these totals.</p>{/if}

  {#if sum.count === 0}
    <div class="card"><EmptyState title="Nothing recorded in {formatDateKey(month, { month: 'long' })}" body="Record income, spending and savings to see where your money goes.">
      {#snippet icon()}<Wallet />{/snippet}
      {#snippet action()}<Button variant="primary" onclick={() => openQuick('transaction')}>{#snippet icon()}<Plus />{/snippet}Record money</Button>{/snippet}
    </EmptyState></div>
  {:else}
    <div class="charts">
      <section class="card" aria-labelledby="cat-h">
        <h2 id="cat-h">Where it went</h2>
        {#if sum.byCategory.length === 0}<p class="meta">No expenses this month.</p>{:else}
          <ul class="cats">
            {#each sum.byCategory as c (c.categoryId ?? 'none')}
              {@const cat = c.categoryId ? cats.get(c.categoryId) : undefined}
              <li>
                <span class="name"><span class="sw" style="background:{cat?.color ?? 'var(--text-3)'}"></span>{cat?.name ?? 'Uncategorised'}</span>
                <span class="track" aria-hidden="true"><span style="width:{(c.amountMinor / sum.expenseMinor) * 100}%;background:{cat?.color ?? 'var(--text-3)'}"></span></span>
                <span class="pct num">{Math.round((c.amountMinor / sum.expenseMinor) * 100)}%</span>
                <span class="amt num">{money(c.amountMinor)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
      {#if budgets.length}
        <section class="card" aria-labelledby="bud-h">
          <h2 id="bud-h">Budgets</h2>
          <ul class="buds">
            {#each budgets as b (b.category.id)}
              <li class={b.status}>
                <div class="bh"><span class="name"><span class="sw" style="background:{b.category.color}"></span>{b.category.name}</span><span class="num">{money(b.spentMinor)} <span class="of">of {money(b.budgetMinor)}</span></span></div>
                <div class="gauge" role="progressbar" aria-label="{b.category.name} budget used" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.min(100, Math.round(b.ratio * 100))}><span style="width:{Math.min(100, b.ratio * 100)}%"></span></div>
                <span class="bs">{b.status === 'over' ? `${money(b.spentMinor - b.budgetMinor)} over` : `${money(b.budgetMinor - b.spentMinor)} left`}</span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if hasCashflow}
        <section class="card" aria-labelledby="cf-h">
          <h2 id="cf-h">Income vs spending</h2>
          <PairedBars data={cashflow} label="Income and spending per month, last 6 months" aName="Income" bName="Spending" height={150} format={(v) => formatMoney(Math.round(v * 10 ** minorDigits(currency)), currency)} />
        </section>
      {/if}
      {#if hasTrend}
        <section class="card" aria-labelledby="trend-h">
          <h2 id="trend-h">Spending trend</h2>
          <BarChart data={trend} label="Spending per month, last 6 months" height={150} format={(v) => formatMoney(Math.round(v * 10 ** minorDigits(currency)), currency)} highlight={trend.length - 1} />
        </section>
      {/if}
      <section class="card" aria-labelledby="daily-h">
        <h2 id="daily-h">Daily spending</h2>
        <BarChart data={daily} label="Spending per day in {formatDateKey(month, { month: 'long' })}" height={150} format={(v) => formatMoney(Math.round(v * 10 ** minorDigits(currency)), currency)} highlight={daily.length - 1} />
      </section>
    </div>
  {/if}

  <section class="tx" aria-labelledby="tx-h">
    <div class="txbar">
      <h2 id="tx-h">Transactions</h2>
      <div class="f"><Segmented label="Filter" size="sm" bind:value={filter} options={[{ value: 'all', label: 'All' }, { value: 'expense', label: 'Spent' }, { value: 'income', label: 'Income' }, { value: 'saving', label: 'Saved' }]} /></div>
      <div class="s2"><SearchField bind:value={q} label="Search transactions" placeholder="Search notes or categories" /></div>
    </div>
    {#if groups.length === 0 && (q || filter !== 'all')}
      <EmptyState compact title="No matching transactions">{#snippet icon()}<SearchX />{/snippet}</EmptyState>
    {/if}
    {#each groups as [d, list] (d)}
      <h3 class="dt">{dayTitle(d)}</h3>
      <ul class="list">
        {#each list as t (t.id)}
          {@const cat = t.categoryId ? cats.get(t.categoryId) : undefined}
          <li><button type="button" onclick={() => openQuick('transaction', { transaction: $state.snapshot(t) })}>
            <span class="sw" style="background:{cat?.color ?? 'var(--text-3)'}" aria-hidden="true"></span>
            <span class="what"><span class="c">{cat?.name ?? (t.type === 'income' ? 'Income' : t.type === 'saving' ? 'Saving' : 'Expense')}</span>{#if t.note}<span class="meta">{t.note}</span>{/if}</span>
            <span class="amt num {t.type}">{signed(t)}</span>
          </button></li>
        {/each}
      </ul>
    {/each}
  </section>
{/if}

{/if}

<CategoriesManager bind:open={manage} />

<style>
  .views { margin-bottom: var(--space-4); }
  .bar { margin-bottom: var(--space-4); }
  .summary { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: var(--space-3); margin-bottom: var(--space-3); }
  @media (max-width: 760px) { .summary { grid-template-columns: repeat(3, 1fr); } .summary .main { grid-column: 1 / -1; } }
  .s { background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); padding: var(--space-4); display: grid; gap: 4px; align-content: start; min-width: 0; }
  .l { font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-2); }
  .v { font-weight: 700; font-size: var(--text-md); overflow-wrap: anywhere; }
  .big { font-family: var(--font-display); font-weight: var(--display-weight); font-size: var(--text-2xl); }
  .neg { color: var(--danger); }
  .chg { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-xs); font-weight: 650; color: var(--success); }
  .chg.up { color: var(--warning); }
  .rate { font-size: var(--text-xs); font-weight: 650; color: var(--success); } .rate.neg { color: var(--warning); }
  .other { margin-bottom: var(--space-3); }
  .card { background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); padding: var(--space-4) var(--space-5); }
  .card h2, .tx h2 { font-size: var(--text-md); margin-bottom: var(--space-3); }
  .charts { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); margin-bottom: var(--space-5); align-items: start; }
  .cats { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .cats li { display: grid; grid-template-columns: minmax(90px, 1.2fr) 2fr 40px minmax(70px, auto); gap: var(--space-2); align-items: center; font-size: var(--text-sm); }
  .name { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sw { width: 10px; height: 10px; border-radius: 50%; flex: none; display: inline-block; }
  .track { height: 8px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
  .track span { display: block; height: 100%; border-radius: inherit; }
  .pct { color: var(--text-3); text-align: right; }
  .amt { text-align: right; font-weight: 600; }
  .txbar { display: grid; grid-template-columns: auto auto 1fr; gap: var(--space-3); align-items: center; margin-bottom: var(--space-3); }
  .txbar h2 { margin: 0; }
  @media (max-width: 760px) { .txbar { grid-template-columns: 1fr; } }
  .dt { font-family: var(--font-body); font-size: var(--text-sm); font-weight: 700; color: var(--text-2); letter-spacing: 0; margin: var(--space-4) 0 var(--space-2); }
  .list { list-style: none; margin: 0; padding: 0; background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); overflow: hidden; }
  .list li + li { border-top: 1px solid var(--border); }
  .list button { width: 100%; display: flex; align-items: center; gap: var(--space-3); min-height: 56px; padding: var(--space-2) var(--space-4); background: none; border: 0; text-align: left; color: var(--text); cursor: pointer; }
  .list button:hover { background: var(--surface-2); }
  .what { flex: 1; min-width: 0; display: grid; }
  .c { font-weight: 600; }
  .what .meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .amt.income { color: var(--success); }
  .amt.saving { color: var(--info); }
  .buds { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-4); }
  .buds li { display: grid; gap: 6px; }
  .bh { display: flex; justify-content: space-between; gap: var(--space-3); font-size: var(--text-sm); font-weight: 600; }
  .of { color: var(--text-3); font-weight: 500; }
  .gauge { height: 10px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
  .gauge span { display: block; height: 100%; border-radius: inherit; background: var(--success); transition: width var(--dur-xslow) var(--ease-glide); }
  .near .gauge span { background: var(--warning); } .over .gauge span { background: var(--danger); }
  .bs { font-size: var(--text-xs); color: var(--text-3); font-weight: 600; } .over .bs { color: var(--danger); } .near .bs { color: var(--warning); }
</style>
