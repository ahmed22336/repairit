/** Pure device logic: what a device's physical state means electrically and functionally. No rendering here. */
import { clamp, type Rng } from '../core/rng';
import { GRADES } from './catalog';
import { DEVICES } from './devices';
import type { CompDef, CompKind, DeviceDef, DeviceState, FaultDef, Grade, Joint, NetDef, PartDef, TestCheck, TestReport } from './types';

export const goodJoint = (): Joint => ({ solder: 1, wet: 1, damage: 0 });
export const emptyJoint = (): Joint => ({ solder: 0, wet: 0, damage: 0 });

export function jointQuality(j: Joint): number {
  if (j.solder < 0.3) return 0;
  const amount = j.solder < 0.75 ? 0.4 + (j.solder - 0.3) * 1.33 : j.solder <= 1.35 ? 1 : 1 - (j.solder - 1.35) * 0.9;
  return clamp(amount) * clamp(j.wet) * (1 - clamp(j.damage));
}
export const isBridge = (j: Joint) => j.solder > 2;
export const JOINT_FAIL = 0.45;

/** Pad positions per component kind, in local board units before the device scale is applied. */
export function pads(kind: CompKind): [number, number][] {
  switch (kind) {
    case 'cap': case 'res': case 'fuse': case 'led': return [[-0.24, 0], [0.24, 0]];
    case 'xtal': return [[-0.34, 0], [0.34, 0]];
    case 'ind': case 'elcap': return [[-0.42, 0], [0.42, 0]];
    case 'mosfet': return [[-0.3, 0.32], [0.3, 0.32], [0, -0.34]];
    case 'sot6': return [[-0.32, 0.34], [0, 0.34], [0.32, 0.34], [0.32, -0.34], [0, -0.34], [-0.32, -0.34]];
    case 'ic8': return [[-0.48, 0.46], [-0.16, 0.46], [0.16, 0.46], [0.48, 0.46], [0.48, -0.46], [0.16, -0.46], [-0.16, -0.46], [-0.48, -0.46]];
    case 'qfn': return [[-0.28, 0.62], [0.28, 0.62], [0.62, 0.28], [0.62, -0.28], [0.28, -0.62], [-0.28, -0.62], [-0.62, -0.28], [-0.62, 0.28]];
    case 'shield': return [[-0.5, 1.02], [0.5, 1.02], [1.02, 0.5], [1.02, -0.5], [0.5, -1.02], [-0.5, -1.02], [-1.02, -0.5], [-1.02, 0.5]];
    case 'conn': return [[-0.72, 0.5], [-0.24, 0.5], [0.24, 0.5], [0.72, 0.5]];
    case 'switch': return [[-0.42, 0.32], [-0.42, -0.32], [0.42, 0.32], [0.42, -0.32]];
    case 'usb': return [[-0.5, 0.5], [-0.3, 0.5], [-0.1, 0.5], [0.1, 0.5], [0.3, 0.5], [0.5, 0.5]];
    case 'stick': return [[-0.6, 0.95], [0, 0.95], [0.6, 0.95], [-0.6, -0.95], [0, -0.95], [0.6, -0.95]];
  }
}
/** Components with many pads come off cleanly only with hot air. */
export const needsHotAir = (k: CompKind) => k === 'qfn' || k === 'shield';

export function faultDefs(dev: DeviceState): FaultDef[] {
  const d = DEVICES[dev.def];
  return dev.faults.map(f => d.faults.find(x => x.id === f)!).filter(Boolean);
}

