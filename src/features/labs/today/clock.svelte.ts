// The Day Sheet's minute clock (DESIGN §8.3, SBB step): one setTimeout aligned to the next minute boundary, re-armed
// each minute and on visibilitychange. The needle and "You are here" read `minute`, so they hold still for the minute
// and then jump. (The store's 15-second tick drives everything else.)
export class MinuteClock {
  minute = $state(MinuteClock.read());
  private t: ReturnType<typeof setTimeout> | undefined;
  private onVis = () => { if (document.visibilityState === 'visible') this.arm(); };

  static read(): number {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  /** Start ticking; returns the stop function (call from a component $effect). */
  start(): () => void {
    this.arm();
    document.addEventListener('visibilitychange', this.onVis);
    return () => {
      clearTimeout(this.t);
      document.removeEventListener('visibilitychange', this.onVis);
    };
  }

  private arm(): void {
    clearTimeout(this.t);
    this.minute = MinuteClock.read();
    const d = new Date();
    const ms = 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 20;
    this.t = setTimeout(() => this.arm(), ms);
  }
}
