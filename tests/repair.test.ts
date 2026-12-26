import { describe, expect, it } from 'vitest';
import { mulberry } from '../src/core/rng';
import { activeFaults, autoRepair, blockers, canFit, canRemove, createDevice, diagnosticLog, fitComponent, fitPart, jointQuality, measure, overvoltage, pads, replaceBoard, runTest, supply } from '../src/sim/bench';
import { SKUS } from '../src/sim/catalog';
import { DEVICES } from '../src/sim/devices';
import { newPad, stepPad, traceQuality, verdict } from '../src/sim/soldering';
const mk = (d: string, f: string[]) => createDevice(d, f, mulberry(3));
describe('device definitions', () => {
  for (const d of Object.values(DEVICES)) it(`${d.id} is consistent`, () => {
    const ids = d.parts.map(p => p.id); expect(new Set(ids).size).toBe(ids.length); expect(new Set(d.comps.map(c => c.id)).size).toBe(d.comps.length);
    for (const p of d.parts) { p.req.forEach(q => q === '__never' || expect(ids, `${p.id} needs ${q}`).toContain(q)); if (p.sku) expect(SKUS[p.sku], p.sku).toBeTruthy(); p.fn?.forEach(f => expect(d.fns, `${p.id}:${f}`).toContain(f)); }
    for (const q of d.boardReq) expect(ids).toContain(q); expect(SKUS[d.boardSku]).toBeTruthy();
    for (const c of d.comps) { expect(c.pins.length, c.ref).toBeLessThanOrEqual(pads(c.kind).length); c.pins.forEach(n => expect(d.nets[n], `${c.ref} ${n}`).toBeTruthy()); c.drives?.forEach(n => expect(d.nets[n], n).toBeTruthy()); expect(SKUS[c.sku], c.sku).toBeTruthy(); c.fn.forEach(f => expect(d.fns, `${c.ref}:${f}`).toContain(f)); const h = Math.max(...pads(c.kind).map(p => Math.abs(p[0]))) * d.scale; expect(Math.abs(c.x) + h, `${c.ref} x`).toBeLessThan(d.board.w / 2 + 0.6); }
    for (const f of d.faults) { f.fn.forEach(n => expect(d.fns, `${f.id}:${n}`).toContain(n)); Object.keys(f.nets ?? {}).forEach(n => expect(d.nets[n], n).toBeTruthy()); if (f.trace) { const [a, i, b, j] = f.trace; expect(d.comps.find(c => c.id === a)!.pins[i]).toBe(d.comps.find(c => c.id === b)!.pins[j]); } if (f.type === 'module') expect(d.parts.find(p => p.id === f.part)!.sku, f.id).toBeTruthy(); }
  });
  for (const d of Object.values(DEVICES)) it(`${d.id} can be fully taken apart and rebuilt`, () => {
    const dev = mk(d.id, []); let n = 0; const seq: string[] = [];
    for (;;) { const p = d.parts.find(x => !dev.parts[x.id].off && canRemove(dev, x.id).ok); if (!p) break; dev.parts[p.id].off = true; seq.push(p.id); if (++n > 50) throw new Error('loop'); }
    expect(d.parts.filter(p => !dev.parts[p.id].off).every(p => p.req.includes('__never'))).toBe(true); for (const id of seq.reverse()) { expect(canFit(dev, id).ok, id).toBe(true); dev.parts[id].off = false; } expect(runTest(dev).score).toBeGreaterThan(90);
  });
  for (const d of Object.values(DEVICES)) for (const f of d.faults) it(`${d.id}/${f.id} fails, is observable, and can be repaired`, () => {
    const dev = mk(d.id, [f.id]); expect(runTest(dev).pass).toBe(false); expect(f.visual || f.nets || f.log, 'needs evidence').toBeTruthy();
    autoRepair(dev, 1, () => 0); expect(activeFaults(dev)).toEqual([]); const t = runTest(dev); expect(t.score, JSON.stringify(t.checks.filter(c => !c.ok))).toBeGreaterThanOrEqual(80);
  });
});
describe('nothing hides what the player has to reach', () => {
  for (const d of Object.values(DEVICES)) it(d.id, () => {
    const all = (id: string, o = new Set<string>()): Set<string> => { for (const q of d.parts.find(p => p.id === id)?.req ?? []) if (!o.has(q)) { o.add(q); all(q, o); } return o; }, bad: string[] = [];
    for (const p of d.parts) { if (p.req.includes('__never') || p.shape === 'pcb') continue; const gone = all(p.id); for (const q of d.parts) if (q !== p && !gone.has(q.id) && !q.ghost && q.pos[1] + q.size[1] / 2 > p.pos[1] + p.size[1] / 2 - 0.05 && Math.abs(q.pos[0] - p.pos[0]) < q.size[0] / 2 && Math.abs(q.pos[2] - p.pos[2]) < q.size[2] / 2 && !['box', 'padShell'].includes(q.shape)) bad.push(`${q.id} covers ${p.id}`); }
    expect(bad).toEqual([]);
  });
});
describe('measurements', () => {
  const psu = { source: 'psu' as const, volts: 3.8, limit: 1 }, off = { source: 'off' as const };
  it('shows stick drift as a shifted wiper voltage', () => { const d = mk('controller', ['drift-l']); expect(measure(d, { comp: 'ls', pin: 1 }, 'GND', 'V', psu).value).toBeCloseTo(2.21); expect(measure(d, { comp: 'rs', pin: 1 }, 'GND', 'V', psu).value).toBeCloseTo(1.65); });
  it('shows a short as low resistance and a current limit', () => { const d = mk('controller', ['cshort']); expect(measure(d, { comp: 'c5', pin: 0 }, 'GND', 'R', off).value).toBeLessThan(2); expect(measure(d, { comp: 'c5', pin: 0 }, 'GND', 'C', off).beep).toBe(true); expect(supply(d, psu).cc).toBe(true); expect(supply(mk('controller', []), psu).cc).toBe(false); });
  it('refuses resistance on a live board', () => expect(measure(mk('controller', []), { comp: 'c5', pin: 0 }, 'GND', 'R', psu).text).toBe('LIVE'));
  it('finds an open fuse and a cut trace', () => { const l = mk('laptop', ['fuse']); expect(measure(l, { comp: 'f1', pin: 0 }, { comp: 'f1', pin: 1 }, 'C', off).beep).toBe(false); const t = mk('laptop', ['trace']); expect(measure(t, { comp: 'u3', pin: 3 }, { comp: 'j5', pin: 0 }, 'C', off).beep).toBe(false); t.traces.trace.broken = false; expect(measure(t, { comp: 'u3', pin: 3 }, { comp: 'j5', pin: 0 }, 'C', off).beep).toBe(true); });
  it('scope loses the clock on a dead crystal', () => { const p = { source: 'psu' as const, volts: 9, limit: 1 }; expect(measure(mk('arduino', []), { comp: 'y1', pin: 0 }, 'GND', 'S', p).wave!.f).toBe(16e6); expect(measure(mk('arduino', ['xtal']), { comp: 'y1', pin: 0 }, 'GND', 'S', p).wave!.f).toBe(0); });
  it('overvoltage kills the regulator', () => { const d = mk('controller', []); expect(overvoltage(d, 12)).toBe('Power regulator'); expect(runTest(d).pass).toBe(false); });
  it('logs stay silent on dead boards', () => { expect(diagnosticLog(mk('controller', ['cshort'])).at(-1)!.m).toContain('No response'); expect(diagnosticLog(mk('controller', ['drift-l'])).some(l => l.m.includes('STICK_L'))).toBe(true); });
});
describe('repair consequences', () => {
  it('a new part without solder still fails', () => { const d = mk('controller', ['drift-l']); fitComponent(d, 'ls', 'oem'); expect(runTest(d).pass).toBe(false); });
  it('missing screws and economy parts lower the score', () => { const d = mk('controller', []); const a = runTest(d).score; d.parts.s1.off = d.parts.s2.off = true; expect(runTest(d).score).toBeLessThan(a); });
  it('replacing storage without backup loses data', () => { const d = mk('laptop', ['ssd']); fitPart(d, 'ssd', 'oem'); expect(d.dataLost).toBe(true); const e = mk('laptop', ['ssd']); e.found.push('backup'); fitPart(e, 'ssd', 'oem'); expect(e.dataLost).toBe(false); });
  it('board swap clears board faults', () => { const d = mk('controller', ['cshort', 'corr']); replaceBoard(d, 'oem'); expect(activeFaults(d)).toEqual([]); });
  it('screws hold covers', () => { const d = mk('controller', []); expect(canRemove(d, 'cover').ok).toBe(false); expect(blockers(DEVICES.controller, d, DEVICES.controller.parts.find(p => p.id === 'cover')!)).toHaveLength(4); });
});
describe('soldering', () => {
  const go = (tip: number, feed: number, dwell: number, power = 1) => { const p = newPad({ solder: 0, wet: 0, damage: 0 }); for (let t = 0; t < feed + dwell; t += 0.016) stepPad(p, 0.016, { tip, contact: 1, feed: p.temp > 190 && p.joint.solder < feed, suck: false, power }); return p.joint; };
  it('good technique makes a good joint', () => { const j = go(340, 1, 1.6); expect(verdict(j)).toBe('Good joint'); expect(jointQuality(j)).toBeGreaterThan(0.9); });
  it('too cold never melts, too hot burns', () => { expect(jointQuality(go(180, 1, 2))).toBe(0); expect(go(450, 1, 5).damage).toBeGreaterThan(0.2); });
  it('rushing leaves a cold joint', () => { const p = newPad({ solder: 1, wet: 0, damage: 0 }); for (let i = 0; i < 30; i++) stepPad(p, 0.016, { tip: 330, contact: 1, feed: false, suck: false, power: 1 }); expect(jointQuality(p.joint)).toBeLessThan(0.45); });
  it('scores traces by accuracy', () => { const l = Array.from({ length: 20 }, (_, i) => [i / 19, 0] as [number, number]); expect(traceQuality(l, [0, 0], [1, 0])).toBeGreaterThan(0.95); expect(traceQuality(l.map(([x], i) => [x, i % 2 ? 0.2 : -0.2]), [0, 0], [1, 0])).toBeLessThan(0.3); expect(traceQuality(l.slice(0, 8), [0, 0], [1, 0])).toBe(0); });
});
