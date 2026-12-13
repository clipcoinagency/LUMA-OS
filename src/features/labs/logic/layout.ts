// Day-column layout (§5.10–5.12): overlapping blocks share the column in lanes; anything shorter than a readable box
// becomes a pin; pin labels stack and collapse so text never collides.

export interface LayoutIn { id: string; start: number; end: number }
export interface LayoutOut {
  id: string;
  start: number;
  end: number;
  top: number;
  height: number;
  /** true when the rendered height is below `minBoxPx` → draw as a pin (§5.12) */
  pin: boolean;
  /** lane index and lane count within its overlap cluster (pins have lane 0 of 1: they span the column) */
  lane: number;
  lanes: number;
}

/** Lay out one day column. `origin` is the minute at the top of the grid, `pxPerMin` its scale. */
export function layoutColumn(items: LayoutIn[], opts: { origin: number; pxPerMin: number; minBoxPx?: number }): LayoutOut[] {
  const minBox = opts.minBoxPx ?? 22;
  const sorted = items.filter((x) => x.end > x.start).slice().sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id));
  const out: LayoutOut[] = [];
  const boxes: LayoutOut[] = [];
  for (const it of sorted) {
    const height = (it.end - it.start) * opts.pxPerMin;
    const o: LayoutOut = { id: it.id, start: it.start, end: it.end, top: (it.start - opts.origin) * opts.pxPerMin, height, pin: height < minBox, lane: 0, lanes: 1 };
    out.push(o);
    if (!o.pin) boxes.push(o);
  }
  // clusters of transitively-overlapping boxes, greedy lane assignment
  let cluster: LayoutOut[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const laneEnds: number[] = [];
    for (const b of cluster) {
      let lane = laneEnds.findIndex((e) => e <= b.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(b.end); } else laneEnds[lane] = b.end;
      b.lane = lane;
    }
    for (const b of cluster) b.lanes = Math.max(1, laneEnds.length);
    cluster = [];
  };
  for (const b of boxes) {
    if (b.start >= clusterEnd && cluster.length) flush();
    cluster.push(b);
    clusterEnd = cluster.length === 1 ? b.end : Math.max(clusterEnd, b.end);
  }
  if (cluster.length) flush();
  return out;
}

export interface PinLabel { ids: string[]; y: number; labelY: number; collapsed: boolean }

/** Pin labels (§5.12): pins closer than `gapPx` stack their labels downward; more than `maxGroup` pins within
 *  `windowPx` collapse into one "+N short items" pin. Input: pins with their y (px). */
export function stackPins(pins: { id: string; y: number }[], opts: { gapPx?: number; windowPx?: number; maxGroup?: number } = {}): PinLabel[] {
  const gap = opts.gapPx ?? 16, win = opts.windowPx ?? 48, maxG = opts.maxGroup ?? 3;
  const s = pins.slice().sort((a, b) => a.y - b.y);
  const out: PinLabel[] = [];
  let i = 0;
  while (i < s.length) {
    // collapse: more than maxG pins inside the window starting at this pin
    let j = i;
    while (j + 1 < s.length && s[j + 1]!.y - s[i]!.y <= win) j++;
    if (j - i + 1 > maxG) {
      out.push({ ids: s.slice(i, j + 1).map((p) => p.id), y: s[i]!.y, labelY: Math.max(s[i]!.y, (out[out.length - 1]?.labelY ?? -Infinity) + gap), collapsed: true });
      i = j + 1;
      continue;
    }
    const prev = out[out.length - 1];
    const labelY = prev && s[i]!.y - prev.labelY < gap ? prev.labelY + gap : s[i]!.y;
    out.push({ ids: [s[i]!.id], y: s[i]!.y, labelY, collapsed: false });
    i++;
  }
  return out;
}
