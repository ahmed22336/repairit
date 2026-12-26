/** Business rules. Every function mutates a GameState draft; the UI and 3D world only call into here. */
import { bump, goalsTick, nightDrops } from './extras';
import { fabTick, newFab } from './fab';
import { clamp, irange, mulberry, pick, range, uid, weighted, type Rng } from '../core/rng';
import { activeFaults, autoRepair, createDevice, faultDefs, runTest } from './bench';
import { EQUIPMENT, GRADES, JOURNAL, MILESTONES, RESEARCH, SKUS, SUPPLIERS, TIERS, equip, stockKey, xpFor, type Supplier } from './catalog';
import { DEVICES } from './devices';
import { look, makeCustomer, personName, reaction, reviewText } from './people';
import { PROJECTS, makeProject, projectUnlocked } from './projects';
import type { Contract, Customer, DeviceState, Employee, GameState, Grade, HistoryEntry, Order, RequestType } from './types';

export const OPEN = 9 * 60, CLOSE = 19 * 60;
export const abs = (g: GameState) => g.day * 1440 + g.min;
export const clock = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
export const fmtAbs = (a: number) => a === null || a > 1e7 ? 'any time' : `Day ${Math.floor(a / 1440)}, ${clock(a % 1440)}`;
/** Small prices keep their cents. */ export const price = (n: number) => n < 20 && Math.round(n) !== n ? `$${n.toFixed(2)}` : money(n);
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
export const grng = (g: GameState): Rng => { g.seed = (g.seed * 1103515245 + 12345) >>> 0; return mulberry(g.seed); };
export const has = (g: GameState, id: string) => g.mode === 'sandbox' || g.research.includes(id);
export const owns = (g: GameState, id: string) => id in g.equipment;

export function newGame(mode: GameState['mode'], difficulty: GameState['difficulty'], shop: string, seed = Date.now() >>> 0): GameState {
  const sb = mode === 'sandbox';
  const g: GameState = {
    v: 1, mode, difficulty, shop, created: Date.now(), seed, day: 1, min: OPEN, cash: sb ? 100000 : 420, xp: 0, level: sb ? 20 : 1, rp: 0, rep: sb ? 80 : 20, tier: sb ? 6 : 0, loan: 0,
    customers: {}, orders: [], queue: [], nextVisit: 1440 + OPEN + 1, comebacks: [], bought: {}, stock: {}, deliveries: [], equipment: {}, research: sb ? RESEARCH.map(r => r.id) : [],
    employees: [], applicants: [], contracts: [], projects: [], models: [], printed: [], ledger: [], reviews: [], history: [], journal: [], milestones: {}, events: [],
    stats: { repairs: 0, failed: 0, pcb: 0, projects: 0, prints: 0, served: 0, revenue: 0, expenses: 0, satisfaction: [], joints: 0 },
    layout: {}, style: { wall: '#8a5546', floor: 'concrete', light: 'warm', desk: '#7a4f2e', decor: [] }, showcase: [], filament: 'fil-pla', tutorial: difficulty === 'learning' && !sb ? 0 : -1, drawers: [], toasts: [], fab: { ...newFab(sb), level: difficulty === 'pro' ? 'advanced' as const : 'beginner' as const },
  };
  for (const e of EQUIPMENT) if (e.start || sb) g.equipment[e.id] = 100;
  const start: [string, number][] = [['stick-module', 2], ['usb-c', 1], ['cap-ceramic', 3], ['tact-switch', 2], ['resistor', 3], ['solder', 6], ['flux', 2], ['ipa', 2], ['wire', 1], ['led', 2]];
  for (const [s, n] of start) g.stock[stockKey(s)] = n;
  if (sb) for (const s of Object.values(SKUS)) for (const gr of ['oem', 'premium', 'economy'] as Grade[]) g.stock[stockKey(s.id, gr)] = s.cat === 'filament' ? 5000 : 50;
  else g.stock['fil-pla:oem'] = 0;
  return g;
}

/* ---------- Feedback ---------- */
export function toast(g: GameState, text: string, kind: 'good' | 'bad' | 'info' = 'info') { g.toasts.push({ id: uid('t'), text, kind }); if (g.toasts.length > 6) g.toasts.shift(); }
export function learn(g: GameState, ids: string[]) { for (const i of ids) if (JOURNAL[i] && !g.journal.includes(i)) { g.journal.push(i); toast(g, `Journal: ${JOURNAL[i].title}`, 'info'); } }
export function milestone(g: GameState, id: string) {
  if (g.milestones[id] || g.mode === 'sandbox') return;
  const m = MILESTONES.find(x => x.id === id)!; g.milestones[id] = g.day; toast(g, `Milestone: ${m.name}`, 'good'); addXp(g, m.xp);
}
export function addXp(g: GameState, n: number) {
  if (g.mode === 'sandbox') return;
  g.xp += Math.round(n);
  while (g.xp >= xpFor(g.level)) { g.xp -= xpFor(g.level); g.level++; g.rp++; toast(g, `Level ${g.level}. You earned a research point.`, 'good'); }
}
export function addRep(g: GameState, n: number) { if (g.mode !== 'sandbox') g.rep = clamp(g.rep + n, 0, 100); }
export function pay(g: GameState, amount: number, cat: string, text: string) {
  if (g.mode === 'sandbox') return;
  amount = Math.round(amount * 100) / 100; g.cash += amount;
  g.ledger.push({ day: g.day, min: g.min, cat, text, amount }); if (g.ledger.length > 600) g.ledger.shift();
  if (cat === 'Loan') return; // borrowed money is neither income nor an expense
  if (amount > 0) g.stats.revenue += amount; else g.stats.expenses -= amount;
}

