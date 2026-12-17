<script lang="ts">
  // Soft (the pink look) only: the Library as a real shelf. Each book is a spine standing on a plank — thicker
  // when it has more pages, a bookmark ribbon on what you are reading, a heart on what you have finished.
  // Hover or focus a spine to slide it out and see its title and progress; press it to open the book.
  import { fractionOf, maxOf, STATUS_LABEL, unitOf } from '../../../lib/domain/reading';
  import type { Book } from '../../../lib/db/schema';

  interface Props { books: Book[]; onopen: (b: Book) => void }
  let { books, onopen }: Props = $props();

  const label = (b: Book) => (b.status === 'finished' ? 'Finished' : STATUS_LABEL[b.status]);
  // a stable height per book (from its id), so the shelf never reshuffles when something is logged
  function seed(id: string): number { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h; }
  const widthOf = (b: Book) => Math.round(Math.max(34, Math.min(64, 30 + (b.total ?? 220) / 11)));
  const heightOf = (b: Book) => 152 + (seed(b.id) % 7) * 9;
  const bandOf = (b: Book) => (seed(b.id) >> 3) % 3;
</script>

<ul class="case" aria-label="Books">
  {#each books as b, i (b.id)}
    {@const pct = Math.round(fractionOf(b) * 100)}
    <li style="--i:{i}">
      <button type="button" class="spine band{bandOf(b)}" class:reading={b.status === 'reading'} class:done={b.status === 'finished'} class:want={b.status === 'want'}
        style="--c:{b.color};--w:{widthOf(b)}px;--h:{heightOf(b)}px" onclick={() => onopen(b)}
        aria-label="{b.title}{b.author ? `, ${b.author}` : ''}, {label(b)}, {pct}%">
        {#if b.status === 'reading'}<i class="ribbon" aria-hidden="true"></i>{/if}
        <span class="ttl" aria-hidden="true">{b.title}</span>
        <span class="mark" aria-hidden="true">{#if b.status === 'finished'}♥{:else if b.status === 'want'}☆{/if}</span>
        <span class="tip" aria-hidden="true">
          <b>{b.title}</b>
          {#if b.author}<span>{b.author}</span>{/if}
          <em>{b.status === 'finished' ? 'Finished' : b.status === 'want' ? 'Want to read' : `${b.progress} / ${maxOf(b)} ${unitOf(b) === 'pages' ? 'pages' : '%'} · ${pct}%`}</em>
        </span>
      </button>
    </li>
  {/each}
</ul>

<style>
  .case {
    --row: 236px; --plank: 16px;
    list-style: none; margin: 0; padding: 0 var(--space-5); display: flex; flex-wrap: wrap; align-content: flex-start; position: relative; z-index: 4;
    border-radius: 24px; border: 6px solid #fff; overflow: visible;
    background:
      radial-gradient(circle at 20% 30%, rgba(255, 255, 255, .5) 0 2px, transparent 2.5px) 0 0 / 26px 26px,
      linear-gradient(#fff3f8, #ffe9f2);
    box-shadow: 0 6px 0 var(--pop), 0 18px 30px rgba(214, 58, 120, .15);
    /* one plank at the bottom of every row: rows are exactly --row tall, so the planks always line up */
    background-image:
      repeating-linear-gradient(to bottom, transparent 0, transparent calc(var(--row) - var(--plank)), #f7c4da calc(var(--row) - var(--plank)), #f7c4da calc(var(--row) - 4px), #e6a0c0 calc(var(--row) - 4px), #e6a0c0 var(--row)),
      radial-gradient(circle at 20% 30%, rgba(255, 255, 255, .5) 0 2px, transparent 2.5px),
      linear-gradient(#fff3f8, #ffe9f2);
    background-size: 100% var(--row), 26px 26px, 100% 100%;
  }
  .case::after { content: ''; position: absolute; right: 22px; bottom: var(--plank); width: 56px; height: 74px; z-index: 0; pointer-events: none; background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 84'><path d='M32 52 C30 40 22 36 14 30 M32 52 C34 38 42 34 50 26 M32 52 L32 30' stroke='%233fbf8c' stroke-width='3' fill='none' stroke-linecap='round'/><ellipse cx='14' cy='30' rx='9' ry='5' fill='%235ed6a2' transform='rotate(-30 14 30)'/><ellipse cx='50' cy='26' rx='9' ry='5' fill='%237be2b3' transform='rotate(30 50 26)'/><g transform='translate(32 24)'><circle r='4' fill='%23ffd23f'/><g fill='%23ff8fbe'><circle cy='-8' r='5'/><circle cy='8' r='5'/><circle cx='-8' r='5'/><circle cx='8' r='5'/></g><circle r='4' fill='%23ffd23f'/></g><path d='M16 52 h32 l-4 28 h-24 z' fill='%23ff8fbe'/><rect x='14' y='50' width='36' height='8' rx='4' fill='%23ffb3d2'/></svg>") center bottom / contain no-repeat; }
  .case li { position: relative; z-index: 1; height: var(--row); padding-bottom: var(--plank); box-sizing: border-box; display: flex; align-items: flex-end; margin: 0 3px; animation: shelve .6s var(--ease-emphasis) both; animation-delay: calc(var(--i) * 40ms); }
  @keyframes shelve { from { opacity: 0; transform: translateY(-18px); } }

  .spine {
    position: relative; width: var(--w); height: var(--h); padding: 22px 0 42px; border: 0; cursor: pointer; color: #fff; font: inherit;
    border-radius: 7px 7px 3px 3px; display: grid; place-items: start center;
    background:
      linear-gradient(90deg, rgba(255, 255, 255, .26), transparent 22%, transparent 78%, rgba(0, 0, 0, .14)),
      linear-gradient(180deg, color-mix(in srgb, var(--c) 86%, #fff), var(--c) 40%, color-mix(in srgb, var(--c) 78%, #000));
    box-shadow: 0 -2px 0 rgba(255, 255, 255, .35) inset, 0 3px 0 rgba(141, 31, 85, .22), 3px 0 6px rgba(141, 31, 85, .12);
    transition: transform .35s var(--ease-emphasis), box-shadow .35s var(--ease-out); transform-origin: 50% 100%;
  }
  /* two bands of tape near the top and bottom, a different pair for each book */
  .spine::before, .spine::after { content: ''; position: absolute; left: 0; right: 0; height: 7px; background: rgba(255, 255, 255, .55); }
  .spine::before { top: 10px; } .spine::after { bottom: 12px; }
  .spine.band1::before { height: 3px; top: 12px; box-shadow: 0 6px 0 rgba(255, 255, 255, .55); } .spine.band1::after { height: 3px; box-shadow: 0 -6px 0 rgba(255, 255, 255, .55); }
  .spine.band2::before { height: 11px; top: 8px; background: rgba(255, 255, 255, .35); } .spine.band2::after { height: 11px; background: rgba(255, 255, 255, .35); }
  .ttl {
    writing-mode: vertical-rl; transform: rotate(180deg); max-height: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-weight: 800; font-size: .86rem; letter-spacing: .01em; text-shadow: 0 1px 3px rgba(0, 0, 0, .3); padding: 4px 0;
  }
  .mark { position: absolute; bottom: 20px; left: 0; right: 0; text-align: center; font-size: 1rem; line-height: 1; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, .3); z-index: 1; }
  .spine.want { opacity: .78; }
  .spine.reading { transform: rotate(-4deg); margin: 0 6px 0 3px; }
  .ribbon { position: absolute; top: -13px; right: 28%; width: 11px; height: 22px; background: #e0447f; clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%); box-shadow: 0 2px 3px rgba(0, 0, 0, .2); z-index: 1; }

  .spine:hover, .spine:focus-visible { transform: translateY(-16px) rotate(-2deg); box-shadow: 0 -2px 0 rgba(255, 255, 255, .35) inset, 0 12px 0 rgba(141, 31, 85, .12), 6px 10px 14px rgba(141, 31, 85, .22); z-index: 3; }
  .spine:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
  .tip {
    position: absolute; bottom: calc(100% + 10px); left: 50%; width: max-content; max-width: 190px; transform: translateX(-50%) translateY(6px); opacity: 0; pointer-events: none; z-index: 5;
    display: grid; gap: 2px; padding: 8px 12px; border-radius: 14px; background: #fff; color: var(--text); text-align: left; box-shadow: 0 3px 0 var(--pop), 0 10px 18px rgba(214, 58, 120, .22);
    transition: opacity .2s var(--ease-out), transform .25s var(--ease-emphasis); white-space: normal;
  }
  .tip::after { content: ''; position: absolute; top: 100%; left: 50%; margin-left: -6px; border: 6px solid transparent; border-top-color: #fff; }
  .tip b { font-family: var(--font-hand); font-size: 1.15rem; line-height: 1.05; }
  .tip span { font-size: var(--text-xs); color: var(--text-2); font-weight: 650; }
  .tip em { font-style: normal; font-size: var(--text-xs); font-weight: 800; color: var(--accent-ink); }
  .spine:hover .tip, .spine:focus-visible .tip { opacity: 1; transform: translateX(-50%); }
  /* spines on the left edge would push the tip off the page; keep it inside the shelf */
  .case li:first-child .tip { left: 0; transform: translateY(6px); } .case li:first-child .spine:hover .tip, .case li:first-child .spine:focus-visible .tip { transform: none; }
  .case li:first-child .tip::after { left: calc(var(--w) / 2); margin-left: -6px; }

  @media (max-width: 480px) { .case { --row: 214px; padding: 0 var(--space-3); } .spine { padding-top: 18px; } }
  @media (prefers-reduced-motion: reduce) { .case li { animation: none; } .spine, .tip { transition: none; } }
  :global(:root[data-reduce-motion='true']) .case li { animation: none; }
</style>
