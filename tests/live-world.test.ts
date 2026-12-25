import { describe, expect, it } from 'vitest';
import { compile } from '../src/firmware/compiler';
import { Simulation, type World } from '../src/firmware/simulator';
import { PROJECTS, testWorld } from '../src/sim/projects';
/** The player changes the world by hand while the program runs, with no scripted scenario. */
function run(type: string) { const def = PROJECTS.find(p => !p.printOnly && p.solution().parts.some(q => q.type === type))!, c = def.solution(), board = c.parts.some(p => p.type === 'esp32') ? 'esp32' : 'uno', src = (def as unknown as { firmware?: string }), w = testWorld(def, c), sim = new Simulation(c, w); return { def, c, board, src, w, sim }; }
const go = (type: string, code: string, change: (w: World, id: string) => void) => { const { c, board, w, sim } = run(type), r = compile({ 'main.ino': code }, board as 'uno'); if (!r.ok) throw new Error(JSON.stringify(r.diags)); sim.start(r.instantiate(sim)); sim.runTo(1, 1e9); const a = sim.serialOut.trim().split(/\s+/).at(-1); change(w, c.parts.find(p => p.type === type)!.id); sim.runTo(2, 1e9); return [Number(a), Number(sim.serialOut.trim().split(/\s+/).at(-1))]; };
const reader = (pin: string, digital = false) => `void setup() { Serial.begin(9600); pinMode(${pin}, INPUT); } void loop() { Serial.println(${digital ? 'digitalRead' : 'analogRead'}(${pin})); delay(50); }`;
const pinOf = (type: string, n: string) => { const { c } = run(type), id = c.parts.find(p => p.type === type)!.id, w = c.wires.find(x => x.a === `${id}.${n}` || x.b === `${id}.${n}`)!; return (w.a.startsWith(id) ? w.b : w.a).split('.')[1].replace(/^D/, '').replace('GPIO', ''); };
describe('live changes reach the running program', () => {
  it('turning a potentiometer', () => { const [a, b] = go('pot', reader(pinOf('pot', 'OUT')), (w, id) => { w.pots = { ...w.pots, [id]: 100 }; }); expect(a).toBeGreaterThan(450); expect(a).toBeLessThan(570); expect(b).toBeGreaterThan(1000); });
  it('soil getting wetter', () => { const [a, b] = go('soil', reader(pinOf('soil', 'AO')), w => { w.moisture = 95; }); expect(b).toBeGreaterThan(a + 200); });
  it('motion in front of the sensor', () => { const [a, b] = go('pir', reader(pinOf('pir', 'OUT'), true), w => { w.motion = !w.motion; }); expect(b).not.toBe(a); });
});
