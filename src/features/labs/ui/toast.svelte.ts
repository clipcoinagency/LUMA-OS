// Meridian's own toast queue (§5.32). Rendered by ui/LbToast.svelte inside .lb-root (never the Life OS Toaster).
// One toast at a time; an Undo action keeps it up for 8 s, plain messages for 5 s.

export interface LbToastItem { id: number; text: string; action?: { label: string; run: () => void | Promise<void> }; ms: number }

class ToastQueue {
  current = $state<LbToastItem | null>(null);
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, action?: LbToastItem['action'], ms = action ? 8000 : 5000): void {
    clearTimeout(this.timer);
    this.current = { id: ++this.seq, text, action, ms };
    this.timer = setTimeout(() => this.dismiss(), ms);
  }
  /** Pause auto-dismiss (pointer over / focus inside the toast). */
  hold(): void { clearTimeout(this.timer); }
  resume(): void {
    if (!this.current) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.dismiss(), 3000);
  }
  dismiss(): void { clearTimeout(this.timer); this.current = null; }
  async act(): Promise<void> {
    const a = this.current?.action;
    this.dismiss();
    await a?.run();
  }
}

export const lbToast = new ToastQueue();
