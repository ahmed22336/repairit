/** Finds and applies the differences between two game states, so friends only send each other what changed. Pure functions, no network. */
export type Key = string | number;
/** set: new value and the text or switch it replaced; add: a number went up or down; del: a field went away; put, cut, sort: list items by id; tag: names in a set; push: items added to the end after dropping some from the front. */
export type Op = ['set', Key[], unknown, unknown?] | ['add', Key[], number] | ['del', Key[]] | ['put', Key[], unknown] | ['cut', Key[], string] | ['sort', Key[], string[]] | ['tag', Key[], string[], string[]] | ['push', Key[], number, unknown[]];
type Obj = Record<string, unknown>;
/** Kept by each player for themselves. */
export const LOCAL = new Set(['toasts', 'drawers']);
/** Amounts two players may change at the same moment: the change is sent, not the total. */
const SUMS = /^(cash|xp|rp|rep|loan|stock\/.+|stats\/[a-z]+|equipment\/.+|fab\/(stock|parts)\/.+)$/;
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
/** What tells the items of a list apart. */
const idOf = (v: unknown): string | null => { if (!obj(v)) return null; const k = v.id ?? v.customer; return typeof k === 'string' ? k : null; };
const ids = (a: unknown[]): string[] | null => { const r: string[] = [], s = new Set<string>(); for (const v of a) { const k = idOf(v); if (k === null || s.has(k)) return null; s.add(k); r.push(k); } return r; };
const names = (a: unknown[]) => a.every(v => typeof v === 'string') && new Set(a).size === a.length;
const MARK = '@';
/** Compares by value, for lists of plain numbers and small objects. */
const same = (a: unknown, b: unknown): boolean => { if (Object.is(a, b)) return true; if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i])); if (obj(a) && obj(b)) { const k = Object.keys(a).filter(q => a[q] !== undefined), n = Object.keys(b).filter(q => b[q] !== undefined); return k.length === n.length && k.every(q => same(a[q], b[q])); } return false; };
export function diff(a: unknown, b: unknown, path: Key[] = [], out: Op[] = []): Op[] {
  if (Object.is(a, b)) return out;
  if (obj(a) && obj(b)) {
    for (const k of Object.keys(b)) { if (!path.length && LOCAL.has(k)) continue; const v = b[k], u = a[k]; if (v === undefined) continue; if (u === undefined) out.push(['set', [...path, k], v]); else diff(u, v, [...path, k], out); }
    for (const k of Object.keys(a)) if ((path.length || !LOCAL.has(k)) && a[k] !== undefined && b[k] === undefined) out.push(['del', [...path, k]]); return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length + b.length > 0 && a.every(v => idOf(v) !== null) && b.every(v => idOf(v) !== null)) {
      const x = ids(a), y = ids(b); if (x && y) { const was = new Map(x.map((k, i) => [k, a[i]])), now = new Set(y); for (const k of x) if (!now.has(k)) out.push(['cut', path, k]); y.forEach((k, i) => { if (was.has(k)) diff(was.get(k), b[i], [...path, MARK + k], out); else out.push(['put', path, b[i]]); }); const flow = [...x.filter(k => now.has(k)), ...y.filter(k => !was.has(k))]; if (flow.some((k, i) => k !== y[i])) out.push(['sort', path, y]); return out; }
    }
    if (names(a) && names(b)) { const x = new Set(a), y = new Set(b), more = b.filter(v => !x.has(v)) as string[], less = a.filter(v => !y.has(v)) as string[], flow = [...a.filter(v => y.has(v)), ...more]; if (flow.every((v, i) => v === b[i])) { if (more.length || less.length) out.push(['tag', path, more, less]); return out; } }
    for (let d = 0; d <= Math.min(a.length, 8); d++) { const keep = a.length - d; if (keep > b.length) continue; if (keep === 0 && a.length) break; let ok = true; for (let i = 0; i < keep && ok; i++) ok = Object.is(a[i + d], b[i]); if (ok) { if (d || b.length > keep) out.push(['push', path, d, b.slice(keep)]); return out; } }
    if (!same(a, b)) out.push(['set', path, b]); return out;
  }
  if (typeof a === 'number' && typeof b === 'number' && SUMS.test(path.join('/'))) { out.push(['add', path, b - a]); return out; }
  out.push(typeof a === 'string' || typeof a === 'boolean' ? ['set', path, b, a] : ['set', path, b]); return out;
}
export class Clash extends Error {}
const okKey = (k: Key) => typeof k === 'number' ? Number.isInteger(k) && k >= 0 : typeof k === 'string' && k.length < 200 && !BAD.has(k);
const seek = (a: unknown[], k: Key) => typeof k === 'string' && k.startsWith(MARK) ? a.findIndex(v => idOf(v) === k.slice(1)) : Number(k);
/** Rebuilds the path to one value and leaves everything else untouched. */
function change(root: unknown, path: Key[], fn: (v: unknown) => unknown, i = 0): unknown {
  if (i === path.length) return fn(root); const k = path[i]; if (!okKey(k)) throw new Clash('Bad key');
  if (Array.isArray(root)) { const n = seek(root, k); if (!(n >= 0 && n < root.length)) throw new Clash('That item is gone'); const v = change(root[n], path, fn, i + 1); if (Object.is(v, root[n])) return root; const c = root.slice(); c[n] = v; return c; }
  if (!obj(root)) throw new Clash('That place is gone'); const has = Object.prototype.hasOwnProperty.call(root, k); if (!has && i < path.length - 1) throw new Clash('That place is gone'); const v = change(has ? root[k] : undefined, path, fn, i + 1); if (v === undefined) { if (!has) return root; const { [k]: _gone, ...rest } = root; void _gone; return rest; } return has && Object.is(v, root[k]) ? root : { ...root, [k]: v };
}
/** Applies changes and returns a new state. With `strict`, changes based on something another player already changed are refused as a whole. */
export function apply<T>(state: T, ops: Op[], strict = false): T {
  let s: unknown = state;
  for (const o of ops) {
    const p = o[1]; if (!Array.isArray(p)) throw new Clash('Bad change'); if (p.length && LOCAL.has(String(p[0]))) continue;
    try {
      s = change(s, p, v => {
        const list = () => { if (!Array.isArray(v)) throw new Clash('Not a list'); return v; };
        switch (o[0]) {
          case 'set': if (strict && o.length > 3 && o[3] !== undefined && o[3] !== null && !same(v, o[3]) && !same(v, o[2])) throw new Clash('Somebody else was first'); return o[2];
          case 'add': { const n = Number(o[2]); if (!Number.isFinite(n)) throw new Clash('Bad number'); return (typeof v === 'number' ? v : 0) + n; }
          case 'del': return undefined;
          case 'put': { const a = list(), k = idOf(o[2]), i = a.findIndex(q => idOf(q) === k); if (i < 0) return [...a, o[2]]; const c = a.slice(); c[i] = o[2]; return c; }
          case 'cut': { const a = list(), c = a.filter(q => idOf(q) !== o[2]); if (c.length === a.length) { if (strict) throw new Clash('Somebody else was first'); return a; } return c; }
          case 'sort': { const a = list(), at = new Map(o[2].map((k, i) => [k, i])); return a.map((q, i) => [q, at.get(idOf(q) ?? '') ?? 1e6 + i] as const).sort((x, y) => x[1] - y[1]).map(q => q[0]); }
          case 'tag': { const a = list(), less = new Set(o[3]); return [...a.filter(q => !less.has(q as string) || o[2].includes(q as string)), ...o[2].filter(q => !a.includes(q))]; }
          case 'push': return [...list().slice(o[2]), ...o[3]];
          default: throw new Clash('Unknown change');
        }
      });
    } catch (e) { if (strict || !(e instanceof Clash)) throw e; /* On a friend's own copy a missing item simply means the host already removed it. */ }
  }
  return s as T;
}
/** Text form that also survives endless numbers. */
export const pack = (v: unknown) => JSON.stringify(v, (_k, x) => typeof x === 'number' && !Number.isFinite(x) ? { $n: String(x) } : x);
export const unpack = (t: string): unknown => JSON.parse(t, (k, x) => k === '__proto__' ? undefined : x && typeof x === 'object' && typeof x.$n === 'string' ? Number(x.$n) : x);

/** One player's view of a shared game: what the host has confirmed plus their own changes still on the way. */
export class Shared<T extends object> {
  private sent: T; private wait: { n: number; ops: Op[] }[] = []; private n = 0;
  constructor(public sure: T) { this.sent = sure; }
  /** Collects what the player changed since last time. Returns a parcel for the host, or null. */
  collect(view: T): { n: number; ops: Op[] } | null { const ops = diff(this.sent, view); this.sent = view; if (!ops.length) return null; const p = { n: ++this.n, ops }; this.wait.push(p); return p; }
  /** Takes news from the host and returns the state to show. Call collect() first. */
  receive(ops: Op[], done: number, view: T): T { this.sure = apply(this.sure, ops); this.wait = this.wait.filter(w => w.n > done); const keep: Record<string, unknown> = {}; for (const k of LOCAL) keep[k] = (view as Obj)[k]; let v = this.sure; for (const w of this.wait) v = apply(v, w.ops); v = { ...v, ...keep } as T; this.sent = v; return v; }
  get pending() { return this.wait.length; }
}
