<script lang="ts">
  // The Meridian mark (DESIGN §5.1): a circle with a meridian line and a tick at noon. 1.5px ink stroke.
  let { size = 22 }: { size?: number } = $props();
</script>

<svg class="lb-mark" width={size} height={size} viewBox="0 0 22 22" aria-hidden="true" focusable="false">
  <circle cx="11" cy="11" r="9.25" fill="none" stroke="currentColor" stroke-width="1.5" />
  <path d="M11 1.75v18.5" stroke="currentColor" stroke-width="1.5" />
  <path d="M8 4.5h6" stroke="currentColor" stroke-width="1.5" />
</svg>

<style>
  .lb-mark { display: block; color: var(--lb-ink); flex: none; }
</style>
