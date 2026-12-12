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
  const cv = drawShareCard(card);
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  if (!blob) return 'cancelled';
  const name = `life-os-${card.year}-stained-glass.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: card.title }); return 'shared'; } catch { return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
