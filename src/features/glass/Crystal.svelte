<script lang="ts">
  // The "Day crystal": a clear hexagonal glass prism that fills with coloured layers as the day's blocks get done.
  // STUB — implemented by the Home package; also used by Close the day (seal) and the Year page (month shelf).
  //   layers: bottom-up coloured layers, each a fraction of the full prism (sum ≤ 1)
  //   size:   px height;  sealed: the cap is closed (after "Seal the crystal");  label: accessible description
  let { layers = [], size = 180, sealed = false, label = '' }: { layers?: { color: string; frac: number }[]; size?: number; sealed?: boolean; label?: string } = $props();
</script>

<svg width={size * 0.62} height={size} role="img" aria-label={label} data-sealed={sealed} data-layers={layers.length}></svg>
