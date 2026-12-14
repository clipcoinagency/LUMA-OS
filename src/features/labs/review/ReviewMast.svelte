<script lang="ts">
  // Review masthead (DESIGN §5.26 "Masthead", full width): "Close · **Tuesday** 15" at the 40px date variant, the sheet
  // line, a row of chips, and the serif sentence written from templates. The Day | Week | Rhythm switch and the pager
  // sit at its right (`tools`).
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
    display: grid; grid-template-columns: minmax(300px, auto) minmax(0, 1fr) auto; gap: 0; align-items: start;
    padding: 0 0 14px; border-bottom: 1px solid var(--lb-ink);
  }
  .lb-rm-date { padding-right: 28px; }
  /* .lb-rm .lb-rm-h: the guarded heading reset compiles to :-webkit-any(h1…) too, which ties a single class */
  .lb-rm .lb-rm-h { --lb-h-weight: 300; --lb-h-track: -0.02em; font: 300 40px/0.95 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; }
  .lb-rm .lb-rm-h b { font-weight: 600; }
  .lb-rm-k { font-weight: 300; color: var(--lb-ink-2); }
  .lb-rm-sub { margin: 8px 0 0; font: 400 15px/1.25 var(--lb-f-ui); color: var(--lb-ink); }
  .lb-rm-sub span { color: var(--lb-ink-3); }
  .lb-rm-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .lb-rm-voice { min-width: 0; padding: 0 28px; border-left: 1px solid var(--lb-rule); align-self: stretch; }
  .lb-rm-vl { display: flex; justify-content: space-between; gap: 16px; margin: 0 0 6px; font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-rm-s { margin: 0; max-width: 46ch; font: 400 22px/1.24 var(--lb-f-voice); color: var(--lb-ink); text-wrap: balance; letter-spacing: -0.005em; font-variant-numeric: tabular-nums; }
  .lb-rm-s b { font-weight: 600; }
  .lb-rm-tools { padding-left: 24px; border-left: 1px solid var(--lb-rule); align-self: stretch; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  @media (max-width: 1199px) {
    .lb-rm { grid-template-columns: minmax(0, 1fr) auto; row-gap: 14px; }
    .lb-rm-voice { grid-column: 1 / -1; grid-row: 2; padding: 12px 0 0; border-left: 0; border-top: 1px solid var(--lb-rule); }
    .lb-rm-vl span + span { display: none; }
    .lb-rm-tools { border-left: 0; padding-left: 0; }
  }
  @media (max-width: 767px) {
    .lb-rm { grid-template-columns: minmax(0, 1fr); }
    .lb-rm-tools { grid-row: 1; align-items: stretch; }
    .lb-rm .lb-rm-h { font-size: 30px; white-space: normal; }
    .lb-rm-date { padding-right: 0; }
    .lb-rm-sub { font-size: 14px; }
    .lb-rm-voice { grid-row: 3; }
    .lb-rm-s { font-size: 18px; line-height: 1.28; }
    .lb-rm-vl { font-size: 12px; }
  }
</style>
