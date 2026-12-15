<script lang="ts">
  // The Inspector (DESIGN §5.16): the selected Line item. Head (area square, title — editable on E for Meridian-owned
  // items — and where it comes from) · planned vs lived mini-gantt on one axis · ruled rows (Planned, Lived, Drift,
  // Type Fixed|Flexible, Area, Energy, Linked) · a one-line note · actions with key caps (Space timer, M mark lived,
  // Del back to Shelf / Open in Life OS, E edit). Writes go to Meridian placements; ticking a task is the one Life OS
  // write (meridian.toggleDone). Desktop: the 304 side panel; tablet: the drawer; phone: the half-height sheet.
  import type { Area, MItem } from '../../types';
  import { LIFE_AREAS } from '../../types';
  import { meridian } from '../../data/store.svelte';
  import { AREA_LABEL } from '../../logic/areas';
  import { meanEnergy } from '../../logic/energy';
  import { fmtDayShort, fmtDur, fmtRange, hm, minuteOfIsoOn } from '../../logic/time';
  import { firstSlot } from '../../logic/gaps';
  import LbButton from '../../ui/LbButton.svelte';
  import LbSegmented from '../../ui/LbSegmented.svelte';
  import LbPopover from '../../ui/LbPopover.svelte';
  import LbKey from '../../ui/LbKey.svelte';
  import { startOn, stopTimer } from '../../timer/control.svelte';
  import { backToShelf, lifeHref, lineLive, moveItem, SOURCE_LABEL } from './actions.svelte';
  import { ENERGY_WORD } from './geometry';

  let { compact = false }: { compact?: boolean } = $props();

  const it = $derived<MItem | undefined>(meridian.selection ? meridian.item(meridian.selection) : undefined);
  const model = $derived(it ? meridian.day(it.date) : null);
  const block = $derived(it && model ? model.blocks.find((b) => b.item.id === it.id) ?? null : null);
  const snap = $derived(it ? meridian.snapshotOn(it.date) : null);
  const planned = $derived(it && snap ? snap.items.find((p) => p.itemId === it.id) ?? null : null);
  const timed = $derived(!!it && it.start !== null && it.end !== null && it.end > it.start);
  const lived = $derived(block?.lived ?? null);
  const running = $derived(block?.state === 'running');
  const timerOn = $derived(!!it && meridian.runningTimer?.itemId === it.id);
  const placement = $derived(it?.placementId ? meridian.placements.find((p) => p.id === it.placementId) : undefined);
  const editableTitle = $derived(!!it && (it.sourceKind === 'shelf' || it.sourceKind === 'sample'));
  const energy = $derived(it && timed ? Math.round(meanEnergy(meridian.energy.curve, it.start!, it.end!)) : null);
  const drift = $derived(block?.drift ?? null);
  const nowMin = $derived(Math.floor(meridian.nowMin));
  const doneWord = $derived(it?.sourceKind === 'task' ? (it.done ? 'Mark not done' : 'Mark done') : it?.done ? 'Unmark lived' : 'Mark lived');

  // the mini-gantt axis spans plan and lived + 15m each side
  const axis = $derived.by(() => {
    if (!it || !timed) return null;
    const lo = Math.min(it.start!, planned?.start ?? Infinity, lived?.start ?? Infinity) - 15;
    const hi = Math.max(it.end!, planned?.end ?? -Infinity, lived ? (running ? Math.max(lived.end, nowMin) : lived.end) : -Infinity) + 15;
    return { lo, hi };
  });
  const W = 272;
  const xOf = (m: number) => (axis ? ((m - axis.lo) / (axis.hi - axis.lo)) * W : 0);
  const story = $derived.by(() => {
    if (!block) return '';
    const parts: string[] = [];
    if (drift !== null) parts.push(drift > 0 ? `Started ${fmtDur(drift)} late` : `Started ${fmtDur(-drift)} early`);
    else if (lived) parts.push('Started on time');
    if (running) parts.push('still running');
    else if (block.overrun) parts.push(`ran ${fmtDur(block.overrun)} over`);
    if (block.state === 'skipped') parts.push('Skipped');
    if (block.state === 'missed') parts.push('No record that it happened');
    if (block.added) parts.push('Added after the plan was set');
    else if (block.bracket && !lived && block.state !== 'skipped' && block.state !== 'missed') parts.push('Moved since the plan was set');
    return parts.join(' · ');
  });

  // ---------------------------------------------------------------- edit
  let titleEl: HTMLInputElement | undefined = $state();
  let noteEl: HTMLInputElement | undefined = $state();
  let titleDraft = $state('');
  let noteDraft = $state('');
  let editing = $state(false);
  $effect(() => { titleDraft = it?.title ?? ''; noteDraft = placement?.note ?? ''; editing = false; });
  let lastTick = lineLive.editTick;
  $effect(() => {
    const t = lineLive.editTick;
    if (t === lastTick) return;
    lastTick = t;
    editing = editableTitle;
    queueMicrotask(() => { (editableTitle ? titleEl : noteEl)?.focus(); (editableTitle ? titleEl : noteEl)?.select(); });
  });
  async function saveTitle() {
    editing = false;
    if (it && titleDraft.trim() && titleDraft.trim() !== it.title) await meridian.retitle(it, titleDraft);
  }
  async function saveNote() {
    if (it && noteDraft !== (placement?.note ?? '')) await meridian.setNote(it, noteDraft.trim());
  }

  let areaBtn: HTMLButtonElement | undefined = $state();
  let areaOpen = $state(false);
  async function pickArea(a: Area) { areaOpen = false; if (it) await meridian.setArea(it, a); }

  async function timer() {
    if (!it) return;
    if (timerOn) await stopTimer();
    else await startOn({ itemId: it.id, title: it.title, area: it.area, sample: it.sample });
  }
  async function placeFirstGap() {
    if (!it) return;
    const dur = it.estimateMin ?? 30;
    const s = firstSlot(meridian.day(it.date).gaps, dur);
    if (s) await moveItem(it, it.date, s.start, s.end, 'Placed');
  }
  const href = $derived(it ? lifeHref(it) : null);
  const typeOpts = [{ value: 'fixed' as const, label: 'Fixed' }, { value: 'flexible' as const, label: 'Flexible' }];
