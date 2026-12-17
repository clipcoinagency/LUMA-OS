<script lang="ts">
  // Dashboard: greeting, quick actions, then the user's widgets in their order.
  // Layout: widgets are dealt into balanced columns (each goes to the currently shortest column,
  // by estimated height) — preserves reading order and never leaves grid gaps. Column count
  // follows the chosen layout, the screen width and how many widgets there are.
  import type { Component } from 'svelte';
  import { Settings2 } from '@lucide/svelte';
  import CommandCenter from './CommandCenter.svelte';
  import NowCard from './NowCard.svelte';
  import RemindersStrip from './RemindersStrip.svelte';
  import RoutinesStrip from './RoutinesStrip.svelte';
  import ActivityFeed from './ActivityFeed.svelte';
  import { ChevronDown } from '@lucide/svelte';
  import CustomizeHome from './CustomizeHome.svelte';
  import PulseRow from './PulseRow.svelte';
  import DailyLine from './DailyLine.svelte';
  import YearInk from './YearInk.svelte';
  import QuickCapture from './QuickCapture.svelte';
  import GettingStarted from './GettingStarted.svelte';
  import DayTimeline from './DayTimeline.svelte';
  import RitualsRow from './RitualsRow.svelte';
  import OnThisDay from './OnThisDay.svelte';
  import { Printer } from '@lucide/svelte';
  import { styleOf } from '../../lib/theme';
  import { SlidersHorizontal } from '@lucide/svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { app } from '../../lib/app.svelte';
  import { router } from '../../lib/router.svelte';
  import { visibleWidgets } from '../../lib/workspace';
  import type { WidgetId } from '../../lib/db/schema';
  import QuickActions from './widgets/QuickActions.svelte';
  import TodayTasks from './widgets/TodayTasks.svelte';
  import HabitCheckin from './widgets/HabitCheckin.svelte';
  import GoalProgress from './widgets/GoalProgress.svelte';
  import Upcoming from './widgets/Upcoming.svelte';
  import WellnessToday from './widgets/WellnessToday.svelte';
  import FinanceMonth from './widgets/FinanceMonth.svelte';
  import RecentNotes from './widgets/RecentNotes.svelte';
  import WeekStats from './widgets/WeekStats.svelte';
  import WorkProjects from './widgets/WorkProjects.svelte';
  import StudySubjects from './widgets/StudySubjects.svelte';
  import ReadingNow from './widgets/ReadingNow.svelte';
  import GlassHome from '../glass/GlassHome.svelte';
  import SoftGarden from './SoftGarden.svelte';
  import SoftDesk from './SoftDesk.svelte';

  const COMPONENTS: Partial<Record<WidgetId, Component>> = {
    'today-tasks': TodayTasks, 'habit-progress': HabitCheckin, 'goal-progress': GoalProgress, 'upcoming-events': Upcoming,
    'wellness-summary': WellnessToday, 'finance-summary': FinanceMonth, 'recent-notes': RecentNotes, 'week-stats': WeekStats,
    'work-projects': WorkProjects, 'study-subjects': StudySubjects, 'reading-now': ReadingNow,
  };
  const WEIGHT: Partial<Record<WidgetId, number>> = {
    'today-tasks': 6, 'habit-progress': 6, 'goal-progress': 5, 'upcoming-events': 4, 'wellness-summary': 6,
    'finance-summary': 5, 'recent-notes': 5, 'week-stats': 5, 'work-projects': 5, 'study-subjects': 5, 'reading-now': 5,
  };

  let width = $state(800);
  let customizing = $state(false);
  const ws = $derived(app.workspace!);
  const almanac = $derived(styleOf(app.settings?.theme ?? 'soft') === 'almanac'); // Paper / Night Ink: print
  // Glass ("Light table") has its own Home: greeting + Day crystal + the ribbon + Up next / Habits / Gently.
  // The person's widgets stay one tap away underneath, folded.
  const glass = $derived(styleOf(app.settings?.theme ?? 'soft') === 'glass');
  const soft = $derived((app.settings?.theme ?? 'soft') === 'soft'); // the pink look: a habit garden tops Home
  const all = $derived(visibleWidgets(ws));
  const showQuick = $derived(all.includes('quick-actions'));
  const hasActivity = $derived(ws.enabledModules.some((m) => m === 'tasks' || m === 'habits' || m === 'wellness'));
  const cards = $derived(all.filter((w) => w !== 'quick-actions' && (w !== 'week-stats' || hasActivity)));

  const cols = $derived.by(() => {
    const max = ws.dashboardLayout === 'focus' ? 1 : ws.dashboardLayout === 'compact' ? (width >= 1060 ? 3 : width >= 660 ? 2 : 1) : width >= 720 ? 2 : 1;
    return Math.max(1, Math.min(max, cards.length));
  });
  const columns = $derived.by(() => {
    const out: WidgetId[][] = Array.from({ length: cols }, () => []);
    const h = new Array(cols).fill(0) as number[];
    for (const w of cards) {
      const i = h.indexOf(Math.min(...h));
      out[i]!.push(w);
      h[i]! += WEIGHT[w] ?? 5;
    }
    return out;
  });