export function createDevice(defId: string, faults: string[], r: Rng, model?: string, id = 'dev'): DeviceState {
  const d = DEVICES[defId];
  const dev: DeviceState = {
    id, def: defId, model: model ?? d.models[Math.floor(r() * d.models.length)], faults, traces: {}, fw: 'ok', boardGrade: 'original', found: [], opened: false, dataLost: false, log: [], spent: 0, hints: 0, jointWork: [],
    parts: Object.fromEntries(d.parts.map(p => [p.id, { off: false, cond: Math.round(78 + r() * 20), loose: false, grade: 'original' as Grade }])),
    comps: Object.fromEntries(d.comps.map(c => [c.id, { present: true, grade: 'original' as Grade, cond: Math.round(80 + r() * 18), joints: pads(c.kind).map(goodJoint), dirt: 0 }])),
  };
  for (const f of faultDefs(dev)) {
    if (f.type === 'component') dev.comps[f.comp!].cond = 12;
    if (f.type === 'joint') dev.comps[f.comp!].joints.forEach((j, i) => { if (i < 3) { j.wet = 0.2; } });
    if (f.type === 'dirt') dev.comps[f.comp!].dirt = 1;
    if (f.type === 'trace') dev.traces[f.id] = { broken: true, q: 0 };
    if (f.type === 'loose') dev.parts[f.part!].loose = true;
    if (f.type === 'module') dev.parts[f.part!].cond = 14;
    if (f.type === 'firmware') dev.fw = 'corrupt';
    if (f.type === 'calibration') dev.fw = 'uncal';
  }
  return dev;
}

export function faultActive(dev: DeviceState, f: FaultDef): boolean {
  switch (f.type) {
    case 'component': { const c = dev.comps[f.comp!]; return c.present && c.grade === 'original' && c.cond < 40; }
    case 'joint': { const c = dev.comps[f.comp!]; return c.present && c.joints.some(j => jointQuality(j) < JOINT_FAIL); }
    case 'dirt': return dev.comps[f.comp!].present && dev.comps[f.comp!].dirt > 0.3;
    case 'trace': return !!dev.traces[f.id]?.broken;
    case 'loose': return dev.parts[f.part!].loose;
    case 'module': return dev.parts[f.part!].cond < 40;
    case 'firmware': return dev.fw === 'corrupt';
    case 'calibration': return dev.fw === 'uncal';
  }
}
export const activeFaults = (dev: DeviceState) => faultDefs(dev).filter(f => faultActive(dev, f));

export interface Evaluation { nets: Record<string, NetDef>; amps: number; fail: Record<string, string>; dead: boolean }
export function evaluate(dev: DeviceState, opts: { psu?: boolean } = {}): Evaluation {
  const d = DEVICES[dev.def];
  const nets: Record<string, NetDef> = Object.fromEntries(Object.entries(d.nets).map(([k, n]) => [k, { ...n }]));
  const fail: Record<string, string> = {};
  let amps = d.amps;
  const kill = (n: string) => { if (nets[n]) nets[n] = { ...nets[n], v: 0, wave: { type: 'dc', f: 0, amp: 0 } }; };
  for (const f of activeFaults(dev)) {
    const bypass = opts.psu && f.type === 'module';
    if (f.nets && !bypass) for (const [n, o] of Object.entries(f.nets)) nets[n] = { ...nets[n], ...o };
    if (f.amps) amps = Math.max(amps, f.amps);
    for (const fn of f.fn) fail[fn] ??= f.type === 'module' || f.type === 'loose' ? 'Module or connection fault' : 'Fails under test';
  }
  for (const c of d.comps) {
    const s = dev.comps[c.id];
    const known = activeFaults(dev).some(f => f.comp === c.id);
    if (!s.present) { c.drives?.forEach(kill); c.fn.forEach(fn => (fail[fn] ??= `${c.ref} is missing`)); continue; }
    if (known) continue;
    const bad = s.joints.some(j => jointQuality(j) < JOINT_FAIL), bridge = s.joints.some(isBridge);
    if (bridge) { c.fn.forEach(fn => (fail[fn] ??= `Solder bridge at ${c.ref}`)); amps = Math.max(amps, d.amps * 6 + 0.8); const p = c.pins.find(x => x !== 'GND'); if (p) nets[p] = { ...nets[p], v: 0.1, r: 0.5 }; }
    else if (bad) { c.drives?.forEach(kill); c.fn.forEach(fn => (fail[fn] ??= `Bad joint at ${c.ref}`)); }
    else if (s.cond < 40) { c.drives?.forEach(kill); c.fn.forEach(fn => (fail[fn] ??= `${c.ref} is damaged`)); }
  }
  for (const p of d.parts) {
    const s = dev.parts[p.id];
    if (s.off || s.cond < 25) p.fn?.forEach(fn => (fail[fn] ??= s.off ? `${p.name} is not connected` : `${p.name} is damaged`));
  }
  if (fail.Power) amps = activeFaults(dev).some(f => f.amps) ? amps : Math.min(amps, d.amps * 0.12) + (amps > d.amps * 3 ? amps : 0);
  return { nets, amps, fail, dead: !!fail.Power };
}

