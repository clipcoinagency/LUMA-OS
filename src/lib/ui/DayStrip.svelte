<script lang="ts">
  // Consistency strip: one square per day (done / missed / not due / future). Honest at a glance.
  // `rest` (optional) lists days a gentle streak forgave: they get a dashed dot in the habit's colour, never a "done".
  import { addDays, formatDateKey, type DateKey } from '../util/dates';

  interface Props { end: DateKey; days?: number; done: Set<string>; due?: (d: DateKey) => boolean; color?: string; label: string; rest?: readonly string[] }
  let { end, days = 30, done, due = () => true, color = 'var(--accent)', label, rest = [] }: Props = $props();
  const list = $derived(Array.from({ length: days }, (_, i) => addDays(end, i - days + 1)));
  const doneN = $derived(list.filter((d) => done.has(d)).length);
  const restSet = $derived(new Set(rest));
  // a rest day is only a rest day while it is not done
  const isRest = (d: DateKey) => restSet.has(d) && !done.has(d);
  const restN = $derived(list.filter(isRest).length);
</script>

<div class="strip" role="img" aria-label="{label}: {doneN} of the last {days} days done{restN ? `, ${restN} rest day${restN === 1 ? '' : 's'}` : ''}" style="--c:{color};--n:{days}">
  {#each list as d (d)}
    <span class="sq" class:done={done.has(d)} class:rest={isRest(d)} class:skip={!due(d) && !done.has(d) && !isRest(d)} title="{formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' })}{done.has(d) ? ' — done' : isRest(d) ? ' — rest day' : ''}"></span>
  {/each}
</div>

<style>
  .strip { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 3px; }
  .sq { aspect-ratio: 1; min-width: 0; border-radius: 3px; background: var(--surface-3); }
  .sq.done { background: var(--c); box-shadow: 0 0 6px color-mix(in srgb, var(--c) 35%, transparent); }
  .sq.rest { background: color-mix(in srgb, var(--c) 22%, transparent); border: 1px dashed var(--c); }
  .sq.skip { background: transparent; border: 1px dashed var(--border); }
</style>
