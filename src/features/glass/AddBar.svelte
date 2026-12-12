<script lang="ts">
  // The floating add bar (Glass home, desktop / tablet): a Regular-glass capsule that rides at the bottom of the
  // window over the paper. One line of plain English → a task or a reminder, with the parsed words highlighted as
  // you type. The ⌘K / Ctrl K hint opens search; the mic appears only where the browser has speech recognition.
  import { Sparkles, CornerDownLeft, Mic } from '@lucide/svelte';
  import CaptureInput from './CaptureInput.svelte';
  import { lens } from '../../lib/ui/lens';
  import { clock } from '../../lib/clock.svelte';
  import { palette } from '../../lib/palette.svelte';
  import { parseLine, saveLine } from './submit';

  let text = $state('');
  let busy = $state(false);
  let listening = $state(false);
  let inputEl = $state<HTMLInputElement>();
  const parsed = $derived(parseLine(text, clock.today));
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  type SR = { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void };
  const SpeechCtor = typeof window !== 'undefined' ? ((window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition) : undefined;
  let rec: SR | null = null;

  async function add() {
    const p = parsed;
    if (!p?.title || busy) return;
    busy = true;
    const sent = text;   // a fast typist may already be on the next line: only clear what was sent
    try { if (await saveLine(p, p.kind, clock.today) && text === sent) text = ''; } finally { busy = false; }
  }
  function listen() {
    if (!SpeechCtor) return;
    if (listening) { rec?.stop(); return; }
    try {
      rec = new SpeechCtor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.onresult = (e) => { text = Array.from(e.results).map((r) => r[0]?.transcript ?? '').join(' ').trim(); };
      rec.onend = () => { listening = false; inputEl?.focus(); };
      rec.onerror = () => { listening = false; };
      rec.start();
      listening = true;
    } catch { listening = false; }
  }
</script>

<form class="addbar" onsubmit={(e) => { e.preventDefault(); void add(); }} aria-label="Add anything"
  use:lens={{ bezel: 18, disp: 12, ca: 0, radius: 32 }}>
  <span class="spark" aria-hidden="true"><Sparkles size={20} /></span>
  <CaptureInput bind:value={text} bind:inputEl onsubmit={() => void add()} label="Add anything"
    placeholder="Add anything — “Call mum tomorrow 6pm”, “gym Fri 7am”" />
  <button type="button" class="kbd" onclick={() => palette.show()} aria-label="Search or jump to ({mac ? '⌘' : 'Ctrl'} K)"><kbd>{mac ? '⌘' : 'Ctrl'} K</kbd></button>
  {#if SpeechCtor}
    <button type="button" class="mic" class:on={listening} onclick={listen} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Speak instead of typing'}><Mic size={18} /></button>
  {/if}
  <button type="submit" class="send" disabled={!parsed?.title || busy} aria-label={parsed?.kind === 'reminder' ? 'Add reminder' : 'Add task'}><CornerDownLeft size={18} /></button>
</form>

<style>
  .addbar { position: relative; isolation: isolate; display: flex; align-items: center; gap: 12px; height: 64px; padding: 0 10px 0 22px; border-radius: 32px; --ci-h: 44px; --ci-size: 16px;
    background: var(--g-reg-fill, linear-gradient(var(--light, 180deg), rgba(255, 255, 255, .84), rgba(255, 255, 255, .64)));
    -webkit-backdrop-filter: blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9)); backdrop-filter: var(--lens, ) blur(var(--g-reg-blur, 14px)) saturate(var(--g-sat, 1.9));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -1px 1px rgba(255, 255, 255, .55), inset 0 -14px 24px -18px #fff,
      0 0 0 .5px rgba(14, 21, 48, .11), 0 1px 1px rgba(14, 21, 48, .05), 0 18px 40px -18px rgba(14, 21, 48, .26);
    transition: box-shadow var(--t-fast, 160ms) var(--ease-out, ease); }
  .addbar::before { content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.2px; pointer-events: none; z-index: 2;
    background: var(--rim, linear-gradient(135deg, #fff, rgba(255, 255, 255, .25) 22%, rgba(255, 255, 255, .08) 50%, rgba(255, 255, 255, .3) 78%, rgba(255, 255, 255, .95)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
  /* the caustic: glass over paper focuses light into a soft spectral pool under it */
  .addbar::after { content: ''; position: absolute; left: 15%; right: 15%; bottom: -12px; height: 18px; z-index: -1; pointer-events: none; border-radius: 50%;
    background: radial-gradient(closest-side, #fff 0 30%, transparent 70%), conic-gradient(from 90deg, rgba(255, 140, 120, .35), rgba(255, 220, 120, .35), rgba(130, 230, 170, .35), rgba(120, 180, 255, .35), rgba(190, 150, 255, .35), rgba(255, 140, 120, .35));
    filter: blur(10px); opacity: .8; }
  .addbar:focus-within { box-shadow: inset 0 1px 0 rgba(255, 255, 255, .9), 0 0 0 .5px rgba(14, 21, 48, .11), 0 18px 40px -18px rgba(14, 21, 48, .26), var(--focus); }
  .spark { display: grid; place-items: center; color: #c8320c; flex: none; }
  .kbd { flex: none; border: 0; background: none; padding: 0; cursor: pointer; border-radius: 8px; }
  kbd { display: inline-block; font: 500 11px/1 var(--font-mono, ui-monospace, monospace); color: var(--text-3); padding: 5px 8px; border-radius: 8px; background: rgba(14, 21, 48, .05); box-shadow: inset 0 0 0 .5px var(--border-strong); }
  .mic, .send { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer; }
  .mic { color: var(--text); background: rgba(255, 255, 255, .8); box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px var(--border-strong), 0 4px 10px -6px rgba(14, 21, 48, .3); }
  .mic.on { color: #fff; background: #c8320c; }
  .send { color: #fff;
    background: radial-gradient(120% 90% at 30% 0%, rgba(255, 255, 255, .38), rgba(255, 255, 255, 0) 55%), linear-gradient(180deg, color-mix(in srgb, var(--accent) 88%, #fff), var(--accent) 60%, color-mix(in srgb, var(--accent) 86%, #000));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), 0 0 0 .5px color-mix(in srgb, var(--accent) 70%, #000), 0 10px 20px -8px color-mix(in srgb, var(--accent) 70%, transparent);
    transition: opacity var(--t-fast, 160ms) ease, transform var(--t-fast, 160ms) var(--spring, ease); }
  /* empty: a clear glass disc with the accent arrow; it "arms" into the solid accent once there is something to add */
  .send:disabled { cursor: default; color: #c8320c; background: radial-gradient(circle at 35% 25%, #fff, rgba(255, 255, 255, .72) 70%);
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px var(--border-strong), 0 4px 10px -6px rgba(14, 21, 48, .3); }
  .send:not(:disabled):active { transform: scale(.92); }
  @media (prefers-reduced-transparency: reduce) { .addbar { background: #fff; -webkit-backdrop-filter: none; backdrop-filter: none; } }
  :global([data-reduce-transparency='true']) .addbar { background: #fff; -webkit-backdrop-filter: none; backdrop-filter: none; }
  @media (prefers-contrast: more) { .addbar::before { background: var(--border-strong); } }
</style>
