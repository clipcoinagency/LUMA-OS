<script lang="ts">
  // The word of the year and a one-line intention — set in big type, edited in place. Saved when the field is left
  // (or Enter), never on every key. A quiet year meter sits beside it: how far through the year we are, or how soon it starts.
  import { clock } from '../../lib/clock.svelte';
  import { app } from '../../lib/app.svelte';
  import { INTENTION_MAX, WORD_MAX, WORD_SUGGESTIONS, monthLength, yearOf, yearStatus, type YearPlan } from '../../lib/domain/year';
  import { yearUi } from './yearUi.svelte';

  interface Props { year: number; plan: YearPlan; onsave: (patch: Partial<YearPlan>) => void }
  let { year, plan, onsave }: Props = $props();

  let wordEl: HTMLInputElement | undefined = $state();
  let draft = $state('');
  $effect(() => { draft = plan.word; });
  $effect(() => { if (yearUi.focusWord && wordEl) { yearUi.focusWord = false; wordEl.focus(); wordEl.select(); } });

  const locale = $derived(app.settings?.locale ?? undefined);
  const st = $derived(yearStatus(year, clock.today));
  const monthNames = $derived(Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(2023, i, 1))));
  // each month's share of the bar that has passed (0–1): the year meter
  const fills = $derived(Array.from({ length: 12 }, (_, i) => {
    const ty = yearOf(clock.today);
    if (year < ty) return 1;
    if (year > ty) return 0;
    const m = Number(clock.today.slice(5, 7)), d = Number(clock.today.slice(8, 10));
    return i + 1 < m ? 1 : i + 1 > m ? 0 : d / monthLength(year, m);
  }));
  const meterLabel = $derived(st.kind === 'ahead' ? `${year} starts in ${st.days} day${st.days === 1 ? '' : 's'}` : st.kind === 'now' ? `Day ${st.day} of ${st.total} — ${st.left} day${st.left === 1 ? '' : 's'} left in ${year}` : `${year} is complete`);
  const len = $derived(Math.max(5, draft.length || 8));

  // the intention wraps onto as many lines as it needs (one line, no inner scrollbar)
  let intentEl: HTMLTextAreaElement | undefined = $state();
  function fit() { if (!intentEl) return; intentEl.style.height = 'auto'; intentEl.style.height = `${intentEl.scrollHeight}px`; }
  $effect(() => {
    void plan.intention;
    if (!intentEl) return;
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(intentEl.parentElement ?? intentEl);
    return () => ro.disconnect();
  });

  function commitWord(v: string) { const w = v.replace(/\s+/g, ' ').trim().slice(0, WORD_MAX); draft = w; if (w !== plan.word) onsave({ word: w }); }
  function enterBlurs(e: KeyboardEvent) { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }
</script>

