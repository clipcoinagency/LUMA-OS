<script lang="ts">
  // Soft (the pink look) only: a felt pinboard with your latest notes pinned up as sticky notes.
  // Pinned notes come first. Tap a sticky to open Notes; "Add sticky note" starts a new one.
  import { Pin, Plus } from '@lucide/svelte';
  import { changes } from '../../lib/db/changes.svelte';
  import { recentNotes } from '../../lib/domain/daily';
  import { router } from '../../lib/router.svelte';
  import { openQuick } from '../quick/quick.svelte';
  import type { Note } from '../../lib/db/schema';

  let notes = $state<Note[] | null>(null);
  $effect(() => { void changes.version; void recentNotes(4).then((n) => { notes = n; }); });

  // five sticky colours and five pin colours, handed out in turn; the tilt is fixed per slot so it never jumps
  const PAPER = ['#fff1c9', '#ffd9e8', '#dcf7ea', '#efe6ff', '#ffe2cf'];
  const PIN = ['#e0447f', '#7a5cf0', '#18a97a', '#f08c1f', '#2f93e6'];
  const TILT = [-2.6, 1.8, -1.2, 2.6];
  const snippet = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 78);
  const open = () => router.go({ name: 'module', module: 'notes' });
</script>

<section class="board" aria-label="Pinboard">
  <header>
    <h3>Pinboard</h3>
    <button type="button" class="add" onclick={() => openQuick('note')}><Plus size={14} aria-hidden="true" />Add sticky note</button>
  </header>

  {#if notes === null}
    <div class="notes" aria-hidden="true">{#each Array(3) as _, i (i)}<div class="sticky ghost" style="--p:{PAPER[i]}"></div>{/each}</div>
  {:else if notes.length === 0}
    <div class="notes">
      <button type="button" class="sticky first" style="--p:{PAPER[0]};--pin:{PIN[0]};--r:-2deg;--i:0" onclick={() => openQuick('note')}>
        <b>Pin your first thought</b>
        <span>An idea, a list, a little reminder to yourself.</span>
      </button>
    </div>
  {:else}
    <ul class="notes">
      {#each notes as n, i (n.id)}
        <li style="--i:{i}">
          <button type="button" class="sticky" style="--p:{PAPER[i % PAPER.length]};--pin:{PIN[i % PIN.length]};--r:{TILT[i % TILT.length]}deg" onclick={open}>
            {#if n.pinned}<Pin class="pinned" size={14} aria-label="Pinned" />{/if}
            <b>{n.title || 'Untitled'}</b>
            {#if snippet(n.content)}<span>{snippet(n.content)}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .board {
    position: relative; min-width: 0; padding: var(--space-4); border-radius: 26px; border: 5px solid #fff;
    background:
      radial-gradient(circle at 12% 18%, rgba(255, 255, 255, .55) 0 2px, transparent 2.5px) 0 0 / 22px 22px,
      radial-gradient(circle at 62% 62%, rgba(255, 255, 255, .4) 0 1.5px, transparent 2px) 0 0 / 17px 17px, #ffd0e3;
    box-shadow: 0 5px 0 var(--pop), 0 16px 26px rgba(214, 58, 120, .16);
  }
  /* the stitched edge */
  .board::before { content: ''; position: absolute; inset: 8px; border-radius: 18px; border: 2px dashed rgba(255, 255, 255, .95); pointer-events: none; }
  header { position: relative; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin: 0 4px var(--space-3); }
  h3 { font-family: var(--font-hand); font-size: 1.75rem; font-weight: 700; line-height: 1; color: var(--accent-ink); margin: 0; }
  .add { height: 34px; padding: 0 14px; border-radius: 999px; border: 2px solid #fff; background: rgba(255, 255, 255, .7); color: var(--accent-ink); font: inherit; font-weight: 800; font-size: var(--text-sm); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; transition: transform .15s var(--ease-emphasis), background-color .15s; }
  .add:hover { background: #fff; transform: translateY(-2px) rotate(-1.5deg); }
  .add:focus-visible, .sticky:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }

  .notes { position: relative; list-style: none; margin: 0; padding: 6px 4px 4px; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap: var(--space-4) var(--space-3); }
  .notes li { min-width: 0; animation: tack .55s var(--ease-emphasis) both; animation-delay: calc(var(--i) * 90ms); }
  .sticky {
    position: relative; width: 100%; min-height: 126px; padding: 22px 14px 14px; text-align: left; display: grid; align-content: start; gap: 6px; cursor: pointer;
    border: 0; border-radius: 4px 4px 22px 4px; background: var(--p); color: #4a2745; font: inherit; transform: rotate(var(--r, 0deg));
    box-shadow: 0 2px 0 rgba(141, 31, 85, .14), 0 10px 14px rgba(141, 31, 85, .15); transition: transform .25s var(--ease-emphasis), box-shadow .25s var(--ease-out);
  }
  .sticky:hover { transform: translateY(-4px) rotate(0deg) scale(1.03); box-shadow: 0 6px 0 rgba(141, 31, 85, .14), 0 18px 22px rgba(141, 31, 85, .2); z-index: 2; }
  /* the push pin */
  .sticky::before {
    content: ''; position: absolute; top: 6px; left: 50%; width: 15px; height: 15px; margin-left: -8px; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fff 0 12%, var(--pin, #e0447f) 38%, color-mix(in srgb, var(--pin, #e0447f) 70%, #000)); box-shadow: 0 3px 3px rgba(0, 0, 0, .28);
  }
  .sticky b { font-family: var(--font-hand); font-size: 1.3rem; line-height: 1.05; font-weight: 700; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .sticky span { font-size: var(--text-xs); line-height: 1.4; opacity: .85; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .sticky :global(.pinned) { position: absolute; top: 8px; right: 9px; color: var(--accent); }
  .sticky.first { max-width: 240px; }
  .sticky.ghost { min-height: 126px; opacity: .55; }
  @keyframes tack { from { opacity: 0; transform: translateY(-14px) scale(1.12); } }

  @media (prefers-reduced-motion: reduce) { .notes li { animation: none; } .sticky, .add { transition: none; } .sticky:hover, .add:hover { transform: rotate(var(--r, 0deg)); } }
  :global(:root[data-reduce-motion='true']) .notes li { animation: none; }
</style>