/* ---------- Inventory and market ---------- */
export const count = (g: GameState, sku: string, grade?: Grade) => grade ? g.stock[stockKey(sku, grade)] ?? 0 : (['oem', 'premium', 'economy', 'original'] as Grade[]).reduce((s, x) => s + (g.stock[stockKey(sku, x)] ?? 0), 0);
export function take(g: GameState, sku: string, n = 1, grade?: Grade): Grade | null {
  const order: Grade[] = grade ? [grade] : ['oem', 'premium', 'economy', 'original'];
  if (count(g, sku, grade) < n) return null;
  let left = n, used: Grade = order[0];
  for (const x of order) { const k = stockKey(sku, x), u = Math.min(left, g.stock[k] ?? 0); if (u > 0) { g.stock[k] -= u; left -= u; used = x; } }
  return used;
}
export const give = (g: GameState, sku: string, n = 1, grade: Grade = 'oem') => { g.stock[stockKey(sku, grade)] = (g.stock[stockKey(sku, grade)] ?? 0) + n; };
export const unitOf = (sku: string) => (SKUS[sku].cat === 'filament' ? 1000 : 1);

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function marketPrice(g: GameState, sku: string, s: Supplier): number {
  const daily = 0.92 + mulberry(hash(`${sku}${s.id}${g.day}`))() * 0.18;
  let m = s.mult * GRADES[s.grade].price * daily;
  for (const e of g.events) if (e.until > abs(g)) { if (e.kind === 'shortage' && e.sku === sku) m *= 1.7; if (e.kind === 'sale' && e.supplier === s.id) m *= 0.7; }
  return Math.max(0.5, Math.round(SKUS[sku].price * m * 100) / 100);
}
export function marketStock(g: GameState, sku: string, s: Supplier): number {
  const roll = mulberry(hash(`${sku}${s.id}${g.day}s`))();
  if (g.events.some(e => e.until > abs(g) && e.kind === 'shortage' && e.sku === sku) && s.id !== 'precision') return 0;
  const base = s.id === 'corner' ? (SKUS[sku].price > 60 ? 1 : Math.round(roll * s.stock) + 1) : roll < 0.06 ? 0 : Math.ceil(s.stock * (0.3 + roll * 0.7));
  return Math.max(0, base - (g.bought[`${s.id}:${sku}`] ?? 0));
}
export function buy(g: GameState, sku: string, s: Supplier, qty: number): string | null {
  const cost = marketPrice(g, sku, s) * qty;
  if (marketStock(g, sku, s) < qty) return 'Not enough stock at this supplier.';
  const fee = g.deliveries.some(d => d.supplier === s.id && d.arrives > abs(g)) ? 0 : s.fee;
  if (g.mode !== 'sandbox' && g.cash < cost + fee) return 'Not enough cash.';
  pay(g, -(cost + fee), 'Parts', `${qty} x ${SKUS[sku].name} (${s.name})`);
  g.bought[`${s.id}:${sku}`] = (g.bought[`${s.id}:${sku}`] ?? 0) + qty;
  const delay = g.events.some(e => e.kind === 'delay' && e.supplier === s.id && e.until > abs(g)) ? 1 : 0;
  if (s.days === 0 && !delay) { give(g, sku, qty * unitOf(sku), s.grade); toast(g, `${SKUS[sku].name} added to stock`, 'good'); }
  else g.deliveries.push({ id: uid('dl'), sku, grade: s.grade, qty: qty * unitOf(sku), arrives: (g.day + s.days + delay) * 1440 + OPEN + 10, supplier: s.id });
  return null;
}

