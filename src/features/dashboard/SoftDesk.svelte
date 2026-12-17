<script lang="ts">
  // Soft (the pink look) only: the "desk" under the garden — a tear-off calendar next to a pinboard.
  import SoftTearCalendar from './SoftTearCalendar.svelte';
  import SoftPinboard from './SoftPinboard.svelte';
</script>

<div class="desk">
  <div class="c"><SoftTearCalendar /></div>
  <div class="b"><SoftPinboard /></div>
</div>

<style>
  .desk { display: flex; flex-wrap: wrap; gap: var(--space-5); align-items: flex-start; margin: 0 0 var(--space-5); }
  .c { flex: 0 1 288px; min-width: min(100%, 250px); }
  .b { flex: 1 1 360px; min-width: 0; }
</style>
