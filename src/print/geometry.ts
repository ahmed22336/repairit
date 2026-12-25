/** Triangle-soup helpers plus the built-in parametric models. Units are millimetres, z is up. */
export type Soup = Float32Array; // 9 floats per triangle
export const triCount = (s: Soup) => s.length / 9;
export function bounds(s: Soup): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.length; i++) { const k = i % 3; if (s[i] < min[k]) min[k] = s[i]; if (s[i] > max[k]) max[k] = s[i]; } return { min, max };
}
export function volume(s: Soup): number { let v = 0; for (let i = 0; i < s.length; i += 9) v += s[i] * (s[i + 4] * s[i + 8] - s[i + 5] * s[i + 7]) - s[i + 1] * (s[i + 3] * s[i + 8] - s[i + 5] * s[i + 6]) + s[i + 2] * (s[i + 3] * s[i + 7] - s[i + 4] * s[i + 6]); return Math.abs(v / 6); }
type V = [number, number, number];
const quad = (o: number[], a: V, b: V, c: V, d: V) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
export function prism(o: number[], pts: [number, number][], z0: number, z1: number) {
  let area = 0; for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i], [u, v] = pts[(i + 1) % pts.length]; area += x * v - u * y; } if (area < 0) pts = [...pts].reverse();
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; quad(o, [x, y, z0], [u, v, z0], [u, v, z1], [x, y, z1]); o.push(cx, cy, z1, x, y, z1, u, v, z1, cx, cy, z0, u, v, z0, x, y, z0); });
}
const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const circle = (x: number, y: number, r: number, n = 40): [number, number][] => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * Math.PI * 2), y + r * Math.sin((i / n) * Math.PI * 2)]);
/** Open-top box with standoffs and a cable slot, assembled from non-overlapping blocks. */
export function enclosure(iw: number, id: number, ih: number, t = 2.4, slot = 12): Soup {
  const o: number[] = [], w = iw + t * 2, d = id + t * 2, h = ih + t, s = Math.min(slot, iw - 4) / 2;
  prism(o, rect(0, 0, w, d), 0, t); prism(o, rect(0, 0, t, d), t, h); prism(o, rect(w - t, 0, w, d), t, h); prism(o, rect(t, d - t, w - t, d), t, h);
  if (slot > 0) { prism(o, rect(t, 0, w / 2 - s, t), t, h); prism(o, rect(w / 2 + s, 0, w - t, t), t, h); prism(o, rect(w / 2 - s, 0, w / 2 + s, t), t, h * 0.45); } else prism(o, rect(t, 0, w - t, t), t, h);
  for (const [x, y] of [[t + 4, t + 4], [w - t - 4, t + 4], [t + 4, d - t - 4], [w - t - 4, d - t - 4]]) prism(o, circle(x, y, 2.6, 16), t, t + 4);
  return new Float32Array(o);
}
export function gear(teeth = 20, r = 22, th = 8): Soup { const p: [number, number][] = []; for (let i = 0; i < teeth; i++) for (const [f, k] of [[0, 0.88], [0.22, 0.88], [0.36, 1.06], [0.64, 1.06], [0.78, 0.88]]) { const a = ((i + f) / teeth) * Math.PI * 2; p.push([r * k * Math.cos(a), r * k * Math.sin(a)]); } const o: number[] = []; prism(o, p, 0, th); prism(o, circle(0, 0, r * 0.35), th, th + 6); return new Float32Array(o); }
export function stand(): Soup { const o: number[] = []; prism(o, rect(0, 0, 70, 80), 0, 5); prism(o, rect(0, 60, 70, 66), 5, 75); prism(o, rect(0, 0, 70, 6), 5, 17); prism(o, rect(10, 66, 16, 80), 5, 40); prism(o, rect(54, 66, 60, 80), 5, 40); return new Float32Array(o); }
export function chassis(): Soup { const o: number[] = []; prism(o, circle(0, 0, 55, 48), 0, 4); for (const [x, y] of [[-30, 30], [30, 30], [-30, -30], [30, -30]]) prism(o, circle(x, y, 4, 20), 4, 28); prism(o, rect(-12, 40, 12, 46), 4, 26); return new Float32Array(o); }
export function rocket(): Soup { const o: number[] = [], n = 36, prof: [number, number][] = [[10, 0], [12, 10], [13, 30], [12, 55], [8, 72], [3, 84], [0.01, 90]]; for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, [r0, z0] = prof[k], [r1, z1] = prof[k + 1]; quad(o, [r0 * Math.cos(a), r0 * Math.sin(a), z0], [r0 * Math.cos(b), r0 * Math.sin(b), z0], [r1 * Math.cos(b), r1 * Math.sin(b), z1], [r1 * Math.cos(a), r1 * Math.sin(a), z1]); } for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; o.push(0, 0, 0, 10 * Math.cos(b), 10 * Math.sin(b), 0, 10 * Math.cos(a), 10 * Math.sin(a), 0); } for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), P = (r: number, q: number): [number, number] => [r * c - q * s, r * s + q * c]; prism(o, [P(12.6, -1.2), P(26, -1.2), P(26, 1.2), P(12.6, 1.2)], 0, 20); } return new Float32Array(o); }
export function bracket(): Soup { const o: number[] = []; prism(o, rect(0, 0, 50, 30), 0, 5); prism(o, rect(0, 0, 5, 30), 5, 45); prism(o, rect(5, 12, 9, 18), 5, 30); prism(o, rect(9, 12, 22, 18), 5, 14); return new Float32Array(o); }
export const LIBRARY: { id: string; name: string; make: () => Soup }[] = [{ id: 'gear', name: 'Spur gear', make: () => gear() }, { id: 'stand', name: 'Phone stand', make: stand }, { id: 'chassis', name: 'Robot chassis plate', make: chassis }, { id: 'bracket', name: 'Sensor bracket', make: bracket }, { id: 'rocket', name: 'Display rocket', make: rocket }];
/** Estimate usable cavity of an open-topped model by probing free height above the floor. */
export function cavity(s: Soup): [number, number, number] | undefined {
  const { min, max } = bounds(s), W = max[0] - min[0], D = max[1] - min[1], H = max[2] - min[2]; if (W < 10 || D < 10 || H < 6) return undefined;
  const N = 48, top = new Float32Array(N * N).fill(-1);
  for (let i = 0; i < s.length; i += 9) {
    const x0 = Math.min(s[i], s[i + 3], s[i + 6]), x1 = Math.max(s[i], s[i + 3], s[i + 6]), y0 = Math.min(s[i + 1], s[i + 4], s[i + 7]), y1 = Math.max(s[i + 1], s[i + 4], s[i + 7]);
    const ax = s[i], ay = s[i + 1], bx = s[i + 3] - ax, by = s[i + 4] - ay, cx = s[i + 6] - ax, cy = s[i + 7] - ay, det = bx * cy - cx * by; if (Math.abs(det) < 1e-9) continue;
    for (let gx = Math.max(0, Math.ceil(((x0 - min[0]) / W) * N - 0.5)); gx < N && min[0] + ((gx + 0.5) / N) * W <= x1; gx++) for (let gy = Math.max(0, Math.ceil(((y0 - min[1]) / D) * N - 0.5)); gy < N && min[1] + ((gy + 0.5) / N) * D <= y1; gy++) { const px = min[0] + ((gx + 0.5) / N) * W - ax, py = min[1] + ((gy + 0.5) / N) * D - ay, u = (px * cy - cx * py) / det, v = (bx * py - px * by) / det; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const z = s[i + 2] + u * (s[i + 5] - s[i + 2]) + v * (s[i + 8] - s[i + 2]) - min[2], k = gx * N + gy; if (z > top[k]) top[k] = z; }
  }
  // Cells far below the rim belong to the cavity. Use the extent through the centre so walls and posts do not count.
  const c = N >> 1, floor = Math.min(...[c, c - 4, c + 4].map(q => top[q * N + q]).filter(z => z >= 0)); if (!(floor < H * 0.5)) return undefined; const low = (gx: number, gy: number) => top[gx * N + gy] >= 0 && top[gx * N + gy] < floor + (H - floor) * 0.2; let a = -1, b = -1, e = -1, f = -1;
  const mid = [c, c - 4, c + 4].find(q => low(q, q)); if (mid === undefined) return undefined;
  for (a = mid; a > 0 && low(a - 1, mid); a--); for (b = mid; b < N - 1 && low(b + 1, mid); b++); for (e = mid; e > 0 && low(mid, e - 1); e--); for (f = mid; f < N - 1 && low(mid, f + 1); f++);
  if (a === 0 || b === N - 1 || e === 0 || f === N - 1) return undefined;
  return [((b - a + 1) / N) * W, ((f - e + 1) / N) * D, H - top[mid * N + mid]].map(x => Math.round(x * 10) / 10) as [number, number, number];
}
