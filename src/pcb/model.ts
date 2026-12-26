/** Project data and electrical connectivity. Schematic units are grid steps; board units are millimetres. */
import { footprint, part, symbol, type Footprint, type LibPart, type Pad, type PinType } from './lib';
export interface Sym { id: string; part: string; ref: string; value: string; x: number; y: number; rot: number; sheet: number; fp: string; /** Pins deliberately left open. */ nc?: string[] }
export interface Wire { id: string; x1: number; y1: number; x2: number; y2: number; sheet: number }
export interface Label { id: string; kind: 'label' | 'power' | 'gnd'; net: string; x: number; y: number; sheet: number }
export type Layer = 'F' | 'In1' | 'In2' | 'B';
export interface Place { sym: string; x: number; y: number; rot: number; side: 'F' | 'B' }
export interface Track { id: string; x1: number; y1: number; x2: number; y2: number; w: number; layer: Layer; net: string }
export interface Via { id: string; x: number; y: number; d: number; drill: number; net: string }
export interface Hole { id: string; x: number; y: number; d: number }
export interface Text { id: string; x: number; y: number; size: number; text: string; side: 'F' | 'B'; rot: number }
export interface Rules { clear: number; track: number; via: number; drill: number; edge: number }
export interface Board { w: number; h: number; r: number; layers: 1 | 2 | 4; mask: string; rules: Rules; places: Place[]; tracks: Track[]; vias: Via[]; holes: Hole[]; texts: Text[]; pours: Partial<Record<Layer, string>>; trackW: number }
export interface Design { id: string; name: string; rev: number; sheets: string[]; syms: Sym[]; wires: Wire[]; labels: Label[]; board: Board; notes?: string; order?: string; /** Step-by-step course this board belongs to. */ coach?: string; updated: number }
export const MASKS: Record<string, { name: string; color: string; copper: string; silk: string }> = { green: { name: 'Green', color: '#12623a', copper: '#1a7544', silk: '#f3f4ec' }, black: { name: 'Black', color: '#16191b', copper: '#2a2f33', silk: '#f3f4ec' }, blue: { name: 'Blue', color: '#143f7a', copper: '#2462ab', silk: '#f3f4ec' }, red: { name: 'Red', color: '#8c1d1a', copper: '#b53230', silk: '#f3f4ec' }, white: { name: 'White', color: '#e3e4de', copper: '#cfd2c8', silk: '#1b1e20' }, purple: { name: 'Purple', color: '#43235e', copper: '#653888', silk: '#f3f4ec' }, yellow: { name: 'Yellow', color: '#b98a16', copper: '#d6a62c', silk: '#1b1e20' } };
export const RULES: Rules = { clear: 0.25, track: 0.3, via: 0.8, drill: 0.4, edge: 0.4 };
let n = 0; export const nid = (p: string) => `${p}${Date.now().toString(36).slice(-5)}${(n++).toString(36)}`;
export const newBoard = (): Board => ({ w: 60, h: 40, r: 2, layers: 2, mask: 'green', rules: { ...RULES }, places: [], tracks: [], vias: [], holes: [], texts: [], pours: {}, trackW: 0.4 });
export const newDesign = (name: string): Design => ({ id: nid('pcb'), name, rev: 1, sheets: ['Main'], syms: [], wires: [], labels: [], board: newBoard(), updated: Date.now() });
export const LAYERS = (b: Board): Layer[] => b.layers === 4 ? ['F', 'In1', 'In2', 'B'] : b.layers === 2 ? ['F', 'B'] : ['B'];
export const COPPER = (b: Board): Layer[] => b.layers === 4 ? ['F', 'In1', 'In2', 'B'] : ['F', 'B'];
export const rot4 = (x: number, y: number, r: number): [number, number] => { const k = ((r % 4) + 4) % 4; return k === 0 ? [x, y] : k === 1 ? [-y, x] : k === 2 ? [-x, -y] : [y, -x]; };
export interface PinAt { sym: Sym; n: string; name: string; t: PinType; x: number; y: number; dx: number; dy: number }
export function symPins(s: Sym): PinAt[] { const p = part(s.part); if (!p) return []; return symbol(p).pins.map(q => { const [x, y] = rot4(q.x, q.y, s.rot), [dx, dy] = rot4(q.dx, q.dy, s.rot); return { sym: s, n: q.n, name: q.name, t: q.t, x: s.x + x, y: s.y + y, dx, dy }; }); }
export function nextRef(d: Design, prefix: string) { const used = new Set(d.syms.map(s => s.ref)); let i = 1; while (used.has(prefix + i)) i++; return prefix + i; }
export function addSym(d: Design, id: string, x: number, y: number, sheet = 0, rot = 0): Sym { const p = part(id)!, s: Sym = { id: nid('s'), part: id, ref: nextRef(d, p.ref), value: p.value, x, y, rot, sheet, fp: p.fps[0] }; d.syms.push(s); return s; }
export const addWire = (d: Design, x1: number, y1: number, x2: number, y2: number, sheet = 0) => { if (x1 !== x2 || y1 !== y2) d.wires.push({ id: nid('w'), x1, y1, x2, y2, sheet }); };
export const addLabel = (d: Design, kind: Label['kind'], net: string, x: number, y: number, sheet = 0) => { const l: Label = { id: nid('l'), kind, net, x, y, sheet }; d.labels.push(l); return l; };

