import { irange, pick, range, uid, type Rng } from '../core/rng';
import type { Customer, Look, Personality } from './types';
const FIRST = 'Amira Omar Lena Marco Priya Jonas Sofia Kenji Fatima Diego Hana Luca Nadia Tomas Zoe Ibrahim Clara Mateo Yuki Elias Sara Viktor Leila Noah Ines Karim Greta Andre Mei Samir Paula Felix Aisha Oscar Rosa Daniel Mina Hugo Salma Erik'.split(' ');
const LAST = 'Haddad Silva Novak Tanaka Weber Costa Rossi Khan Moreau Larsen Mendez Ito Farouk Becker Okafor Lind Petrov Reyes Nasser Klein'.split(' ');
const SKIN = ['#f0c9a8', '#e0ac82', '#c68a5e', '#a06a42', '#7a4d2e', '#573521'], HAIR = ['#1c1613', '#3a2618', '#6b4426', '#a9793f', '#d3b274', '#7d7f82', '#8c3b1f'];
const TOP = ['#46627f', '#8a3b36', '#4c6b4f', '#c69a3e', '#5b4c70', '#d9d5cb', '#2d3338', '#9a5d3c', '#3d7576'], BOT = ['#2b3444', '#3a3a3c', '#5a5245', '#1f2327', '#6b6f73'];
const SHAPE1 = new Set('Amira Lena Priya Sofia Fatima Hana Nadia Zoe Clara Yuki Sara Leila Ines Greta Mei Paula Aisha Rosa Mina Salma'.split(' '));
/** A random look that suits the name: body type and beard follow it. */
export const look = (r: Rng, name: string): Look => { const shape = SHAPE1.has(name.split(' ')[0]) ? 1 : 0; return { shape, skin: pick(r, SKIN), hair: pick(r, HAIR), hairStyle: irange(r, 0, 4), top: pick(r, TOP), bottom: pick(r, BOT), height: range(r, 0.92, 1.08), build: range(r, 0.9, 1.15), glasses: r() < 0.28, beard: r() < 0.32 && !shape, backpack: false, voice: r() }; };
const PERS: Personality[] = ['friendly', 'impatient', 'thrifty', 'technical', 'anxious', 'chatty'];
export const personName = (r: Rng) => `${pick(r, FIRST)} ${pick(r, LAST)}`;
export function makeCustomer(r: Rng, student = false): Customer {
  const p = pick(r, PERS), name = personName(r), l = look(r, name);
  if (student) { l.backpack = true; l.height *= 0.96; }
  return { id: uid('cus'), name, look: l, personality: p, patience: p === 'impatient' ? 0.45 : p === 'friendly' ? 0.95 : 0.7, mood: 0.7, visits: 0, student, history: [] };
}
const GREET: Record<Personality, string[]> = {
  friendly: ['Hi there! I hope you can help me.', 'Good to see a real repair shop around here.'],
  impatient: ['I am in a hurry, so let us keep this short.', 'How long is this going to take?'],
  thrifty: ['Hello. I need this fixed, but nothing expensive please.', 'I was hoping for a fair price.'],
  technical: ['Hi. I already did some basic checks at home.', 'I am curious what you will find in there.'],
  anxious: ['Hello... I really need this back, please tell me it can be saved.', 'I am a bit nervous about this.'],
  chatty: ['Hello! You would not believe the week I have had.', 'My cousin told me about this place, she loves it.'],
};
export const greeting = (c: Customer, r: Rng) => (c.visits > 0 ? `Me again! ${pick(r, GREET[c.personality])}` : pick(r, GREET[c.personality]));
export function reaction(c: Customer, stars: number, r: Rng): string {
  const good: Record<Personality, string> = { friendly: 'This is perfect, thank you so much!', impatient: 'Works. On time. Good.', thrifty: 'Works like new, and I can still afford lunch.', technical: 'Very clean work. I would have done those joints the same way.', anxious: 'Oh, what a relief! Thank you!', chatty: 'Amazing! I am telling everyone about you.' };
  const mid: Record<Personality, string> = { friendly: 'It works, thanks. It feels a little rough though.', impatient: 'Fine. It works, I guess.', thrifty: 'It works, but I expected a bit more for that money.', technical: 'It is functional. The finish could be better.', anxious: 'It works for now... it will last, right?', chatty: 'Well, it works! It could look nicer, but it works.' };
  const bad: Record<Personality, string> = { friendly: 'Oh. It is still broken. I am a bit disappointed.', impatient: 'You wasted my time. It does not work.', thrifty: 'I am not paying for something that does not work.', technical: 'Did you even test this?', anxious: 'It is worse than before! What did you do?', chatty: 'My cousin is going to hear about this, and not in a good way.' };
  void r; return (stars >= 4 ? good : stars === 3 ? mid : bad)[c.personality];
}
export function reviewText(c: Customer, stars: number, dev: string, late: boolean, lost: boolean, r: Rng): string {
  const d = dev.toLowerCase();
  if (lost) return `They fixed my ${d} but all my data is gone. Ask about backups before you go.`;
  if (late && stars < 4) return `My ${d} came back, but days after the promised date.`;
  if (stars >= 5) return pick(r, [`My ${d} works like new. Fair, tidy and honest.`, `Explained the fault, fixed it, no nonsense. Best place for a ${d}.`, `Brought in a dead ${d}, left with a working one.`]);
  if (stars === 4) return pick(r, [`Good repair on my ${d}. Would come back.`, `Solid work, the ${d} runs well.`]);
  if (stars === 3) return pick(r, [`The ${d} works, though the finish is not perfect.`, `Okay repair. Nothing special.`]);
  return pick(r, [`Paid a visit for my ${d} and it still does not work.`, `Would not trust them with another ${d}.`]);
}
