// Meridian drag-and-drop contract (src/features/labs/dnd.svelte.ts): targets, hover hints, drop, cancel, snapping.
// Runs in node: a tiny EventTarget stands in for `window`, and drop targets are plain objects with a rect.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { DragPayload, DropHint, DropTargetSpec } from '../../src/features/labs/dnd.svelte';

const g = globalThis as unknown as { window?: EventTarget };
beforeAll(() => { if (!g.window) g.window = new EventTarget(); });

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
const el = (r: DOMRect) => ({ getBoundingClientRect: () => r }) as unknown as HTMLElement;
const shelfCard: DragPayload = { kind: 'shelf', shelfId: 'sh1', title: 'Return parcel', area: 'home', durationMin: 20 };

async function load() {
  const m = await import('../../src/features/labs/dnd.svelte');
  return m;
}

describe('labs drag and drop', { timeout: 60_000 }, () => {
  afterEach(async () => { (await load()).labsDnd.cancel(); });

  it('snaps a pointer y in a time column to the 15-minute grid, keeping the grab offset', async () => {
    const { minuteAtY } = await load();
    const r = rect(0, 100, 150, 960);                       // column top at y=100, origin 06:00, 1 px per minute
    expect(minuteAtY(100, r, 360, 1)).toBe(360);
    expect(minuteAtY(100 + 7, r, 360, 1)).toBe(360);         // 06:07 → 06:00
    expect(minuteAtY(100 + 8, r, 360, 1)).toBe(375);         // 06:08 → 06:15
    expect(minuteAtY(100 + 120, r, 360, 2)).toBe(420);       // 2 px per minute: 60 min in → 07:00
    expect(minuteAtY(100 + 60, r, 360, 1, 30)).toBe(390);    // grabbed 30 min into the block
  });

  it('asks the target under the pointer for a hint, and drops there', async () => {
    const { labsDnd } = await load();
    const drops: DropHint[] = [];
    const left = rect(0, 0, 100, 500), right = rect(100, 0, 100, 500);
    const spec = (id: string, date: string): DropTargetSpec => ({
      id, hover: (_p, _x, y, r) => ({ kind: 'time', date, start: 360 + Math.round((y - r.top) / 15) * 15, end: 380 }), drop: (_p, h) => { drops.push(h); },
    });
    const off1 = labsDnd.registerTarget(el(left), spec('d1', '2026-12-15'));
    const off2 = labsDnd.registerTarget(el(right), spec('d2', '2026-12-16'));
    labsDnd.begin(shelfCard, 50, 30);
    expect(labsDnd.active).toEqual(shelfCard);
    expect(labsDnd.overId).toBe('d1');
    expect(labsDnd.hint).toMatchObject({ kind: 'time', date: '2026-12-15', start: 390 });
    labsDnd.move(150, 60);
    expect(labsDnd.overId).toBe('d2');
    await labsDnd.finish(150, 60);
    expect(drops).toEqual([{ kind: 'time', date: '2026-12-16', start: 420, end: 380 }]);
    expect(labsDnd.active).toBeNull();
    off1(); off2();
  });

  it('respects accepts(), reports no hint outside every target, and cancel drops nothing', async () => {
    const { labsDnd } = await load();
    let dropped = 0, left = 0;
    const off = labsDnd.registerTarget(el(rect(0, 0, 100, 100)), {
      id: 'shelf', accepts: (p) => p.kind === 'item', hover: () => ({ kind: 'shelf' }), drop: () => { dropped++; }, leave: () => { left++; },
    });
    labsDnd.begin(shelfCard, 10, 10);
    expect(labsDnd.overId).toBeNull();                       // a Shelf card can't be dropped back on the Shelf target
    labsDnd.cancel();
    const block: DragPayload = { kind: 'item', itemId: 'task:t1', title: 'Deep work', area: 'work', durationMin: 60, grabOffsetMin: 0, from: { date: '2026-12-15', start: 540, end: 600 } };
    labsDnd.begin(block, 10, 10);
    expect(labsDnd.hint).toEqual({ kind: 'shelf' });
    labsDnd.move(500, 500);
    expect(labsDnd.hint).toBeNull();
    expect(left).toBe(1);                                    // leave() when the pointer goes off the target
    labsDnd.cancel();
    expect(dropped).toBe(0);
    expect(labsDnd.active).toBeNull();
    off();
  });

  it('a target that unregisters stops receiving drops', async () => {
    const { labsDnd } = await load();
    let dropped = 0;
    const off = labsDnd.registerTarget(el(rect(0, 0, 100, 100)), { id: 'x', hover: () => ({ kind: 'shelf' }), drop: () => { dropped++; } });
    off();
    labsDnd.begin(shelfCard, 10, 10);
    await labsDnd.finish(10, 10);
    expect(dropped).toBe(0);
  });
});
