<script lang="ts">
  // Split-flap digits (DESIGN §8.4) — used ONLY by the Fit number. When the value changes each changed digit flips
  // through the digits in between (--lb-d-flap per flap, at most 6), drawn as two half-height clipped spans with a 1px
  // seam while flipping. No 3D. Reduced motion (--lb-d-flap: 0ms) swaps instantly. Nothing flips on first render.
  import { untrack } from 'svelte';
  import { flapFrames } from './sheet';

  let { value }: { value: string } = $props();
  let shown = $state(untrack(() => value));
  let flipping = $state(false);
  let el: HTMLSpanElement | undefined = $state();
  let last = untrack(() => value);

  $effect(() => {
    const v = value;
    if (v === last) return;
    const frames = flapFrames(last, v);
    last = v;
    const ms = el ? parseFloat(getComputedStyle(el).getPropertyValue('--lb-d-flap')) || 0 : 0;
    if (!ms || frames.length === 0) { shown = v; flipping = false; return; }
    let i = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    flipping = true;
    const step = () => {
      shown = frames[i++]!;
      if (i < frames.length) t = setTimeout(step, ms);
      else t = setTimeout(() => { flipping = false; }, ms);
    };
    step();
    return () => clearTimeout(t);
  });
</script>

<span class="lb-flap" class:lb-flipping={flipping} bind:this={el}>
  <span class="lb-sr">{value}</span>
  {#each shown.split('') as ch, i (i)}
    <span class="lb-fd" aria-hidden="true"><span class="lb-fd-t">{ch}</span><span class="lb-fd-b"><span>{ch}</span></span></span>
  {/each}
</span>

<style>
  .lb-flap { display: inline-flex; line-height: 1; }
  .lb-fd { display: inline-block; position: relative; height: 1em; }
  .lb-fd-t, .lb-fd-b { display: block; height: 0.5em; overflow: hidden; line-height: 1; white-space: pre; }
  .lb-fd-b > span { display: block; margin-top: -0.5em; line-height: 1; white-space: pre; }
  .lb-flipping .lb-fd-b { box-shadow: inset 0 1px 0 var(--lb-fill-3); }
  .lb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
