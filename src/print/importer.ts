/** Safe model import. Files are parsed as data only, with hard limits on size and complexity. */
import { unzip } from 'fflate';
import { bounds, triCount, type Soup } from './geometry';
export const LIMITS = { bytes: 25 * 1024 * 1024, step: 12 * 1024 * 1024, tris: 250_000, unzipped: 120 * 1024 * 1024, mm: 5000 };
export class ImportError extends Error {}
const bad = (m: string): never => { throw new ImportError(m); };
export const extOf = (n: string) => (n.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '');

export function parseSTL(buf: ArrayBuffer): Soup {
  const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : -1;
  if (n >= 0 && 84 + n * 50 === buf.byteLength) {
    if (n > LIMITS.tris) bad(`Too complex: ${n.toLocaleString()} triangles, the limit is ${LIMITS.tris.toLocaleString()}.`); const o = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) o[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true); return o;
  }
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(512, buf.byteLength))); if (!/^\s*solid/i.test(head)) bad('This is not a valid STL file. It may be truncated.');
  const t = new TextDecoder().decode(buf), o: number[] = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; let m; while ((m = re.exec(t))) { o.push(+m[1], +m[2], +m[3]); if (o.length > LIMITS.tris * 9) bad(`Too complex: more than ${LIMITS.tris.toLocaleString()} triangles.`); }
  if (o.length % 9) bad('The STL file ends in the middle of a triangle.'); return new Float32Array(o);
}
export function parseOBJ(text: string): Soup {
  const v: number[] = [], o: number[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); v.push(+p[1], +p[2], +p[3]); }
    else if (line.startsWith('f ')) { const ix = line.trim().split(/\s+/).slice(1).map(s => { const i = parseInt(s); return i < 0 ? v.length / 3 + i : i - 1; }); if (ix.some(i => !(i >= 0 && i < v.length / 3))) bad('The OBJ file refers to a vertex that does not exist.'); for (let i = 1; i < ix.length - 1; i++) for (const k of [ix[0], ix[i], ix[i + 1]]) o.push(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]); if (o.length > LIMITS.tris * 9) bad(`Too complex: more than ${LIMITS.tris.toLocaleString()} triangles.`); }
  } return new Float32Array(o);
}
type Mat = number[]; const ID: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const mat = (s: string | undefined): Mat => { const m = s?.trim().split(/\s+/).map(Number); return m?.length === 12 && m.every(Number.isFinite) ? m : ID; };
/** 3MF matrices are row vectors: v' = v * M. */
const mul = (a: Mat, b: Mat): Mat => { const o: number[] = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0)); return o; };
const attr = (s: string, n: string) => s.match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`))?.[1];
/** Regex-based reader, so no external entities are ever resolved and it also runs in a worker. */
export function parse3MFModel(xmls: string[]): Soup {
  const objs = new Map<string, { tri: number[]; comps: { id: string; m: Mat }[] }>(), items: { id: string; m: Mat }[] = []; let unit = 1;
  for (const x of xmls) {
    const u = attr(x.match(/<model[^>]*>/)?.[0] ?? '', 'unit'); if (u) unit = ({ micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 } as Record<string, number>)[u] ?? 1;
    for (const m of x.matchAll(/<object\s([^>]*)>([\s\S]*?)<\/object>/g)) {
      const v: number[] = [], tri: number[] = []; for (const q of m[2].matchAll(/<vertex\s([^>]*?)\/?>/g)) v.push(+attr(q[1], 'x')!, +attr(q[1], 'y')!, +attr(q[1], 'z')!);
      for (const q of m[2].matchAll(/<triangle\s([^>]*?)\/?>/g)) { for (const k of ['v1', 'v2', 'v3']) { const i = +attr(q[1], k)!; if (!(i >= 0 && i < v.length / 3)) bad('The 3MF file refers to a vertex that does not exist.'); tri.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); } if (tri.length > LIMITS.tris * 9) bad(`Too complex: more than ${LIMITS.tris.toLocaleString()} triangles.`); }
      objs.set(attr(m[1], 'id') ?? '', { tri, comps: [...m[2].matchAll(/<component\s([^>]*?)\/?>/g)].map(q => ({ id: attr(q[1], 'objectid') ?? '', m: mat(attr(q[1], 'transform')) })) });
    } for (const m of x.matchAll(/<item\s([^>]*?)\/?>/g)) items.push({ id: attr(m[1], 'objectid') ?? '', m: mat(attr(m[1], 'transform')) });
  }
  const o: number[] = []; const add = (id: string, m: Mat, d: number) => { const q = objs.get(id); if (!q || d > 8) return; for (let i = 0; i < q.tri.length; i += 3) { const [x, y, z] = [q.tri[i], q.tri[i + 1], q.tri[i + 2]]; o.push((x * m[0] + y * m[3] + z * m[6] + m[9]) * unit, (x * m[1] + y * m[4] + z * m[7] + m[10]) * unit, (x * m[2] + y * m[5] + z * m[8] + m[11]) * unit); } if (o.length > LIMITS.tris * 9) bad(`Too complex: more than ${LIMITS.tris.toLocaleString()} triangles.`); q.comps.forEach(c => add(c.id, mul(c.m, m), d + 1)); };
  if (items.length) items.forEach(i => add(i.id, i.m, 0)); else objs.forEach((_, id) => add(id, ID, 0)); return new Float32Array(o);
}
export function parse3MF(buf: ArrayBuffer): Promise<Soup> {
  return new Promise((res, rej) => { let total = 0, over = false; unzip(new Uint8Array(buf), { filter: f => { if (!/\.model$/i.test(f.name)) return false; total += f.originalSize; if (total > LIMITS.unzipped) { over = true; return false; } return true; } }, (e, files) => { if (e) return rej(new ImportError('This 3MF file is damaged or not a 3MF archive.')); if (over) return rej(new ImportError('The 3MF archive unpacks to more than 120 MB.')); const n = Object.keys(files); if (!n.length) return rej(new ImportError('No model was found in the 3MF archive.')); try { res(parse3MFModel(n.map(k => new TextDecoder().decode(files[k])))); } catch (x) { rej(x); } }); });
}
export function validate(s: Soup): Soup {
  const n = triCount(s); if (n < 4) bad('The file contains no printable geometry.'); if (n > LIMITS.tris) bad(`Too complex: ${n.toLocaleString()} triangles, the limit is ${LIMITS.tris.toLocaleString()}.`);
  for (let i = 0; i < s.length; i++) if (!Number.isFinite(s[i])) bad('The file contains invalid coordinates.'); const b = bounds(s), d = [0, 1, 2].map(i => b.max[i] - b.min[i]); if (Math.max(...d) > LIMITS.mm) bad('The model is larger than five metres. Check its units.'); if (Math.max(...d) < 0.01) bad('The model has no size.');
  const o = new Float32Array(s.length), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2; for (let i = 0; i < s.length; i += 3) { o[i] = s[i] - cx; o[i + 1] = s[i + 1] - cy; o[i + 2] = s[i + 2] - b.min[2]; } return o;
}
/** Main-thread entry: checks name and size, then parses in a worker that is terminated on timeout. */
export function importModel(file: File): Promise<Soup> {
  const ext = extOf(file.name); if (!['stl', 'obj', '3mf', 'step', 'stp'].includes(ext)) return Promise.reject(new ImportError(`.${ext || '?'} is not supported. Use STL, OBJ, 3MF or STEP.`));
  const lim = ext.startsWith('st') && ext !== 'stl' ? LIMITS.step : LIMITS.bytes; if (file.size > lim) return Promise.reject(new ImportError(`The file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${lim / 1048576} MB.`)); if (!file.size) return Promise.reject(new ImportError('The file is empty.'));
  return file.arrayBuffer().then(buf => new Promise<Soup>((res, rej) => { const w = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' }); const stop = setTimeout(() => { w.terminate(); rej(new ImportError('Conversion took too long and was stopped.')); }, 45000); const end = () => { clearTimeout(stop); w.terminate(); }; w.onmessage = e => { end(); if (e.data.ok) res(e.data.soup); else rej(new ImportError(e.data.error)); }; w.onerror = () => { end(); rej(new ImportError('The importer crashed on this file.')); }; w.postMessage({ ext, buf }, [buf]); }));
}