<section class="woy" aria-labelledby="woy-h">
 <div class="in">
  <div class="main">
    <h2 id="woy-h" class="eyebrow">Word of the year</h2>
    <input bind:this={wordEl} class="word" style="--len:{len}" type="text" maxlength={WORD_MAX} autocomplete="off" spellcheck="false"
      aria-label={`Your word for ${year}`} placeholder="Your word" bind:value={draft}
      onchange={(e) => commitWord(e.currentTarget.value)} onkeydown={enterBlurs} />
    {#if !plan.word}
      <div class="chips" role="group" aria-label="Words to start from">
        {#each WORD_SUGGESTIONS as w (w)}<button type="button" class="chip" onclick={() => commitWord(w)}>{w}</button>{/each}
      </div>
    {/if}
    <label class="intent-wrap">
      <span class="sr-only">Your intention for {year}</span>
      <textarea bind:this={intentEl} class="intent" rows="1" maxlength={INTENTION_MAX} autocomplete="off" value={plan.intention}
        placeholder={`How do you want ${year} to feel?`} oninput={fit}
        onchange={(e) => { const v = e.currentTarget.value.replace(/\s+/g, ' ').trim(); if (v !== plan.intention) onsave({ intention: v }); }}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}></textarea>
    </label>
  </div>

  <div class="meter" role="img" aria-label={meterLabel}>
    <span class="num" aria-hidden="true">{year}</span>
    <p class="st" aria-hidden="true">
      {#if st.kind === 'ahead'}<b>{st.days}</b> day{st.days === 1 ? '' : 's'} to go{:else if st.kind === 'now'}Day <b>{st.day}</b> of {st.total}{:else}Complete{/if}
    </p>
    <div class="bars" aria-hidden="true">
      {#each fills as f, i (i)}<span class="m" class:now={f > 0 && f < 1} style="--f:{f}"><i></i><em>{monthNames[i]?.slice(0, 1)}</em></span>{/each}
    </div>
  </div>
 </div>
</section>

<style>
  .woy { container-type: inline-size; padding: var(--space-2) 0 var(--space-7); border-bottom: 1px solid var(--border); margin-bottom: var(--space-7); }
  .in { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-6); align-items: end; }
  .main { min-width: 0; display: grid; gap: var(--space-3); }
  /* the goals colour as small text: pulled toward the text colour so it clears 4.5:1 on any look (it brightens on dark ones) */
  .eyebrow { margin: 0; font: 600 var(--text-xs) var(--font-body); letter-spacing: .14em; text-transform: uppercase; color: color-mix(in srgb, var(--mod-goals) 62%, var(--text)); }
  .word {
    width: 100%; border: 0; background: none; padding: 0; margin: 0 0 0 -0.04em; color: var(--text);
    font-family: var(--font-display); font-weight: var(--display-weight, 600); letter-spacing: -0.045em; line-height: 1;
    font-size: clamp(44px, min(15cqi, calc(190cqi / var(--len))), 132px); text-overflow: ellipsis;
    border-radius: var(--radius-sm); transition: box-shadow var(--dur) var(--ease-out);
  }
  .word::placeholder { color: var(--text-2); opacity: .7; font-style: italic; }
  .word:focus { outline: none; }
  .word:focus-visible { box-shadow: 0 2px 0 0 var(--mod-goals); border-radius: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .chip {
    min-height: 34px; padding: 0 var(--space-4); border-radius: 999px; border: 1px solid var(--border-strong); background: transparent; color: color-mix(in srgb, var(--text-2) 55%, var(--text));
    font: 500 var(--text-sm) var(--font-display); cursor: pointer; transition: background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), transform var(--dur-fast) var(--ease-out);
  }
  .chip:hover { color: var(--text); border-color: var(--mod-goals); background: color-mix(in srgb, var(--mod-goals) 10%, transparent); }
  .chip:active { transform: scale(.96); }
  .intent-wrap { display: block; }
  .intent {
    display: block; width: 100%; resize: none; overflow: hidden; border: 0; border-bottom: 1px dashed transparent; border-radius: 0; background: none; padding: 4px 0; color: var(--text-2);
    font: italic 400 clamp(var(--text-md), calc(3cqi + 8px), var(--text-xl)) / 1.3 var(--font-display); letter-spacing: -0.01em; transition: border-color var(--dur) var(--ease-out);
  }
  .intent:hover { border-bottom-color: var(--border-strong); }
  .intent:focus { outline: none; border-bottom-color: var(--mod-goals); color: var(--text); }
  .intent::placeholder { color: var(--text-2); opacity: .85; }

  .meter { display: grid; justify-items: end; gap: var(--space-2); min-width: 0; }
  .num {
    font: 300 clamp(56px, 9vw, 112px) / .85 var(--font-display); letter-spacing: -0.06em; font-variant-numeric: lining-nums tabular-nums;
    /* a faint fill and a darker outline so it holds on cyan/blue glass; the negative tracking would push the last
       digit past the content edge, so the box is padded by the same amount */
    color: color-mix(in srgb, var(--mod-goals) 10%, transparent);
    -webkit-text-stroke: 1.5px color-mix(in srgb, var(--mod-goals) 62%, var(--text)); padding-right: .07em;
  }
  @supports not (-webkit-text-stroke: 1px black) { .num { color: color-mix(in srgb, var(--mod-goals) 55%, var(--text)); } }
  .st { margin: 0; color: var(--text-2); font-size: var(--text-sm); }
  .st b { font: 600 var(--text-lg) var(--font-display); color: var(--text); margin-right: 2px; font-variant-numeric: tabular-nums; }
  .bars { display: grid; grid-template-columns: repeat(12, 14px); gap: 4px; }
  .m { display: grid; gap: 4px; justify-items: center; }
  .m i { width: 100%; height: 30px; border-radius: 4px; background: linear-gradient(to top, var(--mod-goals) calc(var(--f) * 100%), color-mix(in srgb, var(--text) 9%, transparent) 0); }
  .m.now i { box-shadow: 0 0 0 1.5px var(--mod-goals); }
  .m em { font: 700 10px var(--font-mono); font-style: normal; color: var(--text-2); }

  @container (max-width: 620px) {
    .in { grid-template-columns: minmax(0, 1fr); }
    .meter { justify-items: start; grid-template-columns: auto 1fr; align-items: end; column-gap: var(--space-4); }
    .meter .bars { grid-column: 1 / -1; grid-template-columns: repeat(12, minmax(0, 1fr)); width: 100%; }
    .num { font-size: 56px; }
  }

  :global(:root[data-style='almanac']) .m i, :global(:root[data-style='almanac']) .chip { border-radius: 0; }
  :global(:root[data-style='almanac']) .woy { border-bottom: 2px solid var(--text); }
  :global(:root[data-style='almanac']) .word { font-style: italic; font-weight: 380; }
</style>
