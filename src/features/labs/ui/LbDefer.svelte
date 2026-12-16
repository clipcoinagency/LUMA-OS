<script lang="ts">
  // Mounts its children one animation frame late, so a heavy panel (the Inspector, the Year canvas) never lands in the same
  // frame as the click or key that opened it: the frame paints first (the selection ring, the zoom crossfade), then the
  // panel mounts. `fallback` holds the space meanwhile.
  import type { Snippet } from 'svelte';
  let { children, fallback }: { children: Snippet; fallback?: Snippet } = $props();
  let ready = $state(false);
  $effect(() => {
    const id = requestAnimationFrame(() => { ready = true; });
    return () => cancelAnimationFrame(id);
  });
</script>

{#if ready}{@render children()}{:else if fallback}{@render fallback()}{/if}
