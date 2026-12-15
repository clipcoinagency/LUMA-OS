// The Meridian store (src/features/labs/data/store.svelte.ts) end to end over fake-indexeddb: the API the page
// builders use (CONTRACTS.md §Store) — sample week, Shelf, placing on the Line, plan snapshot, reflow + undo, timer,
// rhythm, clear. Life OS is read for real (empty "lifeos" database) and written only through the two allowed writers.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, today as todayKey } from '../../src/lib/util/dates';

const g = globalThis as unknown as { window?: EventTarget; location?: { hash: string } };
beforeAll(() => {
  if (!g.window) g.window = new EventTarget();
  if (!g.location) g.location = { hash: '#/labs' };
});

async function fresh() {
  const { MeridianStore } = await import('../../src/features/labs/data/store.svelte');
  const { clearAllLabs } = await import('../../src/features/labs/data/db');
  await clearAllLabs();
  const s = new MeridianStore();
  await s.ensureRange(addDays(todayKey(), -7), addDays(todayKey(), 14));
  return s;
}

describe('labs store', { timeout: 60_000 }, () => {
  afterAll(async () => { (await import('../../src/features/labs/data/db')).closeLabsDB(); });

  it('starts blank and offers the sample week; the sample is labelled and clears in one go', async () => {
    const s = await fresh();
    expect(s.life).not.toBeNull();
    expect(s.offerSample).toBe(true);
    await s.loadSample();
    expect(s.sampleLoaded).toBe(true);
    expect(s.offerSample).toBe(false);
    const today = s.day(s.today);
    expect(today.blocks.length).toBeGreaterThan(3);
    expect(today.blocks.every((b) => b.item.sample)).toBe(true);
    expect(s.shelf.length).toBeGreaterThan(0);
    await s.clearSample();
    expect(s.sampleLoaded).toBe(false);
    expect(s.placements).toEqual([]);
    expect(s.shelf).toEqual([]);
  });

  it('files a Shelf line, places it on the Line, and sends it back', async () => {
    const s = await fresh();
    const item = await s.addShelf('return parcel 20m #home');
    expect(item).toMatchObject({ title: 'return parcel', area: 'home', durationMin: 20 });
    expect(s.shelf.map((x) => x.id)).toEqual([item!.id]);
    const date = addDays(s.today, 1);
    expect(await s.place(item!, date, 17 * 60, 17 * 60 + 20)).toBe(true);
    const placed = s.itemsOn(date).find((i) => i.sourceId === item!.id)!;
    expect(placed).toMatchObject({ sourceKind: 'shelf', start: 1020, end: 1040, movable: true });
    expect(s.day(date).capacity.plannedMin).toBe(20);
    await s.unschedule(placed);
    expect(s.itemsOn(date)).toEqual([]);
    expect(s.shelf.length).toBe(1);
    await s.dropShelf(item!.id);
    expect(s.shelf).toEqual([]);
  });

  it('freezes the plan, then reflows flexible items later and undoes it', async () => {
    const s = await fresh();
    const d = addDays(s.today, 2);                       // a future day: reflow from the wake time
    const a = (await s.addShelf('a 60m'))!, b = (await s.addShelf('b 60m'))!;
    await s.place(a, d, 9 * 60, 10 * 60);
    await s.place(b, d, 9 * 60 + 30, 10 * 60 + 30);       // overlaps a: reflow pushes it after a
    await s.commitPlan(d);
    expect(s.snapshotOn(d)?.items.length).toBe(2);
    const r = s.reflowPreview(d);
    expect(r.moves.length).toBeGreaterThan(0);
    await s.applyReflow(r);
    const starts = s.day(d).blocks.map((x) => x.start);
    expect(starts[1]).toBeGreaterThanOrEqual(s.day(d).blocks[0]!.end);
    await s.undoReflow();
    expect(s.day(d).blocks.map((x) => x.start).sort()).toEqual([540, 570]);
  });

  it('runs one timer at a time and records rhythm in Meridian only', async () => {
    const s = await fresh();
    await s.startTimer({ itemId: null, title: 'Reading', area: 'mind' });
    await s.startTimer({ itemId: null, title: 'Writing', area: 'work' });
    expect(s.timers.filter((t) => t.endedAt === null).map((t) => t.title)).toEqual(['Writing']);
    await s.stopTimer();
    expect(s.runningTimer).toBeNull();
    await s.tapEnergy(4, 600);
    await s.setStatus('low');
    expect(s.rhythmOn(s.today)?.energy).toEqual([{ at: 600, level: 4 }]);
    expect(s.statusOn(addDays(s.today, 1)).status).toBe('low');
    expect(s.day(s.today).capacity.reason).toBe('low');
  });

  it('adds a Life OS task only through the task writer, and ticks it done', async () => {
    const s = await fresh();
    const { parseLine } = await import('../../src/features/labs/logic/parse');
    const id = await s.addTask(parseLine('call the bank tomorrow at 9 for 15m', { today: s.today }));
    const it = s.item(`task:${id}`)!;
    expect(it).toMatchObject({ title: 'call the bank', date: addDays(s.today, 1), start: 540, end: 555, done: false });
    await s.toggleDone(it);
    expect(s.item(`task:${id}`)?.done).toBe(true);
  });

  it('Close keeps what carrying changed, and Reopen puts it all back (no Shelf copies, no skipped flags)', async () => {
    const s = await fresh();
    await s.loadSample();
    const d = s.today;
    const before = { shelf: s.shelfItems.length, skipped: s.placements.filter((p) => p.skipped).length };
    const it = s.day(d).blocks.find((b) => b.item.area !== 'buffer')!.item;
    const carried = await s.closeDay(d, 'a line', async () => {
      await s.addShelf(it.title, { title: it.title, group: 'carried', sample: true, from: it.id });
      await s.setSkipped(it, true);
      return 1;
    });
    expect(carried).toBe(1);
    expect(s.rhythmOn(d)?.closedAt).toBeTruthy();
    expect(s.shelfItems.length).toBe(before.shelf + 1);
    expect(s.item(it.id)?.skipped).toBe(true);
    await s.reopenDay(d);
    expect(s.rhythmOn(d)?.closedAt).toBeNull();
    expect(s.rhythmOn(d)?.note).toBe('a line');
    expect(s.shelfItems.length).toBe(before.shelf);
    expect(s.placements.filter((p) => p.skipped).length).toBe(before.skipped);
    expect(s.item(it.id)?.skipped).toBeFalsy();
  });

  it('makes Saturday and Sunday Rest days (5h) unless the day is set otherwise', async () => {
    const s = await fresh();
    let sat = s.today;
    while (new Date(sat + 'T12:00:00').getDay() !== 6) sat = addDays(sat, 1);
    expect(s.dayTypeOn(sat)?.name).toBe('Rest day');
    expect(s.capacityBaseOn(sat)).toBe(300);
    await s.setDayType(sat, 'standard');
    expect(s.dayTypeOn(sat)).toBeNull();
    expect(s.capacityBaseOn(sat)).toBe(s.prefs.defaultCapacityMin);
  });

  it('writes the headline from templates, and reads Proof habits and Echoes from history', async () => {
    const s = await fresh();
    expect(s.headlineOn(s.today).template).toBe('blank');
    await s.loadSample();
    const h = s.headlineOn(s.today);
    expect(h.template).not.toBe('blank');
    expect(h.lead.length).toBeGreaterThan(3);
    expect(await s.proof()).toEqual([]);                   // no Life OS history: no rows (never "0 / 30")
    // no Life OS history: only the two sample Echoes, each labelled sample
    const ech = await s.echoes();
    expect(ech).toHaveLength(2);
    expect(ech.every((e) => e.sample)).toBe(true);
    expect(s.shelfAll().length).toBe(s.shelf.length);
  });

  it('exports and clears everything Meridian holds (Life OS untouched)', async () => {
    const s = await fresh();
    await s.addShelf('one thing');
    await s.setPrefs({ daysCount: 5 });
    const json = JSON.parse(await s.exportJson());
    expect(json.app).toBe('meridian');
    expect(json.stores.shelf.length).toBe(1);
    expect(json.stores.prefs[0].daysCount).toBe(5);
    await s.clearAll();
    expect(s.shelf).toEqual([]);
    expect(s.prefs.daysCount).toBe(7);
  });
});
