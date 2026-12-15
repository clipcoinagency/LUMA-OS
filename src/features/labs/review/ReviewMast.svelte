<script lang="ts">
  // Review masthead (DESIGN §5.26 "Masthead", full width; GLASS.md §4): "Close · **Tuesday** 15" at the display size, the
  // sheet line, a row of glass chips, and the one-line voice written from templates. The Day | Week | Rhythm switch and
  // the pager sit at its right (`tools`). No rules between the columns: space and type carry the hierarchy.
  import type { Snippet } from 'svelte';

  let { kicker, strong, rest = '', sub, subDim, chips, lead, sentence, voiceLabel = 'The day in one line', tools }: {
    /** "Close", "Week", "Rhythm" */
    kicker: string;
    /** the emphasised word ("Tuesday", "51") */
    strong: string;
    /** after it ("15") */
    rest?: string;
    /** "December 2026 · Week 51 ·" */
    sub: string;
    /** the ink-3 tail of the sub line ("Sheet 349 of 365") */
    subDim?: string;
    chips?: Snippet;
    /** the bold lead of the sentence and the rest */
    lead: string;
    sentence: string;
    voiceLabel?: string;
    tools?: Snippet;
  } = $props();
</script>

<header class="lb-rm">
  <div class="lb-rm-date">
    <h1 class="lb-rm-h"><span class="lb-rm-k">{kicker} ·</span> <b>{strong}</b>{#if rest}{' '}{rest}{/if}</h1>
    <p class="lb-rm-sub">{sub}{#if subDim}{' '}<span>{subDim}</span>{/if}</p>
    {#if chips}<div class="lb-rm-chips">{@render chips()}</div>{/if}
  </div>
  <div class="lb-rm-voice">
    <p class="lb-rm-vl"><span>{voiceLabel}</span><span>Written from your plan and what you lived, not by AI</span></p>
    <p class="lb-rm-s"><b>{lead}</b>{sentence}</p>
  </div>
  {#if tools}<div class="lb-rm-tools">{@render tools()}</div>{/if}
</header>

<style>
  .lb-rm {
    display: grid; grid-template-columns: minmax(300px, auto) minmax(0, 1fr) auto; column-gap: 36px; align-items: start;
    padding: 4px 2px 22px;
  }
  /* .lb-rm .lb-rm-h: the guarded heading reset compiles to :-webkit-any(h1…) too, which ties a single class */
  .lb-rm .lb-rm-h {
    --lb-h-weight: 650; --lb-h-track: var(--lb-track-display);
    font: 650 44px/1.04 var(--lb-f-ui); letter-spacing: var(--lb-track-display); color: var(--lb-ink); white-space: nowrap;
  }
  .lb-rm .lb-rm-h b { font-weight: 650; }
  .lb-rm-k { font-weight: 400; color: var(--lb-ink-3); }
  .lb-rm-sub { margin: 8px 0 0; font: 500 15px/1.3 var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink-2); }
  .lb-rm-sub span { color: var(--lb-ink-3); font-weight: 400; }
  .lb-rm-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 14px; }
  .lb-rm-voice { min-width: 0; padding-top: 4px; }
  .lb-rm-vl { display: flex; justify-content: space-between; gap: 16px; margin: 0 0 8px; font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-rm-vl span + span { font-weight: 400; }
  .lb-rm-s {
    margin: 0; max-width: 46ch; font: 500 var(--lb-t-voice) var(--lb-f-voice); letter-spacing: var(--lb-track-title); color: var(--lb-ink-2);
    text-wrap: balance; font-variant-numeric: tabular-nums;
  }
  .lb-rm-s b { font-weight: 650; color: var(--lb-ink); }
  .lb-rm-tools { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  @media (max-width: 1199px) {
    .lb-rm { grid-template-columns: minmax(0, 1fr) auto; row-gap: 18px; }
    .lb-rm-voice {
      grid-column: 1 / -1; grid-row: 2; padding: 14px 16px; border-radius: var(--lb-r-lg);
      background: var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2);
    }
    .lb-rm-vl span + span { display: none; }
  }
  @media (max-width: 767px) {
    .lb-rm { grid-template-columns: minmax(0, 1fr); padding: 2px 0 16px; row-gap: 14px; }
    .lb-rm-tools { grid-row: 1; align-items: stretch; }
    .lb-rm .lb-rm-h { font-size: 32px; white-space: normal; }
    .lb-rm-sub { font-size: 14px; }
    .lb-rm-voice { grid-row: 3; padding: 12px 14px; }
    .lb-rm-s { font-size: 17px; line-height: 1.36; }
    .lb-rm-vl { font-size: 12px; }
  }
</style>
