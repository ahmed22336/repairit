import { describe, expect, it } from 'vitest';
import * as G from '../src/sim/game';
import { autoRepair, runTest } from '../src/sim/bench';
import { SUPPLIERS, RESEARCH } from '../src/sim/catalog';
import { acceptProject, assemble, bom, deliverProject, makeProject, project, runProjectTests } from '../src/sim/projects';
import { makeCustomer } from '../src/sim/people';
import { mulberry } from '../src/core/rng';
import type { GameState, Order } from '../src/sim/types';
const fresh = (seed = 5, pro = true) => G.newGame('career', pro ? 'pro' : 'learning', 'Test', seed);
const firstOrder = (g: GameState): Order => { for (let i = 0; i < 400 && !g.orders.length; i++) G.tick(g, 1); return g.orders[0]; };
describe('order loop', () => {
  it('first visitor brings a controller with a worn battery and pays for a good repair', () => {
    const g = fresh(), o = firstOrder(g); expect(o.device.def).toBe('controller'); expect(o.device.faults).toEqual(['batt']); expect(G.quoteOrder(g, o.id, o.fair).result).toBe('accept'); autoRepair(o.device, 1, () => 0); o.device.tested = runTest(o.device); expect(G.callCustomer(g, o.id)).toBeNull(); const cash = g.cash, s = G.settle(g, o.id, 'deliver'); expect(s.paid).toBeGreaterThan(0); expect(g.cash).toBe(cash + s.paid); expect(s.stars).toBeGreaterThanOrEqual(4); expect(g.milestones.repair).toBe(1); expect(g.history).toHaveLength(1); expect(g.journal).toContain('battery');
  });
  it('returning a broken device costs money and reputation', () => { const g = fresh(), o = firstOrder(g); G.quoteOrder(g, o.id, o.fair); o.device.tested = runTest(o.device); const c = g.cash, r = g.rep, s = G.settle(g, o.id, 'deliver'); expect(s.paid).toBeLessThan(0); expect(g.cash).toBeLessThan(c); expect(g.rep).toBeLessThan(r); expect(s.stars).toBe(1); });
  it('refund and replacement are distinct outcomes', () => { const a = fresh(), oa = firstOrder(a); G.quoteOrder(a, oa.id, oa.fair); const x = G.settle(a, oa.id, 'refund'); const b = fresh(), ob = firstOrder(b); G.quoteOrder(b, ob.id, ob.fair); const y = G.settle(b, ob.id, 'replace'); expect(y.stars).toBeGreaterThan(x.stars); expect(y.paid).toBeLessThan(x.paid + ob.quote); });
  it('negotiation counters, then the customer walks out', () => { const g = fresh(), o = firstOrder(g); const r = G.quoteOrder(g, o.id, o.budget * 3); expect(r.result).toBe('counter'); expect(r.counter).toBeLessThanOrEqual(G.willing(g, o)); let last = r; for (let i = 0; i < 5 && last.result === 'counter'; i++) last = G.quoteOrder(g, o.id, o.budget * 3); expect(last.result).toBe('leave'); expect(o.status).toBe('declined'); });
  it('no pickup without a test', () => { const g = fresh(), o = firstOrder(g); G.quoteOrder(g, o.id, o.fair); expect(G.callCustomer(g, o.id)).toMatch(/test/); });
});
describe('business', () => {
  it('buys, delivers and tracks spending', () => { const g = fresh(); const c = g.cash; expect(G.buy(g, 'usb-c', SUPPLIERS[1], 2)).toBeNull(); expect(g.cash).toBeLessThan(c); expect(g.deliveries).toHaveLength(1); const n = G.count(g, 'usb-c'); for (let i = 0; i < 700; i++) G.tick(g, 1); expect(G.count(g, 'usb-c')).toBe(n + 2); expect(g.deliveries).toHaveLength(0); expect(g.day).toBe(2); });
  it('refuses unaffordable purchases', () => { const g = fresh(); g.cash = 1; expect(G.buy(g, 'gpu', SUPPLIERS[1], 1)).toMatch(/cash/); expect(G.buyEquip(g, 'psu')).toMatch(/cash/); });
  it('research gates equipment', () => { const g = fresh(); g.cash = 9999; expect(G.buyEquip(g, 'hotair')).toMatch(/Research/); g.level = 5; g.rp = 9; expect(G.doResearch(g, 'smd')).toMatch(/Requires Controlled/); G.doResearch(g, 'solder2'); expect(G.doResearch(g, 'smd')).toBeNull(); expect(G.buyEquip(g, 'hotair')).toBeNull(); });
  it('stays consistent over a long simulated career', () => {
    const g = fresh(11); g.cash = 50000; g.level = 12; g.rep = 80; g.research = RESEARCH.map(r => r.id); for (const e of ['assembly', 'printer', 'diag', 'psu', 'microscope']) g.equipment[e] = 100; g.tier = 4; let served = 0;
    for (let i = 0; i < 60 * 24 * 14; i++) { G.tick(g, 2); for (const q of [...g.queue]) { if (q.kind === 'order') G.quoteOrder(g, q.order!, g.orders.find(o => o.id === q.order)!.fair); else if (q.kind === 'project') acceptProject(g, q.project!); else if (q.kind === 'complaint') G.acceptWarranty(g, q.order!); else if (q.kind === 'pickup') { G.settle(g, q.order!, 'deliver'); served++; } }
      for (const o of g.orders.filter(o => o.status === 'accepted' && !g.queue.some(q => q.order === o.id))) { autoRepair(o.device, 0.95, mulberry(i)); o.device.tested = runTest(o.device); G.callCustomer(g, o.id); } for (const c of g.contracts.filter(c => c.status === 'open')) G.acceptContract(g, c.id); if (g.applicants.length && g.employees.length < 2) G.hire(g, g.applicants[0].id);
      expect(Number.isFinite(g.cash)).toBe(true); if (g.min > 1440 || g.queue.length > 14) throw new Error(`bad state ${g.min} ${g.queue.length}`); }
    expect(served).toBeGreaterThan(40); expect(g.contracts.some(c => c.status === 'complete')).toBe(true); expect(g.rep).toBeGreaterThanOrEqual(0); expect(g.rep).toBeLessThanOrEqual(100); expect(JSON.parse(JSON.stringify(g)).day).toBe(g.day); expect(new Set(g.orders.map(o => o.device.def)).size).toBeGreaterThan(6);
  });
  it('technicians finish assigned jobs', () => { const g = fresh(3); const o = firstOrder(g); G.quoteOrder(g, o.id, o.fair); o.place = 'shelf'; g.research.push('staff'); g.tier = 2; g.applicants.push(G.makeApplicant(mulberry(2))); expect(G.hire(g, g.applicants[0].id)).toBeNull(); expect(G.assign(g, g.employees[0].id, o.id)).toBeNull(); for (let i = 0; i < 400 && o.status === 'staff'; i++) G.tick(g, 1); expect(o.status).toBe('accepted'); expect(o.device.tested).toBeTruthy(); });
});
describe('project business', () => {
  it('pays for a passing project and consumes parts', () => { const g = fresh(); const c = makeCustomer(mulberry(1), true); g.customers[c.id] = c; const p = makeProject(g, c, mulberry(1), 'traffic'); p.needBox = false; g.projects.push(p); acceptProject(g, p.id); const d = project('traffic'); p.circuit = d.solution(); p.files = { 'main.ino': d.code }; expect(assemble(g, p.id)).toMatch(/Missing/); for (const [s, n] of Object.entries(bom(p))) G.give(g, s, n); expect(assemble(g, p.id)).toBeNull(); expect(G.count(g, 'uno')).toBe(0); p.tests = runProjectTests(d, p.files, p.circuit).tests; const r = deliverProject(g, p.id); expect(r.paid).toBeGreaterThan(0); expect(r.stars).toBeGreaterThanOrEqual(4); });
  it('does not pay for a failing project', () => { const g = fresh(); const c = makeCustomer(mulberry(1), true); g.customers[c.id] = c; const p = makeProject(g, c, mulberry(1), 'traffic'); g.projects.push(p); acceptProject(g, p.id); const d = project('traffic'); p.circuit = d.solution(); p.files = { 'main.ino': d.starter }; p.tests = runProjectTests(d, p.files, p.circuit).tests; expect(deliverProject(g, p.id).paid).toBe(0); });
});
