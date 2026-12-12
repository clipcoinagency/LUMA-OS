// Glass look: "Share your year" — the stained glass drawn as a 1200 × 630 card (PNG), handed to the system share sheet
// where there is one, otherwise saved as a file. Everything is drawn from the user's own data on this device.
import { dateOf, monthLength } from '../../lib/domain/year';
import type { DateKey } from '../../lib/util/dates';

export interface ShareCard { year: number; title: string; lines: string[]; color: (d: DateKey) => string | null }

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export function drawShareCard(card: ShareCard): HTMLCanvasElement {
  const W = 1200, H = 630, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'system-ui, sans-serif';
  c.fillStyle = '#f5f6f9'; c.fillRect(0, 0, W, H);
  const bloom = c.createRadialGradient(W * 0.7, -80, 20, W * 0.7, -80, 760);
  bloom.addColorStop(0, '#ffffff'); bloom.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = bloom; c.fillRect(0, 0, W, H);
  c.fillStyle = '#0e1530'; c.font = `700 44px ${font}`; c.fillText(card.title, 64, 96);
  c.fillStyle = '#39425e'; c.font = `500 22px ${font}`;
  card.lines.forEach((l, i) => c.fillText(l, 64, 140 + i * 32));
  // the window: lifted paper, then the panes
  const gx = 64, gy = 230, cell = 30, gap = 4, frameW = 31 * (cell + gap) + 36, frameH = 12 * 26 + 36;
  c.save(); c.shadowColor = 'rgba(14,21,48,.16)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
  rr(c, gx - 18, gy - 18, frameW, frameH, 26); c.fillStyle = 'rgba(255,255,255,.86)'; c.fill(); c.restore();
  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= monthLength(card.year, m); d++) {
      const x = gx + (d - 1) * (cell + gap), y = gy + (m - 1) * 26, col = card.color(dateOf(card.year, m, d));
      rr(c, x, y, cell, 22, 6);
      if (col) {
        const g = c.createLinearGradient(x, y, x, y + 22);
        g.addColorStop(0, col); g.addColorStop(1, col);
        c.fillStyle = g; c.fill();
        c.fillStyle = 'rgba(255,255,255,.35)'; rr(c, x + 2, y + 2, cell - 4, 7, 3.5); c.fill();
      } else { c.fillStyle = 'rgba(14,21,48,.05)'; c.fill(); }
    }
  }
  c.fillStyle = '#525c79'; c.font = `600 16px ${font}`; c.fillText('Life OS', W - 128, H - 36);
  return cv;
}

/** Share (or save) the card. Resolves to what happened, so the page can say so. */
export async function shareCard(card: ShareCard): Promise<'shared' | 'saved' | 'cancelled'> {
  return sharePng(drawShareCard(card), `life-os-${card.year}-stained-glass.png`, card.title);
}

/** Hand a drawn card to the system share sheet where there is one, otherwise save it as a PNG file. */
export async function sharePng(cv: HTMLCanvasElement, name: string, title: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  if (!blob) return 'cancelled';
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return 'shared'; } catch { return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}

// ---------------------------------------------------------------- Seal the day: the sealed crystal as a card
export interface SealCard { date: string; title: string; summary: string; line: string; mood: { label: string; color: string } | null; layers: { color: string; frac: number }[] }

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines = 3): number {
  const words = text.split(/\s+/).filter(Boolean);
  let cur = '', n = 0;
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (c.measureText(t).width > max && cur) {
      if (n === lines - 1) { c.fillText(`${cur}…`, x, y + n * lh); return n + 1; }
      c.fillText(cur, x, y + n * lh); n++; cur = w;
    } else cur = t;
  }
  if (cur) { c.fillText(cur, x, y + n * lh); n++; }
  return n;
}

