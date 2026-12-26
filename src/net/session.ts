/** Connects rooms to the running game: codes, the PeerJS connection, saving rules and reconnecting. */
import type { DataConnection, Peer as PeerT } from 'peerjs';
import { me } from '../core/me';
import { remote } from '../core/save';
import { S, save } from '../core/store';
import { tick, toast } from '../sim/game';
import type { GameState, Look } from '../sim/types';
import { GuestRoom, HostRoom, type Link, type Player, type Presence, type World } from './room';
/** No letters or numbers that look alike. */
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'repairlab-room-v1-';
const random = (n: number) => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(x => ABC[x % ABC.length]).join(''); };
export const tidyCode = (s: string) => { const m = /room=([^&]+)/i.exec(s); return (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); };
export const invite = (code: string) => `${location.origin}${location.pathname}#room=${code}`;
let host: HostRoom | null = null, guest: GuestRoom | null = null, peer: PeerT | null = null, timer = 0, stopped = true, presence: () => Presence = () => ({ x: 0, z: 0, r: 0, v: 0 }), hiddenAt = 0, tries = 0;
/** Where everybody is, read by the 3D view every frame. */
export const others = new Map<string, Presence>();
const players = new Set<(from: string, game: string, d: unknown) => void>();
export const onPlay = (f: (from: string, game: string, d: unknown) => void) => { players.add(f); return () => { players.delete(f); }; };
export const setPresence = (f: () => Presence) => { presence = f; };
const say = (text: string, kind = 'info') => S().g && S().mutate(g => toast(g, text, kind as 'info'));
const patch = (x: Partial<NonNullable<ReturnType<typeof S>['room']>>) => { const r = S().room; if (r) S().set({ room: { ...r, ...x } }); };
const world = (): World => ({
  game: () => S().g!, setGame: g => S().set({ g }), onPlayers: list => patch({ players: list }), onPresence: p => { others.clear(); p.forEach((v, k) => others.set(k, v)); }, onToast: say,
  onChat: l => patch({ chat: [...(S().room?.chat ?? []).slice(-60), l], unread: (S().room?.unread ?? 0) + (l.from === me.id ? 0 : 1) }), onPlay: (f, g, d) => players.forEach(q => q(f, g, d)), mesh: id => remote.local(id),
  /* Whatever a friend was holding goes back on the shelf. */ onLeft: id => S().mutate(g => release(g, id)),
});
export function release(g: GameState, id: string) { for (const o of g.orders) if (o.by === id) { delete o.by; if (o.place === 'carried' || (o.place === 'bench' && g.orders.some(q => q !== o && q.place === 'bench' && !q.by))) o.place = 'shelf'; } }
const wrap = (c: DataConnection): Link => { const l: Link = { send: m => { if (c.open) void c.send(m); }, close: () => c.close() }; let gone = false; const end = () => { if (gone) return; gone = true; l.onclose?.(); }; c.on('data', d => l.onmessage?.(d)); c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') end(); }); return l; };
async function newPeer(id?: string): Promise<PeerT> {
  const { Peer } = await import('peerjs');
  return new Promise((res, rej) => { const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }), t = setTimeout(() => { p.destroy(); rej(new Error('The room service does not answer. Check your internet connection and try again.')); }, 15000); p.on('open', () => { clearTimeout(t); res(p); }); p.on('error', e => { clearTimeout(t); rej(e); }); });
}
const why = (e: unknown) => { const t = (e as { type?: string }).type; return t === 'peer-unavailable' ? 'No room with that code is open. Check the code, and that your friend still has the game open.' : t === 'browser-incompatible' ? 'This browser cannot connect to other players. Try Chrome, Edge or Firefox.' : t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' ? 'The room service cannot be reached. Check your internet connection.' : (e as Error).message || 'The connection failed.'; };
/** News goes out ten times a second; the host's clock keeps running while their window is in the background. */
function beat() { clearInterval(timer); hiddenAt = performance.now(); timer = window.setInterval(() => { if (!S().g) return; const now = performance.now(); if (host && document.hidden) { const s = Math.min(2, (now - hiddenAt) / 1000); advance(s); } hiddenAt = now; (host ?? guest)?.flush(presence()); }, 90); }
/** Moves the workshop clock and passes on what it announces. */
export function advance(m: number) { const old = new Set(S().g?.toasts.map(t => t.id)); S().mutate(g => tick(g, m)); if (host) host.toasts(S().g!.toasts.filter(t => !old.has(t.id)).map(t => ({ text: t.text, kind: t.kind }))); }
export async function openRoom(name: string, look: Look): Promise<string> {
  await leaveRoom(false); if (!S().g) return 'Open a workshop first.'; stopped = false; let code = '';
  try { for (let i = 0; !peer; i++) { code = random(5); try { peer = await newPeer(PRE + code); } catch (e) { if ((e as { type?: string }).type !== 'unavailable-id' || i > 4) throw e; } } } catch (e) { stopped = true; return why(e); }
  if (stopped || !S().g) { peer?.destroy(); peer = null; return 'Cancelled.'; }
  const self: Player = { id: '', name, look, color: '#f2b632', host: true }; me.id = ''; S().set({ room: { role: 'host', code, players: [self], chat: [], unread: 0, state: 'open' } }); host = new HostRoom(world(), self); remote.fetch = id => host ? host.mesh(id) : Promise.resolve(null);
  const p = peer; p.on('connection', c => { const l = wrap(c); c.on('open', () => host?.join(l)); }); /* Friends already here stay connected; this only keeps the code working for new ones. */ p.on('disconnected', () => { if (!stopped && !p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 1500); }); p.on('error', () => undefined); beat(); return '';
}
const token = () => { let t = sessionStorage.getItem('repair-lab-token'); if (!t) { t = random(24); try { sessionStorage.setItem('repair-lab-token', t); } catch { /* only needed for coming back */ } } return t; };
export async function joinRoom(raw: string, name: string, look: Look): Promise<string> {
  const code = tidyCode(raw); if (code.length !== 5) return 'A room code has 5 letters and numbers.'; if (S().g && S().room?.role !== 'guest') await save(); await leaveRoom(false); stopped = false; tries = 0; const e = await connect(code, name, look); if (e) { stopped = true; peer?.destroy(); peer = null; } return e;
}
function connect(code: string, name: string, look: Look): Promise<string> {
  return new Promise(res => { void (async () => {
    let settled = false; const done = (e: string) => { if (!settled) { settled = true; clearTimeout(t); res(e); } }, t = setTimeout(() => done('Your friend was found, but the connection did not open. A strict firewall or school network can block it. Try another network.'), 25000);
    try { peer?.destroy(); peer = await newPeer(); } catch (e) { done(why(e)); return; } if (stopped) { done('Cancelled.'); return; }
    peer.on('error', e => done(why(e))); const c = peer.connect(PRE + code, { reliable: true }), l = wrap(c);
    c.on('open', () => { if (settled) { c.close(); return; } guest = new GuestRoom(world(), l, { name, look, token: token() }, {
      welcome: (g, id) => { tries = 0; me.id = id; others.clear(); const back = S().room?.role === 'guest'; S().set({ g, screen: 'game', arrange: null, saveError: null, ...(back ? {} : { panel: null }), room: { role: 'guest', code, players: [], chat: back ? S().room!.chat : [], unread: 0, state: 'open' } }); remote.fetch = q => guest ? guest.mesh(q) : Promise.resolve(null); beat(); done(''); },
      refused: w => { if (!settled) { done(w); return; } end(w); }, late: () => { say('Somebody else was faster.', 'info'); if (S().panel?.id === 'talk') S().open(null); }, lost: () => { if (!settled) { done('The connection was closed.'); return; } void again(code, name, look); },
    }); });
  })(); });
}
async function again(code: string, name: string, look: Look) { if (stopped) return; clearInterval(timer); guest = null; others.clear(); patch({ state: 'lost' }); while (!stopped && tries < 5) { tries++; await new Promise(r => setTimeout(r, 900 * tries)); if (stopped) return; const e = await connect(code, name, look); if (!e) { say('Back in the room.', 'good'); return; } } if (!stopped) end('The connection to the host was lost.'); }
/** Back to the menu after a room closes for a friend. */
function end(message: string) { reset(); S().set({ room: null, g: null, screen: 'menu', panel: null, arrange: null, notice: message }); }
function reset() { stopped = true; clearInterval(timer); others.clear(); host = null; guest = null; me.id = ''; remote.fetch = null; const p = peer; peer = null; setTimeout(() => p?.destroy(), 500); }
/** The host keeps playing alone; a friend goes back to the menu. */
export async function leaveRoom(menu = true) { const role = S().room?.role; if (host) for (const p of host.players) if (p.id) S().mutate(g => release(g, p.id)); host?.close(); guest?.close(); reset(); if (role) S().set({ room: null }); if (role === 'guest' && menu) S().set({ g: null, screen: 'menu', panel: null, arrange: null }); }
export const sendChat = (t: string) => (host ?? guest)?.chat(t);
export const sendPlay = (to: string, game: string, d: unknown) => (host ?? guest)?.play(to, game, d);
export const removePlayer = (id: string) => host?.remove(id);
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { host?.close(); guest?.close(); });
