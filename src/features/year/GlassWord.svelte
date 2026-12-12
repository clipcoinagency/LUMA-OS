<script lang="ts">
  // Glass look: the word of the year as clear acrylic letters. The four quarter-colour bars pass behind the word and
  // show each quarter's progress (the part already lived is full colour, the rest is pale glass); inside the letters
  // the bars are seen magnified and veiled, like through a thick block of acrylic, with a lit bevel and a white rim.
  // The word itself is a real text field laid over the letters: click it and it becomes plain ink to edit.
  import { tick } from 'svelte';
  import { PenLine } from '@lucide/svelte';
  import { clock } from '../../lib/clock.svelte';
  import { INTENTION_MAX, WORD_MAX, WORD_SUGGESTIONS, yearStatus, type YearPlan } from '../../lib/domain/year';
  import { yearUi } from './yearUi.svelte';
  import { Q_COLORS, quarterProgress } from './glassYear';

  interface Props { year: number; plan: YearPlan; onsave: (patch: Partial<YearPlan>) => void }
  let { year, plan, onsave }: Props = $props();
  const uid = $props.id();

  let wordEl: HTMLInputElement | undefined = $state();
  let draft = $state('');
  let editing = $state(false);
  $effect(() => { draft = plan.word; });
  $effect(() => { if (yearUi.focusWord && wordEl) { yearUi.focusWord = false; wordEl.focus(); wordEl.select(); } });

  const st = $derived(yearStatus(year, clock.today));
  const prog = $derived(quarterProgress(year, clock.today));
  const shown = $derived(plan.word || 'Your word');
  const meterLabel = $derived(st.kind === 'ahead' ? `${year} starts in ${st.days} day${st.days === 1 ? '' : 's'}` : st.kind === 'now' ? `Day ${st.day} of ${st.total} — ${st.left} day${st.left === 1 ? '' : 's'} left in ${year}` : `${year} is complete`);

  // ---- geometry: the word is set at 300 units with its baseline at y = 250; the box follows the measured word
  const FS = 300, BASE = 250, VH = 330;
  let measureEl: SVGTextElement | undefined = $state();
  let box = $state({ x: 0, w: 900 });
  let shownW = $state(0); // rendered px width of the svg
  async function measure() {
    await tick();
    if (!measureEl) return;
    try {
      const b = measureEl.getBBox();
      if (b.width > 0) box = { x: b.x, w: b.width };
    } catch { /* not rendered yet */ }
  }
  $effect(() => {
    void shown;
    void measure();
    if (typeof document !== 'undefined' && document.fonts?.ready) void document.fonts.ready.then(measure);
  });
  const pad = 28;
  const vb = $derived({ x: box.x - pad, w: box.w + pad * 2 });
  const scale = $derived(shownW ? shownW / vb.w : 0);
  // the four bars span the word; a small gap between quarters
  const bars = $derived.by(() => {
    const gap = 14, w = (box.w - gap * 3) / 4;
    return Q_COLORS.map((c, i) => ({ c, x: box.x + i * (w + gap), w, p: prog[i] ?? 0 }));
  });

  function commitWord(v: string) { const w = v.replace(/\s+/g, ' ').trim().slice(0, WORD_MAX); draft = w; if (w !== plan.word) onsave({ word: w }); }
  function ownWord() { wordEl?.focus(); wordEl?.select(); }

  let intentEl: HTMLTextAreaElement | undefined = $state();
  function fit() { if (!intentEl) return; intentEl.style.height = 'auto'; intentEl.style.height = `${intentEl.scrollHeight}px`; }
  $effect(() => { void plan.intention; fit(); });
</script>