/** A 1080 × 1350 card: the sealed prism with today's layers (real colours), the day's sentence and its one line. */
export function drawSealCard(card: SealCard): HTMLCanvasElement {
  const W = 1080, H = 1350, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'system-ui, sans-serif';
  c.fillStyle = '#f5f6f9'; c.fillRect(0, 0, W, H);
  const bloom = c.createRadialGradient(W * 0.5, 380, 20, W * 0.5, 380, 700);
  bloom.addColorStop(0, '#ffffff'); bloom.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = bloom; c.fillRect(0, 0, W, H);
  // the prism (150 × 268 units, as Crystal.svelte) drawn 2.2× about the centre
  const k = 2.2, ox = W / 2 - 75 * k, oy = 96;
  const path = (pts: number[][], close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(ox + x! * k, oy + y! * k) : c.moveTo(ox + x! * k, oy + y! * k))); if (close) c.closePath(); };
  const OUT = [[12, 74], [75, 4], [138, 74], [138, 248], [106, 258], [44, 258], [12, 248]];
  // a faint spectrum leaving the right facet
  c.save(); c.translate(ox + 120 * k, oy + 150 * k); c.rotate(0.28);
  const sp = c.createLinearGradient(0, -40, 0, 40);
  ['#ff5a7a', '#ffb347', '#ffe45c', '#5fe08f', '#4fb4ff', '#9b7bff'].forEach((s, i) => sp.addColorStop(i / 5, s));
  c.globalAlpha = 0.22; c.filter = 'blur(18px)'; c.fillStyle = sp; c.fillRect(0, -40, 620, 80); c.restore();
  c.save(); c.shadowColor = 'rgba(14,21,48,.18)'; c.shadowBlur = 50; c.shadowOffsetY = 30; path(OUT); c.fillStyle = 'rgba(255,255,255,.78)'; c.fill(); c.restore();
  c.save(); path([[20, 79], [75, 18], [130, 79], [130, 234], [104, 242], [46, 242], [20, 234]]); c.clip();
  let y = 242;
  for (const l of card.layers) {
    const h = (242 - 84) * Math.max(0, l.frac);
    c.fillStyle = l.color; c.fillRect(ox, oy + (y - h) * k, 150 * k, h * k + 1);
    c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(ox, oy + (y - h) * k, 150 * k, 2);
    y -= h;
  }
  const lit = c.createLinearGradient(ox, 0, ox + 150 * k, 0);
  lit.addColorStop(0, 'rgba(255,255,255,.4)'); lit.addColorStop(0.35, 'rgba(255,255,255,.05)'); lit.addColorStop(1, 'rgba(13,20,48,.18)');
  c.fillStyle = lit; c.fillRect(ox, oy, 150 * k, 268 * k);
  c.restore();
  // the closed cap and the rims
  path([[12, 74], [75, 4], [138, 74], [106, 86], [44, 86]]); c.fillStyle = 'rgba(238,242,250,.94)'; c.fill();
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(13,20,48,.22)'; c.lineWidth = 2; path(OUT); c.stroke();
  c.strokeStyle = '#fff'; c.lineWidth = 3;
  path([[12, 248], [12, 74], [75, 4], [138, 74]], false); c.stroke();
  path([[12, 74], [44, 86], [106, 86], [138, 74]], false); c.stroke();
  // the words
  c.textAlign = 'center';
  c.fillStyle = '#525c79'; c.font = `600 30px ${font}`; c.fillText(card.date, W / 2, 790);
  c.fillStyle = '#0e1530'; c.font = `700 92px ${font}`; c.fillText(card.title, W / 2, 890);
  c.fillStyle = '#39425e'; c.font = `500 34px ${font}`;
  let n = wrap(c, card.summary, W / 2, 960, 860, 46, 2);
  if (card.line) { c.fillStyle = '#0e1530'; c.font = `italic 400 38px ${font}`; n += wrap(c, `“${card.line}”`, W / 2, 960 + n * 46 + 40, 860, 50, 3); }
  if (card.mood) {
    const my = Math.min(H - 150, 960 + n * 48 + 90), mx = W / 2 - 60;
    const g = c.createRadialGradient(mx - 6, my - 6, 2, mx, my, 20);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, card.mood.color); g.addColorStop(1, card.mood.color);
    c.fillStyle = g; c.beginPath(); c.arc(mx, my, 18, 0, Math.PI * 2); c.fill();
    c.textAlign = 'left'; c.fillStyle = '#39425e'; c.font = `600 32px ${font}`; c.fillText(card.mood.label, mx + 30, my + 11); c.textAlign = 'center';
  }
  c.fillStyle = '#525c79'; c.font = `600 26px ${font}`; c.fillText('Life OS', W / 2, H - 56);
  return cv;
}
