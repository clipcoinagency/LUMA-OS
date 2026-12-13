<script lang="ts">
  // STUB — owned by the Review builder. Props are FINAL (CONTRACTS.md).
  // The Day Dial (DESIGN §5.25): a 24-hour SVG dial of one day from meridian.day(date). Purely visual;
  // `label` is its accessible name (e.g. "Tuesday 15: 82% kept"). inverted = ink cell (today in the week row).
  import type { DateKey } from '../types';
  const props: { date: DateKey; size?: number; inverted?: boolean; label?: string } = $props();
  // defaults: size (default 28), inverted (default false)
</script>

<span class="lb-dial-stub" style="width:{props.size ?? 28}px;height:{props.size ?? 28}px" aria-hidden="true"></span>

<style>
  .lb-dial-stub { display: inline-block; }
</style>
