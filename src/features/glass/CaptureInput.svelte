<script lang="ts">
  // One line of plain English with live token highlights: a mirror of the text sits under a transparent-backed
  // input and paints a tinted underline wash under what the parser understands — when (blue), who (amber),
  // #tag (violet), !priority (accent), "remind me to" and "for 30 min". The text itself stays ink, so it is
  // always legible; the input is a real <input>, so typing, IME, selection and screen readers are untouched.
  import { captureTokens, type TokenKind } from '../../lib/domain/ribbon';

  interface Props {
    value?: string; placeholder?: string; label?: string; autofocus?: boolean; id?: string;
    onsubmit?: () => void; onkeydown?: (e: KeyboardEvent) => void; inputEl?: HTMLInputElement;
  }
  let { value = $bindable(''), placeholder = '', label = 'Add anything', autofocus = false, id, onsubmit, onkeydown, inputEl = $bindable() }: Props = $props();
  let mirror = $state<HTMLSpanElement>();

  const parts = $derived.by(() => {
    const out: { text: string; kind: TokenKind | null }[] = [];
    let at = 0;
    for (const t of captureTokens(value)) {
      if (t.start > at) out.push({ text: value.slice(at, t.start), kind: null });
      out.push({ text: value.slice(t.start, t.end), kind: t.kind });
      at = t.end;
    }
    if (at < value.length) out.push({ text: value.slice(at), kind: null });
    return out;
  });
  const sync = () => { if (mirror && inputEl) mirror.scrollLeft = inputEl.scrollLeft; };
  // a native <dialog> focuses its first control (or the [autofocus] one) on showModal; the attribute below covers
  // that, and these retries cover a sheet whose opening motion briefly makes the field unfocusable
  $effect(() => {
    if (!autofocus || !inputEl) return;
    const go = () => { if (inputEl && document.activeElement !== inputEl) inputEl.focus({ preventScroll: true }); };
    const r = requestAnimationFrame(go), t1 = setTimeout(go, 120), t2 = setTimeout(go, 360);
    return () => { cancelAnimationFrame(r); clearTimeout(t1); clearTimeout(t2); };
  });
  $effect(() => { void value; requestAnimationFrame(sync); });
</script>

<span class="ci">
  <span class="mirror" aria-hidden="true" bind:this={mirror}>{#each parts as p, i (i)}{#if p.kind}<mark class={p.kind}>{p.text}</mark>{:else}{p.text}{/if}{/each}&#8203;</span>
  <!-- svelte-ignore a11y_autofocus -->
  <input {id} bind:this={inputEl} bind:value {placeholder} {autofocus} aria-label={label} autocomplete="off" enterkeyhint="done" maxlength="200" spellcheck="false"
    onscroll={sync} oninput={sync} onkeyup={sync}
    onkeydown={(e) => { onkeydown?.(e); if (e.key === 'Enter' && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); onsubmit?.(); } }} />
</span>

<style>
  .ci { position: relative; display: block; flex: 1; min-width: 0; font-size: var(--ci-size, 16px); font-weight: var(--ci-weight, 500); letter-spacing: var(--ci-track, -0.01em); }
  .mirror, input { font: inherit; letter-spacing: inherit; padding: 0; margin: 0; white-space: pre; line-height: var(--ci-h, 44px); height: var(--ci-h, 44px); }
  .mirror { position: absolute; inset: 0; overflow: hidden; color: transparent; pointer-events: none; }
  input { position: relative; display: block; width: 100%; border: 0; outline: none; background: transparent; color: var(--text); caret-color: #ff4a1c; }
  /* the wrapper (add bar / input well) draws the focus ring */
  input:focus-visible { outline: none; box-shadow: none; }
  input::placeholder { color: var(--text-3); opacity: 1; }
  mark { color: transparent; border-radius: 4px 4px 2px 2px; padding: 2px 0; --k: var(--mod-tasks);
    background: linear-gradient(180deg, transparent 45%, color-mix(in srgb, var(--k) 13%, transparent) 45%); box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--k) 72%, transparent); }
  mark.when, mark.kind { --k: var(--mod-tasks); }
  mark.who { --k: var(--mod-goals); }
  mark.tag { --k: var(--mod-focus); }
  mark.prio { --k: var(--accent); }
  mark.dur { --k: var(--mod-insights); }
  @media (forced-colors: active) { mark { background: none; box-shadow: none; text-decoration: underline; } }
</style>