/* ---------- Equipment ---------- */
export const cond = (g: GameState, id: string) => g.equipment[id] ?? 0;
export function wear(g: GameState, id: string, n: number) { if (id in g.equipment && g.mode !== 'sandbox') g.equipment[id] = clamp(g.equipment[id] - n, 0, 100); }
export const serviceCost = (g: GameState, id: string) => Math.ceil(equip(id).upkeep * (1 - cond(g, id) / 100) * 2.2 + 1);
export function service(g: GameState, id: string): string | null { const c = serviceCost(g, id); if (g.cash < c) return 'Not enough cash.'; pay(g, -c, 'Maintenance', `Service: ${equip(id).name}`); g.equipment[id] = 100; return null; }
export function buyEquip(g: GameState, id: string): string | null {
  const e = equip(id); if (owns(g, id)) return 'Already owned.';
  if (e.needs && !has(g, e.needs)) return `Research ${RESEARCH.find(r => r.id === e.needs)!.name} first.`;
  if (g.cash < e.price) return 'Not enough cash.';
  pay(g, -e.price, 'Equipment', e.name); g.equipment[id] = 100; toast(g, `${e.name} installed`, 'good'); return null;
}
export function doResearch(g: GameState, id: string): string | null {
  const r = RESEARCH.find(x => x.id === id)!;
  if (has(g, id)) return 'Already researched.'; if (g.level < r.level) return `Requires level ${r.level}.`; if (r.req && !has(g, r.req)) return `Requires ${RESEARCH.find(x => x.id === r.req)!.name}.`; if (g.rp < r.cost) return 'Not enough research points.';
  g.rp -= r.cost; g.research.push(id); toast(g, `Research complete: ${r.name}`, 'good'); return null;
}
export function upgradeTier(g: GameState): string | null {
  const t = TIERS[g.tier + 1]; if (!t) return 'You run the largest workshop there is.';
  if (g.level < t.level) return `Requires level ${t.level}.`; if (g.rep < t.rep) return `Requires reputation ${t.rep}.`; if (g.cash < t.cost) return 'Not enough cash.';
  pay(g, -t.cost, 'Workshop', t.name); g.tier++; toast(g, `Your workshop is now ${/^[aeiou]/i.test(t.name) ? 'an' : 'a'} ${t.name.toLowerCase().replace('3d', '3D')}`, 'good'); if (g.tier === 2) milestone(g, 'tier3'); if (g.tier === 5) milestone(g, 'tier6'); return null;
}
export function takeLoan(g: GameState): string | null { if (g.loan > 0) return 'Repay the current loan first.'; g.loan = 550; pay(g, 500, 'Loan', 'Short-term loan'); return null; }
export function repayLoan(g: GameState): string | null { if (g.cash < g.loan) return 'Not enough cash.'; pay(g, -500, 'Loan', 'Loan repaid'); if (g.loan > 500) pay(g, 500 - g.loan, 'Interest', 'Loan interest'); g.loan = 0; return null; }

/* ---------- Orders ---------- */
export const availableDevices = (g: GameState) => Object.values(DEVICES).filter(d => !d.unlock || has(g, d.unlock));
export function faultSolvable(g: GameState, devId: string, fid: string): boolean {
  const f = DEVICES[devId].faults.find(x => x.id === fid)!;
  if (f.type === 'firmware' || f.type === 'calibration') return owns(g, 'diag');
  return true;
}
export function partsCost(dev: DeviceState): number {
  const d = DEVICES[dev.def];
  return faultDefs(dev).reduce((s, f) => s + (f.comp && f.type === 'component' ? SKUS[d.comps.find(c => c.id === f.comp)!.sku].price : f.part && f.type === 'module' ? SKUS[d.parts.find(p => p.id === f.part)!.sku!].price : 2), 0);
}
export const fairPrice = (dev: DeviceState) => { const d = DEVICES[dev.def]; const diff = Math.max(...faultDefs(dev).map(f => f.diff)); return Math.round(partsCost(dev) * 1.35 + d.labor * (0.7 + diff * 0.22) + (dev.faults.length - 1) * 14); };

export function makeOrder(g: GameState, c: Customer, r: Rng, force?: { device: string; faults: string[] }): Order {
  const pool = availableDevices(g);
  const def = force ? DEVICES[force.device] : weighted(r, pool, d => (d.id === 'controller' ? (g.level < 3 ? 3 : 1) : 1.2));
  const cap = clamp(1 + Math.floor(g.level / 2) + (g.difficulty === 'pro' ? 1 : 0) + (has(g, 'premium') ? 1 : 0), 1, 5);
  let faults = force?.faults;
  if (!faults) {
    const ok = def.faults.filter(f => f.diff <= cap && faultSolvable(g, def.id, f.id));
    const first = pick(r, ok); faults = [first.id];
    if (g.level >= 4 && r() < (g.difficulty === 'pro' ? 0.3 : 0.16)) { const second = pick(r, ok); if (second.id !== first.id && (second.comp ?? second.part ?? second.type) !== (first.comp ?? first.part ?? first.type) && !(['firmware', 'calibration'].includes(first.type) && ['firmware', 'calibration'].includes(second.type))) faults.push(second.id); }
  }
  const device = createDevice(def.id, faults, r, undefined, uid('dev'));
  const fs = faultDefs(device), diff = Math.max(...fs.map(f => f.diff));
  const fair = Math.round(fairPrice(device) * (g.difficulty === 'pro' ? 1.2 : 1));
  const premium = has(g, 'premium') && r() < 0.3 ? 1.35 : 1;
  const gen = (c.personality === 'thrifty' ? 0.88 : c.personality === 'anxious' ? 1.15 : 1) * range(r, 0.92, 1.28) * (0.88 + g.rep / 320) * premium;
  const canBoard = fs.every(f => f.type === 'component' || f.type === 'joint' || f.type === 'trace');
  const request: RequestType = force ? 'standard' : def.comps.some(x => x.data) || def.parts.some(p => p.data) ? (r() < 0.35 ? 'data' : 'standard') : canBoard && r() < 0.25 ? 'component' : 'standard';
  const urgent = !force && r() < 0.1;
  return { id: uid('ord'), customer: c.id, device, symptom: fs.map(f => pick(r, f.symptoms)), budget: Math.round(fair * gen * (urgent ? 1.3 : 1)), quote: fair, fair, deadline: abs(g) + (urgent ? 1440 : irange(r, 2, 5) * 1440), diff, request, status: 'offered', created: abs(g), attempts: 0, explained: false, inspected: false, urgent, place: 'counter' };
}
export const maxQueue = (g: GameState) => 1 + Math.min(4, Math.ceil(g.tier / 1.5));
export const activeOrders = (g: GameState) => g.orders.filter(o => o.status === 'accepted' || o.status === 'staff');
export const shelfLimit = (g: GameState) => 3 + g.tier * 2;

