<script lang="ts">
  // The 1–5 energy tap for TODAY (DESIGN §5.27); writes via meridian.tapEnergy(). Props are FINAL (CONTRACTS.md).
  //   <EnergyTap compact />  five 16px squares for the Day Sheet's Body column (28 on phone); no keys
  //   <EnergyTap />          five 32px squares (44 on phone) with a "Logged 3 at 21:40" line and keys 1–5
  import { meridian } from '../data/store.svelte';
  import EnergySquares from './EnergySquares.svelte';
  let { compact = false }: { compact?: boolean } = $props();
</script>

<EnergySquares date={meridian.today} size={compact ? 'compact' : 'large'} keys={!compact} showLine={!compact} />
