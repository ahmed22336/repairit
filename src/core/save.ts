/** IndexedDB persistence for save slots and imported meshes. */
import { newFab } from '../sim/fab';
import type { GameState } from '../sim/types';
const open = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('repair-lab', 1); r.onupgradeneeded = () => { r.result.createObjectStore('saves'); r.result.createObjectStore('meshes'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); try { return await new Promise<T>((res, rej) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); } finally { db.close(); } }
export interface SaveMeta { slot: string; shop: string; day: number; cash: number; level: number; tier: number; mode: string; at: number }
interface Rec { meta: SaveMeta; g: GameState }
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'];
export async function saveGame(slot: string, g: GameState) { const meta: SaveMeta = { slot, shop: g.shop, day: g.day, cash: g.cash, level: g.level, tier: g.tier, mode: g.mode, at: Date.now() }; await tx('saves', 'readwrite', s => s.put({ meta, g: JSON.parse(JSON.stringify(g)) } as Rec, slot)); }
export async function loadGame(slot: string): Promise<GameState | null> { const r = (await tx('saves', 'readonly', s => s.get(slot))) as Rec | undefined; if (!r?.g || r.g.v !== 1) return null; for (const o of r.g.orders) { if (o.place === 'carried' || (o.place === 'bench' && o.by)) o.place = 'shelf'; delete o.by; } r.g.toasts = []; { const y = r.g.style; if (y.wall === '#c9cdc8') { y.wall = '#8a5546'; if (y.light === 'neutral') y.light = 'warm'; if (y.desk === '#8a6a48') y.desk = '#7a4f2e'; } } r.g.fab = { ...newFab(r.g.mode === 'sandbox'), ...r.g.fab }; return r.g; }
export async function listSaves(): Promise<SaveMeta[]> { const r = (await tx('saves', 'readonly', s => s.getAll())) as Rec[]; return r.map(x => x.meta).sort((a, b) => b.at - a.at); }
export const deleteSave = (slot: string) => tx('saves', 'readwrite', s => s.delete(slot));
const cache = new Map<string, Float32Array>();
export async function putMesh(id: string, m: Float32Array) { cache.set(id, m); await tx('meshes', 'readwrite', s => s.put(m, id)); }
/** In a room, prints made on another computer come from there. */
export const remote: { fetch: ((id: string) => Promise<Float32Array | null>) | null; local: (id: string) => Promise<Float32Array | null> } = { fetch: null, local: id => stored(id).catch(() => null) };
export async function getMesh(id: string): Promise<Float32Array | null> { const m = await stored(id).catch(() => null); if (m || !remote.fetch) return m; const f = await remote.fetch(id); if (f) cache.set(id, f); return f; }
async function stored(id: string): Promise<Float32Array | null> { const c = cache.get(id); if (c) return c; const m = (await tx('meshes', 'readonly', s => s.get(id))) as Float32Array | undefined; if (m) cache.set(id, m); return m ?? null; }