/* ---------- Measurement ---------- */
export type Probe = { comp: string; pin: number } | 'GND';
export type PowerState = { source: 'off' } | { source: 'internal' } | { source: 'psu'; volts: number; limit: number };
export interface Supply { on: boolean; volts: number; amps: number; cc: boolean; scale: number; note: string }

export function supply(dev: DeviceState, p: PowerState): Supply {
  const d = DEVICES[dev.def];
  if (p.source === 'off') return { on: false, volts: 0, amps: 0, cc: false, scale: 0, note: 'Output off' };
  const ev = evaluate(dev, { psu: p.source === 'psu' });
  if (p.source === 'internal') {
    const off = d.parts.find(x => x.fn?.includes('Power') && dev.parts[x.id].off);
    if (off) return { on: false, volts: 0, amps: 0, cc: false, scale: 0, note: `${off.name} is disconnected` };
    return { on: true, volts: d.volts, amps: ev.amps, cc: false, scale: 1, note: 'Device power' };
  }
  const ratio = p.volts / d.volts;
  if (p.volts < 0.2) return { on: true, volts: 0, amps: 0, cc: false, scale: 0, note: 'Set a voltage' };
  const draw = ev.amps * clamp(ratio, 0, 1.4);
  if (draw > p.limit) return { on: true, volts: p.volts * (p.limit / draw) * 0.6, amps: p.limit, cc: true, scale: 0.15, note: 'Current limit reached. The board is drawing too much.' };
  if (ratio < 0.85) return { on: true, volts: p.volts, amps: draw * 0.3, cc: false, scale: ratio * 0.5, note: `Undervoltage. This board expects ${d.volts} V.` };
  return { on: true, volts: p.volts, amps: draw, cc: false, scale: 1, note: ratio > 1.3 ? 'Overvoltage!' : 'Normal' };
}
/** Overvoltage kills the regulator. Returns the damaged component, if any. */
export function overvoltage(dev: DeviceState, volts: number): string | null {
  const d = DEVICES[dev.def];
  if (volts <= d.volts * 1.3) return null;
  const c = d.comps.find(x => x.sku === 'ic-reg' && dev.comps[x.id].present && dev.comps[x.id].cond >= 40);
  if (!c) return null;
  dev.comps[c.id].cond = 8;
  return c.name;
}

