/** The repair manual: written steps for every fault of every device, taken from the same guide that leads the player at the bench. */
import { nextGuide, type Stage, type Step } from '../bench/guide';
import { mulberry, uid } from '../core/rng';
import { createDevice, emptyJoint, fitComponent, fitPart, goodJoint, runTest } from './bench';
import { SKUS } from './catalog';
import { makeCustomer } from './people';
import { DEVICES } from './devices';
import { abs, addXp, give, learn, makeOrder, pay, toast } from './game';
import type { DeviceState, FaultDef, GameState, Order, ToolId } from './types';
export interface Page { stages: { stage: Stage; steps: { title: string; text: string; tool?: string }[] }[]; tools: string[]; spare: string[]; why: string }
const TOOL: Partial<Record<ToolId, string>> = { hand: 'Hand', driver: 'Screwdriver', spudger: 'Spudger', microscope: 'Microscope', iron: 'Soldering iron', wick: 'Desolder pump', hotair: 'Hot-air station', brush: 'Brush and cleaner', trace: 'Wire repair', place: 'Tweezers' };
const TEACH: Record<FaultDef['type'], string> = {
  module: 'A complete part has worn out or failed. You do not repair the part itself. You take it out and fit a new one.', loose: 'Nothing is broken. A plug came loose, often after a fall. Always check the plugs before you buy anything.',
  component: 'One small part on the circuit board has died. You take the solder off, lift the part out, put a new one in the same way round and solder it.', joint: 'The part is fine, but its solder has cracked. That happens when something gets pulled or gets hot and cold many times. Melting it again with fresh solder fixes it.',
  dirt: 'Liquid or dust got inside. Residue between the pins carries current where it should not. Clean it before you replace anything.', trace: 'One of the thin copper tracks in the board is broken. A short piece of wire bridges the gap.', firmware: 'The hardware is fine. The program inside is damaged, so the device needs a fresh copy.', calibration: 'Everything works, but the device has forgotten its reference values. It has to measure them again.',
};
function apply(dev: DeviceState, s: Step) {
  const c = s.comp ? dev.comps[s.comp] : null, d = DEVICES[dev.def], f = d.faults.find(x => x.id === dev.faults[0])!;
  if (s.button === 'fit') { fitPart(dev, s.part!, 'oem'); return; } if (s.button === 'log') { dev.found.push(f.id); return; } if (s.button === 'backup') { dev.found.push('backup'); return; } if (s.button === 'flash' || s.button === 'calibrate') { dev.fw = 'ok'; return; } if (s.button === 'test') { dev.tested = runTest(dev); return; }
  if (s.part) { const p = dev.parts[s.part]; if (!p.off) p.off = true; else { p.off = false; p.loose = false; } return; }
  if (!c || !s.comp) return; if (s.phase === 'diagnose') dev.found.push(f.id); else if (s.tool === 'brush') c.dirt = 0; else if (s.tool === 'wick') c.joints = c.joints.map(emptyJoint); else if (s.tool === 'iron' || s.air === 'reflow') c.joints = c.joints.map(goodJoint); else if (s.air === 'remove') { c.present = false; c.joints = c.joints.map(emptyJoint); } else if (s.tool === 'place') { if (c.present) c.present = false; else fitComponent(dev, s.comp, 'oem'); } else if (s.tool === 'trace') { dev.traces[f.id] = { broken: false, q: 1 }; c.joints.forEach(j => { j.damage = 0; }); }
}
const cache = new Map<string, Page>();
export function manual(device: string, fault: string): Page {
  const key = `${device}/${fault}`, was = cache.get(key); if (was) return was; const dev = createDevice(device, [fault], mulberry(5)), f = DEVICES[device].faults.find(x => x.id === fault)!, out: Page = { stages: [], tools: [], spare: [], why: TEACH[f.type] }; let last = '';
  for (let i = 0; i < 160; i++) { const s = nextGuide(dev, () => true); if (s.phase === 'return') break; const id = JSON.stringify(s), base = s.title.replace(/^(Take out|Put) (?:the last screw|\d+ screws)( back)?$/, '$1 screws'); if (id === last) throw new Error(`${key} stands still at ${s.title}`); last = id;
    let g = out.stages.at(-1); if (!g || g.stage !== s.stage) out.stages.push(g = { stage: s.stage, steps: [] }); const p = g.steps.at(-1), screws = / screws$/.test(base); if (!(screws && p && /screw/.test(p.title))) g.steps.push({ title: s.title, text: s.text, tool: s.tool && TOOL[s.tool] });
    const t = s.tool && TOOL[s.tool]; if (t && !out.tools.includes(t)) out.tools.push(t); if (s.button === 'log' && !out.tools.includes('Diagnostics')) out.tools.push('Diagnostics'); if (s.sku && SKUS[s.sku] && !out.spare.includes(s.sku)) out.spare.push(s.sku); apply(dev, s); if (i === 159) throw new Error(`${key} never ends`); }
  cache.set(key, out); return out;
}
export const pkey = (device: string, fault: string) => `r:${device}:${fault}`;
export const practised = (g: GameState, device: string) => DEVICES[device].faults.filter(f => g.milestones[pkey(device, f.id)]).length;
/** Puts a training device on the shelf together with every spare part it needs. */
export function startPractice(g: GameState, device: string, fault: string): Order | string {
  if (g.orders.some(o => o.practice && o.place !== 'gone')) return 'Finish the practice device on your bench first, or put it away.'; const r = mulberry((g.seed + g.day * 77 + g.orders.length * 13) >>> 0), c = makeCustomer(r); c.name = 'Practice'; g.customers[c.id] = c;
  const o = makeOrder(g, c, r, { device, faults: [fault] }); o.device = createDevice(device, [fault], r, undefined, uid('dev')); Object.assign(o, { status: 'accepted', inspected: true, contract: undefined, place: 'shelf', deadline: abs(g) + 1e7, quote: 0, budget: 0, urgent: false, practice: true, symptom: [DEVICES[device].faults.find(f => f.id === fault)!.symptoms[0]] }); g.orders.push(o); for (const s of manual(device, fault).spare) give(g, s, 1); return o;
}
export function finishPractice(g: GameState, id: string): string {
  const o = g.orders.find(x => x.id === id)!, f = DEVICES[o.device.def].faults.find(x => x.id === o.device.faults[0])!, k = pkey(o.device.def, f.id), first = !g.milestones[k]; g.orders = g.orders.filter(x => x.id !== id); delete g.customers[o.customer]; if (!o.device.tested?.pass) return 'Practice device put away.'; if (!first) return 'Well done. You already had the reward for this one.';
  g.milestones[k] = g.day; const cash = 6 + f.diff * 4; pay(g, cash, 'Training', `Practice: ${f.name}`); addXp(g, 8 + f.diff * 6); learn(g, f.learn); if (practised(g, o.device.def) === DEVICES[o.device.def].faults.length) { g.rp++; toast(g, `You know every fault of the ${DEVICES[o.device.def].name}. One research point.`, 'good'); } return `Practice passed: ${cash} cash and ${8 + f.diff * 6} experience.`;
}