export function spawnVisitor(g: GameState): void {
  const r = grng(g);
  if (g.mode === 'sandbox') return;
  const student = owns(g, 'assembly') && r() < 0.34 && g.projects.filter(p => p.status === 'active').length < 2 + g.tier;
  const known = Object.values(g.customers).filter(c => c.student === student && c.mood > 0.6 && !g.queue.some(q => q.customer === c.id) && !g.orders.some(o => o.customer === c.id && ['accepted', 'staff', 'offered'].includes(o.status)));
  const c = known.length && r() < 0.25 ? pick(r, known) : makeCustomer(r, student);
  g.customers[c.id] = c;
  if (student) {
    const p = makeProject(g, c, r); g.projects.push(p); g.queue.push({ customer: c.id, project: p.id, kind: 'project', since: abs(g) });
  } else {
    const first = g.orders.length === 0;
    const o = makeOrder(g, c, r, first ? { device: 'controller', faults: ['batt'] } : undefined);
    if (first) { c.personality = 'friendly'; c.patience = 1; o.budget = Math.round(o.fair * 1.25); }
    g.orders.push(o); g.queue.push({ customer: c.id, order: o.id, kind: 'order', since: abs(g) });
  }
}
/** What the customer is willing to pay right now. Explaining the bill raises it. */
export const willing = (g: GameState, o: Order) => { const c = g.customers[o.customer]; return Math.round(o.budget * (o.explained ? 1.1 : 1) * (c?.visits ? 1.04 : 1)); };
export type QuoteResult = { result: 'accept' | 'counter' | 'leave'; text: string; counter?: number };
export function quoteOrder(g: GameState, id: string, price: number): QuoteResult {
  const o = g.orders.find(x => x.id === id)!, c = g.customers[o.customer], w = willing(g, o);
  if (price <= w) {
    if (activeOrders(g).length >= shelfLimit(g)) return { result: 'counter', text: 'You have no shelf space left. Finish a job first, or decline.' };
    o.quote = price; o.status = 'accepted'; o.place = 'counter'; dequeue(g, c.id); c.mood = clamp(c.mood + (price < o.fair ? 0.08 : 0));
    toast(g, `New job: ${o.device.model}, ${money(price)}`, 'good');
    return { result: 'accept', text: price < w * 0.8 ? 'That is less than I expected. Deal!' : 'All right, that works for me. See you when it is ready.' };
  }
  c.patience -= price > w * 1.4 ? 0.4 : 0.22;
  if (c.patience <= 0.1) { declineOrder(g, id, true); return { result: 'leave', text: 'No. I will take it somewhere else.' }; }
  const counter = Math.round(w * 0.95);
  return { result: 'counter', counter, text: c.personality === 'technical' ? `The parts cannot cost that much. I would pay ${money(counter)}.` : `That is more than I planned. Could you do it for ${money(counter)}?` };
}
export function declineOrder(g: GameState, id: string, angry = false) {
  const o = g.orders.find(x => x.id === id)!; o.status = 'declined'; o.place = 'gone'; dequeue(g, o.customer); addRep(g, angry ? -1.5 : -0.4);
}
export const dequeue = (g: GameState, cust: string) => { g.queue = g.queue.filter(q => q.customer !== cust); };