/* ---- Netlist ---- */
export class UF { private p = new Map<string, string>(); find(a: string): string { let r = a; while (this.p.has(r) && this.p.get(r) !== r) r = this.p.get(r)!; if (!this.p.has(a)) this.p.set(a, a); let c = a; while (this.p.get(c) !== r && c !== r) { const nx = this.p.get(c)!; this.p.set(c, r); c = nx; } return r; } join(a: string, b: string) { const x = this.find(a), y = this.find(b); if (x !== y) this.p.set(x, y); } }
export const onSeg = (x: number, y: number, w: { x1: number; y1: number; x2: number; y2: number }) => Math.abs((w.x2 - w.x1) * (y - w.y1) - (w.y2 - w.y1) * (x - w.x1)) < 1e-6 && x >= Math.min(w.x1, w.x2) - 1e-6 && x <= Math.max(w.x1, w.x2) + 1e-6 && y >= Math.min(w.y1, w.y2) - 1e-6 && y <= Math.max(w.y1, w.y2) + 1e-6;
export interface Net { name: string; pins: PinAt[]; labels: Label[]; wires: Wire[]; named: boolean }
export interface Netlist { nets: Net[]; of: Map<string, string>; /** Pins with nothing attached. */ open: PinAt[] }
export const pinKey = (sym: string, pin: string) => `${sym}/${pin}`;
export function netlist(d: Design): Netlist {
  const u = new UF(), pins = d.syms.flatMap(symPins), k = (s: number, x: number, y: number) => `${s}:${x},${y}`, pts: [number, number, number][] = [];
  for (const w of d.wires) { u.join(`W${w.id}`, k(w.sheet, w.x1, w.y1)); u.join(`W${w.id}`, k(w.sheet, w.x2, w.y2)); pts.push([w.sheet, w.x1, w.y1], [w.sheet, w.x2, w.y2]); } for (const p of pins) pts.push([p.sym.sheet, p.x, p.y]); for (const l of d.labels) { pts.push([l.sheet, l.x, l.y]); u.join(`N${l.net}`, k(l.sheet, l.x, l.y)); }
  for (const [s, x, y] of pts) for (const w of d.wires) if (w.sheet === s && onSeg(x, y, w)) u.join(`W${w.id}`, k(s, x, y));
  const m = new Map<string, Net>(), get = (r: string) => { let q = m.get(r); if (!q) m.set(r, (q = { name: '', pins: [], labels: [], wires: [], named: false })); return q; }; for (const p of pins) get(u.find(k(p.sym.sheet, p.x, p.y))).pins.push(p); for (const l of d.labels) get(u.find(k(l.sheet, l.x, l.y))).labels.push(l); for (const w of d.wires) get(u.find(`W${w.id}`)).wires.push(w);
  const of = new Map<string, string>(), open: PinAt[] = [], nets: Net[] = []; let i = 1;
  for (const q of m.values()) { if (q.pins.length === 1 && !q.labels.length && !q.wires.length) { open.push(q.pins[0]); continue; } if (!q.pins.length && !q.labels.length) continue; const l = q.labels.find(a => a.kind === 'gnd') ?? q.labels.find(a => a.kind === 'power') ?? q.labels[0]; q.named = !!l; q.name = l ? l.net : q.pins[0] ? `Net-(${q.pins[0].sym.ref}-${q.pins[0].name})` : `Net-${i++}`; nets.push(q); for (const p of q.pins) of.set(pinKey(p.sym.id, p.n), q.name); }
  /* Two pins of the same footprint number (for example both legs of a button) share the net. */ return { nets, of, open };
}