const comp = (d: DeviceDef, id: string) => d.comps.find(c => c.id === id)!;
export interface Reading { text: string; value: number | null; unit: string; beep?: boolean; wave?: { type: string; f: number; amp: number; dc: number }; net?: string }
function side(dev: DeviceState, d: DeviceDef, p: Probe) {
  if (p === 'GND') return { net: 'GND', open: false, c: null as CompDef | null };
  const c = comp(d, p.comp), s = dev.comps[p.comp];
  return { net: c.pins[p.pin], open: s.present && jointQuality(s.joints[p.pin]) < JOINT_FAIL, c };
}
export function measure(dev: DeviceState, red: Probe, black: Probe, mode: 'V' | 'R' | 'C' | 'S', power: PowerState): Reading {
  const d = DEVICES[dev.def], ev = evaluate(dev, { psu: power.source === 'psu' }), sup = supply(dev, power);
  const a = side(dev, d, red), b = side(dev, d, black);
  if (mode === 'V' || mode === 'S') {
    const cut = (s: typeof a, p: Probe) => s.open || (p !== 'GND' && traceCut(dev, d, p));
    const va = (cut(a, red) ? 0 : ev.nets[a.net].v) * sup.scale, vb = (cut(b, black) ? 0 : ev.nets[b.net].v) * sup.scale;
    if (mode === 'V') return { text: `${(va - vb).toFixed(2)} V`, value: va - vb, unit: 'V', net: a.net };
    const w = ev.nets[a.net].wave;
    const live = sup.scale >= 0.8 && !cut(a, red);
    return { text: '', value: va - vb, unit: 'V', net: a.net, wave: { type: live ? w?.type ?? 'dc' : 'dc', f: live ? w?.f ?? 0 : 0, amp: live ? w?.amp ?? 0 : 0, dc: va - vb } };
  }
  if (sup.on && sup.volts > 0) return { text: 'LIVE', value: null, unit: '', net: a.net };
  const R = resistance(dev, d, ev, red, black, a, b);
  if (mode === 'C') return { text: R < 30 ? `${R.toFixed(1)} Ω` : 'OPEN', value: R, unit: 'Ω', beep: R < 30, net: a.net };
  const t = R > 5e6 ? 'OL' : R >= 1e6 ? `${(R / 1e6).toFixed(2)} MΩ` : R >= 1000 ? `${(R / 1000).toFixed(2)} kΩ` : `${R.toFixed(1)} Ω`;
  return { text: t, value: R, unit: 'Ω', net: a.net };
}
function traceCut(dev: DeviceState, d: DeviceDef, p: Exclude<Probe, 'GND'>) {
  return d.faults.some(f => f.trace && dev.traces[f.id]?.broken && f.trace[2] === p.comp && f.trace[3] === p.pin);
}
function resistance(dev: DeviceState, d: DeviceDef, ev: Evaluation, red: Probe, black: Probe, a: ReturnType<typeof side>, b: ReturnType<typeof side>): number {
  if (a.open || b.open) return 1e9;
  const cutA = red !== 'GND' && traceCut(dev, d, red), cutB = black !== 'GND' && traceCut(dev, d, black);
  if (a.net === b.net) return (cutA || cutB) && !(red !== 'GND' && black !== 'GND' && red.comp === black.comp && red.pin === black.pin) ? 1e9 : 0.2;
  if (red !== 'GND' && black !== 'GND' && red.comp === black.comp && a.c && a.c.pins.length === 2 && dev.comps[red.comp].present) {
    const k = a.c.kind, bad = dev.comps[red.comp].cond < 40;
    if (k === 'fuse') return bad ? 1e9 : 0.1;
    if (k === 'ind') return bad ? 1e9 : 0.3;
    if (k === 'res') return bad ? (ev.nets[a.net].r < 200 || ev.nets[b.net].r < 200 ? 10 : 1e9) : 10000;
  }
  if (cutA || cutB) return 1e9;
  return ev.nets[a.net].r + ev.nets[b.net].r;
}

/* ---------- Mechanical ---------- */
export const blockers = (d: DeviceDef, dev: DeviceState, p: PartDef) => p.req.filter(q => q !== '__never' && !dev.parts[q].off);
export function canRemove(dev: DeviceState, id: string): { ok: boolean; why: string; force: boolean } {
  const d = DEVICES[dev.def], p = d.parts.find(x => x.id === id)!;
  if (p.req.includes('__never')) return { ok: false, why: 'This is the base of the device.', force: false };
  const b = blockers(d, dev, p);
  if (!b.length) return { ok: true, why: '', force: false };
  const names = b.map(q => d.parts.find(x => x.id === q)!.name);
  const label = names.length > 2 ? `${names.length} parts` : names.join(' and ');
  return { ok: false, why: `Held by ${label}.`, force: b.every(q => d.parts.find(x => x.id === q)!.shape === 'screw') && p.tool === 'spudger' };
}
export function canFit(dev: DeviceState, id: string): { ok: boolean; why: string } {
  const d = DEVICES[dev.def];
  // A part can go back only when everything it covers is already in place.
  const under = d.parts.filter(x => x.req.includes(id) && dev.parts[x.id].off);
  if (under.length) return { ok: false, why: `Refit ${under[0].name.toLowerCase()} first.` };
  return { ok: true, why: '' };
}
export const boardExposed = (dev: DeviceState) => DEVICES[dev.def].boardReq.every(p => dev.parts[p].off || p === 'pcb' || p === 'board');
export const boardWorkable = (dev: DeviceState) => DEVICES[dev.def].boardReq.every(p => dev.parts[p].off);
export const pcbPart = (d: DeviceDef) => d.parts.find(p => p.shape === 'pcb')!;
export const nextStep = (dev: DeviceState) => DEVICES[dev.def].parts.find(p => !dev.parts[p.id].off && canRemove(dev, p.id).ok);

