<script lang="ts">
  // Soft (the pink look) only: the "desk" under the garden.
  // Row one: a tear-off calendar next to a pinboard. Row two: a vision board next to the water glass.
  import SoftTearCalendar from './SoftTearCalendar.svelte';
  import SoftPinboard from './SoftPinboard.svelte';
  import SoftVision from './SoftVision.svelte';
  import SoftWater from './SoftWater.svelte';
  import { app } from '../../lib/app.svelte';

  const mods = $derived(app.workspace?.enabledModules ?? []);
  const goals = $derived(mods.includes('goals'));
  const wellness = $derived(mods.includes('wellness'));
</script>

<div class="desk">
  <div class="c"><SoftTearCalendar /></div>
  <div class="b"><SoftPinboard /></div>
</div>
{#if goals || wellness}
  <div class="desk">
    {#if goals}<div class="b"><SoftVision /></div>{/if}
    {#if wellness}<div class="w"><SoftWater /></div>{/if}
  </div>
{/if}

<style>
  .desk { display: flex; flex-wrap: wrap; gap: var(--space-5); align-items: flex-start; margin: 0 0 var(--space-5); }
  .c { flex: 0 1 288px; min-width: min(100%, 250px); }
  .b { flex: 1 1 360px; min-width: 0; }
  .w { flex: 0 1 288px; min-width: min(100%, 250px); margin-left: auto; }
</style>