/** Player put the finished device on the pickup tray. */
export function callCustomer(g: GameState, id: string): string | null {
  const o = g.orders.find(x => x.id === id)!;
  if (!o.device.tested) return 'Run a functional test first.';
  if (o.contract) { settle(g, id, 'deliver'); return null; }
  if (g.queue.some(q => q.order === id)) return 'The customer is already on the way.';
  g.queue.push({ customer: o.customer, order: id, kind: 'pickup', since: abs(g) }); return null;
}
const starsFor = (s: number) => (s >= 0.86 ? 5 : s >= 0.7 ? 4 : s >= 0.5 ? 3 : s >= 0.3 ? 2 : 1);
export interface Settlement { text: string; stars: number; paid: number }
export function settle(g: GameState, id: string, action: 'deliver' | 'refund' | 'replace'): Settlement {
  const o = g.orders.find(x => x.id === id)!, r = grng(g), c = g.customers[o.customer], d = DEVICES[o.device.def];
  const t = o.device.tested ?? runTest(o.device, abs(g));
  const late = Math.max(0, Math.ceil((abs(g) - o.deadline) / 1440));
  let paid = 0, sat = 0, text = '';
  const boardSwap = o.request === 'component' && o.device.boardGrade !== 'original';
  if (o.contract) return settleContract(g, o, t.score);
  if (action === 'deliver' && t.pass) {
    paid = Math.round(o.quote * Math.max(0.5, 1 - late * 0.12) * (t.score < 80 ? 0.9 : 1));
    if (t.score >= 95 && r() < 0.5) paid += Math.round(o.quote * 0.1);
    sat = clamp(t.score / 100 + (o.quote < o.fair ? 0.08 : o.quote > o.fair * 1.25 ? -0.1 : 0) - late * 0.12 - (o.device.dataLost ? (o.request === 'data' ? 0.6 : 0.25) : 0) - (boardSwap ? 0.25 : 0) - o.attempts * 0.08 + (o.tried ? 0.05 : 0)); if (o.tried && r() < 0.6) paid += Math.max(2, Math.round(o.quote * 0.05));
    text = o.device.dataLost && o.request === 'data' ? 'It turns on, but where are my files? I asked you to keep my data!' : boardSwap ? 'You swapped the whole board? I asked for a component repair.' : '';
    if (o.device.dataLost && o.request === 'data') paid = Math.round(paid * 0.4);
    pay(g, paid, 'Repairs', `${o.device.model} for ${c.name}`);
    bump(g, 'earned', paid); if (t.score >= 90) bump(g, 'neat'); if (o.tried) bump(g, 'shown');
    g.stats.repairs++; milestone(g, 'repair'); if (t.score >= 95) milestone(g, 'excellent');
    if (o.device.jointWork.length) { g.stats.pcb++; milestone(g, 'pcb'); }
    addXp(g, (16 + o.diff * 12) * (0.5 + t.score / 130) * (g.difficulty === 'pro' ? 1.35 : 1));
    if (r() < (1 - t.reliability) * 0.45) g.comebacks.push({ at: abs(g) + irange(r, 2, 6) * 1440, order: o.id });
  } else if (action === 'deliver') {
    // Handing back a device that fails inspection is the worst outcome: no pay, plus compensation.
    const comp = Math.round(Math.min(d.value * 0.25, 20 + o.quote * 0.3)); pay(g, -comp, 'Compensation', `${o.device.model} returned faulty`); paid = -comp; sat = 0.1; g.stats.failed++;
  } else if (action === 'refund') {
    const comp = o.parent ? o.quote : Math.round(8 + o.quote * 0.08); pay(g, -comp, 'Refunds', `${o.device.model} for ${c.name}`); paid = -comp; sat = o.parent ? 0.55 : 0.42; g.stats.failed++;
    text = 'Well, at least you were honest about it.';
  } else {
    const cost = Math.round(d.value * 0.72); pay(g, -cost, 'Replacements', `Replacement ${d.name}`); const inc = o.parent ? 0 : Math.round(o.quote); if (inc) pay(g, inc, 'Repairs', `${o.device.model} for ${c.name}`);
    paid = inc - cost; sat = 0.78; text = 'A replacement? That is generous, thank you.';
  }
  const stars = starsFor(sat);
  o.status = 'closed'; o.place = 'gone'; o.outcome = `${action}:${t.score}`;
  c.visits++; c.mood = clamp(c.mood * 0.4 + sat * 0.6); c.patience = clamp(c.patience + 0.2, 0.3, 1); c.history.push({ day: g.day, what: d.name, score: t.score });
  dequeue(g, c.id); g.stats.served++; if (g.stats.served === 10) milestone(g, 'served10'); if (g.stats.served === 100) milestone(g, 'served100');
  g.stats.satisfaction.push(sat); if (g.stats.satisfaction.length > 60) g.stats.satisfaction.shift();
  addRep(g, (stars - 2.6) * (stars >= 4 ? 1.5 : 2));
  const fb = text || reaction(c, stars, r);
  if (r() < 0.75 || stars <= 2) g.reviews.unshift({ id: uid('rv'), name: c.name, stars, text: reviewText(c, stars, d.name, late > 0, o.device.dataLost && o.request === 'data', r), day: g.day });
  log(g, { kind: 'repair', title: `${o.device.model} (${d.name})`, who: c.name, faults: faultDefs(o.device).map(f => f.name), work: [...o.device.log], score: t.score, income: Math.max(0, paid), expense: o.device.spent + Math.max(0, -paid), feedback: fb });
  learn(g, faultDefs(o.device).flatMap(f => f.learn));
  return { text: fb, stars, paid };
}
export function log(g: GameState, e: Omit<HistoryEntry, 'id' | 'day'>) { g.history.unshift({ ...e, id: uid('h'), day: g.day }); if (g.history.length > 200) g.history.pop(); }
export const satisfaction = (g: GameState) => (g.stats.satisfaction.length ? g.stats.satisfaction.reduce((a, b) => a + b, 0) / g.stats.satisfaction.length : 0);

function comeback(g: GameState, orderId: string) {
  const old = g.orders.find(o => o.id === orderId); if (!old || !g.customers[old.customer]) return;
  const r = grng(g), c = g.customers[old.customer];
  const device = createDevice(old.device.def, [pick(r, old.device.faults)], r, old.device.model, uid('dev'));
  const request = pick(r, ['refund', 'replacement', 'standard'] as RequestType[]);
  const o: Order = { ...old, id: uid('ord'), device, symptom: ['It worked for a few days, then the same problem came back.'], budget: 0, fair: old.fair, quote: old.quote, status: 'offered', created: abs(g), deadline: abs(g) + 2880, request, parent: old.id, attempts: 0, inspected: false, explained: false, place: 'counter', urgent: false, contract: undefined };
  g.orders.push(o); g.queue.push({ customer: c.id, order: o.id, kind: 'complaint', since: abs(g) }); toast(g, `${c.name} is back with a complaint`, 'bad');
}
/** Warranty case: fix it again for free. */
export function acceptWarranty(g: GameState, id: string) { const o = g.orders.find(x => x.id === id)!; o.status = 'accepted'; o.quote = 0; o.place = 'counter'; dequeue(g, o.customer); }

