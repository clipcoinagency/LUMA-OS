<script lang="ts">
  // Each option is a miniature of the real UI rendered IN that theme (data-theme scoped), so the
  // preview is honest. Selecting applies the theme to the whole app immediately.
  import { Check } from '@lucide/svelte';
  import { roveRadiogroup } from '../../lib/ui/roveRadiogroup';
  import type { ThemeId } from '../../lib/db/schema';
  import { THEMES } from '../../lib/theme';

  interface Props { value: ThemeId; onchange: (t: ThemeId) => void }
  let { value, onchange }: Props = $props();

  const options = THEMES;
</script>

<div class="grid" role="radiogroup" aria-label="Theme" use:roveRadiogroup>
  {#each options as o, i (o.id)}
    <button type="button" role="radio" aria-checked={value === o.id} tabindex={value === o.id || (!options.some((x) => x.id === value) && i === 0) ? 0 : -1} class="opt" class:on={value === o.id} onclick={() => onchange(o.id)}>
      <div class="preview" data-theme={o.id} aria-hidden="true">
        <div class="pv-top"><span class="pv-dot"></span><span class="pv-title">Good morning</span></div>
        {#if o.id === 'glass'}
          <!-- the light table in miniature: a day of tinted slabs on paper under a clear NOW lens, habit marbles -->
          <div class="pv-table">
            <div class="pv-rib">
              <i class="pv-s past" style="--c:var(--mod-focus);left:0;width:22%"></i>
              <i class="pv-s" style="--c:var(--accent-slab);left:28%;width:30%"></i>
              <i class="pv-s" style="--c:var(--mod-goals);left:63%;width:20%"></i>
              <i class="pv-s" style="--c:var(--mod-finance);left:88%;width:14%"></i>
              <span class="pv-lens"></span>
            </div>
            <div class="pv-marbles"><i style="--c:var(--mod-habits)"></i><i style="--c:var(--mod-tasks)"></i><i style="--c:var(--mod-finance)"></i><i class="empty"></i></div>
          </div>
        {:else}
          <div class="pv-cards">
            <div class="pv-card">
              <span class="pv-h"></span>
              <span class="pv-row"><span class="pv-check done"></span><span class="pv-line"></span></span>
              <span class="pv-row"><span class="pv-check"></span><span class="pv-line short"></span></span>
            </div>
            <div class="pv-card ring"><span class="pv-ring"></span></div>
          </div>
        {/if}
        <span class="pv-btn">Add task</span>
      </div>
      <div class="info">
        <span class="name">{o.name}</span>
        <span class="mood">{o.mood}</span>
      </div>
      <span class="tick" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
    </button>
  {/each}
</div>

<style>
  .grid { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
  .opt {
    position: relative; text-align: left; padding: var(--space-3); border-radius: var(--radius-xl); cursor: pointer;
    border: 2px solid var(--border); background: var(--surface); color: var(--text); box-shadow: var(--shadow-1);
    transition: border-color var(--dur) var(--ease-out), transform var(--dur-fast) var(--ease-out), box-shadow var(--dur) var(--ease-out);
  }
  .opt:hover { box-shadow: var(--shadow-2); }
  .opt:active { transform: scale(.985); }
  .opt:focus-visible { border-radius: var(--radius-xl); }
  .opt.on { border-color: var(--accent); box-shadow: var(--shadow-2), var(--glow); }

  /* the miniature uses the scoped theme's own tokens */
  .preview {
    background: var(--bg-accent), var(--bg); color: var(--text); border-radius: var(--radius-lg); padding: 14px;
    display: grid; gap: 10px; border: 1px solid var(--border); font-family: var(--font-body); overflow: hidden;
  }
  .pv-top { display: flex; align-items: center; gap: 8px; }
  .pv-dot { width: 18px; height: 18px; border-radius: 30%; background: conic-gradient(from 210deg, var(--accent), var(--accent-2), var(--accent)); }
  .pv-title { font-family: var(--font-display); font-weight: var(--display-weight); letter-spacing: var(--display-tracking); font-size: 17px; }
  .pv-cards { display: grid; grid-template-columns: 1.6fr 1fr; gap: 8px; }
  .pv-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 10px; display: grid; gap: 7px; box-shadow: var(--shadow-1); }
  .pv-card.ring { place-items: center; }
  .pv-h { width: 50%; height: 7px; border-radius: 4px; background: var(--text); opacity: .75; }
  .pv-row { display: flex; align-items: center; gap: 6px; }
  .pv-check { width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid var(--border-strong); flex: none; }
  .pv-check.done { background: var(--accent); border-color: var(--accent); }
  .pv-line { height: 6px; border-radius: 3px; background: var(--surface-3); flex: 1; }
  .pv-line.short { flex: .6; }
  .pv-ring { width: 40px; height: 40px; border-radius: 50%; background: conic-gradient(var(--accent) 0 68%, var(--surface-3) 68% 100%); -webkit-mask: radial-gradient(circle, transparent 12px, #000 13px); mask: radial-gradient(circle, transparent 12px, #000 13px); box-shadow: var(--glow); }
  .pv-btn { justify-self: start; font-size: 11px; font-weight: 700; padding: 5px 12px; border-radius: var(--radius-btn); background: var(--accent); color: var(--on-accent); box-shadow: var(--glow); }

  /* Glass: the light table — paper with the sun bloom, ink type, a day of tinted slabs under a clear NOW lens,
     habit marbles and a vermilion slab button (the real recipes from glass.css, scaled down) */
  .preview[data-theme='glass'] {
    background: radial-gradient(140% 90% at 78% -20%, #fff 0%, rgba(255, 255, 255, 0) 70%), #f5f6f9;
    border-color: rgba(14, 21, 48, .08); box-shadow: inset 0 1px 0 #fff;
  }
  .preview[data-theme='glass'] .pv-title { font-weight: 700; letter-spacing: -.04em; }
  .preview[data-theme='glass'] .pv-dot {
    border-radius: 50%; background: radial-gradient(circle at 40% 35%, #ff9a7a, var(--accent-slab) 62%, #a82806);
    box-shadow: inset 0 0 0 .5px rgba(255, 255, 255, .4), inset -2px -2px 4px rgba(0, 0, 0, .18);
  }
  .pv-table { display: grid; gap: 12px; align-content: start; }
  /* every other look keeps main's tiles: the Glass tile's table stands as tall as its neighbours' cards (65px) */
  :global(:where(:root:not([data-style='glass']))) .pv-table { height: 65px; }

  /* Glass only: every tile the same height and top edge, whatever each look's own type metrics are (a <button>
     centres its content vertically: a tile with a longer caption lifted its preview above its neighbours) */
  :global(:where(:root[data-style='glass'])) .opt { display: grid; align-content: start; grid-template-rows: auto 1fr; }
  :global(:where(:root[data-style='glass'])) .preview { grid-template-rows: 24px auto 26px; align-content: start; height: 172px; }
  :global(:where(:root[data-style='glass'])) .pv-top { height: 24px; }
  :global(:where(:root[data-style='glass'])) .pv-title { line-height: 1.2; white-space: nowrap; }
  :global(:where(:root[data-style='glass'])) .pv-btn { align-self: center; line-height: 16px; }
  .pv-rib { position: relative; height: 26px; margin-top: 6px; border-radius: 13px; background: rgba(14, 21, 48, .04); box-shadow: inset 0 1px 2px rgba(14, 21, 48, .08), inset 0 0 0 .5px rgba(14, 21, 48, .08); }
  .pv-s {
    position: absolute; top: 0; height: 26px; border-radius: 13px;
    background:
      linear-gradient(180deg, rgba(255, 255, 255, .3), rgba(255, 255, 255, 0) 50%),
      linear-gradient(180deg, color-mix(in srgb, var(--c) 88%, #fff), var(--c) 55%, color-mix(in srgb, var(--c) 82%, #000));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), 0 6px 10px -6px color-mix(in srgb, var(--c) 85%, transparent);
  }
  .pv-s.past { background: linear-gradient(180deg, #fff, color-mix(in srgb, var(--c) 16%, #fff)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); }
  .pv-lens {
    position: absolute; top: -7px; left: 24%; width: 38%; height: 40px; border-radius: 20px;
    background: radial-gradient(60% 50% at 30% 10%, rgba(255, 255, 255, .7), rgba(255, 255, 255, 0) 70%), rgba(255, 255, 255, .12);
    box-shadow: inset 1.5px 1.5px 1px -1px #fff, inset -1.5px -1.5px 1px -1px rgba(255, 255, 255, .85), inset 0 -6px 12px -6px rgba(255, 255, 255, .8),
      0 0 0 .5px rgba(14, 21, 48, .16), 0 10px 16px -10px rgba(14, 21, 48, .4);
  }
  .pv-marbles { display: flex; gap: 8px; }
  .pv-marbles i {
    width: 16px; height: 16px; border-radius: 50%;
    background: radial-gradient(circle at 36% 28%, #fff 0 12%, rgba(255, 255, 255, 0) 30%), radial-gradient(circle at 40% 35%, color-mix(in srgb, var(--c) 55%, #fff), var(--c) 62%, color-mix(in srgb, var(--c) 65%, #000));
    box-shadow: 0 0 0 .5px color-mix(in srgb, var(--c) 60%, #000), 0 3px 4px -2px color-mix(in srgb, var(--c) 70%, transparent);
  }
  .pv-marbles i.empty { background: radial-gradient(circle at 36% 28%, #fff 0 12%, rgba(255, 255, 255, 0) 30%), radial-gradient(circle at 50% 40%, rgba(255, 255, 255, .7), rgba(214, 220, 232, .9)); box-shadow: 0 0 0 .5px rgba(14, 21, 48, .18); }
  .preview[data-theme='glass'] .pv-btn {
    background: linear-gradient(180deg, rgba(255, 255, 255, .22), rgba(255, 255, 255, 0) 50%), linear-gradient(180deg, #f2603a, #c8320c 55%, #a82806);
    color: #fff; text-shadow: 0 1px 1px rgba(0, 0, 0, .25);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), 0 6px 12px -6px rgba(255, 74, 28, .7);
  }

  /* the picker itself while the app is in Glass: tiles are lifted paper with a hairline (no 2px grey frame inside a
     card); the chosen one gets a fine vermilion ring and casts a little of its colour, the tick is a tiny slab */
  :global(:root[data-style='glass']) .opt {
    border-color: transparent; background: rgba(255, 255, 255, .7);
    box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .1), 0 10px 24px -16px rgba(14, 21, 48, .16);
  }
  :global(:root[data-style='glass']) .opt:hover { background: rgba(255, 255, 255, .9); box-shadow: inset 0 1px 0 #fff, 0 0 0 .5px rgba(14, 21, 48, .12), 0 16px 30px -18px rgba(14, 21, 48, .24); }
  :global(:root[data-style='glass']) .opt.on {
    border-color: transparent; background: #fff;
    box-shadow: inset 0 1px 0 #fff, 0 0 0 1.5px var(--accent), 0 16px 30px -18px rgba(255, 74, 28, .45);
  }
  :global(:root[data-style='glass']) .tick {
    background: radial-gradient(70% 40% at 30% 0%, rgba(255, 255, 255, .5), rgba(255, 255, 255, 0)), linear-gradient(180deg, #f2603a, var(--accent) 45%, #b02a08);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .7), 0 4px 10px -4px rgba(255, 74, 28, .7);
  }
  @media (prefers-contrast: more) { :global(:root[data-style='glass']) .opt:not(.on) { box-shadow: 0 0 0 1px var(--border-strong); } }

  .info { display: grid; gap: 2px; padding: var(--space-3) var(--space-2) var(--space-1); }
  .name { font-weight: 700; font-size: var(--text-md); }
  .mood { color: var(--text-2); font-size: var(--text-sm); }
  .tick {
    position: absolute; top: 20px; right: 20px; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center;
    background: var(--accent); color: var(--on-accent); opacity: 0; transform: scale(.6); transition: opacity var(--dur), transform var(--dur) var(--ease-emphasis);
  }
  .on .tick { opacity: 1; transform: scale(1); }
</style>
