<script lang="ts">
  // Carried decisions (DESIGN §5.26 right column, item 4; week "Carry into next week"): every unfinished planned item
  // with a 3-way control Tomorrow | Shelf | Drop. The default (Tomorrow while it fits tomorrow's capacity, otherwise
  // Shelf) is marked with a small accent dash. Keys T, S, D act on the focused row; ←/→ move inside a row.
  // Glass: each control is a pill well with a white thumb that glides to the choice (ui/glide.ts).
  // Nothing is written until the parent applies the choices (Close the day / Carry decisions).
  import type { CarryChoice, CarryRow } from './close';
  import { fmtDur, hm } from '../logic/time';
  import { labsKeys } from '../keys.svelte';
  import { glide } from '../ui/glide';

  let { rows, choices, defaults, target, onchoose, touch = false }: {
    rows: CarryRow[];
    choices: Record<string, CarryChoice>;
    defaults: Map<string, CarryChoice>;
    /** label of the first option: "Tomorrow", "Mon" */
    target: string;
    onchoose: (id: string, c: CarryChoice) => void;
    /** 44-high segments (phone) */
    touch?: boolean;
  } = $props();

  let host: HTMLUListElement | undefined = $state();
  const OPTS: { v: CarryChoice; key: string }[] = [{ v: 'tomorrow', key: 'T' }, { v: 'shelf', key: 'S' }, { v: 'drop', key: 'D' }];
  const label = (v: CarryChoice) => (v === 'tomorrow' ? target : v === 'shelf' ? 'Shelf' : 'Drop');
  const sub = (r: CarryRow): string => {
    const s = r.item.start;
    if (r.why === 'missed') return s !== null ? `Not lived · planned ${hm(s)}` : 'Not lived';
    if (r.why === 'skipped') return s !== null ? `Skipped · ${hm(s)}` : 'Skipped';
    if (r.why === 'ahead') return s !== null ? `Still ahead · ${hm(s)}` : 'Still ahead';
    return 'Due, no time set';
  };
  const dropTitle = (r: CarryRow) => (r.item.sourceKind === 'task' ? 'Skip it here. The task stays open in Life OS.' : r.item.sourceKind === 'shelf' ? 'Drop it from the Shelf' : 'Mark it skipped');

  /** the row that holds focus (for T / S / D) */
  const focusedRow = (): string | null => {
    const el = document.activeElement as HTMLElement | null;
    return el && host?.contains(el) ? (el.closest<HTMLElement>('[data-carry]')?.dataset.carry ?? null) : null;
  };
  function choose(id: string, v: CarryChoice) {
    onchoose(id, v);
    queueMicrotask(() => host?.querySelector<HTMLElement>(`[data-carry="${CSS.escape(id)}"] [aria-checked=true]`)?.focus());
  }
  function arrows(e: KeyboardEvent, id: string) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = OPTS.findIndex((o) => o.v === choices[id]);
    choose(id, OPTS[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3]!.v);
  }
  $effect(() => labsKeys.register(OPTS.map((o) => ({
    key: o.key.toLowerCase(), label: o.v === 'tomorrow' ? 'Carry: Tomorrow / Shelf / Drop' : undefined,
    when: () => focusedRow() !== null, run: () => { const id = focusedRow(); if (id) choose(id, o.v); },
  }))));
</script>