/* ---------- Contracts ---------- */
const CLIENTS = { bulk: ['Rent-a-Pad Arcade', 'City Library', 'Northside Hostel'], business: ['Halden Logistics', 'Bistro Verde', 'Medlin Dental'], school: ['Westfield High School', 'Polytechnic Lab 3', 'Maker Club Harbour'] };
export function offerContract(g: GameState, r: Rng) {
  const kind = pick(r, owns(g, 'assembly') ? (['bulk', 'business', 'school'] as const) : (['bulk', 'business'] as const));
  const devs = availableDevices(g).filter(d => d.value < 800);
  const c: Contract = { id: uid('con'), client: pick(r, CLIENTS[kind]), kind, text: '', qty: 1, done: 0, failed: 0, pay: 0, bonus: 0, deadline: 0, status: 'open', minRep: Math.round(range(r, 30, 60)) };
  if (kind === 'school') { const p = pick(r, PROJECTS.filter(x => projectUnlocked(g, x) && !x.printOnly)); c.project = p.id; c.pay = Math.round(p.budget * 1.7); c.text = `Build "${p.name}" as a classroom demonstrator.`; c.deadline = irange(r, 5, 8); }
  else { const d = pick(r, devs); c.device = d.id; c.qty = kind === 'bulk' ? irange(r, 3, 5) : irange(r, 2, 3); c.pay = Math.round((d.labor * 1.5 + 22) * c.qty * (kind === 'business' ? 1.25 : 1)); c.text = `Repair ${c.qty} units: ${d.name.toLowerCase()}.`; c.deadline = c.qty + 2; }
  c.bonus = Math.round(c.pay * 0.25); g.contracts.push(c); toast(g, `New contract offer from ${c.client}`, 'info');
}
export function acceptContract(g: GameState, id: string): string | null {
  const c = g.contracts.find(x => x.id === id)!, r = grng(g); if (g.rep < c.minRep) return `Requires reputation ${c.minRep}.`;
  c.status = 'active'; c.deadline = abs(g) + c.deadline * 1440;
  const cust: Customer = { ...makeCustomer(r), id: `client-${c.id}`, name: c.client }; g.customers[cust.id] = cust;
  if (c.device) for (let i = 0; i < c.qty; i++) { const o = makeOrder(g, cust, r, undefined); const dv = DEVICES[c.device]; const f = pick(r, dv.faults.filter(x => x.diff <= 3 && faultSolvable(g, dv.id, x.id))); o.device = createDevice(dv.id, [f.id], r, undefined, uid('dev')); Object.assign(o, { symptom: [pick(r, f.symptoms)], fair: Math.round(c.pay / c.qty), quote: Math.round(c.pay / c.qty), budget: 0, diff: f.diff, request: 'standard', status: 'accepted', contract: c.id, deadline: c.deadline, place: 'shelf', urgent: false }); g.orders.push(o); }
  else { const p = makeProject(g, cust, r, c.project); p.status = 'active'; p.contract = c.id; p.budget = c.pay; p.deadline = c.deadline; g.projects.push(p); }
  return null;
}
function settleContract(g: GameState, o: Order, score: number): Settlement {
  const c = g.contracts.find(x => x.id === o.contract)!, ok = score >= 60; o.status = 'closed'; o.place = 'gone';
  if (ok) { c.done++; g.stats.repairs++; milestone(g, 'repair'); addXp(g, 20 + o.diff * 10); if (o.device.jointWork.length) g.stats.pcb++; } else { c.failed++; g.stats.failed++; }
  log(g, { kind: 'repair', title: o.device.model, who: c.client, faults: faultDefs(o.device).map(f => f.name), work: [...o.device.log], score, income: 0, expense: o.device.spent, feedback: ok ? 'Unit accepted' : 'Unit rejected' });
  learn(g, faultDefs(o.device).flatMap(f => f.learn));
  if (c.done + c.failed >= c.qty) finishContract(g, c); else toast(g, `${c.client}: ${c.done} of ${c.qty} units accepted`, ok ? 'good' : 'bad');
  return { text: ok ? 'Unit accepted by the client.' : 'The client rejected this unit.', stars: ok ? 5 : 1, paid: 0 };
}
export function finishContract(g: GameState, c: Contract) {
  const share = c.done / c.qty, onTime = abs(g) <= c.deadline, amount = Math.round(c.pay * share + (share === 1 && onTime ? c.bonus : 0));
  c.status = share >= 0.6 ? 'complete' : 'failed'; if (amount) pay(g, amount, 'Contracts', c.client); addRep(g, share === 1 ? 4 : share >= 0.6 ? 0 : -5); if (c.status === 'complete') { milestone(g, 'contract'); addXp(g, 60); }
  toast(g, `${c.client}: contract ${c.status}, ${money(amount)}`, c.status === 'complete' ? 'good' : 'bad');
}

