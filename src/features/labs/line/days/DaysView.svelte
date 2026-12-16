<script lang="ts">
  // The Line at Day zoom (days = 1) and Days zoom (days = 3–14), and the phone day view (DESIGN §5.9–5.13, §6.1, §6.3,
  // §8.2, §8.6, §8.9). Props are FINAL (CONTRACTS.md): LinePage mounts it with the first date and the column count.
  //  - desktop/tablet: sticky day headers over a gutter (hours, quarter ticks, energy relief) and the day columns; the
  //    grid scrolls inside itself. Day zoom adds the left rail (mini month, Unplaced) and 96 px/h.
  //  - phone: the day ticker (7 days + mini dials, swipe), the capacity row with Show, and one 116 px/h column.
  //  - every column is a drop target `day:<date>`: Shelf rows and blocks land on the 15-minute grid with a landing
  //    shadow, the lifted card clipped to the column and the header's capacity updating live; selected blocks resize
  //    from their handles; [ ] nudge, Shift+[ ] resize, Del back to Shelf, ↑/↓ step through blocks, M mark lived.
  import { onMount, untrack } from 'svelte';
  import type { DateKey, MItem } from '../../types';
  import { addDays } from '../../../../lib/util/dates';
  import { meridian } from '../../data/store.svelte';
  import { labsDnd, minuteAtY, type DragPayload, type DropTargetSpec } from '../../dnd.svelte';
  import { labsKeys } from '../../keys.svelte';
  import type { DayBlock, DayModel } from '../../logic/day';
  import { fitsIn, type Gap } from '../../logic/gaps';
  import { isHeavy } from '../../logic/areas';
  import { isLowEnergySlot } from '../../logic/energy';
  import { clamp, fmtDur, fmtRange, hm, minuteOfIsoOn, SNAP, weekdayShort } from '../../logic/time';
  const snap = (m: number) => Math.round(m / SNAP) * SNAP;
  import type { ReflowResult } from '../../logic/reflow';
  import { placeShelfPayload, placeShelfId, rowsNow } from '../../shelf/place.svelte';
  import { durOf } from '../../shelf/shelf';
  import LbPopover from '../../ui/LbPopover.svelte';
  import LbButton from '../../ui/LbButton.svelte';
  import LbKey from '../../ui/LbKey.svelte';
  import LbSegmented from '../../ui/LbSegmented.svelte';
  import DayColumn from './DayColumn.svelte';
  import DayHeader from './DayHeader.svelte';
  import Gutter from './Gutter.svelte';
  import MiniMonth from './MiniMonth.svelte';
  import Unplaced from './Unplaced.svelte';
  import PhoneTicker from './PhoneTicker.svelte';
  import {
    DAY_PX_PER_HOUR, PHONE_PX_PER_HOUR, edgeScrollSpeed, fitPxPerHour, gapLabel, gridRange, headerProjection, initialScrollMin, landingFor,
    nudge, pointBlocks, resizeEnd, showsBlock, stepSelection, swipeDir, timeOrder, untimedStrip, type ColumnLanding, type ShowMode,
  } from './geometry';
  import { backToShelf, lineLive, moveItem } from './actions.svelte';
  import { viewport, zoomMemory } from './viewport.svelte';

  let { anchor, days }: { anchor: DateKey; days: number } = $props();

  // ---------------------------------------------------------------- what is shown
  const phone = $derived(viewport.form === 'phone');
  const mode = $derived<'days' | 'day' | 'phone'>(phone ? 'phone' : days <= 1 ? 'day' : 'days');
  const n = $derived(phone ? 1 : Math.max(1, days));
  const dates = $derived(Array.from({ length: n }, (_, k) => addDays(anchor, k)));
  const nowMin = $derived(Math.floor(meridian.nowMin));
  const models = $derived(dates.map((d) => meridian.day(d)));
  const points = $derived(models.map((m) => pointBlocks(m.untimed, nowMin, m)));
  const show = $derived<ShowMode>(meridian.prefs.show);
  const lens = $derived(meridian.prefs.lens);
  // the Money lens with no Finance data: blocks keep their normal styles (nothing to show money against) and one line says why
  const noMoney = $derived(lens === 'money' && !meridian.life?.money.financeActive);
  const colLens = $derived(noMoney ? 'time' : lens);
  const curve = $derived(meridian.energy.curve);
  const range = $derived(gridRange(meridian.prefs.wakeMin, meridian.prefs.sleepMin,
    models.flatMap((m, i) => [...m.blocks, ...points[i]!].map((b) => ({ start: b.start, end: b.end })))));
  const todayIdx = $derived(dates.indexOf(meridian.today));
  const strips = $derived(models.map((m) => untimedStrip(m.untimed)));
  const anyStrip = $derived(!phone && strips.some((s) => s.length > 0));
  const empty = $derived(models.every((m, i) => !m.blocks.length && !points[i]!.length && !m.untimed.length));
  const snapshotAt = $derived(meridian.snapshotOn(meridian.today)?.committedAt ?? null);

  // ---------------------------------------------------------------- scale: fitted in Days zoom (36–64 px/h)
  let scroller: HTMLDivElement | undefined = $state();
  let headEl: HTMLDivElement | undefined = $state();
  let viewH = $state(600);
  let headH = $state(88);
  $effect(() => {
    const s = scroller, h = headEl;
    if (!s) return;
    const ro = new ResizeObserver(() => { viewH = s.clientHeight; headH = h?.offsetHeight ?? 0; });
    ro.observe(s);
    if (h) ro.observe(h);
    return () => ro.disconnect();
  });
  const pxPerHour = $derived(mode === 'day' ? DAY_PX_PER_HOUR : mode === 'phone' ? PHONE_PX_PER_HOUR : fitPxPerHour(viewH - headH - 2, range.from, range.to));
  const pxPerMin = $derived(pxPerHour / 60);
  const gridH = $derived((range.to - range.from) * pxPerMin);

  // ---------------------------------------------------------------- scroll position: anchored across zoom (§8.2)
  let placed = false;
  onMount(() => {
    // wait for the first layout so pxPerMin is the measured one
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const s = scroller;
      if (!s) return;
      const view = s.clientHeight - headH;
      // Day zoom and the phone open on now (or the selected block) at 30% of what is visible — on the phone, of what
      // shows above the Shelf's 196px peek — never on the first hour of the waking day
      const sel = meridian.selection ? meridian.item(meridian.selection) : null;
      const focusMin = sel && sel.start !== null && dates.includes(sel.date) ? sel.start : todayIdx >= 0 ? nowMin : null;
      if (mode !== 'days' && focusMin !== null) {
        const visible = Math.max(120, s.clientHeight - (mode === 'phone' ? 196 : headH));
        s.scrollTop = Math.max(0, (focusMin - range.from) * pxPerMin - visible * 0.3);
        zoomMemory.anchorMin = zoomMemory.offsetPx = null;
      } else if (zoomMemory.anchorMin !== null && zoomMemory.offsetPx !== null) {
        s.scrollTop = Math.max(0, (zoomMemory.anchorMin - range.from) * pxPerMin - zoomMemory.offsetPx);
        zoomMemory.anchorMin = zoomMemory.offsetPx = null;
      } else {
        const first = models.flatMap((m) => m.blocks).map((b) => b.start).sort((a, b) => a - b)[0] ?? null;
        const m = initialScrollMin({ todayInView: todayIdx >= 0, nowMin, firstStart: first, from: range.from, to: range.to, viewMin: view / pxPerMin });
        s.scrollTop = (m - range.from) * pxPerMin;
      }
      placed = true;
    }));
    return () => {
      // remember where "now" (or the selected block) sits so the next zoom level keeps it in place
      const s = scroller;
      if (!s || !placed) return;
      const sel = meridian.selection ? meridian.item(meridian.selection) : null;
      const at = sel && sel.start !== null && dates.includes(sel.date) ? sel.start : todayIdx >= 0 ? nowMin : range.from + (s.scrollTop + (s.clientHeight - headH) / 2) / pxPerMin;
      zoomMemory.anchorMin = at;
      zoomMemory.offsetPx = (at - range.from) * pxPerMin - s.scrollTop;
      zoomMemory.pxPerHour = pxPerHour;
    };
  });

  // Day ↔ Days is the same mounted view (LinePage no longer remounts it per zoom: a remount rebuilt every column and block in
  // the click's frame). The scale changes under it, so the anchor rule a mount applies (§8.2) is applied here: what was
  // captured before the DOM changed (the old scale, scroll and dates) is put back after it.
  let geo = { pxPerMin: 0, from: 0, dates: [] as DateKey[], todayIdx: -1 };
  let carry: { at: number; offsetPx: number } | null = null;
  let preMode: typeof mode | null = null;
  $effect.pre(() => {
    const md = mode, pm = preMode;
    preMode = md;
    if (pm === null || pm === md || pm === 'phone' || md === 'phone') return;
    untrack(() => {
      const s = scroller;
      if (!s || !placed || !geo.pxPerMin) return;
      const sel = meridian.selection ? meridian.item(meridian.selection) : null;
      const at = sel && sel.start !== null && geo.dates.includes(sel.date) ? sel.start : geo.todayIdx >= 0 ? nowMin : geo.from + (s.scrollTop + (s.clientHeight - headH) / 2) / geo.pxPerMin;
      carry = { at, offsetPx: (at - geo.from) * geo.pxPerMin - s.scrollTop };
    });
  });
  $effect(() => { geo = { pxPerMin, from: range.from, dates: [...dates], todayIdx }; });

  // the form can change under a mounted view (window resized across a breakpoint): the scale changes, so put "now"
  // (or the first block) back in view the same way the first render does
  let lastMode: typeof mode | null = null;
  $effect(() => {
    const md = mode, pm = pxPerMin;
    const prev = lastMode;
    lastMode = md;
    if (prev === null || prev === md || !placed) return;
    const c = carry;
    carry = null;
    untrack(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      const s = scroller;
      if (!s) return;
      if (c && prev !== 'phone' && md !== 'phone') {
        const sel = meridian.selection ? meridian.item(meridian.selection) : null;
        const focusMin = sel && sel.start !== null && dates.includes(sel.date) ? sel.start : todayIdx >= 0 ? nowMin : null;
        if (md === 'day' && focusMin !== null) {
          // Day opens on now (or the selected block) at 30% of what is visible, like a mount
          s.scrollTop = Math.max(0, (focusMin - range.from) * pxPerMin - Math.max(120, s.clientHeight - headH) * 0.3);
        } else s.scrollTop = Math.max(0, (c.at - range.from) * pxPerMin - c.offsetPx);
        return;
      }
      const first = models.flatMap((m) => m.blocks).map((b) => b.start).sort((a, b) => a - b)[0] ?? null;
      const view = s.clientHeight - (md === 'phone' ? 0 : headH);
      const m = initialScrollMin({ todayInView: todayIdx >= 0, nowMin, firstStart: first, from: range.from, to: range.to, viewMin: view / pm });
      s.scrollTop = (m - range.from) * pm;
    })));
  });

  // ---------------------------------------------------------------- blocks as drawn (Show filter, live resize)
  let resizing = $state<{ id: string; date: DateKey; start: number; end: number; edge: 'start' | 'end' } | null>(null);
  let freshId = $state<string | null>(null);
  function drawn(m: DayModel, i: number): DayBlock[] {
    let bs = [...m.blocks, ...points[i]!].filter((b) => showsBlock(show, b.state));
    const r = resizing;
    if (r && r.date === m.date) bs = bs.map((b) => (b.item.id === r.id ? { ...b, start: r.start, end: r.end } : b));
    return bs;
  }
  const canDrag = (b: DayBlock): boolean => mode !== 'phone' && b.item.movable && b.item.start !== null && b.item.end !== null && b.item.end > b.item.start
    && b.state !== 'lived' && b.state !== 'running';

  // ---------------------------------------------------------------- drag and drop (§8.6)
  let hoverInfo = $state<{ date: DateKey; start: number; shownStart: number; overlap: { title: string; end: number } | null; low: boolean; cardY: number } | null>(null);
  $effect(() => { if (!labsDnd.active) hoverInfo = null; });
  const countable = (m: DayModel) => m.blocks.filter((b) => b.item.area !== 'buffer' && b.state !== 'skipped' && b.item.start !== null && b.item.end !== null)
    .map((b) => ({ id: b.item.id, start: b.item.start!, end: b.item.end! }));
  const itemOf = (p: DragPayload): MItem | undefined => (p.kind === 'item' ? meridian.item(p.itemId) : undefined);

  function spec(m: DayModel): DropTargetSpec {
    const date = m.date;
    return {
      id: `day:${date}`,
      accepts: (p) => p.kind === 'shelf' || !!itemOf(p)?.movable,
      hover: (p, _x, y, rect) => {
        const grab = p.kind === 'item' ? p.grabOffsetMin : 0;
        const start = minuteAtY(y, rect, range.from, pxPerMin, grab);
        const it = itemOf(p);
        const obstacles = m.blocks.filter((b) => b.state !== 'skipped' && b.item.area !== 'buffer')
          .map((b) => ({ id: b.item.id, title: b.item.title, start: b.start, end: b.end, flexible: b.item.flexible && b.state !== 'lived' && b.state !== 'running' }));
        const l = landingFor({ start, dur: p.durationMin, from: range.from, to: range.to, obstacles, excludeId: it?.id ?? null, flexible: p.kind === 'shelf' || !!it?.flexible, curve, area: p.area });
        hoverInfo = { date, start: l.start, shownStart: l.shownStart, overlap: l.overlap, low: l.low, cardY: y - rect.top - grab * pxPerMin - (p.kind === 'shelf' ? 12 : 0) };
        const planned = headerProjection(date, countable(m), { itemId: it?.id ?? null, fromDate: it?.date ?? null, to: { date, start: l.start, end: l.end } }) ?? m.capacity.plannedMin;
        return { kind: 'time', date, start: l.start, end: l.end, over: planned > m.capacity.capacityMin };
      },
      drop: async (p, h) => {
        if (h.kind !== 'time') return;
        if (p.kind === 'shelf') {
          if (await placeShelfPayload(p, h)) flash(p.shelfId.startsWith('task:') ? p.shelfId : `shelf:${p.shelfId}`);
        } else {
          const it = meridian.item(p.itemId);
          if (it && (await moveItem(it, h.date, h.start, h.end))) flash(it.id);
        }
      },
      leave: () => { if (hoverInfo?.date === date) hoverInfo = null; },
    };
  }
  function flash(id: string) { freshId = id; setTimeout(() => { if (freshId === id) freshId = null; }, 400); }

  /** The landing a column draws (pointer drags and keyboard placement both publish through labsDnd). */
  function landingOn(date: DateKey): ColumnLanding | null {
    const a = labsDnd.active, h = labsDnd.hint;
    if (!a || !h || h.kind !== 'time' || h.date !== date || labsDnd.overId !== `day:${date}`) return null;
    const info = hoverInfo && hoverInfo.date === date && hoverInfo.start === h.start ? hoverInfo : null;
    return {
      start: h.start, end: h.end, shownStart: info?.shownStart ?? h.start, overlap: info?.overlap ?? null,
      low: info?.low ?? (isHeavy(a.area, h.end - h.start) && isLowEnergySlot(curve, h.start, h.end)),
      title: a.title, area: a.area, dur: h.end - h.start, cardY: info ? info.cardY : null, from: a.kind,
    };
  }
  const heldId = $derived(labsDnd.active?.kind === 'item' ? labsDnd.active.itemId : null);

  /** Live header figures while dragging or resizing (§8.6 step 5). */
  function projected(m: DayModel): number | null {
    const r = resizing;
    if (r && r.date === m.date) return headerProjection(m.date, countable(m), { itemId: r.id, fromDate: m.date, to: { date: m.date, start: r.start, end: r.end } });
    const a = labsDnd.active, h = labsDnd.hint;
    if (!a) return null;
    const it = itemOf(a);
    return headerProjection(m.date, countable(m), { itemId: it?.id ?? null, fromDate: it?.date ?? null, to: h?.kind === 'time' ? { date: h.date, start: h.start, end: h.end } : null });
  }

  // the status bar sentence ("Dragging X · Tue 17:00–17:20 · day becomes 7h 30m of 8h 05m")
  $effect(() => {
    const a = labsDnd.active, h = labsDnd.hint;
    if (!a || !h || h.kind !== 'time') { lineLive.drag = null; return; }
    const m = models.find((x) => x.date === h.date) ?? meridian.day(h.date);
    const it = itemOf(a);
    const planned = headerProjection(h.date, countable(m), { itemId: it?.id ?? null, fromDate: it?.date ?? null, to: { date: h.date, start: h.start, end: h.end } }) ?? m.capacity.plannedMin;
    lineLive.drag = { title: a.title, date: h.date, start: h.start, end: h.end, plannedMin: planned, capacityMin: m.capacity.capacityMin, overlap: hoverInfo?.overlap?.title ?? null };
  });
  $effect(() => () => { lineLive.drag = null; lineLive.resize = null; });

  // auto-scroll near the grid's top or bottom edge while dragging (§8.9: up to 600 px/s)
  $effect(() => {
    if (!labsDnd.active || !scroller) return;
    const s = scroller;
    let raf = 0, last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(64, t - last) / 1000;
      last = t;
      const r = s.getBoundingClientRect();
      const p = labsDnd.pointer;
      const inside = p.x >= r.left && p.x <= r.right;
      const v = inside ? edgeScrollSpeed(p.y, r.top + headH, r.bottom) : 0;
      if (v && s.scrollHeight > s.clientHeight) {
        const before = s.scrollTop;
        s.scrollTop = clamp(before + v * dt, 0, s.scrollHeight - s.clientHeight);
        if (s.scrollTop !== before) labsDnd.move(p.x, p.y);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // ---------------------------------------------------------------- resize from the handles (§8.6 step 10)
  function onresize(b: DayBlock, edge: 'start' | 'end', e: PointerEvent) {
    e.preventDefault();
    const col = (e.target as HTMLElement).closest<HTMLElement>('.lb-col');
    const it = b.item;
    if (!col || !it.movable || it.start === null || it.end === null) return;
    const date = it.date;
    const top = () => col.getBoundingClientRect().top;
    resizing = { id: it.id, date, start: it.start, end: it.end, edge };
    lineLive.resize = { title: it.title, date, start: it.start, end: it.end };
    const move = (ev: PointerEvent) => {
      const r = resizing;
      if (!r) return;
      const m = snap(range.from + (ev.clientY - top()) / pxPerMin);
      const next = edge === 'start' ? { start: clamp(m, 0, r.end - 15), end: r.end } : { start: r.start, end: clamp(m, r.start + 15, 1440) };
      resizing = { ...r, ...next };
      lineLive.resize = { title: it.title, date, ...next };
    };
    const stop = (commit: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', esc, true);
      const r = resizing;
      resizing = null;
      lineLive.resize = null;
      if (commit && r && (r.start !== it.start || r.end !== it.end)) void moveItem(it, date, r.start, r.end, 'Resized');
    };
    const up = () => stop(true);
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stop(false); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', esc, true);
  }
  const resizeTipFor = (date: DateKey) => {
    const r = resizing;
    if (!r || r.date !== date) return null;
    return r.edge === 'start' ? { min: r.start, text: `${hm(r.start)} · ${fmtDur(r.end - r.start)}` } : { min: r.end, text: `${hm(r.end)} · ${fmtDur(r.end - r.start)}` };
  };

  // ---------------------------------------------------------------- selection
  function select(id: string) {
    meridian.select(id);
    if (viewport.form === 'phone') lineLive.inspectorOpen = true;
    else if (viewport.form === 'tablet') { lineLive.drawerOpen = true; meridian.sidePanel = 'inspector'; }
  }
  const order = $derived(timeOrder(models.map((m, i) => ({ date: m.date, blocks: [...m.blocks, ...points[i]!].filter((b) => showsBlock(show, b.state)) }))));
  function focusSel(id: string | null) {
    if (!id) return;
    queueMicrotask(() => {
      const el = scroller?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    });
  }
  const selItem = () => (meridian.selection ? meridian.item(meridian.selection) : undefined);
  const timedSel = () => { const it = selItem(); return it && it.start !== null && it.end !== null && it.end > it.start ? it : undefined; };

  $effect(() => labsKeys.register([
    { key: 'ArrowDown', shift: false, label: 'Next block', run: (e) => { if (e.defaultPrevented) return false; const id = stepSelection(order, meridian.selection, 1); if (id) { meridian.select(id); focusSel(id); } } },
    { key: 'ArrowUp', shift: false, label: 'Previous block', run: (e) => { if (e.defaultPrevented) return false; const id = stepSelection(order, meridian.selection, -1); if (id) { meridian.select(id); focusSel(id); } } },
    { key: '[', label: 'Nudge 15m earlier', when: () => !!timedSel()?.movable, run: () => { const it = timedSel()!; const r = nudge(it.start!, it.end!, -15); void moveItem(it, it.date, r.start, r.end, 'Nudged').then(() => focusSel(it.id)); } },
    { key: ']', label: 'Nudge 15m later', when: () => !!timedSel()?.movable, run: () => { const it = timedSel()!; const r = nudge(it.start!, it.end!, 15); void moveItem(it, it.date, r.start, r.end, 'Nudged').then(() => focusSel(it.id)); } },
    { key: '{', label: 'Shrink 15m (Shift+[)', when: () => !!timedSel()?.movable, run: () => { const it = timedSel()!; const r = resizeEnd(it.start!, it.end!, -15); void moveItem(it, it.date, r.start, r.end, 'Resized').then(() => focusSel(it.id)); } },
    { key: '}', label: 'Grow 15m (Shift+])', when: () => !!timedSel()?.movable, run: () => { const it = timedSel()!; const r = resizeEnd(it.start!, it.end!, 15); void moveItem(it, it.date, r.start, r.end, 'Resized').then(() => focusSel(it.id)); } },
    { key: 'Delete', label: 'Back to Shelf', when: () => !!selItem(), run: () => { void backToShelf(selItem()!); } },
    { key: 'Backspace', when: () => !!selItem(), run: () => { void backToShelf(selItem()!); } },
    { key: 'm', label: 'Mark lived', when: () => !!selItem(), run: () => { void meridian.toggleDone(selItem()!); } },
    { key: 'e', label: 'Edit selected', when: () => !!selItem(), run: () => {
      lineLive.editTick++;
      if (viewport.form === 'phone') lineLive.inspectorOpen = true;
      else { meridian.sidePanel = 'inspector'; if (viewport.form === 'tablet') lineLive.drawerOpen = true; }
    } },
  ]));

  // ---------------------------------------------------------------- gaps and pin groups (popovers)
  let gapPop = $state<{ date: DateKey; gap: Gap; el: HTMLElement } | null>(null);
  let pinPop = $state<{ ids: string[]; el: HTMLElement } | null>(null);
  const gapFits = $derived.by(() => {
    const g = gapPop;
    if (!g) return [];
    const rows = rowsNow();
    const byId = new Map(rows.map((r) => [r.id, r]));
    return fitsIn(g.gap, rows.map((r) => ({ id: r.id, durationMin: durOf(r), area: r.area })), curve).slice(0, 8).map((f) => ({ row: byId.get(f.item.id)!, dur: f.dur, energy: f.energy }));
  });
  async function placeInGap(id: string, dur: number) {
    const g = gapPop;
    if (!g) return;
    gapPop = null;
    if (await placeShelfId(id, g.date, g.gap.start, g.gap.start + dur)) flash(id.startsWith('task:') ? id : `shelf:${id}`);
  }

  // ---------------------------------------------------------------- Reflow preview (§5.20) and spill notes
  const draft = $derived(meridian.reflowDraft);
  const allMoves = (r: ReflowResult) => [...r.moves, ...r.spills];
  const spillNotes = $derived.by(() => {
    const out = new Map<DateKey, string>();
    for (const m of models) {
      if (!m.capacity.over || m.isPast) continue;
      const r = untrack(() => meridian.reflowPreview(m.date));
      const to = r.spills[0]?.to.date;
      if (r.totalSpillMin > 0 && to) out.set(m.date, `Reflow spills ${fmtDur(r.totalSpillMin)} to ${weekdayShort(to)}`);
      else if (r.toShelf.length) out.set(m.date, `Reflow sends ${r.toShelf.length} back to the Shelf`);
    }
    return out;
  });
  function openReflow(date: DateKey, el: HTMLElement) { lineLive.reflow = { date, el }; }
  const openDay = (d: DateKey) => { meridian.setAnchor(d); meridian.setZoom(1); };

  // ---------------------------------------------------------------- phone: swipe the grid to change day (§8.9)
  function swipe(node: HTMLElement) {
    let sw: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { if (mode === 'phone' && e.pointerType === 'touch') sw = { x: e.clientX, y: e.clientY }; };
    const up = (e: PointerEvent) => {
      if (!sw) return;
      const d = labsDnd.active ? 0 : swipeDir(e.clientX - sw.x, e.clientY - sw.y);
      sw = null;
      if (d) meridian.setAnchor(addDays(anchor, d));
    };
    const cancel = () => { sw = null; };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', cancel);
    return { destroy: () => { node.removeEventListener('pointerdown', down); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', cancel); } };
  }
  const day0 = $derived(models[0]!);
  const cap0 = $derived(day0.capacity);
  const showOpts: { value: ShowMode; label: string }[] = [{ value: 'plan', label: 'Plan' }, { value: 'lived', label: 'Lived' }, { value: 'both', label: 'Both' }];
  let phoneCapEl: HTMLElement | undefined = $state();

  const sleepFor = () => ({ wakeEnd: meridian.prefs.wakeMin, bedStart: meridian.prefs.sleepMin });
  const moneyPinsFor = (m: DayModel) => (lens === 'money' ? m.untimed.filter((i) => i.area === 'money' && i.amountMinor !== undefined) : []);
  const focusFor = (date: DateKey) => (lens === 'focus' ? (meridian.life?.lived ?? []).filter((l) => l.date === date && l.source === 'focus').map((l) => ({ start: l.start, end: l.end ?? nowMin })) : []);
  const cols = $derived(`${mode === 'phone' ? 44 : 58}px repeat(${n}, minmax(0, 1fr))`);
</script>

<div class="lb-dv lb-dv-{mode}">
  {#if mode === 'day'}
    <aside class="lb-dv-rail" aria-label="Month and unplaced">
      <MiniMonth date={anchor} onpick={(d) => meridian.setAnchor(d)} />
      <Unplaced date={anchor} />
    </aside>
  {/if}

  <div class="lb-dv-main">
    {#if mode === 'phone'}
      <PhoneTicker date={anchor} onpick={(d) => meridian.setAnchor(d)} />
      <div class="lb-dv-cap" bind:this={phoneCapEl}>
        {#if cap0.over}
          <!-- course: over capacity (§2.3) -->
          <span class="lb-dv-capt"><b class="lb-dv-over">Over by {fmtDur(cap0.overMin)}</b>
            <button type="button" class="lb-dv-rf" onclick={() => phoneCapEl && openReflow(day0.date, phoneCapEl)}>Reflow</button></span>
        {:else}
          <span class="lb-dv-capt">{fmtDur(cap0.plannedMin)} of {fmtDur(cap0.capacityMin)}<span class="lb-dv-free">{' '}· {fmtDur(cap0.freeMin)} free</span></span>
        {/if}
        <LbSegmented options={showOpts} value={show} onchange={(v) => meridian.setPrefs({ show: v })} label="Show" size="touch" />
      </div>
    {/if}

    {#if noMoney}
      <p class="lb-dv-nomoney" role="note">No Finance data yet · <a href="#/finance">Open Finance ›</a></p>
    {/if}
    <div class="lb-dv-scroll" bind:this={scroller} use:swipe style="--lb-stick:{mode === 'phone' ? 0 : headH}px">
      {#if mode !== 'phone'}
        <div class="lb-dv-head" bind:this={headEl} style="grid-template-columns:{cols}">
          <div class="lb-dv-corner">
            <span>Energy</span>
            <span class="lb-dv-rel">{meridian.energy.learned ? 'learned' : 'default'}</span>
            <!-- course: the plan (§2.3) — "Plan set 07:58" once, not per column -->
            {#if snapshotAt && todayIdx >= 0}<span class="lb-dv-plan">Plan set<br />{hm(minuteOfIsoOn(snapshotAt, meridian.today))}</span>{/if}
          </div>
          {#each models as m (m.date)}
            <DayHeader model={m} {lens} money={meridian.life?.money ?? null} type={meridian.dayTypeOn(m.date)} projected={projected(m)}
              active={mode === 'day'} onreflow={openReflow} onopen={openDay} />
          {/each}
          {#if anyStrip}
            <div class="lb-dv-allday">All day</div>
            {#each strips as s, i (dates[i])}
              <div class="lb-dv-strip" class:lb-dv-strip-today={dates[i] === meridian.today}>
                {#each s.slice(0, mode === 'day' ? 4 : 1) as it (it.id)}
                  <button type="button" class="lb-dv-ad lb-a-{it.area}" class:lb-sel={meridian.selection === it.id} data-item-id={it.id} onclick={() => select(it.id)}
                    title={it.title}><i aria-hidden="true"></i>{it.title}</button>
                {/each}
                {#if s.length > (mode === 'day' ? 4 : 1)}<span class="lb-dv-more">+{s.length - (mode === 'day' ? 4 : 1)}</span>{/if}
              </div>
            {/each}
          {/if}
        </div>
      {/if}

      <div class="lb-dv-body" style="grid-template-columns:{cols};height:{gridH}px">
        <Gutter from={range.from} to={range.to} {pxPerMin} {curve} nowMin={todayIdx >= 0 ? nowMin : null} phone={mode === 'phone'}
          wake={meridian.prefs.wakeMin} sleep={meridian.prefs.sleepMin} strip={mode !== 'day'} />
        {#each models as m, i (m.date)}
          <DayColumn date={m.date} model={m} blocks={drawn(m, i)} from={range.from} to={range.to} {pxPerMin} {mode} lens={colLens}
            selection={meridian.selection} {nowMin} sleep={sleepFor()} plan={show === 'plan' ? (meridian.snapshotOn(m.date)?.items ?? []) : []}
            showGaps={show !== 'plan' && !empty} showBrackets={show === 'both'} moneyPins={moneyPinsFor(m)} focusSpans={focusFor(m.date)}
            landing={landingOn(m.date)} {heldId} reflowMoves={draft ? allMoves(draft.result).filter((x) => x.from.date === m.date) : []}
            reflowArrivals={draft ? allMoves(draft.result).filter((x) => x.to.date === m.date) : []} spillNote={spillNotes.get(m.date) ?? null} {freshId}
            curve={mode === 'day' ? curve : null} dropSpec={spec(m)} resizeTip={resizeTipFor(m.date)} {canDrag} onselect={select} {onresize}
            ongap={(g, el) => (gapPop = { date: m.date, gap: g, el })} onpins={(ids, el) => (pinPop = { ids, el })} />
        {/each}
      </div>
    </div>

    {#if empty && meridian.ready}
      <div class="lb-dv-empty" role="note">
        <p class="lb-dv-et">Nothing on this sheet yet.</p>
        <p class="lb-dv-es">Type to add, like “call Mum sat 6pm 20m”.</p>
        <div class="lb-dv-ea">
          <LbButton key="N" onclick={() => meridian.openCommand('add')}>Add</LbButton>
          {#if !meridian.sampleLoaded}<LbButton variant="quiet" onclick={() => meridian.loadSample()}>Try with a sample week</LbButton>{/if}
        </div>
      </div>
    {/if}
  </div>
</div>

<LbPopover open={!!gapPop} anchor={gapPop?.el} onclose={() => (gapPop = null)} label="Shelf items that fit this gap" width={300}>
  {#if gapPop}
    <div class="lb-gp">
      <p class="lb-gp-t">{gapLabel(gapPop.gap.min)}<span>{' '}· {fmtRange(gapPop.gap.start, gapPop.gap.end, true)}</span></p>
      {#if gapFits.length}
        <p class="lb-gp-s">Fits here, best energy match first</p>
        {#each gapFits as f (f.row.id)}
          <button type="button" class="lb-row lb-gp-r lb-a-{f.row.area}" onclick={() => placeInGap(f.row.id, f.dur)}>
            <i class="lb-gp-sq" aria-hidden="true"></i><span class="lb-gp-n">{f.row.title}</span><span class="lb-gp-d">{fmtDur(f.dur)}</span>
          </button>
        {/each}
      {:else}
        <p class="lb-gp-s">Nothing on the Shelf fits {gapLabel(gapPop.gap.min).replace(' free', '')}.</p>
        <button type="button" class="lb-row" onclick={() => { gapPop = null; meridian.openCommand('add'); }}>Add something<LbKey keys="N" /></button>
      {/if}
    </div>
  {/if}
</LbPopover>

<LbPopover open={!!pinPop} anchor={pinPop?.el} onclose={() => (pinPop = null)} label="Short items" width={280}>
  {#if pinPop}
    {#each pinPop.ids as id (id)}
      {@const it = meridian.item(id)}
      {#if it}
        <button type="button" class="lb-row lb-a-{it.area}" onclick={() => { pinPop = null; select(id); }}>
          <i class="lb-gp-sq" aria-hidden="true"></i><span class="lb-gp-n">{it.start !== null ? hm(it.start) : ''} {it.title}</span>
          {#if it.start !== null && it.end !== null && it.end > it.start}<span class="lb-gp-d">{fmtDur(it.end - it.start)}</span>{/if}
        </button>
      {/if}
    {/each}
  {/if}
</LbPopover>

<style>
  /* Day / Days inside the Line's L1 frame (GLASS.md §9.7): the grid is clear glass; the sticky day-header row is the
     one bar-glass layer per scroller (blur-2), so blocks scrolling under it frost rather than collide. */
  .lb-dv { position: relative; display: flex; height: 100%; min-height: 0; min-width: 0; }
  .lb-dv-main { position: relative; display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
  .lb-dv-rail {
    flex: none; width: 220px; box-sizing: border-box; overflow: auto; padding: 10px 8px 12px 10px;
    border-right: 1px solid var(--lb-rule-2); background: transparent;
  }
  .lb-dv-scroll { position: relative; flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }
  .lb-dv-head {
    position: sticky; top: 0; z-index: 10; display: grid;
    background: var(--lb-gloss), var(--lb-glass-bar); -webkit-backdrop-filter: var(--lb-blur-2); backdrop-filter: var(--lb-blur-2);
    box-shadow: var(--lb-hi-soft), inset 0 -1px 0 var(--lb-edge-2), var(--lb-sh-1);
  }
  .lb-dv-corner {
    display: flex; flex-direction: column; gap: 2px; padding: 10px 6px 0 10px; box-sizing: border-box; height: 88px;
    font: 500 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3);
  }
  .lb-dv-rel { color: var(--lb-relief-ink); font-weight: 600; }
  .lb-dv-plan { margin-top: auto; padding-bottom: 9px; color: var(--lb-course); font-weight: 650; white-space: nowrap; }
  .lb-dv-allday { box-sizing: border-box; height: 26px; padding: 7px 0 0 10px; border-top: 1px solid var(--lb-rule-2); font: 500 11px/1.25 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-dv-strip { display: flex; align-items: center; gap: 4px; min-width: 0; height: 26px; padding: 0 6px; box-sizing: border-box; border-top: 1px solid var(--lb-rule-2); border-left: 1px solid var(--lb-rule-2); }
  .lb-dv-strip-today { background: var(--lb-accent-t); }
  .lb-dv-ad:hover { transform: translateY(var(--lb-lift)); }
  .lb-dv-ad {
    display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; height: 19px; margin: 0; padding: 0 8px 0 6px; box-sizing: border-box;
    border: 0; border-radius: var(--lb-r-pill); background: var(--lb-gloss), var(--at); box-shadow: inset 0 0 0 1px var(--ae), 0 3px 10px -6px var(--ag);
    font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer;
    transition: background-color var(--lb-d-hover) var(--lb-ease), transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-dv-ad i { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--a); box-shadow: 0 0 4px var(--ag); }
  .lb-dv-ad:hover { background: var(--ap); }
  .lb-dv-ad:active { transform: scale(var(--lb-press)); }
  .lb-dv-ad.lb-sel { outline: 2px solid var(--lb-focus); outline-offset: 1px; }
  .lb-dv-more { flex: none; font: 500 11px/1 var(--lb-f-ui); color: var(--lb-ink-3); }
  .lb-dv-body { position: relative; display: grid; }
  .lb-dv-nomoney {
    flex: none; margin: 8px 12px 0; padding: 6px 12px; border-radius: var(--lb-r-md); background: var(--lb-fill-1); box-shadow: inset 0 0 0 1px var(--lb-edge-2);
    font: 500 11.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-2);
  }
  .lb-dv-nomoney a { color: var(--lb-accent-ink); text-decoration: underline 1px transparent; text-underline-offset: 2px; }
  .lb-dv-nomoney a:hover { text-decoration-color: currentColor; }
  @media (max-width: 767px) { .lb-dv-nomoney { margin: 6px 10px 0; padding: 8px 12px; font-size: 12px; } }

  /* phone */
  .lb-dv-phone .lb-dv-body { padding-bottom: 0; }
  .lb-dv-phone .lb-dv-scroll { padding-bottom: 212px; }
  .lb-dv-cap {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px; padding: 4px 10px 4px 14px; box-sizing: border-box;
    border-bottom: 1px solid var(--lb-rule-2);
  }
  .lb-dv-capt { display: inline-flex; align-items: center; flex-wrap: wrap; font: 600 13.5px/1.3 var(--lb-f-ui); color: var(--lb-ink); min-width: 0; font-variant-numeric: tabular-nums; }
  .lb-dv-free { color: var(--lb-ink-2); font-weight: 400; }
  .lb-dv-over { color: var(--lb-course); font-weight: 650; }
  .lb-dv-rf {
    position: relative; isolation: isolate; min-height: 44px; margin: 0 0 0 6px; padding: 0 12px; border: 0; border-radius: var(--lb-r-pill); background: none; box-shadow: none;
    color: var(--lb-course); font: 600 13.5px/1 var(--lb-f-ui); cursor: pointer; transition: transform var(--lb-d-snap) var(--lb-ease);
  }
  .lb-dv-rf::before { content: ''; position: absolute; left: 0; right: 0; top: 6px; bottom: 6px; z-index: -1; border-radius: var(--lb-r-pill); background: var(--lb-course-t); }
  .lb-dv-rf:active { transform: scale(var(--lb-press)); }

  /* empty state (§5.28): a floating glass card in the grid centre */
  .lb-dv-empty {
    position: absolute; left: 50%; top: 50%; z-index: 11; transform: translate(-50%, -50%); width: min(380px, calc(100% - 32px)); box-sizing: border-box;
    padding: 22px 24px; border-radius: var(--lb-r-xl); text-align: left;
    background: var(--lb-gloss), var(--lb-glass-3); -webkit-backdrop-filter: var(--lb-blur-3); backdrop-filter: var(--lb-blur-3);
    box-shadow: var(--lb-sh-glass-3);
    animation: lb-dv-empty-in var(--lb-d-sheet) var(--lb-ease-spring) both;
  }
  @keyframes lb-dv-empty-in { from { opacity: 0; transform: translate(-50%, calc(-50% + 6px)) scale(.98); } to { opacity: 1; transform: translate(-50%, -50%); } }
  .lb-dv-day .lb-dv-empty, .lb-dv-days .lb-dv-empty { left: calc(50% + 29px); }
  .lb-dv-et { font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-dv-es { margin-top: 4px; font: 400 13px/1.4 var(--lb-f-ui); color: var(--lb-ink-2); }
  .lb-dv-ea { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }

  /* gap / pins popovers */
  .lb-gp-t { padding: 2px 14px 4px; font: 650 var(--lb-t-title) var(--lb-f-ui); letter-spacing: var(--lb-track-title); color: var(--lb-ink); }
  .lb-gp-t span { font: 400 12.5px/1.3 var(--lb-f-ui); letter-spacing: 0; color: var(--lb-ink-2); }
  .lb-gp-s { margin: 0 14px 6px; padding: 0 0 8px; font: 500 11.5px/1.3 var(--lb-f-ui); color: var(--lb-ink-3); border-bottom: 1px solid var(--lb-rule-2); }
  .lb-gp-sq { flex: none; width: 12px; height: 12px; box-sizing: border-box; border-radius: var(--lb-r-xs); background: var(--ap, var(--lb-fill-2)); box-shadow: inset 0 0 0 1px var(--ae, var(--lb-edge-3)); }
  .lb-gp-n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lb-gp-d { flex: none; color: var(--lb-ink-2); font-weight: 500; }
  @media (max-width: 767px) { .lb-gp-s { font-size: 12px; } }
</style>
