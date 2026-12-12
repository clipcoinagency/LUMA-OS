<script lang="ts">
  import { Plus, Repeat, Pencil, Archive, Feather, Moon } from '@lucide/svelte';
  import PageHeader from '../PageHeader.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Checkbox from '../../../lib/ui/Checkbox.svelte';
  import Switch from '../../../lib/ui/Switch.svelte';
  import DayStrip from '../../../lib/ui/DayStrip.svelte';
  import EmptyState from '../../../lib/ui/EmptyState.svelte';
  import Modal from '../../../lib/ui/Modal.svelte';
  import MonthGrid from '../../../lib/ui/MonthGrid.svelte';
  import MonthNav from '../../../lib/ui/MonthNav.svelte';
  import { bump, changes } from '../../../lib/db/changes.svelte';
  import { clock } from '../../../lib/clock.svelte';
  import { app } from '../../../lib/app.svelte';
  import { openQuick } from '../../quick/quick.svelte';
  import { frequencyLabel, gentleStreaksOn, habitStats, isDueOn, listHabits, logsByHabit, setHabitDone, type HabitStats } from '../../../lib/domain/habits';
  import { addDays, formatDateKey, startOfMonth, type DateKey } from '../../../lib/util/dates';
  import type { Habit } from '../../../lib/db/schema';

  const reminderLabel = (hm: string) => { const [hh = 0, mm = 0] = hm.split(':').map(Number); return new Intl.DateTimeFormat(app.settings?.locale ?? undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, hh, mm)); };
  interface Row { habit: Habit; stats: HabitStats; done: Set<string> }
  let rows = $state.raw<Row[] | null>(null);
  let showArchived = $state(false);
  let detailId = $state<string | null>(null);
  let month = $state(startOfMonth(clock.today));

  $effect(() => {
    void changes.version;
    const day = clock.today;
    const ws = app.settings?.weekStartsOn ?? 1;
    const gentle = gentleStreaksOn(app.settings);
    void (async () => {
      const habits = await listHabits(true);
      rows = await Promise.all(habits.map(async (h) => {
        const done = await logsByHabit(h.id);
        return { habit: h, done, stats: habitStats(h, done, day, ws, { gentle }) };
      }));
    })();
  });

  const active = $derived(rows?.filter((r) => !r.habit.archived) ?? []);
  const archived = $derived(rows?.filter((r) => r.habit.archived) ?? []);
  // when any card shows a "Rest day" chip, every stat tile reserves its height, so the tiles line up across the cards
  const room = $derived(active.some((r) => restLabel(r.stats)));
  const detail = $derived(rows?.find((r) => r.habit.id === detailId) ?? null);
  const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`);
  const streakUnit = (s: HabitStats, n: number) => `${n} ${s.unit}${n === 1 ? '' : 's'}`;

  // Gentle streaks live here (not in Settings): the people who care about streaks are on this page.
  const gentle = $derived(gentleStreaksOn(app.settings));
  let savingGentle = false;
  async function setGentle(v: boolean) {
    if (savingGentle) return;
    savingGentle = true;
    try { await app.updateSettings({ gentleStreaks: v }); bump(); } finally { savingGentle = false; }
  }
  /** 'Rest day · Tue' (a rest day this week) or 'Rest week · 14 Sep' — the next miss would break the streak */
  function restLabel(s: HabitStats): string | null {
    if (!s.gentle || !s.recentRest || s.current === 0) return null;
    if (s.unit === 'week') return `Rest week · ${formatDateKey(s.recentRest, { day: 'numeric', month: 'short' })}`;
    const r = s.recentRest;
    return `Rest day · ${r === addDays(clock.today, -1) ? 'yesterday' : formatDateKey(r, { weekday: 'short' })}`;
  }

  function openDetail(id: string) { detailId = id; month = startOfMonth(clock.today); }
  async function toggleDay(d: DateKey) {
    if (!detail || d > clock.today) return; // past days can be corrected; the future cannot be checked
    await setHabitDone(detail.habit.id, d, !detail.done.has(d));
  }
</script>

<PageHeader module="habits">
  {#snippet actions()}<Button variant="primary" onclick={() => openQuick('habit')}>{#snippet icon()}<Plus />{/snippet}New habit</Button>{/snippet}
</PageHeader>

{#if rows}
  {#if active.length === 0}
    <div class="card">
      <EmptyState title="No habits yet" body="Start with one small thing you want to do regularly — like reading, stretching or drinking water.">
        {#snippet icon()}<Repeat />{/snippet}
        {#snippet action()}<Button variant="primary" onclick={() => openQuick('habit')}>{#snippet icon()}<Plus />{/snippet}Create your first habit</Button>{/snippet}
      </EmptyState>
    </div>
  {:else}
    <div class="gentle" class:on={gentle}>
      <span class="gi" aria-hidden="true"><Feather size={18} /></span>
      <div class="gs"><Switch label="Gentle streaks" description="One rest day a week won’t break a streak." checked={gentle} onchange={(v) => void setGentle(v)} /></div>
    </div>
    <ul class="habits">
      {#each active as r (r.habit.id)}
        {@const h = r.habit}
        <li class="habit" style="--c:{h.color}">
          <div class="top">
            <Checkbox label="{h.name} done today" checked={r.stats.doneToday} color={h.color} onchange={(v) => setHabitDone(h.id, clock.today, v)} />
            <button type="button" class="name" onclick={() => openDetail(h.id)}>
              <span class="n">{h.name}</span>
              <span class="meta">{frequencyLabel(h.frequency)}{h.reminderTime ? ' · reminds ' + reminderLabel(h.reminderTime) : ''}{!r.stats.dueToday ? ' · not due today' : ''}</span>
            </button>
            <button type="button" class="edit" aria-label="Edit {h.name}" onclick={() => openQuick('habit', { habit: $state.snapshot(h) })}><Pencil size={16} /></button>
          </div>
          <div class="stats" class:room>
            <div>
              <span class="v num">{streakUnit(r.stats, r.stats.current)}</span><span class="l">Current streak</span>
              {#if restLabel(r.stats)}<span class="rest" title="A missed {r.stats.unit} that didn’t break the streak. The next miss in a {r.stats.unit === 'week' ? '4-week' : '7-day'} window will."><Moon size={11} aria-hidden="true" />{restLabel(r.stats)}</span>{/if}
            </div>
            <div><span class="v num">{streakUnit(r.stats, r.stats.best)}</span><span class="l">Best streak</span></div>
            <div><span class="v num">{pct(r.stats.rate)}</span><span class="l">Last 30 days</span></div>
          </div>
          <button type="button" class="stripbtn" onclick={() => openDetail(h.id)} aria-label="Open {h.name} history">
            <DayStrip end={clock.today} days={30} done={r.done} rest={r.stats.unit === 'day' ? r.stats.restDays : []} due={(d) => isDueOn(h.frequency, d) && d >= h.createdOn} color={h.color} label="{h.name}, last 30 days" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if archived.length}
    <div class="arch">
      <Button variant="ghost" size="sm" onclick={() => (showArchived = !showArchived)}>{#snippet icon()}<Archive />{/snippet}{showArchived ? 'Hide' : 'Show'} archived ({archived.length})</Button>
      {#if showArchived}
        <ul class="archlist">
          {#each archived as r (r.habit.id)}
            <li><span>{r.habit.name}</span><span class="meta">best {streakUnit(r.stats, r.stats.best)}</span><Button size="sm" variant="ghost" onclick={() => openQuick('habit', { habit: $state.snapshot(r.habit) })}>Manage</Button></li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/if}

<Modal open={!!detail} title={detail?.habit.name ?? ''} description={detail ? `${frequencyLabel(detail.habit.frequency)} · tap a day to fix your history` : ''} size="lg" onclose={() => (detailId = null)}>
  {#if detail}
    <div class="dhead">
      <MonthNav {month} today={clock.today} allowFuture={false} onchange={(m) => (month = m)} />
      <span class="meta">{streakUnit(detail.stats, detail.stats.current)} current · best {streakUnit(detail.stats, detail.stats.best)}</span>
    </div>
    <MonthGrid {month} today={clock.today} weekStartsOn={app.settings?.weekStartsOn ?? 1} label="{detail.habit.name} history" compact onselect={toggleDay}>
      {#snippet cell(d)}
        {#if detail.done.has(d)}<span class="dot on" style="background:{detail.habit.color}" role="img" aria-label="done"></span>
        {:else if detail.stats.unit === 'day' && detail.stats.restDays.includes(d)}<span class="dot rest" style="--c:{detail.habit.color}" role="img" aria-label="rest day"></span>
        {:else if d <= clock.today && d >= detail.habit.createdOn && isDueOn(detail.habit.frequency, d)}<span class="dot miss" role="img" aria-label="missed"></span>{/if}
      {/snippet}
    </MonthGrid>
    <p class="meta legend"><span class="dot on" style="background:{detail.habit.color}" aria-hidden="true"></span> done <span class="dot miss" aria-hidden="true"></span> missed{#if detail.stats.gentle && detail.stats.unit === 'day'} <span class="dot rest" style="--c:{detail.habit.color}" aria-hidden="true"></span> rest day{/if}. Future days can't be checked.</p>
  {/if}
</Modal>

<style>
  .card { background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); }
  .habits { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); }
  .habit { background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); padding: var(--space-3) var(--space-4) var(--space-4); display: grid; gap: var(--space-3); border-top: 3px solid var(--c); }
  .top { display: flex; align-items: center; gap: var(--space-2); }
  .name { flex: 1; min-width: 0; display: grid; text-align: left; background: none; border: 0; cursor: pointer; color: var(--text); padding: 4px 0; }
  .n { font-weight: 650; font-size: var(--text-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .edit { width: 40px; height: 40px; display: grid; place-items: center; border: 0; background: none; color: var(--text-3); border-radius: var(--radius-sm); cursor: pointer; }
  .edit:hover { background: var(--surface-2); color: var(--text); }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-2); }
  .stats > div { display: grid; align-content: start; gap: 2px; padding: var(--space-2) var(--space-3); background: var(--surface-2); border-radius: var(--radius-sm); }
  .stats.room > div { min-height: 5.25rem; }
  .v { font-weight: 700; }
  .l { font-size: var(--text-xs); color: var(--text-3); }
  /* Glass: tabular figures and a stronger label / meta ink on the light table */
  :global(:where(:root[data-style='glass'])) .v { font-variant-numeric: tabular-nums; }
  :global(:where(:root[data-style='glass'])) .l { color: var(--text-2); }
  :global(:where(:root[data-style='glass'])) .name .meta { color: var(--text-2); }
  .stripbtn { background: none; border: 0; padding: 0; cursor: pointer; }
  .stripbtn:focus-visible { border-radius: var(--radius-xs); }
  .arch { margin-top: var(--space-5); }
  .archlist { list-style: none; padding: 0; margin: var(--space-2) 0 0; display: grid; gap: var(--space-1); }
  .archlist li { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3); background: var(--surface); border: var(--card-border); border-radius: var(--radius-md); }
  .archlist li span:first-child { flex: 1; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-3); }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; }
  .dot.miss { background: transparent; border: 1.5px solid var(--border-strong); }
  .dot.rest { background: color-mix(in srgb, var(--c) 22%, transparent); border: 1.5px dashed var(--c); }
  .rest { display: inline-flex; align-items: center; gap: 4px; justify-self: start; margin-top: 2px; padding: 1px 7px 1px 6px; border-radius: 999px; font-size: 11px; font-weight: 650; white-space: nowrap;
    color: var(--text-2); background: color-mix(in srgb, var(--c) 12%, transparent); border: 1px dashed color-mix(in srgb, var(--c) 55%, transparent); }
  .rest :global(svg) { color: var(--c); flex: none; }
  .gentle { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-4); padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
    background: var(--surface); border: var(--card-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-1); }
  .gi { width: 36px; height: 36px; flex: none; display: grid; place-items: center; border-radius: var(--radius-md); color: var(--mod-habits); background: color-mix(in srgb, var(--mod-habits) 12%, transparent);
    transition: transform var(--dur-slow) var(--ease-emphasis), background-color var(--dur) var(--ease-out); }
  .gentle.on .gi { background: color-mix(in srgb, var(--mod-habits) 20%, transparent); transform: rotate(-12deg); }
  .gs { flex: 1; min-width: 0; }
  .gs :global(.desc) { font-size: var(--text-xs); }
  @media (max-width: 420px) { .gentle { padding-right: var(--space-3); } }
  :global(:root[data-style='almanac']) .gentle { border-radius: 0; box-shadow: none; background: transparent; border: 0; border-top: 1px solid var(--text); border-bottom: 1px solid var(--border); padding-left: 0; }
  :global(:root[data-style='almanac']) .gi { background: none; border-radius: 0; }
  :global(:root[data-style='almanac']) .rest { border-radius: 0; background: none; font: 500 10px var(--font-mono); letter-spacing: .08em; text-transform: uppercase; }
  .legend { display: flex; align-items: center; gap: 6px; margin-top: var(--space-3); }
</style>
