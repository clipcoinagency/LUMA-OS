<script lang="ts">
  // Time gutter (DESIGN §5.10, §5.11, §6.3): hour labels centred on the hour, quarter ticks (4px, 8px on the hour),
  // the learned energy as a stepped relief strip down the right side (level → width), and the now label + fix mark
  // on the right edge. The phone variant is 44 wide with a 10px strip and "peak" / "dip" labels.
  import { energySteps, peakAndDip, type Curve } from '../../logic/energy';
  import { hm } from '../../logic/time';

  let { from, to, pxPerMin, curve, nowMin = null, phone = false, wake, sleep, strip = true }: {
    from: number;
    to: number;
    pxPerMin: number;
    curve: Curve;
    /** shown when today is in view */
    nowMin?: number | null;
    phone?: boolean;
    wake: number;
    sleep: number;
    /** draw the relief strip (the Day zoom draws a band in the column instead) */
    strip?: boolean;
  } = $props();

  const W = $derived(phone ? 44 : 58);
  const SW = $derived(phone ? 10 : 12);
  const H = $derived((to - from) * pxPerMin);
  const y = (m: number) => (m - from) * pxPerMin;
  const hours = $derived(Array.from({ length: Math.floor((to - from) / 60) + 1 }, (_, k) => from + k * 60));
  const quarters = $derived(Array.from({ length: Math.floor((to - from) / 15) + 1 }, (_, k) => from + k * 15));
  const steps = $derived(energySteps(curve, from, to));
  const pd = $derived(peakAndDip(curve, Math.max(from, wake), Math.min(to, sleep)));
  // phone: an hour label never sits under the peak / dip label
  const pkMins = $derived(phone && strip ? [(pd.peak.start + pd.peak.end) / 2, ...(pd.dip ? [(pd.dip.start + pd.dip.end) / 2] : [])] : []);
  const clearOfPk = (h: number) => !pkMins.some((m) => Math.abs(y(h) - y(m)) < 12);
  const wOf = (lv: number) => 2 + ((lv - 1) / 4) * (SW - 2);
  // the strip hugs the gutter's right rule (phone: right of the hour labels)
  const sx = $derived(phone ? W - SW : W - SW - 1);
</script>

<div class="lb-gut" class:lb-gut-ph={phone} style="width:{W}px;height:{H}px" aria-hidden="true">
  <svg width={W} height={H} class="lb-gut-svg">
    {#if strip}
      {#each steps as s (s.start)}
        <rect x={sx + SW - wOf(s.level)} y={y(s.start)} width={wOf(s.level)} height={(s.end - s.start) * pxPerMin} style="fill:var(--lb-relief-{s.level})" />
      {/each}
      <!-- 1px relief edge along the stepped outline -->
      <path d={steps.map((s, i) => `${i ? 'L' : 'M'}${sx + SW - wOf(s.level)},${y(s.start)} L${sx + SW - wOf(s.level)},${y(s.end)}`).join(' ')} style="fill:none;stroke:var(--lb-relief-edge);stroke-width:1" />
    {/if}
    {#each quarters as q (q)}
      {@const hr = q % 60 === 0}
      <line x1={phone ? sx - (hr ? 8 : 4) : sx - 2 - (hr ? 8 : 4)} x2={phone ? sx : sx - 2} y1={y(q) + 0.5} y2={y(q) + 0.5} style="stroke:var({hr ? '--lb-ink-4' : '--lb-edge-3'});stroke-width:1;stroke-linecap:round" />
    {/each}
  </svg>
  {#each hours as h (h)}
    {#if h > from && h < to && (nowMin === null || Math.abs(h - nowMin) > 12) && clearOfPk(h)}
      <span class="lb-hr" style="top:{y(h)}px">{String(Math.floor(h / 60)).padStart(2, '0')}</span>
    {/if}
  {/each}
  {#if phone && strip}
    <span class="lb-pk" style="top:{y((pd.peak.start + pd.peak.end) / 2)}px">peak</span>
    {#if pd.dip}<span class="lb-pk" style="top:{y((pd.dip.start + pd.dip.end) / 2)}px">dip</span>{/if}
  {/if}
  {#if nowMin !== null && nowMin >= from && nowMin <= to}
    <!-- course = now -->
    <span class="lb-nowt" style="top:{y(nowMin)}px">{hm(nowMin)}</span>
    <i class="lb-fix" style="top:{y(nowMin)}px"></i>
  {/if}
</div>

<style>
  /* The time gutter on the Line's glass: clear, a hairline on the right, calm hour figures. Now is a course pill with
     the course dot (ringed in course tint) on the gutter's edge (GLASS.md §6 now needle). */
  .lb-gut { position: relative; flex: none; box-sizing: border-box; border-right: 1px solid var(--lb-rule-2); background: transparent; }
  .lb-gut-svg { position: absolute; left: 0; top: 0; display: block; overflow: visible; }
  .lb-hr { position: absolute; left: 10px; transform: translateY(-50%); font: 500 var(--lb-t-meta) var(--lb-f-ui); color: var(--lb-ink-3); letter-spacing: .01em; }
  .lb-gut-ph .lb-hr { left: 8px; font-size: 12px; }
  .lb-pk {
    position: absolute; right: 12px; transform: translateY(-50%); padding: 1px 5px; border-radius: var(--lb-r-pill);
    background: var(--lb-relief-2); font: 600 11px/1.2 var(--lb-f-ui); color: var(--lb-relief-ink);
  }
  .lb-nowt {
    position: absolute; left: 3px; z-index: 7; transform: translateY(-50%); height: 18px; padding: 0 6px; box-sizing: border-box; border-radius: var(--lb-r-pill);
    background: var(--lb-course); color: var(--lb-on-ink); font: 650 var(--lb-t-meta) var(--lb-f-ui); line-height: 18px;
    box-shadow: 0 3px 10px -3px var(--lb-course-glow); transition: top var(--lb-d-needle) var(--lb-ease-spring);
  }
  .lb-gut-ph .lb-nowt { left: 2px; padding: 0 4px; font-size: 11px; }
  .lb-fix {
    position: absolute; right: -5px; z-index: 7; width: 10px; height: 10px; margin-top: -5px; box-sizing: border-box; border-radius: 50%;
    background: var(--lb-course); box-shadow: 0 0 0 4px var(--lb-course-t), 0 0 8px var(--lb-course-glow); transition: top var(--lb-d-needle) var(--lb-ease-spring);
  }
</style>
