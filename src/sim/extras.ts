/** Daily goals and the drop-off lockers beside the front door. */
import { irange, mulberry, pick, uid } from '../core/rng';
import { SKUS } from './catalog';
import { abs, activeOrders, addRep, addXp, give, makeOrder, money, owns, pay, settle, shelfLimit, toast, unitOf } from './game';
import { makeCustomer } from './people';
import type { GameState, Order } from './types';

/* ---- Daily goals ---- */
const marks = (g: GameState, p: string) => Object.keys(g.milestones).filter(k => k.startsWith(p)).length, tally = (g: GameState, k: string) => g.tally?.[k] ?? 0;
export interface DailyDef { id: string; text: (n: number) => string; how: string; need: (g: GameState) => number; now: (g: GameState) => number; when?: (g: GameState) => boolean }
const s = (n: number) => (n > 1 ? 's' : '');
export const DAILY: DailyDef[] = [
  { id: 'repair', text: n => `Repair ${n} device${s(n)}`, how: 'Serve customers at the reception counter.', need: g => (g.level < 4 ? 1 : 2), now: g => g.stats.repairs },
  { id: 'neat', text: n => `Finish ${n} repair${s(n)} with 90 points or more`, how: 'Clean the board, use good parts and close the device fully.', need: () => 1, now: g => tally(g, 'neat') },
  { id: 'shown', text: n => `Try out ${n} repaired device${s(n)}`, how: 'After the test, press Try it out before you return it.', need: () => 1, now: g => tally(g, 'shown') },
  { id: 'earned', text: n => `Earn ${money(n)} from repairs`, how: 'Quicker and cleaner work brings tips.', need: g => 40 + Math.min(12, g.level) * 20, now: g => tally(g, 'earned') },
  { id: 'practice', text: n => `Pass ${n} practice repair${s(n)}`, how: 'Open the Repair Manual on the laptop and press Practise.', need: () => 1, now: g => marks(g, 'r:') },
  { id: 'lesson', text: n => `Finish ${n} wiring lesson${s(n)}`, how: 'Open Wiring School on the laptop.', need: () => 1, now: g => marks(g, 'w:') },
  { id: 'locker', text: n => `Return ${n} repair${s(n)} through the lockers`, how: 'Take a job from the lockers beside the door.', need: () => 1, now: g => tally(g, 'locker'), when: g => !!g.drops?.length || g.orders.some(o => o.locker && o.status === 'accepted') },
  { id: 'joint', text: n => `Do ${n} soldering repair${s(n)}`, how: 'Choose a job with a fault on the circuit board.', need: () => 1, now: g => g.stats.pcb, when: g => g.level >= 3 },
  { id: 'print', text: n => `Finish ${n} 3D print${s(n)}`, how: 'Start one on the 3D printer.', need: () => 1, now: g => g.stats.prints, when: g => owns(g, 'printer') },
];
export const daily = (id: string) => DAILY.find(d => d.id === id)!;
export const goalPay = (g: GameState) => ({ cash: 8 + g.level * 3, xp: 10 + g.level * 2 });
export const goalAt = (g: GameState, i: number) => { const q = g.goals!.list[i]; return q.done ? q.need : Math.min(q.need, Math.max(0, Math.floor(daily(q.id).now(g) - q.from))); };
export const bump = (g: GameState, k: string, n = 1) => { (g.tally ??= {})[k] = (g.tally[k] ?? 0) + n; };
/** Sets three goals each morning and pays them as soon as they are met. Starts after the first repair, so the first day stays simple. */
export function goalsTick(g: GameState) {
  if (g.mode === 'sandbox' || !g.stats.repairs) return;
  if (g.goals?.day !== g.day) { const r = mulberry((g.seed + g.day * 7919) >>> 0), pool = DAILY.filter(d => d.id !== 'repair' && (!d.when || d.when(g))), list = [DAILY[0]]; while (list.length < 3 && pool.length) list.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); g.goals = { day: g.day, list: list.map(d => ({ id: d.id, need: d.need(g), from: d.now(g), done: false })) }; return; }
  let any = false; g.goals.list.forEach((q, i) => { if (q.done || goalAt(g, i) < q.need) return; q.done = any = true; const p = goalPay(g); pay(g, p.cash, 'Goals', daily(q.id).text(q.need)); addXp(g, p.xp); toast(g, `Goal reached: ${daily(q.id).text(q.need)}. ${money(p.cash)} and ${p.xp} experience.`, 'good'); });
  if (any && g.goals.list.every(q => q.done)) { const r = mulberry((g.seed + g.day * 104729) >>> 0), pool = Object.values(SKUS).filter(x => x.cat === 'component' && x.price <= 9), got = [pick(r, pool), pick(r, pool), pick(r, pool)]; got.forEach(x => give(g, x.id, unitOf(x.id))); addXp(g, 20); toast(g, `All goals for today. Bonus parts: ${got.map(x => x.name).join(', ')}.`, 'good'); }
}

/* ---- Lockers ---- */
export const LOCKERS = 6;
/** People who cannot come by day leave a device overnight, with a note and the price they will pay. */
export function nightDrops(g: GameState) {
  for (const d of g.drops ?? []) { const o = g.orders.find(x => x.id === d.order); if (o?.status === 'offered') { o.status = 'declined'; o.place = 'gone'; } } g.drops = [];
  if (g.mode === 'sandbox' || !g.stats.repairs) return; const r = mulberry((g.seed + g.day * 6151 + 17) >>> 0), room = shelfLimit(g) - activeOrders(g).length, n = Math.min(room, (r() < 0.65 ? 1 : 0) + (g.rep > 45 && r() < 0.45 ? 1 : 0));
  for (let i = 0; i < n; i++) { const c = makeCustomer(r); g.customers[c.id] = c; const o = makeOrder(g, c, r); o.id = uid('ord'); o.locker = true; o.urgent = false; o.quote = Math.round(o.budget * 0.95); o.deadline = abs(g) + irange(r, 2, 4) * 1440; g.orders.push(o); g.drops.push({ order: o.id, box: (g.day * 5 + i * 2) % LOCKERS }); }
  if (n > 0) toast(g, `${n} device${s(n)} left in the lockers overnight.`, 'info');
}
export function takeDrop(g: GameState, id: string): string | null { const o = g.orders.find(x => x.id === id); if (!o || o.status !== 'offered' || !g.drops?.some(d => d.order === id)) return 'Somebody already took this one.'; if (activeOrders(g).length >= shelfLimit(g)) return 'You have no shelf space left. Finish a job first.'; o.status = 'accepted'; o.place = 'shelf'; g.drops = g.drops.filter(d => d.order !== id); return null; }
export function leaveDrop(g: GameState, id: string) { const o = g.orders.find(x => x.id === id); if (o?.status === 'offered') { o.status = 'declined'; o.place = 'gone'; addRep(g, -0.2); } g.drops = (g.drops ?? []).filter(d => d.order !== id); }
/** Puts a finished locker job back; the customer pays by phone. */
export function returnLocker(g: GameState, o: Order): { error?: string; text?: string } {
  if (!o.locker) return { error: 'This customer comes to the reception counter.' }; if (!o.device.tested) return { error: 'Run a functional test first.' }; if (!o.device.tested.pass) return { error: 'It does not work yet. Repair it before you return it.' };
  const name = g.customers[o.customer]?.name ?? 'The customer', x = settle(g, o.id, 'deliver'); bump(g, 'locker'); return { text: `${name} paid ${money(x.paid)} by phone, ${x.stars} of 5 stars.` };
}