/* ---------- Staff ---------- */
export function makeApplicant(r: Rng): Employee { const skill = range(r, 0.35, 0.9), name = personName(r); return { id: uid('emp'), name, skill, speed: range(r, 0.7, 1.3), focus: pick(r, ['repair', 'electronics', 'printing'] as const), wage: Math.round(18 + skill * 42), progress: 0, done: 0, look: look(r, name) }; }
export function hire(g: GameState, id: string): string | null {
  if (!has(g, 'staff')) return 'Research team management first.'; if (g.employees.length >= Math.max(1, g.tier - 1)) return 'Your workshop has no room for more staff.';
  const i = g.applicants.findIndex(a => a.id === id); g.employees.push(g.applicants.splice(i, 1)[0]); milestone(g, 'hire'); return null;
}
export function assign(g: GameState, emp: string, order: string): string | null {
  const e = g.employees.find(x => x.id === emp)!, o = g.orders.find(x => x.id === order)!; if (e.order) return `${e.name} is busy.`; if (o.diff > 3) return 'Too difficult for staff. This one is yours.'; if (o.place === 'bench' || o.place === 'carried') return 'Put the device on the shelf first.';
  o.status = 'staff'; o.place = 'shelf'; e.order = order; e.progress = 0; return null;
}
function staffTick(g: GameState, dm: number) {
  for (const e of g.employees) {
    if (!e.order) continue; const o = g.orders.find(x => x.id === e.order); if (!o || o.status !== 'staff') { e.order = undefined; continue; }
    e.progress += (dm * e.speed) / (70 + o.diff * 50); if (e.progress < 1) continue;
    const r = grng(g), q = clamp(e.skill + (e.focus === 'repair' ? 0.1 : e.focus === 'electronics' && o.diff > 1 ? 0.08 : 0) - o.diff * 0.05), cost = Math.round(partsCost(o.device) * 1.15);
    autoRepair(o.device, q, r); pay(g, -cost, 'Parts', `Parts used by ${e.name}`); o.device.spent += cost; o.device.log.push(`Repaired by ${e.name}`); o.device.tested = runTest(o.device, abs(g)); o.status = 'accepted'; o.place = 'shelf'; e.order = undefined; e.progress = 0; e.done++; e.skill = clamp(e.skill + 0.01, 0, 0.97);
    toast(g, `${e.name} finished ${o.device.model}: ${o.device.tested.score}/100`, o.device.tested.pass ? 'good' : 'bad');
  }
}

/* ---------- Printer time ---------- */
export function printTick(g: GameState, dm: number) {
  const p = g.print; if (!p || p.status !== 'printing' || p.paused) return;
  const before = p.elapsed; p.elapsed = Math.min(p.minutes, p.elapsed + dm);
  const used = (p.grams * (p.elapsed - before)) / p.minutes, k = stockKey(p.filament, 'oem'); let left = used;
  for (const gr of ['oem', 'premium', 'economy'] as Grade[]) { const kk = stockKey(p.filament, gr), u = Math.min(left, g.stock[kk] ?? 0); if (u > 0) { g.stock[kk] -= u; left -= u; } }
  if (left > 0.01) { p.paused = true; toast(g, 'Printer paused: filament ran out', 'bad'); g.stock[k] = Math.max(0, g.stock[k] ?? 0); return; }
  wear(g, owns(g, 'proprinter') ? 'proprinter' : 'printer', dm * (p.pro ? 0.005 : 0.012));
  if (p.failAt >= 0 && p.elapsed / p.minutes >= p.failAt) { p.status = 'failed'; toast(g, `Print failed: ${p.failWhy}`, 'bad'); return; }
  if (p.elapsed >= p.minutes) { p.status = 'done'; toast(g, `Print finished: ${p.name}`, 'good'); }
}

