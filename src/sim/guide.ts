/** What to do next, always read from the actual state so it never gets out of step with the player. */
import { mine } from '../core/me';
import { TIERS } from './catalog';
import { journey } from './courses';
import { fmtAbs, money, owns } from './game';
import type { GameState } from './types';
export interface Goal { title: string; text: string; /** Station to mark in the workshop. */ at?: string; /** Laptop app that continues this goal. */ app?: string; arg?: string; step?: [number, number] }
const has = (g: GameState, k: string) => g.fab.seen.includes(k);
/** First-days tour, one idea at a time. */
export const TOUR: { id: string; title: string; text: string; at?: string; done: (g: GameState) => boolean }[] = [
  { id: 'move', title: 'Walk around', text: 'Click once to look around. Walk with W, A, S and D.', done: g => has(g, 'moved') },
  { id: 'repair', title: 'Your first repair', text: '', done: g => g.stats.repairs > 0 },
  { id: 'laptop', title: 'Open the laptop', text: 'Press O. This is where you buy parts, tools and a bigger workshop.', at: 'computer', done: g => has(g, 'laptop') },
];
function repair(g: GameState): Goal | null {
  const name = (c: string) => g.customers[c]?.name ?? 'the customer', car = g.orders.find(o => o.place === 'carried' && mine(o)), bench = g.orders.find(o => o.place === 'bench' && mine(o)) ?? g.orders.find(o => o.place === 'bench'), wait = g.queue.find(q => q.kind !== 'pickup'), pick = g.queue.find(q => q.kind === 'pickup'), first = !g.stats.repairs;
  if (car) return car.device.tested ? { title: 'Return the device', text: car.locker ? 'Bring it to the lockers beside the front door.' : car.contract ? 'Bring it to the reception counter to ship it.' : `Bring it to the reception counter. ${name(car.customer)} will be called.`, at: car.locker ? 'lockers' : 'counter' } : { title: 'Take it to the repair desk', text: 'Follow the yellow arrow to the bench and press E.', at: 'repairDesk' };
  if (pick) return { title: 'Hand it over', text: `${name(pick.customer)} is coming to reception. Walk up and press E to get paid.`, at: 'counter' }; if (first && bench) return { title: bench.device.tested ? 'Give it back' : 'Repair it', text: 'Follow the yellow arrow to the repair desk and press E.', at: 'repairDesk' };
  if (first && !wait && g.orders.some(o => o.status === 'accepted')) return { title: 'Collect the device', text: 'It is on the reception counter. Press E there to pick it up.', at: 'counter' }; if (wait) return { title: first ? 'Meet your first customer' : 'Someone is waiting', text: `Follow the yellow arrow to ${name(wait.customer)} and press E.`, at: 'counter' };
  const ready = g.orders.find(o => o.status === 'accepted' && o.device.tested && o.place !== 'counter'); if (ready) return { title: 'Ready to return', text: `${ready.device.model} is tested. Take it to ${ready.locker ? 'the lockers' : 'reception'}.`, at: ready.place === 'bench' ? 'repairDesk' : 'shelf' }; if (bench) return { title: 'On the bench', text: `${bench.device.model}, due ${fmtAbs(bench.deadline)}.`, at: 'repairDesk' };
  const next = g.orders.filter(o => o.status === 'accepted').sort((a, b) => a.deadline - b.deadline)[0]; return next ? { title: 'Next job', text: `${next.device.model}, due ${fmtAbs(next.deadline)}. It is on the ${next.place}.`, at: next.place === 'shelf' ? 'shelf' : 'counter' } : null;
}
export function objective(g: GameState): Goal {
  if (g.mode === 'sandbox') return { title: 'Sandbox', text: 'Press G to put any device or project on your bench.' }; const r = repair(g);
  if (g.tutorial >= 0 && g.fab.hints) { const i = TOUR.findIndex(t => !t.done(g)), t = TOUR[i]; if (t) { const step: [number, number] = [i, TOUR.length]; if (t.id === 'repair') return { ...(r ?? { title: 'Your first customer', text: 'Someone is on the way. Look around while you wait.' }), step }; if (r && g.stats.repairs > 0 && g.queue.length) return r; return { title: t.title, text: t.text, at: t.at, step }; } }
  if (r) return r; const pr = g.projects.find(p => p.status === 'active'); if (pr) return { title: 'Open project', text: `${pr.name}, due ${fmtAbs(pr.deadline)}.`, at: 'projectBench' };
  const o = g.fab.orders.find(q => q.status === 'active'), sale = g.fab.sales.filter(q => q.status === 'new').length; if (o) { const s = journey(g).find(q => !q.done); if (s) return { title: s.title, text: `${s.how} Order for ${o.client}, due ${fmtAbs(o.due)}.`, at: 'computer', app: s.app, arg: s.arg }; } if (sale) return { title: 'Ship your orders', text: `${sale} online ${sale > 1 ? 'orders are' : 'order is'} waiting.`, at: 'computer', app: 'store', arg: 'orders' };
  if (g.rp > 0) return { title: 'Research available', text: `You have ${g.rp} research point${g.rp > 1 ? 's' : ''}. Spend them on the laptop.`, at: 'computer', app: 'work', arg: 'research' }; if (!owns(g, 'psu') && g.cash > 220) return { title: 'Invest', text: 'A bench power supply shows what a dead board is doing. Buy one on the laptop.', at: 'computer', app: 'web', arg: 'tools' };
  const j = journey(g), s = j.find(q => !q.done); if (s && j.some(q => q.done)) return { title: s.title, text: s.how, at: 'computer', app: s.app, arg: s.arg }; const t = TIERS[g.tier + 1]; return t ? { title: `Goal: ${t.name}`, text: `Level ${t.level}, reputation ${t.rep} and ${money(t.cost)}.` } : { title: 'Established business', text: 'You run the largest workshop there is.' };
}
