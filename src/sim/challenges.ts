import { uid } from '../core/rng';
import { abs, addXp, learn, toast } from './game';
import { project } from './projects';
import type { Circuit, GameState, ProjectState } from './types';
export interface Challenge { id: string; name: string; project: string; report: string; hint: string; code?: [string, string]; wire?: (c: Circuit) => Circuit; xp: number; topics: string[] }
const drop = (re: RegExp) => (c: Circuit): Circuit => { const i = c.wires.findIndex(w => re.test(`${w.a} ${w.b}`)); return { ...c, wires: c.wires.filter((_, k) => k !== i) }; };
/** Working designs with one deliberate fault each, in firmware or wiring. */
export const CHALLENGES: Challenge[] = [
  { id: 'dbg-pin', name: 'The missing green', project: 'traffic', report: 'Red and yellow work, green never lights up.', hint: 'What must happen to a pin before digitalWrite() can drive it?', code: ['  pinMode(GREEN, OUTPUT);\n', ''], xp: 25, topics: ['led'] },
  { id: 'dbg-cm', name: 'Twice as far', project: 'parking', report: 'The buzzer only sounds when the car is almost touching.', hint: 'Sound travels to the wall and back. Check the conversion to centimetres.', code: ['us / 58', 'us / 29'], xp: 30, topics: ['signals'] },
  { id: 'dbg-night', name: 'Day lamp', project: 'night', report: 'The lamp glows in sunshine and goes out at night.', hint: 'Read the two threshold lines aloud.', code: ['if (light < 220) on = true;\n  if (light > 500) on = false;', 'if (light < 220) on = false;\n  if (light > 500) on = true;'], xp: 30, topics: ['divider', 'adc'] },
  { id: 'dbg-lcd', name: 'Blank display', project: 'weather', report: 'The serial log is fine, but the display stays empty.', hint: 'Every I2C device has an address.', code: ['0x27', '0x3F'], xp: 35, topics: ['i2c'] },
  { id: 'dbg-gnd', name: 'Lost echo', project: 'parking', report: 'The distance sensor never answers. The code was checked twice.', hint: 'If the code is right, look at the wiring. Every module needs power and ground.', wire: drop(/\.TRIG/), xp: 35, topics: ['continuity'] },
];
export function startChallenge(g: GameState, id: string): ProjectState {
  const c = CHALLENGES.find(x => x.id === id)!, d = project(c.project), base = d.solution(), old = g.projects.find(p => p.challenge === id); if (old) return old;
  const p: ProjectState = { id: uid('prj'), template: d.id, name: `Debug: ${c.name}`, idea: false, budget: 0, deadline: 0, stage: 0, created: abs(g), asked: d.reqs.map(q => q.text), circuit: c.wire ? c.wire(base) : base, files: { 'main.ino': c.code ? d.code.replace(...c.code) : d.code }, compiled: false, tests: [], assembled: false, status: 'active', spent: 0, partsUsed: [], helped: false, needBox: false, challenge: id };
  g.projects.push(p); return p;
}
/** Rewards a solved challenge once. */
export function checkChallenge(g: GameState, p: ProjectState): boolean { const c = CHALLENGES.find(x => x.id === p.challenge); if (!c || !p.tests.length || !p.tests.every(t => t.ok || t.optional)) return false; if (!g.milestones[c.id]) { g.milestones[c.id] = g.day; addXp(g, c.xp); learn(g, c.topics); toast(g, `Bug found: ${c.name}`, 'good'); } return true; }