</script>

{#snippet widgetCols()}
  <div class="cols" style="--cols:{cols}">
    {#each columns as col, ci (ci)}
      <div class="dcol">
        {#each col as w, i (w)}
          {@const C = COMPONENTS[w]}
          {#if C}<div class="cell" style="--i:{ci + i * cols}"><C /></div>{/if}
        {/each}
      </div>
    {/each}
  </div>
{/snippet}

{#if glass}
<div class="dash glassdash" bind:clientWidth={width}>
  <GlassHome />
  {#if cards.length}
    <details class="more gmore">
      <summary><span>Your widgets</span><ChevronDown size={16} aria-hidden="true" /></summary>
      {@render widgetCols()}
      <div class="gcust"><Button size="sm" variant="ghost" onclick={() => (customizing = true)}>{#snippet icon()}<SlidersHorizontal />{/snippet}Customize</Button></div>
    </details>
  {/if}
</div>
{:else}
<div class="dash {ws.dashboardLayout}" bind:clientWidth={width}>
  {#if soft}<SoftGarden /><SoftDesk />{/if}
  <CommandCenter />
  <NowCard />
  <RemindersStrip />
  <RoutinesStrip />
  <QuickCapture /><GettingStarted />
  <PulseRow />
  <RitualsRow /><DayTimeline />

  <div class="bar">
    <h2>Today at a glance</h2>
    <div class="bar-acts">
      {#if almanac}<Button size="sm" variant="ghost" onclick={() => window.print()}>{#snippet icon()}<Printer />{/snippet}Print today’s page</Button>{/if}
      <Button size="sm" variant="ghost" onclick={() => (customizing = true)}>{#snippet icon()}<SlidersHorizontal />{/snippet}Customize</Button>
    </div>
  </div>

  {#if showQuick}<div class="quick"><QuickActions /></div>{/if}

  {#if cards.length === 0 && !showQuick}
    <div class="none">
      <p>Your dashboard is empty. Choose the widgets you want to see.</p>
      <Button variant="primary" onclick={() => router.go({ name: 'settings' })}>{#snippet icon()}<Settings2 />{/snippet}Choose widgets</Button>
    </div>
  {:else}
    {@render widgetCols()}
  {/if}

  <ActivityFeed />

  <details class="more">
    <summary><span>Your year and this day in history</span><ChevronDown size={16} aria-hidden="true" /></summary>
    <YearInk /><OnThisDay />
  </details>
  <DailyLine />
</div>
{/if}

<CustomizeHome bind:open={customizing} />

<style>
  .dash { max-width: 1180px; }
  .dash.focus { max-width: 720px; }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin: var(--space-6) 0 var(--space-3); }
  .bar h2 { font-size: var(--text-lg); color: var(--text-2); }
  .quick { margin: 0 0 var(--space-4); }
  .bar-acts { display: flex; gap: var(--space-1); flex-wrap: wrap; justify-content: flex-end; }
  .cols { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: var(--space-4); align-items: start; }
  .dcol { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-4); min-width: 0; align-content: start; }
  .compact .cols, .compact .dcol { gap: var(--space-3); }
  .cell { animation: rise var(--dur-slow) var(--ease-out) both; animation-delay: calc(var(--i) * 50ms); }
  @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
  .more { margin-top: var(--space-6); }
  .more > summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); cursor: pointer; padding: var(--space-3) var(--space-4); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); color: var(--text-2); font-weight: 650; font-size: var(--text-sm); }
  .more > summary::-webkit-details-marker { display: none; }
  .more > summary:hover { color: var(--text); border-style: solid; }
  .more[open] > summary :global(svg) { transform: rotate(180deg); }
  .more[open] > summary { margin-bottom: var(--space-4); }
  .glassdash { max-width: 1240px; }
  .gmore { margin-top: var(--space-8); }
  .gcust { display: flex; justify-content: flex-end; margin-top: var(--space-3); }
  .none { display: grid; gap: var(--space-4); justify-items: start; padding: var(--space-6); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }

  /* ---- Almanac: "Today at a glance" is a section head; columns get newspaper gutters ---- */
  :global(:root[data-style='almanac']) .bar { margin: var(--space-10) 0 var(--space-6); padding-bottom: var(--space-3); border-bottom: 1px solid var(--text); align-items: flex-end; }
  :global(:root[data-style='almanac']) .bar h2 { font-size: clamp(28px, 3.2vw, 40px); font-weight: 340; font-style: italic; letter-spacing: -0.03em; color: var(--text); line-height: 1; }
  :global(:root[data-style='almanac']) .cols { column-gap: var(--space-8); row-gap: var(--space-8); }
  :global(:root[data-style='almanac']) .dcol { gap: var(--space-8); }
  :global(:root[data-style='almanac']) .compact .cols, :global(:root[data-style='almanac']) .compact .dcol { gap: var(--space-6); }
</style>