</script>

<section class="lb-in" class:lb-in-compact={compact} aria-label="Inspector">
  {#if !it}
    <div class="lb-in-empty">
      <p class="lb-in-et">Nothing selected.</p>
      <p class="lb-in-es">Click a block on the Line, or press <LbKey keys="↓" /> to step through the day.</p>
    </div>
  {:else}
    <header class="lb-in-head lb-a-{it.area}">
      <i class="lb-in-sq" aria-hidden="true"></i>
      <div class="lb-in-ht">
        {#if editing && editableTitle}
          <span class="lb-in-well lb-in-twell"><input class="lb-in-title-in" bind:this={titleEl} bind:value={titleDraft} aria-label="Title"
            onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveTitle(); } if (e.key === 'Escape') { editing = false; titleDraft = it?.title ?? ''; } }}
            onblur={saveTitle} /></span>
        {:else}
          <h2 class="lb-in-title">{it.title}</h2>
        {/if}
        <p class="lb-in-sub">{AREA_LABEL[it.area]} · {SOURCE_LABEL[it.sourceKind]}{it.sample && it.sourceKind !== 'sample' ? ' · sample' : ''} · {fmtDayShort(it.date)}</p>
      </div>
    </header>

    {#if timed && axis}
      <!-- planned vs lived on one axis: plan = dashed course capsule on a course tint (§2.3 course = the plan); lived = the block's state -->
      <svg class="lb-in-gantt" width={W} height="52" viewBox="0 0 {W} 52" role="img"
        aria-label="Plan {planned ? fmtRange(planned.start, planned.end, true) : 'not set'}; lived {lived ? `${hm(lived.start)} to ${running ? 'now' : hm(lived.end)}` : 'nothing yet'}">
        <text x="0" y="11" class="lb-in-gl">Plan{snap ? ` ${hm(minuteOfIsoOn(snap.committedAt, it.date))}` : ''}</text>
        {#if planned}<rect class="lb-in-gp" rx="4" x={xOf(planned.start) + 0.5} y="14.5" width={Math.max(2, xOf(planned.end) - xOf(planned.start) - 1)} height="13" />
        {:else}<rect class="lb-in-gn" rx="4" x={xOf(it.start!) + 0.5} y="14.5" width={Math.max(2, xOf(it.end!) - xOf(it.start!) - 1)} height="13" />{/if}
        <g class="lb-a-{it.area}">
          {#if lived}
            <rect class="lb-in-gl-fill" rx="4" x={xOf(lived.start)} y="34" width={Math.max(2, xOf(running ? nowMin : lived.end) - xOf(lived.start))} height="14" />
            {#if running}<rect class="lb-in-gl-ahead" rx="4" x={xOf(nowMin) + 0.5} y="34.5" width={Math.max(0, xOf(it.end!) - xOf(nowMin) - 1)} height="13" />{/if}
          {:else}
            <rect class="lb-in-gl-out" rx="4" class:lb-in-dash={it.flexible} x={xOf(it.start!) + 0.5} y="34.5" width={Math.max(2, xOf(it.end!) - xOf(it.start!) - 1)} height="13" />
          {/if}
        </g>
        {#if model?.isToday && nowMin > axis.lo && nowMin < axis.hi}<line class="lb-in-now" x1={xOf(nowMin)} x2={xOf(nowMin)} y1="13" y2="50" />{/if}
      </svg>
      {#if story}<p class="lb-in-story">{story}</p>{/if}
    {/if}

    <dl class="lb-in-rows">
      <div><dt>Planned</dt><dd>{#if timed}{fmtRange(planned?.start ?? it.start!, planned?.end ?? it.end!)} · {fmtDur((planned?.end ?? it.end!) - (planned?.start ?? it.start!))}{:else}No time yet{/if}</dd></div>
      {#if timed && (planned && (planned.start !== it.start || planned.end !== it.end))}
        <div><dt>Now set</dt><dd>{fmtRange(it.start!, it.end!)} · {fmtDur(it.end! - it.start!)}</dd></div>
      {/if}
      <div><dt>Lived</dt><dd>{#if lived}{hm(lived.start)}–{running ? 'now' : hm(lived.end)} · {fmtDur((running ? nowMin : lived.end) - lived.start)}{:else if it.done}Done{:else}—{/if}</dd></div>
      <!-- course: drift figure (§2.3) -->
      <div><dt>Drift</dt><dd class:lb-in-course={drift !== null && drift !== 0}>{drift !== null && drift !== 0 ? `${drift > 0 ? '+' : '−'}${fmtDur(Math.abs(drift))}` : block?.overrun ? `+${fmtDur(block.overrun)} over` : '—'}</dd></div>
      <div><dt>Type</dt><dd>
        {#if it.movable}
          <LbSegmented options={typeOpts} value={it.flexible ? 'flexible' : 'fixed'} onchange={(v) => it && meridian.setFlexible(it, v === 'flexible')} label="Type" />
        {:else}<span class="lb-in-q">Fixed · Life OS</span>{/if}
      </dd></div>
      <div><dt>Area</dt><dd>
        {#if it.movable}
          <button type="button" class="lb-in-menu" bind:this={areaBtn} aria-haspopup="menu" aria-expanded={areaOpen} onclick={() => (areaOpen = !areaOpen)}>
            <i class="lb-in-sw lb-a-{it.area}" aria-hidden="true"></i>{AREA_LABEL[it.area]} ▾</button>
        {:else}{AREA_LABEL[it.area]}{/if}
      </dd></div>
      {#if energy !== null}
        <div><dt>Energy</dt><dd><i class="lb-in-relief" style="background:var(--lb-relief-{energy})" aria-hidden="true"></i>{ENERGY_WORD[energy]} ({energy}){meridian.energy.learned ? '' : ' · default curve'}</dd></div>
      {/if}
      {#if href}
        <div><dt>Linked</dt><dd><a class="lb-in-link" {href}>{SOURCE_LABEL[it.sourceKind].replace(/^from /, '')} in Life OS</a></dd></div>
      {/if}
    </dl>

    <label class="lb-in-note">
      <span class="lb-in-nl">Note</span>
      <span class="lb-in-well"><input bind:this={noteEl} bind:value={noteDraft} placeholder="Add a note" onblur={saveNote}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLInputElement).blur(); } }} /></span>
    </label>

    <div class="lb-in-acts">
      <LbButton key="Space" onclick={timer}>{timerOn ? 'Stop' : 'Start timer'}</LbButton>
      <!-- Mark lived only where it means something: still ahead, or missed (or to undo a mark); lived time is stated -->
      {#if !block || it.done || block.state === 'ahead-fixed' || block.state === 'ahead-flexible' || block.state === 'missed'}
        <LbButton key="M" onclick={() => it && meridian.toggleDone(it)}>{doneWord}</LbButton>
      {:else if lived && block.state === 'lived'}
        <span class="lb-in-lived">Lived {fmtRange(lived.start, lived.end)}</span>
      {/if}
      {#if it.placementId}
        <LbButton key="Del" onclick={() => it && backToShelf(it)}>Back to Shelf</LbButton>
      {:else if !timed && it.movable}
        <LbButton onclick={placeFirstGap}>Place in first gap</LbButton>
      {:else if href}
        <LbButton href={href}>Open in Life OS</LbButton>
      {/if}
      <LbButton key="E" onclick={() => lineLive.editTick++}>Edit</LbButton>
    </div>
    {#if it.sample}<p class="lb-in-foot">Sample item: marks stay in Meridian and never reach Life OS.</p>{/if}
  {/if}
</section>

<LbPopover open={areaOpen} anchor={areaBtn} onclose={() => (areaOpen = false)} label="Area" role="menu" width={200}>
  {#each LIFE_AREAS as a (a)}
    <button type="button" class="lb-row lb-a-{a}" role="menuitemradio" aria-checked={it?.area === a} onclick={() => pickArea(a)}>
      <i class="lb-in-sw" aria-hidden="true"></i>{AREA_LABEL[a]}
    </button>
  {/each}
  <button type="button" class="lb-row lb-a-buffer" role="menuitemradio" aria-checked={it?.area === 'buffer'} onclick={() => pickArea('buffer')}><i class="lb-in-sw lb-in-buf" aria-hidden="true"></i>Buffer / travel</button>
</LbPopover>

<style>
  /* The Inspector on glass (GLASS.md §9.7): an area orb and a 16/650 title; the plan-vs-lived capsules; a grouped
     list of facts in a neutral well; wells for the title and the note (white glass with a soft ring on focus). */
  .lb-in { padding: 16px 16px 18px; color: var(--lb-ink); font: 400 13px/1.35 var(--lb-f-ui); }
  .lb-in-compact { padding-top: 8px; }
  .lb-in-empty { padding: 18px 4px; text-align: center; }
  .lb-in-et { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); }
  .lb-in-es { margin-top: 6px; color: var(--lb-ink-2); line-height: 1.5; }
  .lb-in-head { display: grid; grid-template-columns: 10px 1fr; gap: 10px; align-items: start; }
  .lb-in-sq { width: 10px; height: 10px; margin-top: 6px; border-radius: 50%; background: var(--a); box-shadow: 0 0 0 3px var(--at), 0 2px 8px var(--ag); }
  .lb-in-ht { min-width: 0; }
  .lb-in-title { font: 650 16px/1.3 var(--lb-f-ui); --lb-h-color: var(--lb-ink); --lb-h-track: var(--lb-track-title); overflow-wrap: anywhere; }
  .lb-in-sub { margin-top: 3px; font: 500 11.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); }

  /* wells: a neutral fill cut into the glass; focus turns it white glass with the accent ring (as LbInput) */
  .lb-in-well {
    display: flex; align-items: center; height: 32px; padding: 0 11px; box-sizing: border-box; border-radius: var(--lb-r-md);
    background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease);
  }
  .lb-in-well:hover { background: var(--lb-fill-2); }
  .lb-in-well:focus-within { background: var(--lb-glass-thumb); box-shadow: inset 0 0 0 1px var(--lb-accent-glow), var(--lb-ring); }
  .lb-in-well input { flex: 1; min-width: 0; }
  .lb-in-well input::placeholder { color: var(--lb-ink-3); opacity: 1; }
  .lb-in-twell { margin: -4px 0 0 -11px; }
  .lb-in-title-in { font: 650 16px/1.3 var(--lb-f-ui) !important; }

  .lb-in-gantt { display: block; margin-top: 14px; overflow: visible; }
  .lb-in-gl { fill: var(--lb-ink-3); font: 500 11px var(--lb-f-ui); }
  .lb-in-gp { fill: var(--lb-course-t); stroke: var(--lb-course); stroke-width: 1; stroke-dasharray: 3 2.5; }
  .lb-in-gn { fill: var(--lb-fill-1); stroke: var(--lb-ink-4); stroke-width: 1; stroke-dasharray: 3 2.5; }
  .lb-in-gl-fill { fill: var(--ap); stroke: var(--ae); stroke-width: 1; }
  .lb-in-gl-ahead, .lb-in-gl-out { fill: var(--lb-glass-thumb); stroke: var(--ae); stroke-width: 1; }
  .lb-in-gl-out.lb-in-dash { fill: var(--at); }
  .lb-in-dash { stroke-dasharray: 4 2; }
  .lb-in-now { stroke: var(--lb-course); stroke-width: 2; stroke-linecap: round; }
  .lb-in-story { margin-top: 6px; font: 500 11.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-2); }

  /* the facts: a grouped list in a neutral well, hairlines between rows */
  .lb-in-rows { margin: 14px 0 0; padding: 0 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2); }
  .lb-in-rows > div { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 34px; border-bottom: 1px solid var(--lb-rule-2); }
  .lb-in-rows > div:last-child { border-bottom: 0; }
  .lb-in-rows dt { font: 400 12.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-in-rows dd { margin: 0; display: inline-flex; align-items: center; gap: 6px; font: 600 12.5px/1.3 var(--lb-f-ui); text-align: right; }
  .lb-in-course { color: var(--lb-course); }
  .lb-in-q { font-weight: 500; color: var(--lb-ink-2); }
  .lb-in-menu {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; margin: 0; padding: 0 10px 0 8px; border: 0; border-radius: var(--lb-r-pill);
    background: var(--lb-glass-2); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-1); color: var(--lb-ink); font: 500 12px/1 var(--lb-f-ui); cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), box-shadow var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-in-menu:hover { background: var(--lb-glass-thumb); transform: translateY(var(--lb-lift)); box-shadow: var(--lb-hi-soft), inset 0 0 0 1px var(--lb-edge-2), var(--lb-sh-2); }
  .lb-in-menu:active { transform: scale(var(--lb-press)); }
  .lb-in-sw { display: inline-block; flex: none; width: 10px; height: 10px; box-sizing: border-box; border-radius: 50%; background: var(--a); box-shadow: 0 0 0 2px var(--at); }
  .lb-in-buf { background: var(--lb-fill-2); border: 1px dotted var(--lb-edge-3); box-shadow: none; }
  .lb-in-relief { display: inline-block; width: 18px; height: 8px; border-radius: var(--lb-r-pill); box-shadow: inset 0 0 0 1px var(--lb-relief-edge); }
  .lb-in-link { font-weight: 500; color: var(--lb-accent-ink); text-decoration: underline 1px transparent; text-underline-offset: 2px; }
  .lb-in-link:hover { text-decoration-color: currentColor; }

  .lb-in-note { display: block; margin-top: 14px; }
  .lb-in-lived { display: inline-flex; align-items: center; min-height: 30px; padding: 0 10px; border-radius: var(--lb-r-pill); background: var(--lb-good-t); font: 500 12px/1.3 var(--lb-f-ui); color: var(--lb-good); }
  .lb-in-nl { display: block; margin-bottom: 5px; font: 500 11.5px/1.25 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-in-note input { font: 400 14px/1.35 var(--lb-f-voice) !important; }
  .lb-in-acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 16px; }
  .lb-in-foot { margin-top: 12px; font: 400 11.5px/1.35 var(--lb-f-ui); color: var(--lb-ink-3); }
  @media (max-width: 767px) {
    .lb-in-rows > div { min-height: 44px; }
    .lb-in-well { height: 44px; border-radius: var(--lb-r-lg); }
    .lb-in-note input { font-size: 16px !important; }
    .lb-in-sub, .lb-in-story, .lb-in-nl, .lb-in-foot { font-size: 12px; }
  }
</style>