/* ---------- Time ---------- */
export function rollEvent(g: GameState, r: Rng) {
  const until = abs(g) + 1440 * irange(r, 1, 3), sup = pick(r, SUPPLIERS), sku = pick(r, Object.values(SKUS).filter(s => s.cat === 'component')), k = pick(r, ['shortage', 'delay', 'sale', 'maintenance', 'urgent'] as const);
  const text = k === 'shortage' ? `Component shortage: ${sku.name.toLowerCase()} prices are up` : k === 'delay' ? `${sup.name} reports delivery delays` : k === 'sale' ? `${sup.name} has 30% off everything` : '';
  if (k === 'maintenance') { const e = pick(r, Object.keys(g.equipment)); wear(g, e, 28); g.events.push({ id: uid('ev'), kind: k, until, text: `${equip(e).name} needs maintenance` }); }
  else if (k === 'urgent') { const c = makeCustomer(r); g.customers[c.id] = c; const o = makeOrder(g, c, r); o.urgent = true; o.deadline = abs(g) + 720; o.budget = Math.round(o.budget * 1.4); g.orders.push(o); g.queue.push({ customer: c.id, order: o.id, kind: 'order', since: abs(g) }); g.events.push({ id: uid('ev'), kind: k, until: abs(g) + 720, text: `Urgent order: ${c.name} needs a device today` }); }
  else { const e = { id: uid('ev'), kind: k, until, text, sku: k === 'shortage' ? sku.id : undefined, supplier: k === 'shortage' ? undefined : sup.id }; g.events.push(e); if (k === 'delay') g.deliveries.forEach(d => { if (d.supplier === sup.id) d.arrives += 1440; }); }
  toast(g, g.events[g.events.length - 1].text, k === 'sale' ? 'good' : 'info');
}
export function endDay(g: GameState) {
  const left = 1440 - g.min + OPEN; printTick(g, left); g.min += left; fabTick(g, left); g.min -= left; g.day++; g.min = OPEN; g.bought = {};
  if (g.mode === 'sandbox') return;
  const r = grng(g);
  pay(g, -TIERS[g.tier].rent, 'Rent', 'Rent and utilities');
  const w = g.employees.reduce((s, e) => s + e.wage, 0); if (w) pay(g, -w, 'Wages', `${g.employees.length} technician(s)`);
  if (g.loan > 0) g.loan = Math.round(g.loan * 1.03);
  for (const id of Object.keys(g.equipment)) wear(g, id, 0.6);
  // Customers still waiting at closing time go home unhappy.
  for (const q of [...g.queue]) if (q.kind === 'order') { declineOrder(g, q.order!, true); } else if (q.kind === 'project') { g.projects.find(p => p.id === q.project)!.status = 'declined'; dequeue(g, q.customer); }
  for (const o of [...g.orders]) if (o.status === 'accepted' && !o.contract && abs(g) > o.deadline + 3 * 1440 && o.place !== 'bench' && o.place !== 'carried' && !g.queue.some(q => q.order === o.id)) { o.status = 'closed'; o.place = 'gone'; o.outcome = 'overdue'; addRep(g, -4); g.stats.failed++; g.stats.served++; g.stats.satisfaction.push(0.05); const c = g.customers[o.customer]; g.reviews.unshift({ id: uid('rv'), name: c.name, stars: 1, day: g.day, text: `Waited over a week for my ${DEVICES[o.device.def].name.toLowerCase()} and collected it still broken.` }); toast(g, `${c.name} took the ${o.device.model} back, unrepaired`, 'bad'); }
  for (const p of g.projects) if (p.status === 'active' && !p.contract && abs(g) > p.deadline + 2 * 1440) { p.status = 'declined'; addRep(g, -3); toast(g, `Project "${p.name}" was cancelled: too late`, 'bad'); }
  for (const c of g.contracts) if (c.status === 'active' && abs(g) > c.deadline + 1440) { g.orders.filter(o => o.contract === c.id && o.status !== 'closed').forEach(o => { o.status = 'closed'; o.place = 'gone'; }); g.projects.filter(p => p.contract === c.id && p.status === 'active').forEach(p => (p.status = 'declined')); finishContract(g, c); }
  g.contracts = g.contracts.filter(c => c.status !== 'open' || r() < 0.7); g.events = g.events.filter(e => e.until > abs(g));
  if (has(g, 'contracts') && g.contracts.filter(c => c.status === 'open').length < 3 && r() < 0.6) offerContract(g, r);
  if (has(g, 'staff')) { g.applicants = g.applicants.filter(() => r() < 0.6); while (g.applicants.length < 3) g.applicants.push(makeApplicant(r)); }
  if (g.day > 3 && r() < 0.38) rollEvent(g, r);
  if (g.orders.length > 260) g.orders = g.orders.filter((o, i) => i > 60 || !['closed', 'declined'].includes(o.status) || g.comebacks.some(c => c.order === o.id));
  g.nextVisit = abs(g) + irange(r, 4, 20); toast(g, `Day ${g.day}. The workshop is open.`, 'info'); nightDrops(g);
}
/** Advance game time by dm minutes. */
export function tick(g: GameState, dm: number) {
  g.min += dm; printTick(g, dm); fabTick(g, dm);
  for (const d of g.deliveries.filter(x => x.arrives <= abs(g))) { give(g, d.sku, d.qty, d.grade); toast(g, `Delivery: ${SKUS[d.sku].name} x${d.qty / unitOf(d.sku)}`, 'good'); }
  g.deliveries = g.deliveries.filter(x => x.arrives > abs(g));
  if (g.mode === 'sandbox') { if (g.min >= CLOSE + 240) endDay(g); return; }
  staffTick(g, dm); goalsTick(g);
  const due = g.comebacks.filter(c => c.at <= abs(g)); if (due.length) { g.comebacks = g.comebacks.filter(c => c.at > abs(g)); due.forEach(c => comeback(g, c.order)); }
  if (abs(g) >= g.nextVisit && g.min < CLOSE - 40) {
    const waiting = g.queue.filter(q => q.kind !== 'pickup' && q.kind !== 'projectPickup').length, r = grng(g);
    const tutorialHold = g.tutorial >= 0 && g.orders.length >= 1 && g.stats.repairs === 0;
    if (waiting < maxQueue(g) && activeOrders(g).length < shelfLimit(g) && !tutorialHold) spawnVisitor(g);
    g.nextVisit = abs(g) + range(r, 45, 130) * (1.25 - g.rep / 160);
  }
  for (const q of g.queue) if (q.kind === 'order' && g.stats.repairs > 0) { const c = g.customers[q.customer]; if (abs(g) - q.since > 90 + c.patience * 150) { declineOrder(g, q.order!, true); toast(g, `${c.name} got tired of waiting and left`, 'bad'); break; } }
  if (g.min >= CLOSE) endDay(g);
}
export const remainingFaults = (d: DeviceState) => activeFaults(d).length;
