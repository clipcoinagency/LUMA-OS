<script lang="ts">
  // The Meridian mark (GLASS.md §9.1): a small glass orb in the accent gradient with a white meridian line and the
  // noon tick, a specular highlight, a prismatic rim and a soft iris glow.
  let { size = 22 }: { size?: number } = $props();
</script>

<span class="lb-mark lb-iris" style="width:{size}px;height:{size}px" aria-hidden="true">
  <svg width={size} height={size} viewBox="0 0 22 22" focusable="false">
    <path d="M11 4v14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    <path d="M8.2 6.6h5.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
  </svg>
</span>

<style>
  .lb-mark {
    position: relative; display: grid; place-items: center; flex: none; border-radius: 50%; color: var(--lb-on-accent);
    background: var(--lb-accent-fill);
    box-shadow: inset 0 1px 1px var(--lb-spec), inset 0 -2px 4px var(--lb-accent-glow), 0 3px 12px -2px var(--lb-iris-glow);
    --lb-iris-o: 1;
  }
  .lb-mark::after {
    content: ''; position: absolute; left: 18%; top: 8%; width: 52%; height: 34%; border-radius: 50%;
    background: radial-gradient(closest-side, var(--lb-spec), transparent); pointer-events: none;
  }
  .lb-mark svg { display: block; }
</style>