/* ---- Board geometry ---- */
export interface PadAt extends Pad { sym: Sym; fp: Footprint; X: number; Y: number; W: number; H: number; net: string; layers: Layer[]; a: number }
export function padsOf(d: Design, nl = netlist(d)): PadAt[] {
  const out: PadAt[] = [], cu = COPPER(d.board); for (const pl of d.board.places) { const s = d.syms.find(x => x.id === pl.sym), f = s && footprint(s.fp); if (!s || !f) continue; for (const p of f.pads) { const mx = pl.side === 'B' ? -p.x : p.x, [x, y] = turn(mx, p.y, pl.rot), a = ((pl.rot % 180) + 180) % 180, sw = Math.abs(a - 90) < 1; out.push({ ...p, sym: s, fp: f, X: pl.x + x, Y: pl.y + y, W: sw ? p.h : p.w, H: sw ? p.w : p.h, net: nl.of.get(pinKey(s.id, p.n)) ?? '', layers: p.drill ? cu : [pl.side], a: a === 0 || sw ? 0 : a }); } } return out;
}
export const turn = (x: number, y: number, deg: number): [number, number] => { if (deg % 90 === 0) return rot4(x, y, Math.round(deg / 90)); const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export function bodyBox(d: Design, pl: Place): { x0: number; y0: number; x1: number; y1: number } | null { const s = d.syms.find(x => x.id === pl.sym), f = s && footprint(s.fp); if (!f) return null; let x0 = f.ox - f.w / 2, x1 = f.ox + f.w / 2, y0 = f.oy - f.d / 2, y1 = f.oy + f.d / 2; for (const p of f.pads) { x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2); y0 = Math.min(y0, p.y - p.h / 2); y1 = Math.max(y1, p.y + p.h / 2); } const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => turn(pl.side === 'B' ? -a : a, b, pl.rot)); return { x0: pl.x + Math.min(...c.map(q => q[0])), x1: pl.x + Math.max(...c.map(q => q[0])), y0: pl.y + Math.min(...c.map(q => q[1])), y1: pl.y + Math.max(...c.map(q => q[1])) }; }
/** Adds parts that are new in the schematic beside the board, drops removed ones, and refreshes trace nets. */
export function syncBoard(d: Design): { added: number; removed: number } {
  const b = d.board, have = new Set(b.places.map(p => p.sym)), ids = new Set(d.syms.map(s => s.id)), before = b.places.length; b.places = b.places.filter(p => ids.has(p.sym)); const removed = before - b.places.length; let x = 2, y = b.h + 6, tall = 0, added = 0;
  for (const s of d.syms) if (!have.has(s.id) && footprint(s.fp)) { const pl: Place = { sym: s.id, x: 0, y: 0, rot: 0, side: 'F' }; b.places.push(pl); const q = bodyBox(d, pl)!; const w = q.x1 - q.x0, h = q.y1 - q.y0; if (x + w > Math.max(b.w, 60)) { x = 2; y += tall + 2; tall = 0; } pl.x = snap(x - q.x0, 0.5); pl.y = snap(y - q.y0, 0.5); x += w + 2; tall = Math.max(tall, h); added++; }
  renet(d); return { added, removed };
}
export const snap = (v: number, g: number) => Math.round(Math.round(v / g) * g * 1e4) / 1e4;
/** Traces take the net of the copper they touch. */
export function renet(d: Design) { const pads = padsOf(d), nets = new Set(pads.map(p => p.net)); for (const t of [...d.board.tracks, ...d.board.vias]) if (t.net && !nets.has(t.net)) { const x = 'x1' in t ? t.x1 : t.x, y = 'y1' in t ? t.y1 : t.y; t.net = pads.find(p => Math.abs(p.X - x) <= p.W / 2 && Math.abs(p.Y - y) <= p.H / 2)?.net ?? t.net; } }
/** Compact automatic placement on the board, largest parts first, near the parts they connect to. */
export function autoPlace(d: Design): boolean {
  const b = d.board, nl = netlist(d), nets = new Map<string, Set<string>>(); for (const q of nl.nets) if (q.name !== 'GND') for (const p of q.pins) for (const r of q.pins) if (p.sym !== r.sym) { if (!nets.has(p.sym.id)) nets.set(p.sym.id, new Set()); nets.get(p.sym.id)!.add(r.sym.id); }
  const size = (p: Place) => { const q = bodyBox(d, p); return q ? (q.x1 - q.x0) * (q.y1 - q.y0) : 0; }, list = [...b.places].sort((p, q) => size(q) - size(p)), done: Place[] = [], boxes: NonNullable<ReturnType<typeof bodyBox>>[] = b.holes.map(h => ({ x0: h.x - h.d, x1: h.x + h.d, y0: h.y - h.d, y1: h.y + h.d })); let ok = true; const G = 1.2, M = 1.2;
  for (const p of list) { const conn = part(d.syms.find(s => s.id === p.sym)!.part)?.cat === 'Connectors', friends = done.filter(q => nets.get(p.sym)?.has(q.sym)), tx = friends.length ? friends.reduce((s, q) => s + q.x, 0) / friends.length : b.w / 2, ty = friends.length ? friends.reduce((s, q) => s + q.y, 0) / friends.length : b.h / 2; let best = Infinity, bx = 0, by = 0, br = p.rot; for (const r of [0, 90, 180, 270]) { p.rot = r; p.x = p.y = 0; const q = bodyBox(d, p)!; for (let y = M - q.y0; y <= b.h - M - q.y1; y += 1) for (let x = M - q.x0; x <= b.w - M - q.x1; x += 1) { const a = { x0: x + q.x0, x1: x + q.x1, y0: y + q.y0, y1: y + q.y1 }; if (boxes.some(o => a.x0 < o.x1 + G && a.x1 > o.x0 - G && a.y0 < o.y1 + G && a.y1 > o.y0 - G)) continue; const edge = Math.min(a.x0, a.y0, b.w - a.x1, b.h - a.y1), sc = Math.hypot(x - tx, y - ty) + (conn ? edge * 4 : 0) + (r ? 0.3 : 0); if (sc < best) { best = sc; bx = snap(x, 0.5); by = snap(y, 0.5); br = r; } } } if (best === Infinity) { ok = false; p.rot = 0; p.x = b.w + 10; p.y = 10; continue; } p.rot = br; p.x = bx; p.y = by; boxes.push(bodyBox(d, p)!); done.push(p); }
  b.tracks = []; b.vias = []; return ok;
}
export const usedParts = (d: Design): { part: LibPart; fp: string; value: string; refs: string[] }[] => { const m = new Map<string, { part: LibPart; fp: string; value: string; refs: string[] }>(); for (const s of d.syms) { const p = part(s.part); if (!p) continue; const k = `${s.part}|${s.fp}|${s.value}`; if (!m.has(k)) m.set(k, { part: p, fp: s.fp, value: s.value, refs: [] }); m.get(k)!.refs.push(s.ref); } return [...m.values()]; };