/* ---------- Data and logs ---------- */
export function diagnosticLog(dev: DeviceState): { t: 'ok' | 'warn' | 'err'; m: string }[] {
  const d = DEVICES[dev.def];
  if (!d.usb) return [{ t: 'warn', m: `${d.name} has no data connection. Use bench instruments instead.` }];
  const ev = evaluate(dev), out: { t: 'ok' | 'warn' | 'err'; m: string }[] = [{ t: 'ok', m: `Probing ${dev.model} over service link` }];
  const act = activeFaults(dev);
  const silent = act.find(f => f.log === 'No response from device');
  if (silent || (ev.fail.Power && !act.some(f => f.fn.includes('Power') && f.log))) {
    out.push({ t: 'err', m: 'No response from device. Check the supply rails.' }); return out;
  }
  for (const f of act) out.push(f.log ? { t: 'err', m: f.log } : { t: 'warn', m: `Self-test failed: ${f.fn[0]}` });
  for (const fn of d.fns) if (!act.some(f => f.fn.includes(fn))) out.push(ev.fail[fn] ? { t: 'err', m: `${fn}: ${ev.fail[fn]}` } : { t: 'ok', m: `${fn}: passed` });
  out.push({ t: dev.fw === 'ok' ? 'ok' : 'warn', m: `Firmware: ${dev.fw === 'ok' ? 'valid signature' : dev.fw === 'uncal' ? 'calibration data missing' : 'image invalid'}` });
  return out;
}

/* ---------- Final test ---------- */
export const band = (s: number) => (s >= 95 ? 'Excellent' : s >= 80 ? 'Professional' : s >= 60 ? 'Functional, needs improvement' : 'Failed inspection');
export function runTest(dev: DeviceState, at = 0): TestReport {
  const d = DEVICES[dev.def], ev = evaluate(dev), checks: TestCheck[] = [];
  const add = (group: TestCheck['group'], name: string, score: number, note: string, ok = score >= 60) => checks.push({ group, name, ok, score: Math.round(score), note });

  const off = Object.entries(d.nets).filter(([n, nom]) => nom.v > 0.3 && Math.abs(ev.nets[n].v - nom.v) > nom.v * 0.1).map(([n]) => n);
  add('Electrical', 'Supply and signal levels', 100 - off.length * 45, off.length ? `Out of range: ${off.join(', ')}` : 'All nets within 10% of nominal');
  const over = ev.amps > d.amps * 1.5;
  add('Electrical', 'Power consumption', over ? 0 : 100, `${ev.amps.toFixed(2)} A (nominal ${d.amps} A)`);

  const all = d.comps.map(c => ({ c, s: dev.comps[c.id] }));
  const missing = all.filter(x => !x.s.present);
  const worked = all.filter(x => x.s.present).flatMap(x => x.s.joints.map(jointQuality));
  const jq = worked.length ? worked.reduce((a, b) => a + b, 0) / worked.length : 1, worst = worked.length ? Math.min(...worked) : 1;
  add('Components', 'Solder joints', clamp(jq * 0.4 + worst * 0.6) * 100, worst < JOINT_FAIL ? 'At least one joint is unreliable' : worst < 0.8 ? 'Joints hold, but some look rough' : 'Clean, well-wetted joints');
  const cond = all.filter(x => x.s.present).reduce((a, x) => Math.min(a, x.s.cond), 100);
  const dirty = Math.max(...all.map(x => x.s.dirt));
  add('Components', 'Component condition', missing.length ? 0 : Math.min(cond < 40 ? cond : 100, 100 - dirty * 70), missing.length ? `Missing: ${missing.map(x => x.c.ref).join(', ')}` : cond < 40 ? 'A component is failing' : dirty > 0.3 ? 'Residue on the board' : 'No damage found');

  const fails = Object.keys(ev.fail);
  for (const fn of d.fns) add('Function', fn, ev.fail[fn] ? 0 : 100, ev.fail[fn] ?? 'Passed');

  const offParts = d.parts.filter(p => dev.parts[p.id].off), scr = offParts.filter(p => p.shape === 'screw').length, big = offParts.filter(p => p.shape !== 'screw');
  const loose = d.parts.filter(p => dev.parts[p.id].loose).length;
  const shell = Math.min(...d.parts.filter(p => p.ghost).map(p => dev.parts[p.id].cond), 100);
  add('Assembly', 'Parts fitted', clamp(100 - scr * 14 - big.length * 45 - loose * 40, 0, 100), big.length ? `Not fitted: ${big.map(p => p.name).join(', ')}` : scr ? `${scr} screw${scr > 1 ? 's' : ''} missing` : loose ? 'A connection is loose' : 'Fully assembled');
  add('Assembly', 'Exterior condition', shell >= 70 ? 100 : shell, shell >= 70 ? 'No new marks' : 'Tool marks on the case');

  const grades = [...d.comps.map(c => dev.comps[c.id].grade), ...d.parts.map(p => dev.parts[p.id].grade), dev.boardGrade].filter(g => g !== 'original');
  const rel = clamp((grades.length ? Math.min(...grades.map(g => GRADES[g].rel)) : 0.95) * (0.5 + 0.5 * worst) * (dev.traces && Object.values(dev.traces).some(t => !t.broken && t.q < 0.6) ? 0.8 : 1) * (scr ? 0.93 : 1));
  add('Reliability', 'Expected lifetime', rel * 100, rel > 0.9 ? 'Should outlast the original' : rel > 0.7 ? 'Good' : 'May come back');

  const avg = (g: TestCheck['group']) => { const x = checks.filter(c => c.group === g); return x.reduce((a, c) => a + c.score, 0) / x.length; };
  let score = avg('Function') * 0.35 + avg('Electrical') * 0.2 + avg('Components') * 0.2 + avg('Assembly') * 0.15 + avg('Reliability') * 0.1;
  if (fails.length || big.length) score = Math.min(score, 57 - Math.min(30, (fails.length + big.length) * 4));
  score = Math.round(clamp(score, 0, 100));
  return { score, band: band(score), pass: score >= 60, checks, reliability: rel, at };
}