<section class="gw" aria-labelledby="woy-h">
  <h2 id="woy-h" class="eyebrow">Your word for {year}</h2>
  <div class="stage">
    <div class="word" class:editing class:empty={!plan.word} bind:clientWidth={shownW}>
      <svg viewBox="{vb.x} 0 {vb.w} {VH}" aria-hidden="true" focusable="false">
        <defs>
          <g id="{uid}-bars">
            {#each bars as b, i (i)}
              <!-- the quarter as pale glass, the part already lived in full colour, and a lit top edge -->
              <rect x={b.x} y="150" width={b.w} height="58" rx="29" style="fill: color-mix(in srgb, {b.c} 70%, #fff)" />
              {#if b.p > 0}<rect x={b.x} y="150" width={Math.max(58, b.w * b.p)} height="58" rx="29" style="fill: {b.c}" />{/if}
              <rect x={b.x + 12} y="154" width={b.w - 24} height="18" rx="9" fill="#fff" opacity=".3" />
            {/each}
          </g>
          <clipPath id="{uid}-clip"><text x="0" y={BASE} class="t">{shown}</text></clipPath>
          <filter id="{uid}-bev" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="b" />
            <feSpecularLighting in="b" surfaceScale="7" specularConstant="1.2" specularExponent="26" lighting-color="#fff" result="s"><fePointLight x="-300" y="-500" z="420" /></feSpecularLighting>
            <feComposite in="s" in2="SourceAlpha" operator="in" result="si" />
            <feOffset in="SourceAlpha" dx="0" dy="-5" result="up" /><feComposite in="SourceAlpha" in2="up" operator="out" result="bot" />
            <feGaussianBlur in="bot" stdDeviation="2" result="botb" /><feFlood flood-color="#0e1530" flood-opacity=".2" /><feComposite in2="botb" operator="in" result="dark" />
            <feOffset in="SourceAlpha" dx="3" dy="4" result="dn" /><feComposite in="SourceAlpha" in2="dn" operator="out" result="tl" />
            <feGaussianBlur in="tl" stdDeviation="1.2" result="tlb" /><feFlood flood-color="#fff" /><feComposite in2="tlb" operator="in" result="lite" />
            <feMerge><feMergeNode in="dark" /><feMergeNode in="si" /><feMergeNode in="lite" /></feMerge>
          </filter>
          <filter id="{uid}-soft"><feGaussianBlur stdDeviation="1.4" /></filter>
          <filter id="{uid}-cast" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
        </defs>
        <!-- measured, never painted -->
        <text bind:this={measureEl} x="0" y={BASE} class="t" opacity="0">{shown}</text>
        <!-- the light the bars and the letters throw on the paper -->
        <use href="#{uid}-bars" filter="url(#{uid}-cast)" opacity=".24" transform="translate(14 30)" />
        <text x="0" y={BASE} class="t" fill="#0e1530" opacity=".09" filter="url(#{uid}-cast)" transform="translate(10 18)">{shown}</text>
        <use href="#{uid}-bars" />
        <!-- inside the acrylic: the bars magnified and veiled -->
        <g clip-path="url(#{uid}-clip)">
          <rect x={vb.x} width={vb.w} height={VH} fill="#f3f5f9" />
          <use href="#{uid}-bars" filter="url(#{uid}-soft)" transform="translate({-(box.x + box.w / 2) * 0.08} -52) scale(1.08 1.3)" />
          <rect x={vb.x} width={vb.w} height={VH} fill="#fff" opacity=".42" />
        </g>
        <text x="0" y={BASE} class="t" fill="#fff" filter="url(#{uid}-bev)">{shown}</text>
        <text x="0" y={BASE} class="t" fill="none" stroke="#fff" stroke-opacity=".95" stroke-width="2.4">{shown}</text>
        <text x="0" y={BASE} class="t" fill="none" stroke="#0e1530" stroke-opacity=".22" stroke-width=".8" transform="translate(.6 1)">{shown}</text>
      </svg>
      <input bind:this={wordEl} class="wi" type="text" maxlength={WORD_MAX} autocomplete="off" spellcheck="false"
        style="--fs:{scale * FS}px; --pl:{(0 - vb.x) * scale}px; --top:{(BASE - FS * 0.93) * scale}px"
        aria-label={`Your word for ${year}`} placeholder="Your word" bind:value={draft}
        onfocus={() => (editing = true)} onblur={() => (editing = false)}
        onchange={(e) => commitWord(e.currentTarget.value)} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </div>
    <div class="count" role="img" aria-label={meterLabel}>
      {#if st.kind === 'ahead'}<b aria-hidden="true">{st.days}</b><span aria-hidden="true">day{st.days === 1 ? '' : 's'} until{' '}<br />{year}</span>
      {:else if st.kind === 'now'}<b aria-hidden="true">{st.left}</b><span aria-hidden="true">day{st.left === 1 ? '' : 's'} left{' '}<br />in {year}</span>
      {:else}<b aria-hidden="true" class="done">{year}</b><span aria-hidden="true">complete</span>{/if}
    </div>
  </div>

  <div class="wordrow">
    <p class="ask">How do you want {year} to feel?</p>
    <div class="chips" role="group" aria-label="Words to start from">
      {#each WORD_SUGGESTIONS as w (w)}
        <button type="button" class="chip" class:on={plan.word === w} aria-pressed={plan.word === w} onclick={() => commitWord(w)}>{w}</button>
      {/each}
      <button type="button" class="chip own" class:on={!!plan.word && !WORD_SUGGESTIONS.includes(plan.word as never)} onclick={ownWord}><PenLine size={15} aria-hidden="true" />Your own</button>
    </div>
  </div>
  <label class="intent-wrap">
    <span class="sr-only">Your intention for {year}</span>
    <textarea bind:this={intentEl} class="intent" rows="1" maxlength={INTENTION_MAX} autocomplete="off" value={plan.intention}
      placeholder="One line to steer by, in your own words" oninput={fit}
      onchange={(e) => { const v = e.currentTarget.value.replace(/\s+/g, ' ').trim(); if (v !== plan.intention) onsave({ intention: v }); }}
      onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}></textarea>
  </label>
</section>

<style>
  .gw { container-type: inline-size; margin: var(--space-2) 0 var(--space-4); }
  .eyebrow { margin: 0; font: 600 13px/1.3 var(--font-body); letter-spacing: 0; color: var(--text-3); }
  .stage { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--space-5); }
  .word { position: relative; min-width: 0; max-width: 980px; margin-left: -18px; }
  svg { display: block; width: 100%; height: auto; overflow: visible; transition: opacity var(--t-fast, 160ms) var(--ease-out); }
  .t { font-family: 'Inter Glass', var(--font-display); font-size: 300px; font-weight: 760; letter-spacing: -0.028em; }
  .empty svg { opacity: .55; }
  .editing svg { opacity: .07; }
  /* the field sits exactly over the letters: invisible until it is being edited */
  .wi {
    position: absolute; left: 0; right: 0; top: var(--top); height: calc(var(--fs) * 1.12); padding: 0 0 0 var(--pl); margin: 0; border: 0; background: none;
    font: 760 var(--fs) / 1 'Inter Glass', var(--font-display); letter-spacing: -0.028em; color: transparent; caret-color: var(--text); cursor: text; outline: none;
  }
  .wi::placeholder { color: transparent; }
  .wi::selection { background: color-mix(in srgb, var(--accent) 22%, transparent); }
  .editing .wi { color: var(--text); }
  .editing .wi::placeholder { color: var(--text-3); }
  .wi:focus-visible { box-shadow: 0 3px 0 0 var(--accent); border-radius: 0; }

  .count { justify-self: end; text-align: right; display: grid; justify-items: end; gap: 6px; padding-bottom: 8%; }
  .count b { font: 220 clamp(72px, 10.5cqi, 150px) / .86 'Inter Glass', var(--font-display); letter-spacing: -0.06em; color: var(--text); font-variant-numeric: lining-nums tabular-nums; padding-right: .04em; }
  .count b.done { font-size: clamp(48px, 6cqi, 88px); }
  .count span { font: 500 15px/1.35 var(--font-body); color: var(--text-3); }

  .wordrow { display: flex; align-items: center; gap: var(--space-3) var(--space-5); flex-wrap: wrap; margin-top: var(--space-3); }
  .ask { margin: 0; font-size: 18px; color: var(--text-2); letter-spacing: -0.01em; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip {
    position: relative; height: 40px; padding: 0 16px; border-radius: 999px; border: 0; background: none; display: inline-flex; align-items: center; gap: 6px;
    font: 600 15px var(--font-body); color: var(--text-2); cursor: pointer; transition: color var(--t-fast, 160ms) var(--ease-out), background-color var(--t-fast, 160ms) var(--ease-out), transform 140ms var(--ease-out);
  }
  .chip:hover { color: var(--text); background: rgba(14, 21, 48, .04); }
  .chip:active { transform: scale(.96); }
  .chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  /* the chosen word: a clear-glass pill with a lit rim */
  .chip.on {
    color: var(--text);
    background: linear-gradient(180deg, rgba(255, 255, 255, .95), rgba(255, 255, 255, .7));
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .14), 0 6px 14px -8px rgba(14, 21, 48, .35);
  }
  .intent-wrap { display: block; margin-top: var(--space-2); max-width: 760px; }
  .intent {
    display: block; width: 100%; resize: none; overflow: hidden; border: 0; border-bottom: 1px solid transparent; border-radius: 0; background: none; padding: 6px 0; color: var(--text-2);
    font: italic 400 19px/1.35 var(--font-body); letter-spacing: -0.01em; transition: border-color var(--t-fast, 160ms) var(--ease-out);
  }
  .intent:hover { border-bottom-color: var(--border-strong); }
  .intent:focus { outline: none; border-bottom-color: var(--accent); color: var(--text); }
  .intent::placeholder { color: var(--text-3); }

  @container (max-width: 700px) {
    .stage { grid-template-columns: minmax(0, 1fr); gap: var(--space-2); }
    .word { margin-left: -10px; }
    .count { justify-self: start; text-align: left; grid-auto-flow: column; align-items: end; justify-items: start; gap: 10px; padding: 0; }
    .count b { font-size: 56px; }
    .count span br { display: none; }
    .ask { font-size: 16px; width: 100%; }
    .chip { height: 36px; padding: 0 12px; font-size: 14px; }
  }
  @media (prefers-reduced-motion: reduce) { svg { transition: none; } }
</style>
