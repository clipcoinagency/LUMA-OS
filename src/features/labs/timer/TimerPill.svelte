<script lang="ts">
  // STUB — owned by the Shelf/Command/Timer builder. Props are FINAL (CONTRACTS.md).
  // bar = in the desktop/tablet app bar (§5.21); phone = the pinned 44-high bar above the bottom nav (renders only
  // while a timer runs; LabsApp reserves its height via meridian.runningTimer).
  const props: { variant: 'bar' | 'phone' } = $props();
</script>
