// Meridian's own IndexedDB database, "lifeos-labs". Deliberately NOT lib/db/idb.ts openDB (that one caches the
// Life OS connection and owns the "lifeos" schema). Nothing here is part of Life OS backups, and nothing here is
// ever written into "lifeos". Changes are broadcast on "lifeos-labs-changes" so a second Meridian window re-reads.
import type { DayType, LabsMetaRow, LabsPrefs, PlanSnapshot, Placement, RhythmDay, ShelfItem, TimerSession } from '../types';

export const LABS_DB_NAME = 'lifeos-labs';
export const LABS_DB_VERSION = 1;
export const LABS_CHANNEL = 'lifeos-labs-changes';

export interface LabsStoreMap {
  placements: Placement;
  shelf: ShelfItem;
  snapshots: PlanSnapshot;
  timers: TimerSession;
  rhythm: RhythmDay;
  daytypes: DayType;
  prefs: LabsPrefs;
  meta: LabsMetaRow;
}
export type LabsStore = keyof LabsStoreMap;

interface StoreSpec { keyPath: string; indexes: Record<string, string> }
export const LABS_STORES: Record<LabsStore, StoreSpec> = {
  placements: { keyPath: 'id', indexes: { by_date: 'date', by_source: 'sourceId' } },
  shelf: { keyPath: 'id', indexes: { by_created: 'createdAt' } },
  snapshots: { keyPath: 'date', indexes: {} },
  timers: { keyPath: 'id', indexes: { by_date: 'date' } },
  rhythm: { keyPath: 'date', indexes: {} },
  daytypes: { keyPath: 'id', indexes: {} },
  prefs: { keyPath: 'id', indexes: {} },
  meta: { keyPath: 'key', indexes: {} },
};
export const LABS_STORE_NAMES = Object.keys(LABS_STORES) as LabsStore[];
/** Stores whose records can carry `sample: true`. */
const SAMPLE_STORES: LabsStore[] = ['placements', 'shelf', 'timers', 'rhythm', 'snapshots'];

/** Versioned migrations: index = the version being upgraded TO. Add v2, v3… here; never edit a shipped step. */
const MIGRATIONS: Record<number, (db: IDBDatabase, tx: IDBTransaction) => void> = {
  1: (db) => {
    for (const name of LABS_STORE_NAMES) {
      const spec = LABS_STORES[name];
      const os = db.createObjectStore(name, { keyPath: spec.keyPath });
      for (const [idx, field] of Object.entries(spec.indexes)) os.createIndex(idx, field);
    }
  },
};

let dbp: Promise<IDBDatabase> | null = null;

export function openLabsDB(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) { reject(new Error('This browser does not support offline storage.')); return; }
    let req: IDBOpenDBRequest;
    try { req = indexedDB.open(LABS_DB_NAME, LABS_DB_VERSION); } catch (e) { reject(e); return; }
    req.onupgradeneeded = (ev) => {
      for (let v = ev.oldVersion + 1; v <= LABS_DB_VERSION; v++) MIGRATIONS[v]!(req.result, req.transaction!);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Please close other Meridian windows, then reopen this one.'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

/** Close and forget the connection (tests; "Clear Meridian data" deletes the whole database). */
export async function closeLabsDB(): Promise<void> {
  if (!dbp) return;
  const p = dbp;
  dbp = null;
  try { (await p).close(); } catch { /* never opened */ }
}

const done = (tx: IDBTransaction) => new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
const result = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// ---------------------------------------------------------------- change signal

/** remote = the change came from another window (BroadcastChannel); false = a write in this window. */
type Listener = (remote: boolean) => void;
const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(LABS_CHANNEL);
    channel.onmessage = () => { for (const l of listeners) l(true); };
    (channel as unknown as { unref?: () => void }).unref?.();
  }
} catch { channel = null; }

/** Subscribe to Meridian data changes from THIS window (after a write) and from other windows. Returns unsubscribe. */
export function onLabsChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
function changed() {
  for (const l of listeners) l(false);
  try { channel?.postMessage(1); } catch { /* closed */ }
}

// ---------------------------------------------------------------- reads

