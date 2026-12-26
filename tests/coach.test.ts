import { describe, expect, it } from 'vitest';
import { finishRecipe, moves, RECIPES, startRecipe } from '../src/pcb/coach';
import { drc, erc } from '../src/pcb/checks';
import { addSym, addWire, symPins } from '../src/pcb/model';
import { SKUS } from '../src/sim/catalog';
import { newGame } from '../src/sim/game';
describe('step-by-step boards', () => {
  for (const r of RECIPES) it(`${r.name}: every step can be done in order and ends in a board that can be made`, () => {
    const d = startRecipe(r.id); let n = 0, last = ''; for (let i = 0; i < 60; i++) { const m = moves(d).find(x => !x.done); if (!m) break; expect(m.title, 'stuck').not.toBe(last); last = m.title; m.auto(d); n++; }
    expect(moves(d).filter(m => !m.done).map(m => m.title)).toEqual([]); expect(n).toBeGreaterThan(r.parts.length + r.nets.length + 2); expect(erc(d).filter(i => i.level === 'error')).toEqual([]); expect(drc(d).filter(i => i.level === 'error')).toEqual([]); for (const [s] of r.items) expect(SKUS[s]).toBeTruthy();
    const g = newGame('career', 'learning', 'T', 1), c = g.cash; expect(finishRecipe(g, d).length).toBeGreaterThan(1); expect(g.cash).toBe(c + r.cash); expect(finishRecipe(g, d)).toEqual([]);
  });
  it('accepts parts that are wired the other way round, but not a wrong LED', () => { const d = startRecipe('light'), at = (s: string, p: string) => { const q = symPins(d.syms.find(x => x.part === s)!).find(x => x.name === p || x.n === p)!; return [q.x, q.y] as const; }, w = (a: readonly [number, number], b: readonly [number, number]) => addWire(d, a[0], a[1], b[0], b[1]); addSym(d, 'j-jst2', 0, 0); addSym(d, 's-tact', 12, -20); addSym(d, 'r-220', 40, 9); addSym(d, 'led-red', 60, 30);
    w(at('j-jst2', 'P1'), at('s-tact', '2')); w(at('s-tact', '1'), at('r-220', '2')); const k = () => moves(d).filter(m => m.group === 'Connect').map(m => m.done); expect(k()).toEqual([true, true, false, false]); w(at('r-220', '1'), at('led-red', 'K')); expect(k()[2]).toBe(false); });
});
