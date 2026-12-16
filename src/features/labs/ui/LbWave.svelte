<script lang="ts">
  // Energy wave (GLASS.md §10.4): a soft glowing gradient wave instead of flat steps. Give it points with x and y in
  // 0..1 (y = 1 is peak energy); it draws a smooth monotone curve (it never overshoots the data) filled with the warm
  // --lb-wave-* gradient, with a glowing crest line that draws itself in on mount (--lb-d-print; instant under reduced
  // motion). It fills its box (width 100%, height from the parent or `height`), so overlay it on a strip and place
  // labels yourself. Decorative by default (aria-hidden); pass `label` to make it an image with a name.
  let { points, height, line = true, label }: {
    /** [x, y] pairs, both 0..1, x ascending */
    points: [number, number][];
    /** px; default 100% of the parent */
    height?: number;
    /** draw the glowing crest line */
    line?: boolean;
    label?: string;
  } = $props();
  const uid = $props.id();
  const W = 1000, H = 100, PAD = 6;

  // Fritsch–Carlson monotone cubic → SVG cubic Béziers
  const crest = $derived.by(() => {
    const pts = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)).map(([x, y]) => [x * W, PAD + (1 - Math.max(0, Math.min(1, y))) * (H - PAD * 2)] as [number, number]);
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M 0 ${pts[0]![1]} L ${W} ${pts[0]![1]}`;
    const n = pts.length, dx: number[] = [], m: number[] = [], t: number[] = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1]![0] - pts[i]![0] || 1e-6; m[i] = (pts[i + 1]![1] - pts[i]![1]) / dx[i]!; }
    t[0] = m[0]!; t[n - 1] = m[n - 2]!;
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i]! / m[i]!, b = t[i + 1]! / m[i]!, s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]!; t[i + 1] = k * b * m[i]!; }
    }
    let d = `M ${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(2)}`;
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, h = dx[i]! / 3;
      d += ` C ${(x0 + h).toFixed(1)} ${(y0 + t[i]! * h).toFixed(2)} ${(x1 - h).toFixed(1)} ${(y1 - t[i + 1]! * h).toFixed(2)} ${x1.toFixed(1)} ${y1.toFixed(2)}`;
    }
    return d;
  });
  const area = $derived.by(() => {
    if (!crest) return '';
    const first = points[0]?.[0] ?? 0, last = points[points.length - 1]?.[0] ?? 1;
    return `${crest} L ${(points.length === 1 ? W : last * W).toFixed(1)} ${H} L ${(points.length === 1 ? 0 : first * W).toFixed(1)} ${H} Z`;
  });
</script>

<svg class="lb-wave" viewBox="0 0 {W} {H}" preserveAspectRatio="none" style={height ? `height:${height}px` : undefined}
  role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'} focusable="false">
  <defs>
    <linearGradient id="{uid}-f" x1="0" y1="0" x2="0" y2="1"><stop class="lb-w1" offset="0" /><stop class="lb-w2" offset=".32" /><stop class="lb-w3" offset=".7" /></linearGradient>
  </defs>
  {#if area}<path class="lb-area" d={area} style="fill:url(#{uid}-f)" />{/if}
  {#if line && crest}<path class="lb-crest" d={crest} pathLength="1" />{/if}
</svg>

<style>
  .lb-wave { display: block; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .lb-w1 { stop-color: var(--lb-wave-1); }
  .lb-w2 { stop-color: var(--lb-wave-2); }
  .lb-w3 { stop-color: var(--lb-wave-3); }
  .lb-area { animation: lb-wave-fade var(--lb-d-print) var(--lb-ease-out) both; }
  .lb-crest {
    fill: none; stroke: var(--lb-wave-line); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke;
    filter: drop-shadow(0 0 3px var(--lb-wave-glow)) drop-shadow(0 0 9px var(--lb-wave-glow));
    /* dash and gap are twice the path: non-scaling-stroke dashes in screen space, where a stretched box makes the path
       longer than pathLength, so a 1:1 dash cut the crest short */
    stroke-dasharray: 2 2;
    animation: lb-wave-draw var(--lb-d-print) var(--lb-ease-out) both;
  }
  @keyframes lb-wave-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes lb-wave-draw { from { stroke-dashoffset: 2; } to { stroke-dashoffset: 0; } }
</style>