/* ---------- Mutations used by bench, staff and tests ---------- */
export function fitComponent(dev: DeviceState, id: string, grade: Grade) {
  const c = dev.comps[id];
  c.present = true; c.grade = grade; c.cond = GRADES[grade].cond; c.dirt = 0;
  c.joints = c.joints.map(j => ({ solder: 0, wet: 0, damage: j.damage }));
}
export function fitPart(dev: DeviceState, id: string, grade: Grade) {
  const d = DEVICES[dev.def], p = d.parts.find(x => x.id === id)!;
  dev.parts[id] = { off: true, cond: GRADES[grade].cond, loose: false, grade };
  if (p.data && !dev.found.includes('backup')) dev.dataLost = true;
}
export function replaceBoard(dev: DeviceState, grade: Grade) {
  const d = DEVICES[dev.def];
  if (d.comps.some(c => c.data) && !dev.found.includes('backup')) dev.dataLost = true;
  for (const c of d.comps) dev.comps[c.id] = { present: true, grade, cond: GRADES[grade].cond, joints: pads(c.kind).map(goodJoint), dirt: 0 };
  dev.traces = {}; dev.fw = 'ok'; dev.boardGrade = grade;
}
/** Used by hired technicians: resolve faults with a given workmanship quality from 0 to 1. */
export function autoRepair(dev: DeviceState, q: number, r: Rng) {
  for (const f of activeFaults(dev)) {
    if (r() > q + 0.25) continue;
    const joints = (id: string) => dev.comps[id].joints.forEach(j => { j.solder = 1; j.wet = clamp(q + 0.15); j.damage = 0; });
    if (f.type === 'component') { fitComponent(dev, f.comp!, 'oem'); joints(f.comp!); }
    if (f.type === 'joint') joints(f.comp!);
    if (f.type === 'dirt') dev.comps[f.comp!].dirt = 0;
    if (f.type === 'trace') dev.traces[f.id] = { broken: false, q };
    if (f.type === 'loose') dev.parts[f.part!].loose = false;
    if (f.type === 'module') { fitPart(dev, f.part!, 'oem'); dev.parts[f.part!].off = false; }
    if (f.type === 'firmware' || f.type === 'calibration') dev.fw = 'ok';
  }
  Object.values(dev.parts).forEach(p => (p.off = false));
}
