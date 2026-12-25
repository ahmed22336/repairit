/** Small deterministic RNG helpers so jobs, faults and events are reproducible in tests. */
export type Rng = () => number;
export function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)];
export const range = (r: Rng, lo: number, hi: number) => lo + r() * (hi - lo);
export const irange = (r: Rng, lo: number, hi: number) => Math.floor(range(r, lo, hi + 1));
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export function weighted<T>(r: Rng, items: readonly T[], w: (t: T) => number): T {
  const total = items.reduce((s, i) => s + w(i), 0);
  let x = r() * total;
  for (const i of items) { x -= w(i); if (x <= 0) return i; }
  return items[items.length - 1];
}
let counter = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
