import { describe, expect, it } from 'vitest';
import { BOARDS } from '../src/firmware/boards';
import { PART_TYPES } from '../src/firmware/circuit';
import { simulate, world } from '../src/firmware/simulator';
import { newGame } from '../src/sim/game';
import { SKUS } from '../src/sim/catalog';
import { boardDone, checkTask, finishTask, matchWire, nextWire, plan, TASKS, tasksFor } from '../src/sim/wiring';
import type { Circuit } from '../src/sim/types';
const done = (b: string, t: string): Circuit => { const p = plan(b, t); return { parts: p.parts, wires: p.steps.map(s => ({ a: s.a, b: s.b, color: '#fff' })) }; };
describe('boards', () => { for (const b of Object.values(BOARDS)) it(`${b.name} is consistent`, () => { const pins = PART_TYPES[b.id].pins.map(p => p.n); expect(new Set(pins).size).toBe(pins.length); for (const k of [...Object.keys(b.num), ...b.analog, b.sda, b.scl, ...b.rails.map(r => r[0]), 'GND']) expect(pins, k).toContain(k); expect(SKUS[b.sku]).toBeTruthy(); }); });
describe('wiring lessons', () => {
  for (const b of Object.values(BOARDS)) for (const t of tasksFor(b.id)) it(`${b.id}/${t.id} works when wired as told, and not before`, () => {
    const p = plan(b.id, t.id), c = done(b.id, t.id), files = { 'main.ino': p.code }, pins = new Set(p.parts.flatMap(q => PART_TYPES[q.type].pins.map(x => `${q.id}.${x.n}`))); for (const s of p.steps) { expect(pins, s.a).toContain(s.a); expect(pins, s.b).toContain(s.b); }
    for (const [i, s] of t.items.entries()) expect(SKUS[s[0]], `${i}`).toBeTruthy(); expect(checkTask(t.id, files, c)).toEqual({ ok: true, note: 'It works.' }); expect(checkTask(t.id, files, { parts: p.parts, wires: [] }).ok).toBe(false);
    const r = simulate(files, c, 3, world({ buttons: { btn: true } })); expect(r.sim!.issues).toEqual([]); expect(r.sim!.burnt.size).toBe(0); expect(nextWire(p, c)).toBe(-1); expect(nextWire(p, { parts: p.parts, wires: [] })).toBe(0);
  });
  it('accepts any ground pin and refuses wrong wires', () => { const p = plan('uno', 'blink'), c = { parts: p.parts, wires: [] }; expect(matchWire(p, c, 'mcu.GND2', 'led.K')).toBe(p.steps[2]); expect(matchWire(p, c, 'mcu.5V', 'led.K')).toBeNull(); });
  it('warns about 5 V on a 3.3 V board', () => { const p = plan('esp32', 'distance'), c = done('esp32', 'distance'); c.wires = c.wires.filter(w => !/r2|r3/.test(w.a + w.b)); c.wires.push({ a: 'sonar.ECHO', b: 'mcu.D18', color: '' }); expect(simulate({ 'main.ino': p.code }, c, 2, world()).sim!.issues.join()).toContain('3.3 V'); });
  it('rewards once and gives the board at the end', () => { const g = newGame('career', 'learning', 'T', 1), cash = g.cash; finishTask(g, 'uno', 'blink'); const after = g.cash; expect(after).toBeGreaterThan(cash); expect(finishTask(g, 'uno', 'blink')).toEqual([]); expect(g.cash).toBe(after); let last: string[] = []; for (const t of tasksFor('uno').slice(1)) last = finishTask(g, 'uno', t.id); expect(last.join()).toContain('Arduino Uno'); expect(boardDone(g, 'uno')).toBe(TASKS.length); });
});
