import { describe, expect, it } from 'vitest';
import { apply, Clash, diff, pack, Shared, unpack, type Op } from '../src/net/sync';
import { produce } from 'immer';
import { newGame, pay, tick, toast, give, settle } from '../src/sim/game';
import type { GameState } from '../src/sim/types';
const wire = <T,>(v: T) => unpack(pack(v)) as T;
const strip = (g: GameState) => JSON.parse(pack({ ...g, toasts: [], drawers: [] }));
const step = (g: GameState, f: (g: GameState) => void) => produce(g, d => { f(d as GameState); });
describe('shared game', () => {
  it('rebuilds the same state from differences over two weeks of play', () => {
    for (const mode of ['career', 'sandbox'] as const) { let g = newGame(mode, 'learning', 'T', 5), far = wire(g); for (let i = 0; i < 2600; i++) { const n = step(g, x => { tick(x, 7); if (i % 40 === 0) { give(x, 'solder', 2); pay(x, -3, 'Parts', 'x'); } if (i % 90 === 0 && x.queue[0]?.order) { const o = x.orders.find(q => q.id === x.queue[0].order)!; o.status = 'accepted'; o.inspected = true; x.queue.shift(); } }); far = apply(far, wire(diff(g, n))); g = n; if (i % 100 === 0) expect(strip(far)).toEqual(strip(g)); } expect(strip(far)).toEqual(strip(g)); expect(g.day).toBeGreaterThan(5); }
  });
  it('sends little while time passes', () => { const g = newGame('sandbox', 'learning', 'T', 5), n = step(g, x => { x.min += 1; }); expect(pack(diff(g, n)).length).toBeLessThan(60); });
  it('adds up money and parts two friends change at once', () => { const g = newGame('career', 'learning', 'T', 1), a = step(g, x => { pay(x, -20, 'Parts', 'a'); give(x, 'solder', 3); }), b = step(g, x => { pay(x, 50, 'Repair', 'b'); give(x, 'solder', 1); }); const r = apply(apply(g, wire(diff(g, a)), true), wire(diff(g, b)), true); expect(r.cash).toBe(450); expect(r.ledger).toHaveLength(2); expect(r.stock['solder:oem']).toBe(10); });
  it('refuses a second payment for the same customer', () => {
    let g = newGame('career', 'learning', 'T', 9); for (let i = 0; i < 400 && !g.queue.length; i++) g = step(g, x => tick(x, 5)); const id = g.queue[0].order!; g = step(g, x => { const o = x.orders.find(q => q.id === id)!; o.status = 'done'; o.quote = 40; o.device.tested = { score: 90, band: '', pass: true, checks: [], reliability: 1, at: 0 }; });
    const done = step(g, x => { settle(x, id, 'deliver'); }), ops = wire(diff(g, done)), once = apply(g, ops, true); expect(() => apply(once, ops, true)).toThrow(Clash);
  });
  it('keeps own changes while waiting and drops refused ones', () => {
    const host = { cash: 10, toasts: [], list: [{ id: 'a', s: 'x' }, { id: 'b', s: 'x' }] }, me = new Shared(host); let v: typeof host = { ...host, cash: 7, list: [{ id: 'a', s: 'mine' }, host.list[1]] }; const p = me.collect(v)!; expect(p.ops).toHaveLength(2);
    v = me.receive([['set', ['list', '@b', 's'], 'host'] as Op], 0, v); expect(v.cash).toBe(7); expect(v.list.map(q => q.s)).toEqual(['mine', 'host']); v = me.receive([], p.n, v); expect(v.cash).toBe(10); expect(v.list[0].s).toBe('x'); expect(me.collect(v)).toBeNull();
  });
  it('does not touch prototypes and rejects nonsense', () => { for (const o of [['set', ['__proto__', 'x'], 1], ['set', ['constructor'], 1], ['put', ['cash'], { id: 'a' }], ['what', ['cash'], 1], ['add', ['cash'], 'NaN'], ['set', 'cash', 1]]) expect(() => apply({ cash: 1 }, [o as unknown as Op], true)).toThrow(); expect(({} as Record<string, unknown>).x).toBeUndefined(); });
  it('leaves personal messages out', () => { const g = newGame('career', 'learning', 'T', 1); expect(diff(g, step(g, x => toast(x, 'hi')))).toEqual([]); });
});
