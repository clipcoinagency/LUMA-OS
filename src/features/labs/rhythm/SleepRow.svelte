<script lang="ts">
  // Sleep times for the night before `date` (synthesis §3.3.2): bedtime and wake, saved to Meridian's rhythm store
  // (meridian.setSleep). The Day Dial and the Year Ribbon draw sleep from these. Enter in either field saves.
  import type { DateKey } from '../types';
  import { meridian } from '../data/store.svelte';
  import { fmtDur, parseHM } from '../logic/time';
  import LbInput from '../ui/LbInput.svelte';
  import LbButton from '../ui/LbButton.svelte';
  import { sleptMin, toHHMM } from './rhythm';

  let { date }: { date: DateKey } = $props();
  const rec = $derived(meridian.rhythmOn(date));
  let bed = $state('');
  let wake = $state('');
  let said = $state('');
  const sBed = $derived(rec?.sleepStart ?? null), sWake = $derived(rec?.sleepEnd ?? null);
  // follow the stored values when the day or the stored times change (not on other rhythm writes)
  $effect(() => { bed = toHHMM(sBed); wake = toHHMM(sWake); });

  const b = $derived(parseHM(bed)), w = $derived(parseHM(wake));
  const slept = $derived(sleptMin(b, w));
  const dirty = $derived(b !== sBed || w !== sWake);
  const bad = $derived((bed !== '' && b === null) || (wake !== '' && w === null));

  async function save() {
    if (bad || !dirty) return;
    await meridian.setSleep(date, b, w);
    said = slept != null ? `Saved: slept ${fmtDur(slept)}.` : 'Saved.';
  }
  const enter = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } };
</script>

<div class="lb-sl">
  <span class="lb-sl-f"><LbInput type="time" label="Bed, the night before" bind:value={bed} onkeydown={enter} /></span>
  <span class="lb-sl-f"><LbInput type="time" label="Woke" bind:value={wake} onkeydown={enter} /></span>
  <span class="lb-sl-act">
    <LbButton variant={dirty && !bad ? 'outline' : 'quiet'} disabled={!dirty || bad} onclick={save}>Save</LbButton>
  </span>
  <p class="lb-sl-out" aria-live="polite">
    {#if bad}Use 24-hour times like 23:40.{:else if slept != null}Slept <b>{fmtDur(slept)}</b>{#if said && !dirty}{' '}· saved{/if}{:else}Not logged{/if}
  </p>
</div>

<style>
  .lb-sl { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px 10px; align-items: end; }
  .lb-sl-f { min-width: 0; }
  .lb-sl-out { grid-column: 1 / -1; margin: 0; font: 400 12px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-sl-out b { font-weight: 600; color: var(--lb-ink); }
  @media (max-width: 767px) { .lb-sl-act :global(.lb-btn) { height: 44px; } }
</style>
