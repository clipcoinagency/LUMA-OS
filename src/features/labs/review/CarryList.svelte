<script lang="ts">
  // Carried decisions (DESIGN §5.26 right column, item 4; week "Carry into next week"): every unfinished planned item
  // with a 3-way control Tomorrow | Shelf | Drop. The default (Tomorrow while it fits tomorrow's capacity, otherwise
  // Shelf) is marked with a 1px ink underline. Keys T, S, D act on the focused row; ←/→ move inside a row.
  // Nothing is written until the parent applies the choices (Close the day / Carry decisions).
  import type { CarryChoice, CarryRow } from './close';
  import { fmtDur, hm } from '../logic/time';
  import { labsKeys } from '../keys.svelte';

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
      <span class="lb-cy-seg" role="radiogroup" aria-label="Carry {r.item.title}" tabindex="-1" onkeydown={(e) => arrows(e, r.item.id)}>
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
    .lb-cy-row { grid-template-columns: 9px minmax(0, 1fr) auto 320px; grid-template-areas: 'sq txt dur seg'; column-gap: 16px; }
    .lb-cy-d { align-self: center; margin-top: 0; }
  }
  .lb-cy-row {
    display: grid; grid-template-columns: 9px minmax(0, 1fr) auto; grid-template-areas: 'sq txt dur' '. seg seg'; column-gap: 8px; row-gap: 6px;
    align-items: center; padding: 8px 0; border-bottom: 1px solid var(--lb-rule-2);
  }
  .lb-cy-row:first-child { border-top: 1px solid var(--lb-rule); }
  .lb-cy-sq { grid-area: sq; width: 9px; height: 9px; box-sizing: border-box; border: 1px solid var(--a); background: var(--at); align-self: start; margin-top: 4px; }
  .lb-cy-txt { grid-area: txt; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lb-cy-t { font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lb-cy-s { font: 400 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-cy-d { grid-area: dur; font: 400 12.5px/1 var(--lb-f-ui); color: var(--lb-ink-2); align-self: start; margin-top: 2px; }
  .lb-cy-seg { grid-area: seg; display: inline-grid; grid-template-columns: repeat(3, 1fr); border: 1px solid var(--lb-rule); background: var(--lb-sheet); }
  .lb-cy-seg button {
    position: relative; height: 26px; padding: 0 8px; margin: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent; cursor: pointer;
    color: var(--lb-ink-2); font: 400 12px/1 var(--lb-f-ui); transition: background-color var(--lb-d-step) var(--lb-ease);
  }
  .lb-cy-seg button + button { border-left: 1px solid var(--lb-rule); }
  .lb-cy-seg button:hover { background: var(--lb-page-2); }
  /* the default choice: a 1px ink underline (§5.26) */
  .lb-cy-seg button.lb-cy-def::after { content: ''; position: absolute; left: 8px; right: 8px; bottom: 4px; border-bottom: 1px solid var(--lb-ink); }
  .lb-cy-seg button[aria-checked='true'] { background: var(--lb-ink); color: var(--lb-on-ink); font-weight: 600; }
  .lb-cy-seg button[aria-checked='true'].lb-cy-def::after { border-color: var(--lb-on-ink); }
  .lb-cy-touch .lb-cy-seg button { height: 44px; font-size: 14px; }
  .lb-cy-touch .lb-cy-t { font-size: 13.5px; }
  .lb-cy-touch .lb-cy-s { font-size: 12px; }
</style>
