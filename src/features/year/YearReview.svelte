<script lang="ts">
  // "<year> in review": the year's real totals from your own records. A stat with nothing behind it is left out —
  // never shown as zero, never estimated.
  import { CheckCheck, Timer, Repeat, Flame, BookOpen, NotebookPen, ListOrdered } from '@lucide/svelte';
  import type { Component } from 'svelte';
  import { MOODS } from '../../lib/moods';
  import type { ReviewStats } from '../../lib/domain/year';

  interface Props { stats: ReviewStats; partial: boolean }
  let { stats, partial }: Props = $props();

  interface Stat { id: string; value: string; label: string; sub?: string; icon: Component; c: string }
  const n = (x: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(x);
  const items = $derived.by((): Stat[] => {
    const s = stats, out: Stat[] = [];
    if (s.tasksDone) out.push({ id: 'tasks', value: n(s.tasksDone), label: `task${s.tasksDone === 1 ? '' : 's'} done`, icon: CheckCheck, c: 'var(--mod-tasks)' });
    if (s.focusHours) out.push({ id: 'focus', value: n(s.focusHours), label: `hour${s.focusHours === 1 ? '' : 's'} of focus`, icon: Timer, c: 'var(--mod-focus)' });
    if (s.habitCheckins) out.push({ id: 'habits', value: n(s.habitCheckins), label: `habit check-in${s.habitCheckins === 1 ? '' : 's'}`, icon: Repeat, c: 'var(--mod-habits)' });
    if (s.longestStreak) out.push({ id: 'streak', value: n(s.longestStreak.days), label: 'days in a row', sub: s.longestStreak.habit, icon: Flame, c: 'var(--mod-habits)' });
    if (s.booksFinished) out.push({ id: 'books', value: n(s.booksFinished), label: `book${s.booksFinished === 1 ? '' : 's'} finished`, icon: BookOpen, c: 'var(--mod-study)' });
    if (s.journalEntries) out.push({ id: 'journal', value: n(s.journalEntries), label: `journal entr${s.journalEntries === 1 ? 'y' : 'ies'}`, icon: NotebookPen, c: 'var(--mod-notes)' });
    if (s.routineRuns) out.push({ id: 'routines', value: `${n(s.routineRuns)}${s.routineRunsCapped ? '+' : ''}`, label: `routine${s.routineRuns === 1 ? '' : 's'} run`, icon: ListOrdered, c: 'var(--mod-focus)' });
    return out;
  });
  const mood = $derived(stats.topMood ? MOODS[stats.topMood - 1]! : null);
</script>

<section class="rv" aria-labelledby="rv-h">
  <div class="sh">
    <h2 id="rv-h">{stats.year} in review</h2>
    <p class="muted">{partial ? `So far — from your own records, nothing estimated.` : 'From your own records, nothing estimated.'}</p>
  </div>
  <ul class="grid">
    {#each items as it, i (it.id)}
      <li class="st gcard" class:lead={i === 0} style="--c:{it.c}">
        <span class="ic" aria-hidden="true"><it.icon size={18} /></span>
        <span class="v num">{it.value}</span>
        <span class="l">{it.label}</span>
        {#if it.sub}<span class="sub">{it.sub}</span>{/if}
      </li>
    {/each}
    {#if mood}
      <li class="st gcard mood" style="--c:{mood.color}">
        <span class="ic" aria-hidden="true"><mood.icon size={18} /></span>
        <span class="v">{mood.label}</span>
        <span class="l">most common mood</span>
        <span class="sub">across {stats.moodDays} day{stats.moodDays === 1 ? '' : 's'}</span>
      </li>
    {/if}
  </ul>
</section>

<style>
  .rv { margin-top: var(--space-8); }
  .sh { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2) var(--space-5); flex-wrap: wrap; margin-bottom: var(--space-4); }
  .sh h2 { margin: 0; font-size: var(--text-xl); }
  .sh p { margin: 0; font-size: var(--text-sm); }
  /* a wrapping row that grows: whatever the number of tiles or columns, the last row stretches to the full width, so there
     is never a hole or a lone half-width tile (a fixed grid leaves one whenever the count doesn't divide the columns) */
  .grid { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-3); }
  .st { flex: 1 1 168px; display: grid; align-content: start; gap: 2px; padding: var(--space-4) var(--space-5) var(--space-5); min-width: 0; }
  .st.lead { flex: 2 1 340px; }
  .st.mood { flex: 1 1 200px; }
  .ic { width: 32px; height: 32px; border-radius: var(--radius-sm); display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); margin-bottom: var(--space-3); }
  .v { font: 500 var(--text-3xl) / 1 var(--font-display); letter-spacing: -0.04em; color: var(--text); font-variant-numeric: tabular-nums lining-nums; overflow-wrap: anywhere; }
  .lead .v { font-size: var(--text-4xl); }
  .mood .v { font-size: var(--text-2xl); color: color-mix(in srgb, var(--c) 55%, var(--text)); letter-spacing: -0.02em; }
  .mood .sub { font-variant-numeric: tabular-nums; }
  .l { color: var(--text-2); font-size: var(--text-sm); font-weight: 600; }
  .sub { color: var(--text-2); font-size: var(--text-xs); overflow-wrap: anywhere; }
  @media (max-width: 520px) { .st { flex-basis: 136px; padding: var(--space-4); } .st.lead { flex-basis: 280px; } .st.mood { flex-basis: 160px; } .v { font-size: var(--text-2xl); } .lead .v { font-size: var(--text-3xl); } }
  :global(:root[data-style='almanac']) .ic { border-radius: 0; }
  /* ---- Glass: no tiles — the year's numbers set on paper, thin and large, a hairline between them ------------------ */
  :global(:root[data-style='glass']) .rv { margin-top: 72px; }
  :global(:root[data-style='glass']) .sh { align-items: flex-end; margin-bottom: 20px; }
  :global(:root[data-style='glass']) .sh h2 { font: 700 30px/1.1 var(--font-display); letter-spacing: -0.035em; }
  :global(:root[data-style='glass']) .sh p { font-size: 15px; color: var(--text-3); }
  :global(:root[data-style='glass']) .rv { overflow: hidden; }
  /* one row of numbers that wraps as a whole (never a hole): the lead a little wider, a hairline between each */
  :global(:root[data-style='glass']) .grid { gap: 0; margin-left: -28px; border-top: 1px solid var(--border); }
  :global(:root[data-style='glass']) .st, :global(:root[data-style='glass']) .st.mood { flex: 1 1 150px; }
  :global(:root[data-style='glass']) .st.lead { flex: 1 1 150px; }
  :global(:root[data-style='glass']) .st {
    padding: 22px 20px 14px 28px; background: none; border: 0; border-radius: 0; box-shadow: inset 1px 0 0 var(--border); -webkit-backdrop-filter: none; backdrop-filter: none;
  }
  :global(:root[data-style='glass']) .st:first-child { box-shadow: none; }
  :global(:root[data-style='glass']) .st::before, :global(:root[data-style='glass']) .st::after { display: none; }
  :global(:root[data-style='glass']) .ic {
    width: 12px; height: 12px; border-radius: 50%; margin: 0 0 14px; color: transparent; overflow: hidden;
    background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 45%), var(--c); box-shadow: inset 0 -1px 2px rgba(14, 21, 48, .25), 0 0 0 3px color-mix(in srgb, var(--c) 16%, transparent);
  }
  :global(:root[data-style='glass']) .ic :global(svg) { display: none; }
  :global(:root[data-style='glass']) .v { font: 220 64px/.92 var(--font-display); letter-spacing: -0.055em; }
  /* one size for every number: the row reads as one line of type, every label on the same baseline */
  :global(:root[data-style='glass']) .lead .v { font-size: 64px; }
  :global(:root[data-style='glass']) .mood .v { font: 300 58px/1.02 var(--font-display); letter-spacing: -0.045em; color: var(--text); padding-top: 3px; }
  :global(:root[data-style='glass']) .l { margin-top: 8px; font: 600 14px var(--font-body); color: var(--text-2); }
  :global(:root[data-style='glass']) .sub { font-size: 13px; color: var(--text-3); }
  @media (max-width: 520px) {
    :global(:root[data-style='glass']) .st, :global(:root[data-style='glass']) .st.lead, :global(:root[data-style='glass']) .st.mood { flex: 1 1 40%; }
    :global(:root[data-style='glass']) .st { padding: 18px 12px 14px 28px; border-bottom: 1px solid var(--border); }
    :global(:root[data-style='glass']) .v, :global(:root[data-style='glass']) .lead .v { font-size: 52px; }
    :global(:root[data-style='glass']) .mood .v { font-size: 48px; padding-top: 2px; }
  }
</style>
