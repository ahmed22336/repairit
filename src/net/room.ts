/** Rules of a shared room: the host owns the game, friends send changes and get everybody's news. Independent of the network and of the interface. */
import type { GameState, Look } from '../sim/types';
import { apply, Clash, diff, pack, Shared, unpack, type Op } from './sync';
export const PROTOCOL = 1, MAX_PLAYERS = 6, MAX_TEXT = 6e6, MAX_MESH = 24e6;
export interface Link { send: (m: string | ArrayBuffer) => void; close: () => void; onmessage?: (m: unknown) => void; onclose?: () => void }
export interface Player { id: string; name: string; color: string; look: Look; host?: boolean }
/** Where somebody is and what they are doing. b: bench order, t: tool, p: tool tip on the bench. */
export interface Presence { x: number; z: number; r: number; v: number; c?: string; s?: string; b?: string; t?: string; p?: [number, number, number]; w?: boolean }
export interface Line { from: string; text: string; at: number }
export interface Play { game: string; d: unknown }
export type Msg = { k: 'hello'; v: number; name: string; look: Look; token: string } | { k: 'welcome'; you: string; g: GameState; players: Player[] } | { k: 'no'; why: string } | { k: 'ops'; n: number; ops: Op[] } | { k: 'news'; ops: Op[]; done: number } | { k: 'late' } | { k: 'players'; list: Player[] } | { k: 'pres'; p: Presence } | { k: 'all'; p: Record<string, Presence> } | { k: 'chat'; from: string; text: string } | { k: 'toast'; list: { text: string; kind: string }[] } | { k: 'mesh?'; id: string } | { k: 'mesh'; id: string; none?: boolean; size?: number } | { k: 'play'; from: string; to: string; game: string; d: unknown } | { k: 'bye' };
export const COLORS = ['#f2b632', '#4fb6d8', '#e0704e', '#7cc36a', '#c08ae0', '#e88ab4'];
export const cleanName = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e<>]/g, '').trim().slice(0, 16) || 'Friend';
export const cleanText = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e]/g, ' ').trim().slice(0, 200);
const num = (v: unknown, lo: number, hi: number, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const hex = (v: unknown, d: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const word = (v: unknown) => typeof v === 'string' ? v.slice(0, 60) : undefined;
export const cleanLook = (l: Partial<Look> | undefined): Look => ({ shape: l?.shape === 1 ? 1 : 0, skin: hex(l?.skin, '#c68a5e'), hair: hex(l?.hair, '#1c1613'), hairStyle: Math.round(num(l?.hairStyle, 0, 4)), top: hex(l?.top, '#46627f'), bottom: hex(l?.bottom, '#2b3444'), height: num(l?.height, 0.9, 1.1, 1), build: num(l?.build, 0.9, 1.15, 1), glasses: !!l?.glasses, beard: !!l?.beard, backpack: false, voice: num(l?.voice, 0, 1, 0.5) });
export const cleanPresence = (p: Partial<Presence> | undefined): Presence => ({ x: num(p?.x, -40, 40), z: num(p?.z, -40, 40), r: num(p?.r, -1e4, 1e4), v: num(p?.v, 0, 6), c: word(p?.c), s: word(p?.s), b: word(p?.b), t: word(p?.t), w: !!p?.w, p: Array.isArray(p?.p) && p.p.length === 3 ? [num(p.p[0], -200, 200), num(p.p[1], -200, 200), num(p.p[2], -200, 200)] : undefined });
const read = (m: unknown): Msg | null => { if (typeof m !== 'string' || m.length > MAX_TEXT) return null; try { const v = unpack(m) as Msg; return v && typeof v === 'object' && typeof v.k === 'string' ? v : null; } catch { return null; } };
const FIXED = new Set(['v', 'created', 'mode']);
/** A friend's change may never swap one kind of data for another, whatever is sent. */
const sameShape = (a: object, b: object) => { const x = a as Record<string, unknown>, y = b as Record<string, unknown>; return Object.keys(x).every(k => x[k] === y[k] || x[k] === undefined || x[k] === null || (typeof x[k] === typeof y[k] && Array.isArray(x[k]) === Array.isArray(y[k]) && y[k] !== null)); };
/** What a room needs from the running game. */
export interface World {
  game: () => GameState; setGame: (g: GameState) => void; onPlayers: (p: Player[]) => void; onPresence: (p: Map<string, Presence>) => void; onChat: (l: Line) => void; onToast: (text: string, kind: string) => void; onPlay: (from: string, game: string, d: unknown) => void;
  mesh: (id: string) => Promise<Float32Array | null>; onLeft?: (id: string) => void;
}
/** Sends and receives 3D prints: a line of text first, then the raw numbers. */
class Meshes {
  private asks = new Map<string, ((m: Float32Array | null) => void)[]>(); private next: { id: string; size: number } | null = null;
  constructor(private send: (m: string | ArrayBuffer) => void) { }
  ask(id: string) { return new Promise<Float32Array | null>(res => { const l = this.asks.get(id); if (l) { l.push(res); return; } this.asks.set(id, [res]); this.send(pack({ k: 'mesh?', id })); setTimeout(() => this.done(id, null), 20000); }); }
  private done(id: string, m: Float32Array | null) { const l = this.asks.get(id); this.asks.delete(id); l?.forEach(f => f(m)); }
  give(id: string, m: Float32Array | null) { if (!m || m.byteLength > MAX_MESH) { this.send(pack({ k: 'mesh', id, none: true })); return; } this.send(pack({ k: 'mesh', id, size: m.byteLength })); this.send(m.slice().buffer as ArrayBuffer); }
  head(m: Extract<Msg, { k: 'mesh' }>) { if (!this.asks.has(m.id)) return; if (m.none) this.done(m.id, null); else this.next = { id: m.id, size: Number(m.size) }; }
  body(b: ArrayBuffer | ArrayBufferView) { const n = this.next; this.next = null; if (!n) return; const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength); if (u.byteLength !== n.size || n.size > MAX_MESH || n.size % 36 || !n.size) { this.done(n.id, null); return; } const f = new Float32Array(u.slice().buffer); this.done(n.id, f.every(Number.isFinite) ? f : null); }
  end() { for (const id of [...this.asks.keys()]) this.done(id, null); }
}
interface Seat { link: Link; player: Player | null; token: string; done: number; told: number; meshes: Meshes; chat: number[] }
export class HostRoom {
  private seats = new Set<Seat>(); private base: GameState; private pres = new Map<string, Presence>(); private presNew = false; private count = 0; private known = new Map<string, string>(); private away = new Map<string, string>();
  constructor(private w: World, public self: Player) { this.base = w.game(); }
  get players(): Player[] { return [this.self, ...[...this.seats].flatMap(s => s.player ? [s.player] : [])]; }
  /** A new connection knocks. */
  join(link: Link) {
    const s: Seat = { link, player: null, token: '', done: 0, told: 0, chat: [], meshes: new Meshes(m => this.push(s, m)) }; this.seats.add(s); link.onmessage = m => this.hear(s, m); link.onclose = () => this.leave(s);
    setTimeout(() => { if (!s.player && this.seats.has(s)) { this.seats.delete(s); link.close(); } }, 15000);
  }
  private push(s: Seat, m: string | ArrayBuffer) { try { s.link.send(m); } catch { this.leave(s); } }
  private tell(m: Msg, but?: Seat) { const t = pack(m); for (const s of [...this.seats]) if (s.player && s !== but) this.push(s, t); }
  private roster() { const p = this.players; this.tell({ k: 'players', list: p }); this.w.onPlayers(p); }
  private leave(s: Seat) { if (!this.seats.delete(s)) return; s.meshes.end(); const p = s.player; if (!p) return; this.pres.delete(p.id); this.away.set(s.token, p.id); this.w.onPresence(this.pres); this.w.onLeft?.(p.id); this.w.onToast(`${p.name} left`, 'info'); this.tell({ k: 'toast', list: [{ text: `${p.name} left`, kind: 'info' }] }); this.roster(); }
  remove(id: string) { for (const s of [...this.seats]) if (s.player?.id === id) { this.push(s, pack({ k: 'no', why: 'The host removed you from the room.' })); this.leave(s); this.away.delete(s.token); setTimeout(() => s.link.close(), 300); } }
  private hear(s: Seat, raw: unknown) {
    if (raw instanceof ArrayBuffer || ArrayBuffer.isView(raw)) { if (s.player) s.meshes.body(raw); return; } const m = read(raw); if (!m) return;
    if (!s.player) {
      if (m.k !== 'hello') return; const no = (why: string) => { this.push(s, pack({ k: 'no', why })); this.seats.delete(s); setTimeout(() => s.link.close(), 300); };
      if (m.v !== PROTOCOL) return no('You and the host have different versions of the game. Reload the page, both of you.'); const token = String(m.token ?? '').slice(0, 40);
      /* The same person coming back after a dropped connection takes their old place. */ for (const o of [...this.seats]) if (o !== s && token && o.token === token) { this.leave(o); o.link.close(); }
      if (this.players.length >= MAX_PLAYERS) return no(`This room is full. ${MAX_PLAYERS} people can play together.`);
      const id = this.away.get(token) ?? `p${++this.count}`, used = new Set(this.players.map(p => p.color)); this.away.delete(token); let name = cleanName(m.name); for (let i = 2; this.players.some(p => p.name === name); i++) name = `${cleanName(m.name).slice(0, 13)} ${i}`;
      this.flush(); s.token = token; s.player = { id, name, color: COLORS.find(c => !used.has(c)) ?? COLORS[0], look: cleanLook(m.look) }; this.push(s, pack({ k: 'welcome', you: id, g: { ...this.base, toasts: [], drawers: [] }, players: this.players })); this.known.set(id, name); this.roster(); this.w.onToast(`${name} joined`, 'good'); this.tell({ k: 'toast', list: [{ text: `${name} joined`, kind: 'good' }] }, s); return;
    }
    const id = s.player.id;
    switch (m.k) {
      case 'ops': {
        if (!Number.isInteger(m.n) || m.n <= s.done || !Array.isArray(m.ops) || m.ops.length > 5000) return; s.done = m.n;
        try { if (m.ops.some(o => FIXED.has(String(o[1]?.[0])) || !o[1]?.length)) throw new Clash('Not allowed'); const was = this.w.game(), now = apply(was, m.ops, true); if (!sameShape(was, now)) throw new Clash('Wrong kind of data'); this.w.setGame(now); } catch (e) { if (!(e instanceof Clash)) console.warn('Refused a change', e); this.push(s, pack({ k: 'late' })); } break;
      }
      case 'pres': this.pres.set(id, cleanPresence(m.p)); this.presNew = true; this.w.onPresence(this.pres); break;
      case 'chat': { const now = Date.now(); s.chat = s.chat.filter(t => now - t < 5000); const text = cleanText(m.text); if (!text || s.chat.length >= 6) return; s.chat.push(now); this.w.onChat({ from: id, text, at: now }); this.tell({ k: 'chat', from: id, text }, s); break; }
      case 'mesh?': void this.w.mesh(String(m.id)).then(f => { if (this.seats.has(s)) s.meshes.give(String(m.id), f); }); break;
      case 'mesh': s.meshes.head(m); break;
      case 'play': this.pass(id, String(m.to), String(m.game).slice(0, 20), m.d); break;
      case 'bye': this.leave(s); s.link.close(); break;
    }
  }
  private pass(from: string, to: string, game: string, d: unknown) { if (pack(d).length > 4000) return; if (to === this.self.id) this.w.onPlay(from, game, d); else for (const s of this.seats) if (s.player?.id === to) this.push(s, pack({ k: 'play', from, to, game, d })); }
  /** Tells everybody what changed since last time. Called about ten times a second. */
  flush(own?: Presence) {
    const g = this.w.game(), ops = diff(this.base, g); this.base = g; for (const s of [...this.seats]) if (s.player && (ops.length || s.told !== s.done)) { s.told = s.done; this.push(s, pack({ k: 'news', ops, done: s.done })); }
    if (own || this.presNew) { this.presNew = false; const all: Record<string, Presence> = Object.fromEntries(this.pres); if (own) all[this.self.id] = own; this.tell({ k: 'all', p: all }); }
  }
  toasts(list: { text: string; kind: string }[]) { if (list.length) this.tell({ k: 'toast', list }); }
  chat(text: string) { const t = cleanText(text); if (!t) return; this.w.onChat({ from: this.self.id, text: t, at: Date.now() }); this.tell({ k: 'chat', from: this.self.id, text: t }); }
  play(to: string, game: string, d: unknown) { this.pass(this.self.id, to, game, d); }
  /** A print made by a friend: whoever has it sends it. */
  async mesh(id: string) { for (const s of [...this.seats]) if (s.player) { const m = await s.meshes.ask(id); if (m) return m; } return null; }
  close() { this.tell({ k: 'no', why: 'The host closed the room.' }); const all = [...this.seats]; this.seats.clear(); setTimeout(() => all.forEach(s => s.link.close()), 300); }
}
export class GuestRoom {
  me = ''; players: Player[] = []; private shared: Shared<GameState> | null = null; private pres = new Map<string, Presence>(); private meshes: Meshes; private last = ''; private ended = false;
  constructor(private w: World, private link: Link, hello: { name: string; look: Look; token: string }, private on: { welcome: (g: GameState, me: string) => void; refused: (why: string) => void; lost: () => void; late: () => void }) {
    this.meshes = new Meshes(m => link.send(m)); link.onmessage = m => this.hear(m); link.onclose = () => { if (!this.ended) { this.ended = true; this.meshes.end(); on.lost(); } }; link.send(pack({ k: 'hello', v: PROTOCOL, ...hello }));
  }
  private hear(raw: unknown) {
    if (this.ended) return; if (raw instanceof ArrayBuffer || ArrayBuffer.isView(raw)) { this.meshes.body(raw); return; } const m = read(raw); if (!m) return;
    if (m.k === 'no') { this.ended = true; this.meshes.end(); this.link.close(); this.on.refused(cleanText(m.why)); return; }
    if (m.k === 'welcome') { this.me = m.you; this.shared = new Shared(m.g); this.on.welcome(m.g, m.you); this.setPlayers(m.players); return; } if (!this.shared) return;
    switch (m.k) {
      case 'news': this.flush(); this.w.setGame(this.shared.receive(m.ops, m.done, this.w.game())); break;
      case 'late': this.on.late(); break; case 'players': this.setPlayers(m.list); break;
      case 'all': this.pres = new Map(Object.entries(m.p).filter(([id]) => id !== this.me).map(([id, p]) => [id, cleanPresence(p)])); this.w.onPresence(this.pres); break;
      case 'chat': this.w.onChat({ from: String(m.from), text: cleanText(m.text), at: Date.now() }); break; case 'toast': m.list.slice(0, 6).forEach(t => this.w.onToast(cleanText(t.text), t.kind)); break;
      case 'mesh?': void this.w.mesh(String(m.id)).then(f => this.meshes.give(String(m.id), f)); break; case 'mesh': this.meshes.head(m); break; case 'play': this.w.onPlay(String(m.from), String(m.game), m.d); break;
    }
  }
  private setPlayers(l: Player[]) { this.players = l.slice(0, MAX_PLAYERS).map(p => ({ id: String(p.id), name: cleanName(p.name), color: hex(p.color, COLORS[0]), look: cleanLook(p.look), host: !!p.host })); this.w.onPlayers(this.players); }
  flush(own?: Presence) { if (!this.shared || this.ended) return; const p = this.shared.collect(this.w.game()); if (p) this.link.send(pack({ k: 'ops', ...p })); if (own) { const t = pack({ k: 'pres', p: own }); if (t !== this.last) { this.last = t; this.link.send(t); } } }
  chat(text: string) { const t = cleanText(text); if (!t || this.ended) return; this.w.onChat({ from: this.me, text: t, at: Date.now() }); this.link.send(pack({ k: 'chat', from: this.me, text: t })); }
  play(to: string, game: string, d: unknown) { if (!this.ended) this.link.send(pack({ k: 'play', from: this.me, to, game, d })); }
  mesh(id: string) { return this.ended ? Promise.resolve(null) : this.meshes.ask(id); }
  close() { if (this.ended) return; this.ended = true; this.meshes.end(); try { this.link.send(pack({ k: 'bye' })); } catch { /* already gone */ } setTimeout(() => this.link.close(), 250); }
}
