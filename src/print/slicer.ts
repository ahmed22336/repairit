/** Virtual slicer: real plane-triangle intersections drive time, material, toolpath and failure risk. */
import { clamp, type Rng } from '../core/rng';
import { FILAMENTS } from '../sim/catalog';
import type { SliceSettings, Transform } from '../sim/types';
import { bounds, volume, type Soup } from './geometry';
export const BED = 220, MAXZ = 240;
export const defaults = (f = 'fil-pla'): SliceSettings => { const m = FILAMENTS.find(x => x.id === f)!; return { layer: 0.2, infill: 18, walls: 3, speed: Math.min(80, m.maxSpeed), nozzle: Math.round((m.nozzle[0] + m.nozzle[1]) / 2), bed: Math.round((m.bed[0] + m.bed[1]) / 2), supports: false, brim: false }; };
export const noTransform = (): Transform => ({ rx: 0, ry: 0, rz: 0, scale: 1, x: 0, y: 0 });
export interface PrinterSpec { cond: number; fast: boolean; enclosed: boolean; size?: number }
/** Six ways to lay a part down. Picks the one least likely to fail, then the quickest. */
export function bestSide(s: Soup, t: Transform, st: SliceSettings, filament: string, pr: PrinterSpec): Transform {
  let best = t, score = Infinity; for (const [rx, ry] of [[0, 0], [90, 0], [180, 0], [270, 0], [0, 90], [0, 270]]) { const q = { ...t, rx, ry, copies: 1 }, r = slice(applyTransform(s, q), { ...st, supports: false }, filament, pr), v = maxRisk(r) * 10 + r.overhang * 6 + r.minutes / 600 + (r.fits ? 0 : 50); if (v < score - 1e-6) { score = v; best = { ...q, copies: t.copies }; } } return best;
}
/** One plate with several copies in a grid. */
function plate(o: Soup, n: number, t: Transform): Soup { const b = bounds(o), w = b.max[0] - b.min[0] + 6, d = b.max[1] - b.min[1] + 6; let c = 1, sz = Infinity; for (let i = 1; i <= n; i++) { const m = Math.max(i * w, Math.ceil(n / i) * d); if (m < sz - 1e-6) { sz = m; c = i; } } const rows = Math.ceil(n / c), r = new Float32Array(o.length * n); for (let k = 0; k < n; k++) { const dx = ((k % c) - (c - 1) / 2) * w, dy = (Math.floor(k / c) - (rows - 1) / 2) * d; for (let i = 0; i < o.length; i += 3) { const j = k * o.length + i; r[j] = o[i] + dx; r[j + 1] = o[i + 1] + dy; r[j + 2] = o[i + 2]; } } void t; return r; }
export function applyTransform(s: Soup, t: Transform): Soup {
  const r = Math.PI / 180, [cx, sx, cy, sy, cz, sz] = [Math.cos(t.rx * r), Math.sin(t.rx * r), Math.cos(t.ry * r), Math.sin(t.ry * r), Math.cos(t.rz * r), Math.sin(t.rz * r)], o = new Float32Array(s.length);
  for (let i = 0; i < s.length; i += 3) { let x = s[i] * t.scale, y = s[i + 1] * t.scale, z = s[i + 2] * t.scale; [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; [x, y] = [x * cz - y * sz, x * sz + y * cz]; o[i] = x; o[i + 1] = y; o[i + 2] = z; }
  const b = bounds(o), mx = (b.min[0] + b.max[0]) / 2, my = (b.min[1] + b.max[1]) / 2; for (let i = 0; i < o.length; i += 3) { o[i] += t.x - mx; o[i + 1] += t.y - my; o[i + 2] -= b.min[2]; } return (t.copies ?? 1) > 1 ? plate(o, t.copies!, t) : o;
}
/** Segments [x0,y0,x1,y1,...] where the plane z cuts the mesh. */
export function sliceAt(s: Soup, z: number, idx?: number[]): number[] {
  const o: number[] = []; const one = (i: number) => { const p: number[] = []; for (let e = 0; e < 3; e++) { const a = i + e * 3, b = i + ((e + 1) % 3) * 3, za = s[a + 2] - z, zb = s[b + 2] - z; if (za < 0 !== zb < 0) { const k = za / (za - zb); p.push(s[a] + (s[b] - s[a]) * k, s[a + 1] + (s[b + 1] - s[a + 1]) * k); if (za < 0) p.push(-1); else p.push(1); } } if (p.length === 6) { if (p[2] < 0) o.push(p[0], p[1], p[3], p[4]); else o.push(p[3], p[4], p[0], p[1]); } };
  if (idx) for (const i of idx) one(i); else for (let i = 0; i < s.length; i += 9) one(i); return o;
}
export interface SliceResult { layers: number; minutes: number; grams: number; metres: number; dims: [number, number, number]; fits: boolean; overhang: number; contact: number; paths: number[][]; every: number; volume: number; risks: { text: string; p: number }[] }
export function slice(s: Soup, st: SliceSettings, filament: string, printer: PrinterSpec): SliceResult {
  const f = FILAMENTS.find(x => x.id === filament)!, b = bounds(s), dims = [0, 1, 2].map(i => b.max[i] - b.min[i]) as [number, number, number], layers = Math.max(1, Math.ceil(dims[2] / st.layer)), vol = volume(s), BD = printer.size ?? BED, MZ = printer.size ? printer.size + 20 : MAXZ;
  const fits = b.min[0] >= -BD / 2 - 0.01 && b.max[0] <= BD / 2 + 0.01 && b.min[1] >= -BD / 2 - 0.01 && b.max[1] <= BD / 2 + 0.01 && dims[2] <= MZ;
  // Sample up to 90 layers and scale: accurate enough, and quick for large meshes.
  const every = Math.max(1, Math.ceil(layers / 90)), n = Math.ceil(layers / every), bucket: number[][] = Array.from({ length: n }, () => []), H = every * st.layer;
  for (let i = 0; i < s.length; i += 9) { const z0 = Math.min(s[i + 2], s[i + 5], s[i + 8]), z1 = Math.max(s[i + 2], s[i + 5], s[i + 8]); for (let k = Math.max(0, Math.floor(z0 / H - 0.51)); k < n && k * H + st.layer / 2 <= z1; k++) bucket[k].push(i); }
  const paths: number[][] = []; let outline = 0, area = 0; for (let k = 0; k < n; k++) { const seg = sliceAt(s, Math.min(k * H + st.layer * 0.5, dims[2] * 0.999), bucket[k]); let L = 0, A = 0; for (let i = 0; i < seg.length; i += 4) { L += Math.hypot(seg[i + 2] - seg[i], seg[i + 3] - seg[i + 1]); A += seg[i] * seg[i + 3] - seg[i + 2] * seg[i + 1]; } outline += L * every; area += (Math.abs(A) / 2) * every; paths.push(seg); }
  let over = 0, contact = 0, total = 0; for (let i = 0; i < s.length; i += 9) { const ux = s[i + 3] - s[i], uy = s[i + 4] - s[i + 1], uz = s[i + 5] - s[i + 2], vx = s[i + 6] - s[i], vy = s[i + 7] - s[i + 1], vz = s[i + 8] - s[i + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, a = l / 2, top = Math.max(s[i + 2], s[i + 5], s[i + 8]); total += a; if (nz / l < -0.72) { if (top < 0.15) contact += a; else over += a; } }
  const lw = 0.45, avgA = area / layers, avgL = outline / layers, shell = Math.min(avgA, avgL * lw * st.walls), solidLayers = Math.min(1, 8 / layers), fill = Math.max(0, avgA - shell) * (solidLayers + (1 - solidLayers) * (st.infill / 100));
  let mm3 = (shell + fill) * dims[2]; if (st.supports) mm3 += over * dims[2] * 0.06; if (st.brim) mm3 += (avgL * 5 + 78) * 0.2;
  const speed = Math.min(st.speed, printer.fast ? 250 : 110), pathLen = mm3 / (lw * st.layer), minutes = Math.max(3, pathLen / speed / 60 / 0.72 + layers * 0.035), grams = (mm3 / 1000) * f.density;
  const risks: SliceResult['risks'] = [], risk = (text: string, p: number) => { if (p > 0.01) risks.push({ text, p: clamp(p, 0, 0.97) }); };
  if (!st.supports) risk('unsupported overhangs sag', clamp((over / total) * 4 - 0.12, 0, 0.85)); const base = contact / Math.max(1, dims[2] * dims[2]); if (!st.brim) risk('part tips over, too little bed contact', contact < 60 ? 0.6 : clamp(0.35 - base * 1.6, 0, 0.6)); else risk('part tips over, too little bed contact', contact < 25 ? 0.25 : 0);
  const [n0, n1] = f.nozzle, dn = st.nozzle < n0 ? n0 - st.nozzle : st.nozzle > n1 ? st.nozzle - n1 : 0; risk(st.nozzle < n0 ? 'under-extrusion, nozzle too cold' : 'stringing and clogging, nozzle too hot', dn * 0.035); const db = st.bed < f.bed[0] ? f.bed[0] - st.bed : 0; risk('first layer does not stick, bed too cold', db * 0.028); if (st.bed > f.bed[1] + 5) risk('elephant foot, bed too hot', (st.bed - f.bed[1]) * 0.015);
  risk('corners warp off the bed', (printer.enclosed ? f.warp * 0.15 : f.warp) * clamp(Math.max(dims[0], dims[1]) / 90, 0.3, 1.5) * (st.brim ? 0.5 : 1)); if (st.speed > f.maxSpeed) risk('extruder cannot keep up', (st.speed - f.maxSpeed) * 0.009); if (!printer.fast && st.speed > 110) risk('ringing and layer shifts at this speed', (st.speed - 110) * 0.008); risk('worn printer loses steps', clamp((45 - printer.cond) / 60, 0, 0.7));
  return { layers, minutes, grams, metres: mm3 / (Math.PI * 0.875 ** 2) / 1000, dims, fits, overhang: over / total, contact, paths, every, volume: vol, risks };
}
export function fate(r: SliceResult, st: SliceSettings, printer: PrinterSpec, rng: Rng): { failAt: number; why: string; quality: number } {
  for (const k of r.risks) if (k.p > 0.12 && rng() < k.p * 0.8) return { failAt: 0.08 + rng() * 0.8, why: k.text, quality: 0 };
  const pen = r.risks.reduce((a, k) => a + k.p * 45, 0), q = 98 - (st.layer - 0.12) * 70 - Math.max(0, st.speed - (printer.fast ? 180 : 80)) * 0.12 - pen - (100 - printer.cond) * 0.12 - (st.walls < 2 ? 8 : 0) - (st.infill < 8 ? 8 : 0) + (printer.enclosed ? 3 : 0) + (rng() - 0.5) * 5; return { failAt: -1, why: '', quality: Math.round(clamp(q, 20, 100)) };
}
/** Ready-made settings. Players can start here and fine-tune later. */
export const PROFILES: { id: string; name: string; tip: string; set: Partial<SliceSettings> }[] = [
  { id: 'normal', name: 'Everyday', tip: 'Good for most parts.', set: { layer: 0.2, infill: 18, walls: 3, speed: 80 } }, { id: 'case', name: 'Case', tip: 'Tidy walls that hold screws.', set: { layer: 0.2, infill: 24, walls: 4, speed: 70, brim: true } },
  { id: 'fine', name: 'Fine detail', tip: 'Thin layers. Looks best, takes longer.', set: { layer: 0.12, infill: 18, walls: 3, speed: 60 } }, { id: 'strong', name: 'Strong', tip: 'Thick walls for parts under load.', set: { layer: 0.2, infill: 50, walls: 5, speed: 70 } }, { id: 'draft', name: 'Quick draft', tip: 'Rough and fast, to check a fit.', set: { layer: 0.28, infill: 10, walls: 2, speed: 110 } } ];
export interface Finding { what: string; value: string; ok: boolean; tip: string }
/** Measures a finished part. Everything follows from its quality and settings, so the same print always measures the same. */
export function measure(q: number, st: SliceSettings, d: [number, number, number], filament: string): Finding[] {
  const f = FILAMENTS.find(x => x.id === filament)!, e = 0.04 + (100 - q) * 0.006, hot = st.nozzle - f.nozzle[1], ra = st.layer * 60 + (100 - q) * 0.25;
  return [{ what: 'Width', value: `${(d[0] + e).toFixed(2)} mm, planned ${d[0].toFixed(2)}`, ok: e < 0.25, tip: 'Print slower to come closer to the planned size.' }, { what: 'Depth', value: `${(d[1] + e * 0.8).toFixed(2)} mm, planned ${d[1].toFixed(2)}`, ok: e < 0.25, tip: 'Print slower to come closer to the planned size.' }, { what: 'Height', value: `${(d[2] - e * 0.4).toFixed(2)} mm, planned ${d[2].toFixed(2)}`, ok: true, tip: '' }, { what: 'Surface', value: ra < 12 ? 'Smooth' : ra < 18 ? 'Fine layer lines' : 'Rough layer lines', ok: ra < 18, tip: 'Use thinner layers for a smoother surface.' }, { what: 'Strings', value: hot > 0 ? 'Thin hairs between walls' : 'None', ok: hot <= 0, tip: 'Lower the nozzle temperature.' }, { what: 'Walls', value: `${(st.walls * 0.45).toFixed(1)} mm thick`, ok: st.walls > 1, tip: 'Use at least two walls.' }];
}
export const maxRisk = (r: SliceResult) => 1 - r.risks.reduce((a, k) => a * (k.p > 0.12 ? 1 - k.p * 0.8 : 1), 1);