<ul class="lb-cy" class:lb-cy-touch={touch} bind:this={host}>
  {#each rows as r (r.item.id)}
    <li class="lb-cy-row" data-carry={r.item.id}>
      <span class="lb-cy-sq lb-a-{r.item.area}" aria-hidden="true"></span>
      <span class="lb-cy-txt"><span class="lb-cy-t">{r.item.title}</span><span class="lb-cy-s">{sub(r)}</span></span>
      <span class="lb-cy-d">{fmtDur(r.durMin)}</span>
      <span class="lb-cy-seg" role="radiogroup" aria-label="Carry {r.item.title}" tabindex="-1" onkeydown={(e) => arrows(e, r.item.id)}
        use:glide={{ sel: '[aria-checked="true"]', key: choices[r.item.id] }}>
        <i class="lb-thumb" aria-hidden="true"></i>
        {#each OPTS as o (o.v)}
          <button type="button" role="radio" aria-checked={choices[r.item.id] === o.v} tabindex={choices[r.item.id] === o.v ? 0 : -1}
            class:lb-cy-def={defaults.get(r.item.id) === o.v} title={o.v === 'drop' ? dropTitle(r) : `${label(o.v)} · ${o.key}`}
            onclick={() => choose(r.item.id, o.v)}>{label(o.v)}</button>
        {/each}
      </span>
    </li>
  {/each}
</ul>

<style>
  .lb-cy { list-style: none; margin: 0; padding: 0; container-type: inline-size; }
  /* a wide column (tablet, Week review on one column): the control sits on the item's line */
  @container (min-width: 600px) {
    .lb-cy-row { grid-template-columns: 10px minmax(0, 1fr) auto 320px; grid-template-areas: 'sq txt dur seg'; column-gap: 16px; }
    .lb-cy-d { align-self: center; margin-top: 0; }
    .lb-cy-sq { align-self: center; margin-top: 0; }
  }
  .lb-cy-row {
    display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; grid-template-areas: 'sq txt dur' '. seg seg'; column-gap: 10px; row-gap: 8px;
    align-items: center; padding: 10px 0; border-bottom: 1px solid var(--lb-rule-2);
  }
  .lb-cy-row:first-child { padding-top: 4px; }
  .lb-cy-row:last-child { border-bottom: 0; padding-bottom: 0; }
  .lb-cy-sq { grid-area: sq; width: 8px; height: 8px; margin: 5px 0 0 1px; border-radius: var(--lb-r-pill); background: var(--a); box-shadow: 0 0 0 3px var(--at); align-self: start; }
  .lb-cy-txt { grid-area: txt; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .lb-cy-t { font: 500 13px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cy-s { font: 400 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cy-d { grid-area: dur; font: 500 12.5px/1 var(--lb-f-ui); color: var(--lb-ink-2); align-self: start; margin-top: 3px; }
  /* the 3-way control: a pill well with a gliding white thumb (GLASS.md §9.2, LbSegmented's recipe) */
  .lb-cy-seg {
    grid-area: seg; position: relative; display: inline-grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 2px;
    border-radius: var(--lb-r-pill); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
  }
  .lb-cy-seg .lb-thumb {
    position: absolute; left: 0; top: 2px; bottom: 2px; width: var(--gw, 0px); transform: translateX(var(--gx, 0px)); opacity: var(--go, 0);
    border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--lb-glass-thumb); box-shadow: var(--lb-hi-soft), var(--lb-sh-1), 0 2px 10px -4px var(--lb-iris-glow); pointer-events: none;
    transition: transform var(--lb-d-panel) var(--lb-ease-spring), width var(--lb-d-panel) var(--lb-ease-spring), opacity var(--lb-d-hover) var(--lb-ease);
  }
  .lb-cy-seg button {
    position: relative; z-index: 1; height: 28px; padding: 0 10px; margin: 0; border: 0; border-radius: var(--lb-r-pill); box-shadow: none; background: transparent; cursor: pointer;
    color: var(--lb-ink-2); font: 500 12px/1 var(--lb-f-ui);
    transition: background-color var(--lb-d-hover) var(--lb-ease), color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-cy-seg button:not([aria-checked='true']):hover { background: var(--lb-fill-1); color: var(--lb-ink); }
  .lb-cy-seg button:active { transform: scale(var(--lb-press)); }
  /* the default choice: a short accent dash under the label (§5.26) */
  .lb-cy-seg button.lb-cy-def::after {
    content: ''; position: absolute; left: 50%; bottom: 3px; width: 12px; height: 2px; margin-left: -6px; border-radius: var(--lb-r-pill); background: var(--lb-accent);
    opacity: .7;
  }
  .lb-cy-seg button[aria-checked='true'] { color: var(--lb-ink); font-weight: 600; }
  .lb-cy-touch .lb-cy-seg button { height: 40px; font-size: 14px; }
  .lb-cy-touch .lb-cy-seg { padding: 2px; }
  .lb-cy-touch .lb-cy-t { font-size: 14px; }
  .lb-cy-touch .lb-cy-s { font-size: 12px; }
</style>
