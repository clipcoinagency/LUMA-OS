<script lang="ts">
  // Glow (GLASS.md §10.2): a soft luminous halo behind its content — for hero figures (Fit %, the clock, $ safe), the
  // now dot, a running timer. tone: accent · course · good · iris (prismatic) · area (the --ag of the nearest
  // .lb-a-<area> ancestor). `breathe` pulses it slowly (still under reduced motion). Inline; adds no layout.
  import type { Snippet } from 'svelte';
  let { tone = 'accent', breathe = false, spread = 1, children }: {
    tone?: 'accent' | 'course' | 'good' | 'iris' | 'area';
    breathe?: boolean;
    /** halo size relative to the content (1 = about 150%) */
    spread?: number;
    children: Snippet;
  } = $props();
</script>

<span class="lb-glow lb-t-{tone}" style="--sp:{spread}"><i class="lb-halo" class:lb-breathe={breathe} aria-hidden="true"></i>{@render children()}</span>

<style>
  .lb-glow { position: relative; display: inline-flex; align-items: inherit; isolation: isolate; }
  .lb-halo {
    position: absolute; z-index: -1; left: 50%; top: 50%; width: calc(150% * var(--sp)); height: calc(190% * var(--sp)); min-width: 48px; min-height: 48px;
    transform: translate(-50%, -50%); border-radius: 50%; pointer-events: none;
    background: radial-gradient(closest-side, var(--lb-glow-c), transparent);
  }
  .lb-t-accent { --lb-glow-c: var(--lb-accent-glow); }
  .lb-t-course { --lb-glow-c: var(--lb-course-glow); }
  .lb-t-good { --lb-glow-c: var(--lb-good-glow); }
  .lb-t-area { --lb-glow-c: var(--ag, var(--lb-accent-glow)); }
  /* iris: a soft prismatic smear (the iris gradient under a radial fade) */
  .lb-t-iris .lb-halo {
    width: calc(170% * var(--sp)); height: calc(220% * var(--sp)); background: var(--lb-iris); opacity: .5;
    -webkit-mask: radial-gradient(closest-side, var(--lb-mask) 10%, transparent); mask: radial-gradient(closest-side, var(--lb-mask) 10%, transparent);
  }
</style>