export async function lget<S extends LabsStore>(store: S, key: IDBValidKey): Promise<LabsStoreMap[S] | undefined> {
  const db = await openLabsDB();
  return result(db.transaction(store, 'readonly').objectStore(store).get(key)) as Promise<LabsStoreMap[S] | undefined>;
}
export async function lgetAll<S extends LabsStore>(store: S): Promise<LabsStoreMap[S][]> {
  const db = await openLabsDB();
  return result(db.transaction(store, 'readonly').objectStore(store).getAll()) as Promise<LabsStoreMap[S][]>;
}
/** Inclusive key range on an index (or on the primary key when `index` is null). */
export async function lgetRange<S extends LabsStore>(store: S, index: string | null, from: IDBValidKey, to: IDBValidKey): Promise<LabsStoreMap[S][]> {
  const db = await openLabsDB();
  const os = db.transaction(store, 'readonly').objectStore(store);
  const src = index ? os.index(index) : os;
  return result(src.getAll(IDBKeyRange.bound(from, to))) as Promise<LabsStoreMap[S][]>;
}
export async function lgetByIndex<S extends LabsStore>(store: S, index: string, key: IDBValidKey): Promise<LabsStoreMap[S][]> {
  const db = await openLabsDB();
  return result(db.transaction(store, 'readonly').objectStore(store).index(index).getAll(key)) as Promise<LabsStoreMap[S][]>;
}

// ---------------------------------------------------------------- writes (each broadcasts once)

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;   // strip Svelte proxies

export async function lput<S extends LabsStore>(store: S, value: LabsStoreMap[S]): Promise<void> {
  await lputMany(store, [value]);
}
export async function lputMany<S extends LabsStore>(store: S, values: LabsStoreMap[S][]): Promise<void> {
  if (!values.length) return;
  const db = await openLabsDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(plain(v));
  await done(tx);
  changed();
}
export async function ldelete(store: LabsStore, key: IDBValidKey | IDBValidKey[]): Promise<void> {
  const keys = Array.isArray(key) ? key : [key];
  if (!keys.length) return;
  const db = await openLabsDB();
  const tx = db.transaction(store, 'readwrite');
  for (const k of keys) tx.objectStore(store).delete(k);
  await done(tx);
  changed();
}
/** Several stores in one transaction (Reflow apply/undo, Commit plan, Close). */
export async function lbatch(ops: { store: LabsStore; put?: unknown[]; del?: IDBValidKey[] }[]): Promise<void> {
  const stores = [...new Set(ops.map((o) => o.store))];
  if (!stores.length) return;
  const db = await openLabsDB();
  const tx = db.transaction(stores, 'readwrite');
  for (const o of ops) {
    const os = tx.objectStore(o.store);
    for (const v of o.put ?? []) os.put(plain(v));
    for (const k of o.del ?? []) os.delete(k);
  }
  await done(tx);
  changed();
}

/** Remove every sample record (the one-click "Clear sample"). Returns how many were removed. */
export async function clearSample(): Promise<number> {
  const db = await openLabsDB();
  const tx = db.transaction([...SAMPLE_STORES, 'meta'], 'readwrite');
  let n = 0;
  await Promise.all(SAMPLE_STORES.map(async (s) => {
    const os = tx.objectStore(s);
    const rows = (await result(os.getAll())) as { sample?: boolean }[];
    for (const r of rows) if (r.sample) { os.delete((r as Record<string, IDBValidKey>)[LABS_STORES[s].keyPath]!); n++; }
  }));
  tx.objectStore('meta').delete('sampleLoaded');
  tx.objectStore('meta').delete('sampleExtras');
  await done(tx);
  changed();
  return n;
}

/** Empty every store ("Clear Meridian data", and the self-clear after a Life OS reset/restore). */
export async function clearAllLabs(): Promise<void> {
  const db = await openLabsDB();
  const tx = db.transaction(LABS_STORE_NAMES, 'readwrite');
  for (const s of LABS_STORE_NAMES) tx.objectStore(s).clear();
  await done(tx);
  changed();
}

/** Everything in Meridian's database, for "Export Meridian data (JSON)". */
export async function exportLabs(): Promise<{ app: 'meridian'; version: number; exportedAt: string; stores: Record<LabsStore, unknown[]> }> {
  const stores = {} as Record<LabsStore, unknown[]>;
  for (const s of LABS_STORE_NAMES) stores[s] = await lgetAll(s);
  return { app: 'meridian', version: LABS_DB_VERSION, exportedAt: new Date().toISOString(), stores };
}

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  return (await lget('meta', key))?.value as T | undefined;
}
export const setMeta = (key: string, value: unknown) => lput('meta', { key, value });
