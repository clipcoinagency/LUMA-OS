// A single "data changed" signal. Every write bumps it; views re-query when it changes.
// (Queries are cheap — Phase 0 measured a month range on 21k records in ~60 ms.)
export const changes = $state({ version: 0 });

// A second window of the app (the widget pop-out, another tab) tells the first when it writes, so each one
// re-reads. Receiving a message only bumps the local counter — it never re-broadcasts, so there is no loop.
let channel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('lifeos-changes');
    channel.onmessage = () => { changes.version += 1; };
    (channel as unknown as { unref?: () => void }).unref?.();   // never keep a Node/test process alive
  }
} catch { channel = null; }

export function bump() {
  changes.version += 1;
  try { channel?.postMessage(1); } catch { /* channel closed: this window still updates itself */ }
}
